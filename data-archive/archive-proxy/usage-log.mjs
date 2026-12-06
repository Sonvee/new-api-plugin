import { setTimeout as delay } from 'node:timers/promises';

const LOG_FIELDS = [
  'id', 'user_id', 'created_at', 'type', 'content', 'username', 'token_name', 'model_name',
  'quota', 'prompt_tokens', 'completion_tokens', 'use_time', 'is_stream', 'channel',
  'channel_name', 'token_id', 'group', 'ip', 'request_id',
];
const CONSUME_LOG = 2;
const ERROR_LOG = 5;

async function queryUsageLog(url, token, requestId) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(new Error('New API rejected the log query'), { code: `HTTP_${response.status}` });
  }

  const result = JSON.parse(await response.text(), (_key, value, context) => {
    // New API 的日志 ID 可以是 64 位整数，归档时保留原数值。
    if (typeof value === 'number' && !Number.isSafeInteger(value) && /^-?\d+$/.test(context.source)) {
      return JSON.rawJSON(context.source);
    }
    return value;
  });
  const items = result?.data?.items;
  if (result?.success !== true || (items !== null && !Array.isArray(items))) {
    throw new Error('Invalid log API response');
  }
  const logs = items ?? [];
  const match = logs.find(log => log?.request_id === requestId && log.type === CONSUME_LOG) ??
    logs.find(log => log?.request_id === requestId && log.type === ERROR_LOG);
  if (!match) return null;

  return Object.fromEntries(LOG_FIELDS.map(field => {
    const value = match[field];
    const scalar = ['string', 'boolean', 'number'].includes(typeof value) || JSON.isRawJSON(value);
    return [field, scalar ? value : null];
  }));
}

/**
 * 查询与网关请求 ID 精确匹配的一条使用日志。消费记录优先，失败请求可匹配错误记录。
 * @param {URL} upstream 已校验的 New API 地址。令牌只发送到这个地址，不跟随重定向。
 * @param {string} token 具有日志读取权限的管理员访问令牌。
 * @param {string} requestId 取自 New API 响应头的请求 ID。
 * @returns {Promise<Record<string, unknown> | null>} New API 返回的日志字段，或暂未找到日志。
 */
export async function findUsageLog(upstream, token, requestId) {
  const url = new URL('/api/log/', upstream);
  url.search = new URLSearchParams({ request_id: requestId, page_size: '10' });
  const log = await queryUsageLog(url, token, requestId);
  if (log) return log;

  // 客户端收到完整正文时，网关可能还在写日志。
  await delay(500);
  return queryUsageLog(url, token, requestId);
}
