import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { createServer, request as requestHttp } from 'node:http';
import { request as requestHttps } from 'node:https';
import { PassThrough } from 'node:stream';
import { finished, pipeline } from 'node:stream/promises';

import { copyBody, createArchive, finishArchive, updateArchive } from './archive.mjs';
import { createReportReceiver, REPORT_PATH } from './report.mjs';
import { findUsageLog } from './usage-log.mjs';

const ARCHIVE_ID_HEADER = 'x-archive-request-id';
const DEFAULT_PREFIXES = ['/v1/', '/v1beta/', '/v1alpha/', '/gemini/v1/', '/gemini/v1beta/', '/pg/'];
const HOP_HEADERS = [
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade',
];

function forwardedHeaders(headers) {
  const result = { ...headers };
  const connectionHeaders = headers.connection?.toLowerCase().split(',') ?? [];
  for (const name of [...HOP_HEADERS, ...connectionHeaders]) {
    delete result[name.trim()];
  }
  return result;
}

async function forward(request, response, upstream, archive, signal) {
  const headers = forwardedHeaders(request.headers);
  delete headers.expect;
  delete headers[ARCHIVE_ID_HEADER];
  headers.host = upstream.host;
  if (archive) headers[ARCHIVE_ID_HEADER] = archive.meta.request_id;
  if (request.headers['transfer-encoding']) headers['transfer-encoding'] = 'chunked';

  const send = upstream.protocol === 'https:' ? requestHttps : requestHttp;
  const outgoing = send(upstream, { method: request.method, path: request.url, headers, signal });
  const incoming = once(outgoing, 'response', { signal });
  // 上游提前结束上传时，只关闭上传流，保留客户端连接以返回上游的响应。
  const source = new PassThrough();
  const onRequestError = (error) => source.destroy(error);
  request.on('error', onRequestError);
  const upload = archive
    ? pipeline(source, (chunks) => copyBody(archive, 'request', chunks), outgoing, { signal })
    : pipeline(source, outgoing, { signal });
  const uploadDone = upload.then(() => {
    if (archive) {
      archive.requestForwarded = request.complete;
      archive.meta.request_complete = request.complete && !archive.meta.request_archive_error;
    }
  }, () => {});
  request.pipe(source);

  let reply;
  try {
    [reply] = await incoming;
    const headers = forwardedHeaders(reply.headers);
    delete headers[ARCHIVE_ID_HEADER];
    if (archive) {
      headers[ARCHIVE_ID_HEADER] = archive.meta.request_id;
      archive.meta.response_status = reply.statusCode;
      archive.meta.new_api_request_id = reply.headers['x-oneapi-request-id'] ?? null;
      archive.meta.response_content_type = headers['content-type'] ?? null;
      archive.meta.response_content_encoding = headers['content-encoding'] ?? null;
    }

    response.writeHead(reply.statusCode, headers);
    if (headers['content-type']?.toLowerCase().startsWith('text/event-stream')) {
      response.flushHeaders();
    }
    if (archive) {
      await pipeline(reply, (chunks) => copyBody(archive, 'response', chunks), response, { signal });
      archive.responseForwarded = reply.complete;
      archive.meta.response_complete = reply.complete && !archive.meta.response_archive_error;
    } else {
      await pipeline(reply, response, { signal });
    }
  } finally {
    if (reply && !reply.complete) reply.destroy();
    if (!outgoing.writableFinished) outgoing.destroy();
    await uploadDone;
    request.unpipe(source);
    request.off('error', onRequestError);
  }
}

async function sendError(response, archive, status, message) {
  const type = 'application/json; charset=utf-8';
  const body = Buffer.from(JSON.stringify({ error: { message } }));
  let saved = false;
  if (archive) {
    archive.meta.response_status = status;
    archive.meta.response_content_type = type;
    archive.meta.response_content_encoding = null;
    try {
      await writeFile(archive.responsePath, body, { flag: 'wx', mode: 0o600 });
      saved = true;
    } catch (error) {
      archive.meta.response_archive_error = error.code ?? error.name;
      console.error('Archive error response failed', archive.meta.request_id, archive.meta.response_archive_error);
    }
  }
  const done = finished(response, { cleanup: true });
  response.writeHead(status, {
    'content-type': type,
    'content-length': body.length,
    ...(archive && { [ARCHIVE_ID_HEADER]: archive.meta.request_id }),
  });
  response.end(body);
  await done;
  if (archive) archive.meta.response_complete = saved;
}

