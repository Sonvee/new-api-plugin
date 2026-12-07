import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { writeReadableBodies } from './readable.mjs';

const PRIVATE_FILE = { flag: 'wx', mode: 0o600 };

function hasMetadataValue(value) {
  return value != null && (typeof value !== 'string' || value.trim() !== '');
}

/**
 * 为请求分配归档 ID 和路径，以便代理在写盘前暂存正文。
 * @param {string} root 归档根目录。
 * @param {import('node:http').IncomingMessage} request 客户端请求。
 * @param {string} path 不含查询参数的请求路径。
 */
export function createArchive(root, request, path) {
  const id = randomUUID();
  const startedAt = new Date().toISOString();
  const day = join(root, startedAt.slice(0, 10));
  const directory = join(day, id);
  return {
    directory,
    requestPath: join(directory, 'request.body'),
    responsePath: join(directory, 'response.body'),
    meta: {
      request_id: id,
      new_api_request_id: null,
      archive_mode: 'raw',
      archive_filter: 'all',
      started_at: startedAt,
      method: request.method,
      path,
      request_content_type: request.headers['content-type'] ?? null,
      request_content_encoding: request.headers['content-encoding'] ?? null,
      request_complete: false,
      response_status: null,
      response_content_type: null,
      response_content_encoding: null,
      response_complete: false,
    },
  };
}

/**
 * 为需要落盘的请求建立私有目录。
 * @param {ReturnType<typeof createArchive>} archive 当前归档。
 */
export async function openArchive(archive) {
  await mkdir(dirname(archive.directory), { recursive: true, mode: 0o700 });
  await mkdir(archive.directory, { mode: 0o700 });
}

/**
 * 逐块暂存或写入正文。写盘失败时标记相应正文，继续转发原始块。
 * @param {ReturnType<typeof createArchive> & {buffer?: ReturnType<typeof import('./buffered-capture.mjs').createBufferedCapture>}} archive 当前归档。
 * @param {'request' | 'response'} side 归档的正文方向。
 * @param {AsyncIterable<Buffer>} source 待转发的正文。
 * @returns {AsyncGenerator<Buffer>} 原始正文块。
 */
export async function* copyBody(archive, side, source) {
  if (archive.buffer) {
    for await (const chunk of source) {
      archive.buffer.append(side, chunk);
      yield chunk;
    }
    return;
  }

  const errorField = `${side}_archive_error`;
  const recordError = (error) => {
    if (archive.meta[errorField]) return;
    archive.meta[errorField] = error.code ?? error.name;
    console.error(`Archive ${side} body failed`, archive.meta.request_id, archive.meta[errorField]);
  };

  const file = await open(archive[`${side}Path`], PRIVATE_FILE.flag, PRIVATE_FILE.mode).catch(recordError);
  try {
    for await (const chunk of source) {
      if (file && !archive.meta[errorField]) await file.writeFile(chunk).catch(recordError);
      yield chunk;
    }
  } finally {
    await file?.close().catch(recordError);
  }
}

/**
 * 通过原子重命名公布最终状态。没有 meta.json 的目录表示写入仍在进行或进程提前退出。
 * @param {ReturnType<typeof createArchive>} archive 当前归档。
 * @returns {Promise<void>}
 */
export async function finishArchive(archive) {
  archive.meta.finished_at ??= new Date().toISOString();
  await updateArchive(archive);
}

async function writeMetadata(archive) {
  const captureFields = Object.entries(archive.meta).filter(([, value]) => hasMetadataValue(value));
  const metadata = {
    ...Object.fromEntries(captureFields),
    log_data: archive.usageLog,
    report_data: archive.report?.reportData,
    report_data_omitted: archive.report?.reportDataOmitted,
  };

  const temporaryPath = join(archive.directory, `meta.${randomUUID()}.tmp`);
  try {
    await writeFile(temporaryPath, `${JSON.stringify(metadata, null, 2)}\n`, PRIVATE_FILE);
    const metadataPath = join(archive.directory, 'meta.json');
    for (let attempt = 0; ; attempt += 1) {
      try {
        await rename(temporaryPath, metadataPath);
        break;
      } catch (error) {
        // Windows 上并发读取可能短暂阻止替换，重试时保留已有的 meta.json。
        if (attempt === 3 || !['EPERM', 'EBUSY'].includes(error.code)) throw error;
        await delay(10 * (attempt + 1));
      }
    }
  } finally {
    await unlink(temporaryPath).catch(() => {});
  }
}

/**
 * 串行应用归档报告和用量日志，避免并发更新覆盖元数据。
 * @param {ReturnType<typeof createArchive>} archive 已完成正文采集的归档。
 * @returns {Promise<void>} 元数据已原子发布。
 */
export function updateArchive(archive) {
  archive.metadataWrite = (archive.metadataWrite ?? Promise.resolve()).catch(() => {}).then(async () => {
    if (archive.report) Object.assign(archive.meta, archive.report.settings);

    if (archive.meta.archive_mode !== 'raw' && !archive.readable) {
      try {
        archive.readable = await writeReadableBodies(archive.directory, archive.meta);
      } catch (error) {
        archive.meta.readable_error = error.code ?? error.name;
        console.error('Archive readable files failed', archive.meta.request_id, archive.meta.readable_error);
      }
    }
    if (archive.readable) delete archive.meta.readable_error;
    const processedOnly = archive.meta.archive_mode === 'processed';
    const sides = [['request', archive.requestPath], ['response', archive.responsePath]];
    if (processedOnly) {
      archive.meta.raw_fallback = sides.filter(([side]) => !archive.readable?.[side])
        .map(([side]) => `${side}.body`);
    }
    // 可读正文和元数据成功发布后，才清理本次采集的原始文件。
    await writeMetadata(archive);
    if (!processedOnly || !archive.readable) return;

    let cleanupFailed = false;
    for (const [side, path] of sides) {
      if (!archive.readable[side]) continue;
      try {
        await unlink(path);
      } catch (error) {
        if (error.code !== 'ENOENT') {
          archive.meta.raw_fallback.push(`${side}.body`);
          cleanupFailed = true;
        }
      }
    }
    if (cleanupFailed) await writeMetadata(archive);
  });
  return archive.metadataWrite;
}
