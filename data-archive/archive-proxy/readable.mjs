import { createReadStream } from 'node:fs';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress, createGunzip, createInflate, createZstdDecompress } from 'node:zlib';

import { bodyFiles } from './body-parts.mjs';

const MAX_BYTES = 8 * 1024 * 1024;
const DECODERS = { gzip: createGunzip, deflate: createInflate, br: createBrotliDecompress, zstd: createZstdDecompress };

async function* readBodyParts(directory, files) {
  for (const file of files) yield* createReadStream(join(directory, file));
}

async function readText(directory, files, encoding) {
  const encodings = (encoding ?? '').toLowerCase().split(',').map(value => value.trim());
  const decoders = encodings.filter(value => value && value !== 'identity').reverse();
  if (decoders.some(value => !Object.hasOwn(DECODERS, value))) return null;

  return pipeline(
    Readable.from(readBodyParts(directory, files), { objectMode: false }),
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

function parseJson(text, redactEncryptedContent = false) {
  // 保留超出 JavaScript 数值精度的 ID 等 JSON 数字。
  return JSON.parse(text, function (key, value, context) {
    if (redactEncryptedContent && key === 'encrypted_content') return '';
    if (redactEncryptedContent && key === 'image_url' && this?.type === 'input_image') return '';
    return typeof value === 'number' ? JSON.rawJSON(context.source) : value;
  });
}

function parseData(data) {
  try {
    return parseJson(data, true);
  } catch {
    return data;
  }
}

const CHAT_FIELDS = ['id', 'model', 'created', 'system_fingerprint', 'service_tier', 'usage'];
const CHUNK_FIELDS = [...CHAT_FIELDS, 'object', 'choices', 'obfuscation'];
const MESSAGE_TEXT_FIELDS = ['content', 'reasoning_content', 'refusal'];
const DELTA_FIELDS = ['role', ...MESSAGE_TEXT_FIELDS, 'function_call', 'tool_calls'];
const FUNCTION_FIELDS = ['name', 'arguments'];
const LOGPROB_FIELDS = ['content', 'refusal'];

function readIndex(source) {
  const index = JSON.isRawJSON(source) ? Number(source.rawJSON) : source;
  return Number.isSafeInteger(index) && index >= 0 ? index : undefined;
}

function hasExtraFields(value, fields) {
  return Object.keys(value ?? {}).some(key => !fields.includes(key) && value[key] != null);
}

function mergeFunction(previous, delta) {
  const result = { ...previous };
  for (const key of FUNCTION_FIELDS) {
    if (typeof delta[key] === 'string') result[key] = (result[key] ?? '') + delta[key];
  }
  return result;
}

/**
 * 合并每个选项的已知分片，以原事件保留无法合并的信息。
 * @param {{event?: string, data: any}[]} events 已解析的 Chat Completions 事件。
 * @returns {Record<string, unknown>} 按选项归并的可读响应。
 */
function summarizeChat(events) {
  const choices = new Map();
  const response = {};
  const extraEvents = [];
  for (const entry of events) {
    const { data, event } = entry;
    if (data === '[DONE]') continue;
    if (event === 'error' || data?.object !== 'chat.completion.chunk' || !Array.isArray(data.choices)) {
      extraEvents.push(entry);
      continue;
    }
    for (const key of CHAT_FIELDS) {
      if (data[key] != null) response[key] = data[key];
    }
    let hasExtra = hasExtraFields(data, CHUNK_FIELDS);
    for (const item of data.choices) {
      const index = readIndex(item?.index);
      if (index === undefined) {
        hasExtra = true;
        continue;
      }
      const { delta, finish_reason, logprobs } = item;
      if (!choices.has(index)) choices.set(index, { choice: { index, message: { content: '' } }, tools: new Map() });
      const { choice, tools } = choices.get(index);
      const { message } = choice;
      if (typeof delta?.role === 'string') message.role = delta.role;
      for (const key of MESSAGE_TEXT_FIELDS) {
        if (typeof delta?.[key] === 'string') message[key] = (message[key] ?? '') + delta[key];
        else if (delta?.[key] != null) hasExtra = true;
      }
      if (delta?.function_call != null) {
        message.function_call = mergeFunction(message.function_call, delta.function_call);
        hasExtra ||= hasExtraFields(delta.function_call, FUNCTION_FIELDS);
      }
      if (Array.isArray(delta?.tool_calls)) {
        for (const tool of delta.tool_calls) {
          const toolIndex = readIndex(tool?.index);
          if (toolIndex === undefined) {
            hasExtra = true;
            continue;
          }
          if (!tools.has(toolIndex)) tools.set(toolIndex, {});
          const call = tools.get(toolIndex);
          if (tool.id != null) call.id = tool.id;
          if (tool.type != null) call.type = tool.type;
          if (tool.function != null) call.function = mergeFunction(call.function, tool.function);
          hasExtra ||= hasExtraFields(tool, ['index', 'id', 'type', 'function']) ||
            hasExtraFields(tool.function, FUNCTION_FIELDS);
        }
      } else if (delta?.tool_calls != null) {
        hasExtra = true;
      }
      if (logprobs != null) {
        choice.logprobs ??= {};
        for (const key of LOGPROB_FIELDS) {
          const tokens = logprobs[key];
          if (Array.isArray(tokens)) {
            choice.logprobs[key] ??= [];
            for (const token of tokens) choice.logprobs[key].push(token);
          } else if (tokens != null) {
            hasExtra = true;
          } else if (Object.hasOwn(logprobs, key) && !Object.hasOwn(choice.logprobs, key)) {
            choice.logprobs[key] = tokens;
          }
        }
        hasExtra ||= hasExtraFields(logprobs, LOGPROB_FIELDS);
      }
      if (finish_reason != null) choice.finish_reason = finish_reason;
      hasExtra ||= hasExtraFields(item, ['index', 'delta', 'finish_reason', 'logprobs']) ||
        hasExtraFields(delta, DELTA_FIELDS);
    }
    if (hasExtra) extraEvents.push(entry);
  }
  response.choices = [...choices.keys()].sort((a, b) => a - b).map(index => {
    const { choice, tools } = choices.get(index);
    if (tools.size) choice.message.tool_calls = [...tools.keys()].sort((a, b) => a - b).map(key => tools.get(key));
    return choice;
  });
  if (extraEvents.length) response.events = extraEvents;
  return response;
}

const RESPONSE_TEXT_FIELDS = [
  'type', 'sequence_number', 'item_id', 'output_index', 'content_index',
  'logprobs', 'safety_buffering', 'obfuscation',
];

/**
 * 缺少最终响应快照时，按输出项和内容位置合并已收到的文本。原始流保留事件细节。
 * @param {{event?: string, data: any}[]} events 已完整解析的 Responses API 事件。
 * @returns {Record<string, unknown>} 可读文本及未合并的事件。
 */
function summarizeResponses(events) {
  const groups = new Map();
  const extraEvents = [];
  for (const entry of events) {
    const { event, data } = entry;
    const type = data?.type ?? event;
    const done = type === 'response.output_text.done';
    if (!done && type !== 'response.output_text.delta') {
      extraEvents.push(entry);
      continue;
    }

    const textField = done ? 'text' : 'delta';
    const { item_id, logprobs, safety_buffering } = data ?? {};
    const outputIndex = readIndex(data?.output_index);
    const contentIndex = readIndex(data?.content_index);
    if (typeof item_id !== 'string' || !item_id || outputIndex === undefined ||
        contentIndex === undefined || typeof data?.[textField] !== 'string') {
      extraEvents.push(entry);
      continue;
    }

    const key = JSON.stringify([item_id, outputIndex, contentIndex]);
    if (!groups.has(key)) {
      groups.set(key, { output: { item_id, output_index: outputIndex, content_index: contentIndex }, fragments: [] });
    }
    const group = groups.get(key);
    if (done) group.output.text = data.text;
    else group.fragments.push(data.delta);

    if (Array.isArray(logprobs) && logprobs.length) {
      if (done) group.finalLogprobs = logprobs;
      else {
        group.output.logprobs ??= [];
        for (const token of logprobs) group.output.logprobs.push(token);
      }
    }
    if (safety_buffering === true) group.output.safety_buffering = true;

    if (hasExtraFields(data, [...RESPONSE_TEXT_FIELDS, textField]) ||
        (logprobs != null && !Array.isArray(logprobs)) ||
        (safety_buffering != null && typeof safety_buffering !== 'boolean')) extraEvents.push(entry);
  }

  const summary = {};
  if (groups.size) {
    summary.output_text = [...groups.values()].map(({ output, fragments, finalLogprobs }) => {
      output.text ??= fragments.join('');
      if (finalLogprobs) output.logprobs = finalLogprobs;
      return output;
    });
  }
  if (extraEvents.length) summary.events = extraEvents;
  return summary;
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
  const partialEvent = data.length ? { partial_event: { event, id, data: data.join('\n') } } : {};
  const complete = transportComplete && data.length === 0;
  const done = events.at(-1)?.data === '[DONE]';
  if (path.endsWith('/chat/completions')) {
    return { format: 'sse', complete: complete && done, ...summarizeChat(events), ...partialEvent };
  }
  if (path.endsWith('/responses')) {
    const lastEvent = events.at(done ? -2 : -1);
    const finalResponse = lastEvent?.data?.response;
    if (complete && (lastEvent?.data?.type ?? lastEvent?.event) === 'response.completed' &&
        Array.isArray(finalResponse?.output)) {
      return { format: 'sse', complete: true, response: finalResponse };
    }
    return { format: 'sse', complete: false, ...summarizeResponses(events), ...partialEvent };
  }
  return { format: 'sse', complete, events, ...partialEvent };
}

async function describeBody(directory, direction, meta) {
  const contentType = meta[`${direction}_content_type`]?.split(';', 1)[0].trim().toLowerCase();
  const complete = meta[`${direction}_complete`] === true;
  const isJson = contentType === 'application/json' || contentType?.endsWith('+json');
  const unavailable = reason => ({ available: false, value: { format: 'unavailable', complete, reason } });
  if (contentType && !isJson && !contentType.startsWith('text/')) return unavailable('unsupported_content_type');

  try {
    const text = await readText(directory, bodyFiles(meta, direction), meta[`${direction}_content_encoding`]);
    if (text === null) return unavailable('unsupported_content_encoding');
    if (contentType === 'text/event-stream') {
      const value = parseSse(text, direction === 'response' ? meta.path ?? '' : '', complete);
      return { available: value.complete, value };
    }
    if (isJson || !contentType) {
      try {
        return { available: complete, value: parseJson(text, true) };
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
 * @param {string} directory 包含原始正文或分片的目录。
 * @param {Record<string, unknown>} meta 正文的状态和旧归档的原始分片信息。
 * @returns {Promise<Record<string, boolean>>} 可读文件能否替代各自的原始正文。
 */
export async function writeReadableBodies(directory, meta) {
  const available = {};
  for (const direction of ['request', 'response']) {
    const body = await describeBody(directory, direction, meta);
    await replaceJson(join(directory, `${direction}.json`), body.value);
    available[direction] = body.available;
  }
  return available;
}

async function replaceJson(path, value) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => {});
  }
}

if (import.meta.main) {
  if (process.argv.length !== 3) throw new Error('Usage: node readable.mjs <archive-directory>');
  const directory = resolve(process.argv[2]);
  const metaPath = join(directory, 'meta.json');
  const meta = parseJson(await readFile(metaPath, 'utf8'));
  if (meta.archive_mode === 'processed') throw new Error('Regeneration requires an archive with original bodies');
  const sides = ['request', 'response'];
  const previous = sides.filter(side => meta[`${side}_json_parts`] !== undefined)
    .flatMap(side => bodyFiles(meta, side, 'json'));
  await writeReadableBodies(directory, meta);
  if (previous.length) {
    for (const side of sides) delete meta[`${side}_json_parts`];
    await replaceJson(metaPath, meta);
  }
  for (const file of previous) {
    await unlink(join(directory, file)).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