/**
 * 创建固定上游的 HTTP 反向代理。匹配路径前缀的 POST 请求会归档，其他 HTTP 请求直接转发。
 * @param {{upstreamUrl: string, archiveDir: string, pathPrefixes?: string[], reportSecret?: string}} options 代理配置。
 * @returns {import('node:http').Server} 待监听的 HTTP 服务。
 */
export function createArchiveProxy({ upstreamUrl, archiveDir, pathPrefixes = DEFAULT_PREFIXES, reportSecret = '' }) {
  const upstream = new URL(upstreamUrl);
  if (!/^https?:$/.test(upstream.protocol) || upstream.pathname !== '/' ||
      upstream.username || upstream.password || upstream.search || upstream.hash) {
    throw new Error('NEW_API_URL must be an HTTP(S) origin without a path, query or credentials');
  }
  if (!archiveDir || !pathPrefixes.length || pathPrefixes.some((prefix) => !prefix.startsWith('/'))) {
    throw new Error('Configure ARCHIVE_DIR and HTTP path prefixes starting with /');
  }

  async function loadUsageLog(archive) {
    const requestId = archive.meta.new_api_request_id;
    const token = archive.report?.logAccessToken;
    if (!token) return;
    // 取出后立即移除凭证，避免归档完成和回调到达时重复触发查询。
    delete archive.report.logAccessToken;
    if (!requestId || archive.discarded) return;

    try {
      const log = await findUsageLog(upstream, token, requestId);
      if (log && !archive.discarded) {
        archive.usageLog = log;
        await updateArchive(archive);
      }
    } catch (error) {
      console.error('Archive usage log lookup failed', archive.meta.request_id, error.code ?? error.name);
    }
  }

  const reports = createReportReceiver(reportSecret, async (archive) => {
    await updateArchive(archive);
    void loadUsageLog(archive);
  });
  return createServer(async (request, response) => {
    const path = request.url?.split('?', 1)[0];
    if (!path?.startsWith('/') || path.startsWith('//')) {
      response.writeHead(400).end();
      return;
    }
    if (path === REPORT_PATH) {
      await reports.receive(request, response);
      return;
    }

    const controller = new AbortController();
    response.once('close', () => {
      if (!response.writableFinished) controller.abort();
    });

    const capture = request.method === 'POST' && pathPrefixes.some((prefix) => path.startsWith(prefix));
    let archive;
    if (capture) {
      try {
        archive = await createArchive(archiveDir, request, path);
      } catch (error) {
        console.error('Archive directory creation failed', error.code ?? error.name);
      }
    }
    try {
      await forward(request, response, upstream, archive, controller.signal);
    } catch (error) {
      if (archive) archive.meta.error = error.code ?? error.name;
      if (!controller.signal.aborted && !response.headersSent && !response.destroyed) {
        try {
          await sendError(response, archive, 502, 'New API upstream unavailable');
        } catch (writeError) {
          console.error('Archive response failed', archive?.meta.request_id, writeError.code ?? writeError.name);
          response.destroy();
        }
      } else if (!response.destroyed && !response.writableEnded) {
        response.destroy();
      }
    } finally {
      if (archive) {
        try {
          reports.track(archive);
          await finishArchive(archive);
        } catch (error) {
          console.error('Archive metadata failed', archive.meta.request_id, error.code ?? error.name);
        }
        await loadUsageLog(archive);
      }
    }
  });
}

if (import.meta.main) {
  const {
    NEW_API_URL: upstreamUrl,
    ARCHIVE_DIR: archiveDir,
    ARCHIVE_PATH_PREFIXES: prefixes,
    ARCHIVE_REPORT_SECRET: reportSecret,
    LISTEN_HOST: host = '127.0.0.1',
    LISTEN_PORT: portValue = '3100',
  } = process.env;
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('LISTEN_PORT must be an integer from 1 to 65535');
  }
  const pathPrefixes = prefixes?.split(',').map((prefix) => prefix.trim()).filter(Boolean);
  const server = createArchiveProxy({ upstreamUrl, archiveDir, pathPrefixes, reportSecret });
  server.listen(port, host);
  await once(server, 'listening');
  console.log('New API archive proxy listening on', server.address());
}
