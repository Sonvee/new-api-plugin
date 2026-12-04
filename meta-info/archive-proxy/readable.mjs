import { createReadStream } from 'node:fs';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress, createGunzip, createInflate, createZstdDecompress } from 'node:zlib';

const MAX_BYTES = 8 * 1024 * 1024;
const DECODERS = { gzip: createGunzip, deflate: createInflate, br: createBrotliDecompress, zstd: createZstdDecompress };

async function readText(path, encoding) {
  const encodings = (encoding ?? '').toLowerCase().split(',').map(value => value.trim());
  const decoders = encodings.filter(value => value && value !== 'identity').reverse();
  if (decoders.some(value => !Object.hasOwn(DECODERS, value))) return null;

  return pipeline(
    createReadStream(path),
    ...decoders.map(value => DECODERS[value]()),
    async decoded => {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of decoded) {
        bytes += chunk.length;
        if (bytes > MAX_BYTES) throw new RangeError('readable_body_too_large');
        chunks.push(chunk);
      }
      return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
    },
  );
}

function parseJson(text) {
  // 保留超出 JavaScript 数值精度的 ID 等 JSON 数字。
  return JSON.parse(text, (_key, value, context) =>
    typeof value === 'number' ? JSON.rawJSON(context.source) : value,
  );
}

function parseData(data) {
  try {
    return parseJson(data);
  } catch {
    return data;
  }
}

function summarizeChat(events) {
  const choices = new Map();
  let model;
  let id;
  let usage;
  for (const { data } of events) {
    if (data?.object !== 'chat.completion.chunk' || !Array.isArray(data.choices)) continue;
    id ??= data.id;
    model ??= data.model;
    usage = data.usage ?? usage;
    for (const item of data.choices) {
      const sourceIndex = item?.index;
      const index = JSON.isRawJSON(sourceIndex) ? Number(sourceIndex.rawJSON) : sourceIndex;
      if (!Number.isSafeInteger(index) || index < 0) continue;
      const { delta, finish_reason } = item;
      const choice = choices.get(index) ?? { index, message: { content: '' } };
      if (typeof delta?.role === 'string') choice.message.role = delta.role;
      if (typeof delta?.content === 'string') choice.message.content += delta.content;
      if (typeof delta?.reasoning_content === 'string') {
        choice.message.reasoning_content = (choice.message.reasoning_content ?? '') + delta.reasoning_content;
      }
      if (finish_reason != null) choice.finish_reason = finish_reason;
      choices.set(index, choice);
    }
  }
  return { id, model, choices: [...choices.values()], usage };
}

function parseSse(text, path, transportComplete) {
  const events = [];
  let data = [];
  let event;
  let id;
  const lines = text.split(/\r\n|\r|\n/);
  // 分隔符后的空字符串不代表结束事件的空行。
  if (lines.at(-1) === '') lines.pop();
  for (const line of lines) {
    if (line === '') {
      if (data.length) events.push({ event, id, data: parseData(data.join('\n')) });
      data = [];
      event = undefined;
      continue;
    }
    const separator = line.indexOf(':');
    const field = separator < 0 ? line : line.slice(0, separator);
    const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '');
    if (field === 'data') data.push(value);
    if (field === 'event') event = value;
    if (field === 'id' && !value.includes('\0')) id = value;
  }
  const isChat = path.endsWith('/chat/completions');
  const complete = Boolean(transportComplete && data.length === 0 &&
    (!isChat || events.at(-1)?.data === '[DONE]'));
  const chat = isChat ? summarizeChat(events) : {};
  const partialEvent = data.length ? { partial_event: { event, id, data: data.join('\n') } } : {};
  return { format: 'sse', complete, ...chat, events, ...partialEvent };
}

async function describeBody(path, direction, meta) {
  const contentType = meta[`${direction}_content_type`]?.split(';', 1)[0].trim().toLowerCase();
  const complete = meta[`${direction}_complete`] === true;
  const isJson = contentType === 'application/json' || contentType?.endsWith('+json');
  const unavailable = reason => ({ available: false, value: { format: 'unavailable', complete, reason } });
  if (contentType && !isJson && !contentType.startsWith('text/')) return unavailable('unsupported_content_type');

  try {
    const text = await readText(path, meta[`${direction}_content_encoding`]);
    if (text === null) return unavailable('unsupported_content_encoding');
    if (contentType === 'text/event-stream') {
      const value = parseSse(text, meta.path ?? '', complete);
      return { available: value.complete, value };
    }
    if (isJson || !contentType) {
      try {
        return { available: complete, value: parseJson(text) };
      } catch {
        // 部分正文仍可供阅读，原文件留作排查。
      }
    }
    return { available: !isJson && complete, value: { format: 'text', complete, text } };
  } catch (error) {
    if (error.code === 'ENOENT') return unavailable('body_missing');
    if (error.message === 'readable_body_too_large') return unavailable('body_exceeds_8_mib');
    return unavailable('body_could_not_be_decoded');
  }
}

/**
 * 从现有正文生成可读 JSON。旧归档也可通过命令补生成这两个文件。
 * @param {string} directory 包含 request.body 和 response.body 的目录。
 * @param {Record<string, unknown>} meta 归档的正文类型、编码和完成标记。
 * @returns {Promise<Record<string, boolean>>} 可读文件能否替代各自的原始正文。
 */
export async function writeReadableBodies(directory, meta) {
  const available = {};
  for (const direction of ['request', 'response']) {
    const body = await describeBody(join(directory, `${direction}.body`), direction, meta);
    const target = join(directory, `${direction}.json`);
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, `${JSON.stringify(body.value, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
      await rename(temporary, target);
    } finally {
      await unlink(temporary).catch(() => {});
    }
    available[direction] = body.available;
  }
  return available;
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw new Error('Usage: node readable.mjs <archive-directory>');
  const directory = resolve(process.argv[2]);
  const meta = JSON.parse(await readFile(join(directory, 'meta.json'), 'utf8'));
  if (meta.archive_mode === 'processed') throw new Error('Regeneration requires an archive with original bodies');
  await writeReadableBodies(directory, meta);
}
