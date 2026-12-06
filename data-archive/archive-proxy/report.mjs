import { createHash, timingSafeEqual } from 'node:crypto';

/** 接收 New API 请求结束报告的固定路径。 */
export const REPORT_PATH = '/_archive/report';
const REPORT_BYTES = 8 * 1024;
const MATCH_WINDOW_MS = 5 * 60 * 1000;
const MAX_PENDING = 4096;
const MODES = ['raw', 'processed', 'both'];
const FILTERS = ['all', 'success', 'failure'];

function digest(value) {
  return createHash('sha256').update(value).digest();
}

function parseReport(payload) {
  const report = JSON.parse(payload) ?? {};
  const { request_id, archive_mode, archive_filter = 'all', metadata_fields, log_access_token } = report;
  if (typeof request_id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(request_id) ||
      !MODES.includes(archive_mode) || !FILTERS.includes(archive_filter)) return null;
  if (metadata_fields != null && (!Array.isArray(metadata_fields) ||
      !metadata_fields.every(field => typeof field === 'string'))) return null;
  if (log_access_token != null && typeof log_access_token !== 'string') return null;

  return {
    request_id,
    metadataFields: metadata_fields == null ? null : new Set(metadata_fields),
    requestFailed: report.request_failed === true,
    logAccessToken: log_access_token?.trim(),
    settings: { archive_mode, archive_filter },
  };
}

/**
 * 关联请求归档和异步报告。两者可能以任意顺序到达，不阻塞客户端响应。
 * @param {string} secret 接收报告的共享密钥。空值会关闭接收。
 * @param {(archive: Awaited<ReturnType<typeof import('./archive.mjs').createArchive>>) => Promise<void>} applyReport 归档已完成时应用匹配的报告。
 */
export function createReportReceiver(secret, applyReport) {
  const authorization = secret ? digest(`Bearer ${secret}`) : null;
  const pending = new Map();

  function remember(id, value) {
    pending.set(id, { ...value, expires: Date.now() + MATCH_WINDOW_MS });
    if (pending.size > MAX_PENDING) pending.delete(pending.keys().next().value);
  }

  function take(id) {
    const entry = pending.get(id);
    pending.delete(id);
    if (entry?.expires > Date.now()) return entry;
  }

  return {
    track(archive) {
      const id = archive.meta.new_api_request_id;
      if (!authorization || !id) return;
      archive.report = take(id)?.report;
      remember(id, { archive });
    },
    async receive(request, response) {
      if (!authorization) return response.writeHead(404).end();
      if (request.method !== 'POST') return response.writeHead(405, { allow: 'POST' }).end();
      if (!timingSafeEqual(digest(request.headers.authorization ?? ''), authorization)) {
        return response.writeHead(401, { connection: 'close' }).end();
      }

      const chunks = [];
      let bytes = 0;
      let report;
      try {
        for await (const chunk of request.iterator({ destroyOnReturn: false })) {
          bytes += chunk.length;
          if (bytes > REPORT_BYTES) return response.writeHead(413, { connection: 'close' }).end();
          chunks.push(chunk);
        }
        report = parseReport(Buffer.concat(chunks).toString('utf8'));
      } catch {
        if (response.destroyed) return;
      }
      if (!report) return response.writeHead(400).end();

      const id = report.request_id;
      const entry = take(id);
      const archive = entry?.archive;
      if (archive) {
        archive.report ??= report;
        remember(id, { archive });
        try {
          await applyReport(archive);
        } catch (error) {
          console.error('Archive report failed', archive.meta.request_id, error.code ?? error.name);
          return response.writeHead(500).end();
        }
      } else {
        remember(id, { report: entry?.report ?? report });
      }
      return response.writeHead(204).end();
    },
  };
}
