import { createHash, timingSafeEqual } from 'node:crypto';

/** 接收 New API 请求结束报告的固定路径。 */
export const REPORT_PATH = '/_archive/report';
const REPORT_BYTES = 1024 * 1024;
const PENDING_REPORT_BYTES = 64 * 1024 * 1024;
const MATCH_WINDOW_MS = 5 * 60 * 1000;
const FILTER_WAIT_MS = 2000;
const MAX_PENDING = 4096;
const MODES = ['raw', 'processed', 'both'];
const FILTERS = ['all', 'success', 'failure'];

function digest(value) {
  return createHash('sha256').update(value).digest();
}

function parseReport(payload) {
  const report = JSON.parse(payload) ?? {};
  const { request_id, archive_mode, archive_filter = 'all', log_access_token, report_data, report_data_omitted } = report;
  if (typeof request_id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(request_id) ||
      !MODES.includes(archive_mode) || !FILTERS.includes(archive_filter)) return null;
  if (log_access_token != null && typeof log_access_token !== 'string') return null;
  if (report_data != null && (typeof report_data !== 'object' || Array.isArray(report_data))) return null;
  if (report_data_omitted != null && (!Array.isArray(report_data_omitted) ||
      !report_data_omitted.every(field => typeof field === 'string'))) return null;

  return {
    request_id,
    requestFailed: report.request_failed === true,
    logAccessToken: log_access_token?.trim(),
    settings: { archive_mode, archive_filter },
    reportData: report_data ?? undefined,
    reportDataOmitted: report_data_omitted ?? undefined,
  };
}

/**
 * 关联请求归档和异步报告。两者可能以任意顺序到达，不阻塞客户端响应。
 * @param {string} secret 接收报告的共享密钥。空值会关闭接收。
 */
export function createReportReceiver(secret) {
  const authorization = secret ? digest(`Bearer ${secret}`) : null;
  const pending = new Map();
  let pendingReportBytes = 0;

  function remember(id, value) {
    const now = Date.now();
    for (const [oldest, entry] of pending) {
      if (entry.expires > now) break;
      take(oldest);
      entry.settle?.();
    }
    if (pending.size >= MAX_PENDING) {
      take(pending.keys().next().value)?.settle?.();
    }
    if (pendingReportBytes + (value.reportBytes ?? 0) > PENDING_REPORT_BYTES) {
      // 缓存不足时仍保留结果筛选、归档设置和日志查询信息。
      value = {
        report: { ...value.report, reportData: undefined, reportDataOmitted: ['*'] },
        reportBytes: 0,
      };
    }
    pendingReportBytes += value.reportBytes ?? 0;
    pending.set(id, { ...value, expires: now + MATCH_WINDOW_MS });
  }

  function take(id) {
    const entry = pending.get(id);
    pending.delete(id);
    pendingReportBytes -= entry?.reportBytes ?? 0;
    if (entry?.expires > Date.now()) return entry;
  }

  return {
    async waitFor(id) {
      if (!authorization || !id) return;
      const early = take(id)?.report;
      if (early) return early;

      return new Promise(resolve => {
        const settle = (report) => {
          clearTimeout(timer);
          resolve(report);
        };
        const timer = setTimeout(() => {
          // 请求 ID 重复时，只移除本次等待。
          if (pending.get(id)?.settle === settle) pending.delete(id);
          settle();
        }, FILTER_WAIT_MS);
        timer.unref();
        remember(id, { settle });
      });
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
      if (entry?.settle) {
        entry.settle(report);
      } else {
        remember(id, entry ?? { report, reportBytes: report.reportData ? bytes : 0 });
      }
      return response.writeHead(204).end();
    },
  };
}
