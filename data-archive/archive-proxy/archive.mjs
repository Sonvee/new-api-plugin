import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { writeReadableBodies } from './readable.mjs';

const PRIVATE_FILE = { flag: 'wx', mode: 0o600 };

function hasMetadataValue(value) {
  return value != null && (typeof value !== 'string' || value.trim() !== '');
}

/**
 * 用 UTC 日期和服务端生成的 ID 建立归档目录。元数据只读取正文相关的请求头。
 * @param {string} root 归档根目录。
 * @param {import('node:http').IncomingMessage} request 客户端请求。
 * @param {string} path 不含查询参数的请求路径。
 */
export async function createArchive(root, request, path) {
  const id = randomUUID();
  const startedAt = new Date().toISOString();
  const day = join(root, startedAt.slice(0, 10));
  const directory = join(day, id);
  await mkdir(day, { recursive: true, mode: 0o700 });
  await mkdir(directory, { mode: 0o700 });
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
 * 逐块归档正文。写盘失败时标记损坏的归档，继续把原始块交给转发流。
 * @param {Awaited<ReturnType<typeof createArchive>>} archive 当前归档。
 * @param {'request' | 'response'} side 归档的正文方向。
 * @param {AsyncIterable<Buffer>} source 待转发的正文。
 * @returns {AsyncGenerator<Buffer>} 原始正文块。
 */
export async function* copyBody(archive, side, source) {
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
 * @param {Awaited<ReturnType<typeof createArchive>>} archive 当前归档。
 * @returns {Promise<void>}
 */
export async function finishArchive(archive) {
  archive.meta.finished_at = new Date().toISOString();
  await updateArchive(archive);
}

async function writeMetadata(archive) {
  // 筛选只作用于落盘副本。晚到的报告和日志仍可使用完整的采集状态。
  const selected = archive.report?.metadataFields;
  const metadata = Object.fromEntries(Object.entries(archive.meta).filter(([name, value]) =>
    hasMetadataValue(value) && (selected == null || selected.has(name))));

  if (archive.usageLog) {
    if (selected == null || selected.has('usage_log')) {
      metadata.usage_log = archive.usageLog;
    } else {
      const logFields = Object.entries(archive.usageLog).filter(([name]) => selected.has(name));
      if (logFields.length > 0) metadata.usage_log = Object.fromEntries(logFields);
    }
  }

  const temporaryPath = join(archive.directory, `meta.${randomUUID()}.tmp`);
  try {
    await writeFile(temporaryPath, `${JSON.stringify(metadata, null, 2)}\n`, PRIVATE_FILE);
    await rename(temporaryPath, join(archive.directory, 'meta.json'));
  } finally {
    await unlink(temporaryPath).catch(() => {});
  }
}

/**
 * 串行应用归档筛选、报告和用量日志，避免晚到的更新覆盖筛选结果。
 * @param {Awaited<ReturnType<typeof createArchive>>} archive 已完成正文采集的归档。
 * @returns {Promise<void>} 元数据已原子发布，或本次归档已被筛除。
 */
export function updateArchive(archive) {
  archive.metadataWrite = (archive.metadataWrite ?? Promise.resolve()).catch(() => {}).then(async () => {
    if (archive.discarded) return;
    if (archive.report) Object.assign(archive.meta, archive.report.settings);

    const { archive_filter: filter, response_status: status } = archive.meta;
    const successful = archive.requestForwarded && archive.responseForwarded &&
      status >= 200 && status < 300 && !archive.report?.requestFailed;
    const outcome = successful ? 'success' : 'failure';
    if (filter !== 'all' && filter !== outcome) {
      // 目录来自 createArchive 生成的本次请求 UUID，不使用回调中的路径或 ID。
      await rm(archive.directory, { recursive: true, force: true });
      archive.discarded = true;
      return;
    }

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
