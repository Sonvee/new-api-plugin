import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const PRIVATE_FILE = { flag: 'wx', mode: 0o600 };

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
 * 先落盘再转发以保留客户端提交的正文，包括网关提前返回错误的情形。
 * @param {Awaited<ReturnType<typeof createArchive>>} archive 当前归档。
 * @param {import('node:http').IncomingMessage} request 客户端请求。
 * @returns {Promise<number>} 已保存正文的字节数。
 */
export async function saveRequest(archive, request) {
  const file = await open(archive.requestPath, PRIVATE_FILE.flag, PRIVATE_FILE.mode);
  let bytes = 0;
  try {
    // 写入失败时保留连接，让调用方有机会收到 507。
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      await file.writeFile(chunk);
      bytes += chunk.length;
    }
  } finally {
    await file.close();
  }
  archive.meta.request_complete = request.complete;
  return bytes;
}

/**
 * 每次写入一个原始响应块，再交给转发流。磁盘与客户端共用回压。
 * @param {Awaited<ReturnType<typeof createArchive>>} archive 当前归档。
 * @param {AsyncIterable<Buffer>} source 网关响应正文。
 * @returns {AsyncGenerator<Buffer>}
 */
export async function* copyResponse(archive, source) {
  const file = await open(archive.responsePath, PRIVATE_FILE.flag, PRIVATE_FILE.mode);
  try {
    for await (const chunk of source) {
      await file.writeFile(chunk);
      yield chunk;
    }
  } finally {
    await file.close();
  }
}

/**
 * 通过原子重命名公布最终状态。没有 meta.json 的目录表示写入仍在进行或进程提前退出。
 * @param {Awaited<ReturnType<typeof createArchive>>} archive 当前归档。
 * @returns {Promise<void>}
 */
export async function finishArchive(archive) {
  const temporaryPath = join(archive.directory, 'meta.json.tmp');
  const meta = { ...archive.meta, finished_at: new Date().toISOString() };
  await writeFile(temporaryPath, `${JSON.stringify(meta, null, 2)}\n`, PRIVATE_FILE);
  await rename(temporaryPath, join(archive.directory, 'meta.json'));
}
