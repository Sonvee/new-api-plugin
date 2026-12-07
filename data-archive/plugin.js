/** New API 根据这些元信息识别并加载插件。 */
export const meta = {
  apiVersion: 1,
  key: 'data-archive',
  name: { en: 'Data Archive', zh: '数据归档' },
  version: '0.9.2',
  author: { name: 'Sonvee' },
  description: {
    en: 'Configure file archiving for New API requests',
    zh: '配置 New API 请求的文件归档',
  },
  optional: true,
  configSchema: {
    type: 'object',
    properties: {
      archiveMode: {
        type: 'string',
        title: { en: 'Archive format', zh: '归档类型' },
        description: {
          en: 'Readable data only and Raw and readable data require the Archive callback secret. With the secret blank, the proxy saves raw data only',
          zh: '选择「仅处理后数据」或「原始和处理后数据」时，需要填写归档回调密钥。密钥留空时，归档代理仅保存原始数据',
        },
        enum: ['raw', 'processed', 'both'],
        enumTitles: [
          { en: 'Raw data only', zh: '仅原始数据' },
          { en: 'Readable data only', zh: '仅处理后数据' },
          { en: 'Raw and readable data', zh: '原始和处理后数据' },
        ],
        default: 'raw',
      },
      archiveFilter: {
        type: 'string',
        title: { en: 'Archive result filter', zh: '归档数据筛选' },
        description: {
          en: 'Requires a working archive callback. Only a complete HTTP 2xx exchange without a reported New API error counts as success',
          zh: '需要启用归档回调。仅当 HTTP 请求与响应完整、状态为 2xx 且 New API 未报告错误时算成功',
        },
        enum: ['all', 'success', 'failure'],
        enumTitles: [
          { en: 'All', zh: '全部' },
          { en: 'Successful only', zh: '仅成功' },
          { en: 'Failed only', zh: '仅失败' },
        ],
        default: 'all',
      },
      archiveReportUrl: {
        type: 'string',
        title: { en: 'Archive callback URL', zh: '归档回调地址' },
        description: {
          en: 'Receives archive settings from New API. Leave blank to use the default address on the shared Docker network',
          zh: '接收 New API 发来的归档设置。与归档代理共用 Docker 网络时可留空，使用默认地址',
        },
        format: 'url',
        default: 'http://archive-proxy:3100/_archive/report',
      },
      archiveReportMetadata: {
        type: 'boolean',
        title: { en: 'Save report metadata', zh: '归档报告元数据' },
        description: {
          en: 'Save New API report metadata as report_data, excluding HTTP bodies and stream events. Requires the Archive callback secret',
          zh: '将 New API 报告元数据保存到 report_data，正文和流式事件由归档代理单独采集。需配置归档回调密钥',
        },
        default: true,
      },
      archiveReportSecret: {
        type: 'string',
        title: { en: 'Archive callback secret', zh: '归档回调密钥' },
        description: {
          en: 'Required to include metadata, save readable data, or filter by result. Generate with openssl rand -hex 32 and enter the same value as ARCHIVE_REPORT_SECRET on the archive proxy',
          zh: '归档日志或报告元数据、保存处理后数据或按结果筛选归档时必填。运行 openssl rand -hex 32 生成密钥，填写与归档代理的 ARCHIVE_REPORT_SECRET 相同的值',
        },
        format: 'password',
      },
      archiveLogMetadata: {
        type: 'boolean',
        title: { en: 'Save usage log metadata', zh: '归档日志元数据' },
        description: {
          en: 'Save the matching log as log_data. Requires the Archive callback secret and Usage log access token',
          zh: '将匹配的使用日志保存到 log_data，需配置归档回调密钥和归档日志访问令牌',
        },
        default: true,
      },
      archiveLogAccessToken: {
        type: 'string',
        title: { en: 'Usage log access token', zh: '归档日志访问令牌' },
        description: {
          en: 'New API administrator personal access token with log:read permission. Requires a working archive callback. Leave blank to skip the usage log lookup',
          zh: '填写具有 log:read 权限的 New API 管理员个人访问令牌，需配置归档回调。留空则跳过使用日志查询',
        },
        format: 'password',
      },
    },
  },
};

const CALLBACK_BYTES = 1024 * 1024;

/** 计算序列化后的 JSON 的 UTF-8 字节数。 */
function utf8Bytes(body) {
  let bytes = body.length;
  for (const character of body) {
    const code = character.codePointAt(0);
    if (code >= 0x80) bytes += code < 0x800 ? 1 : 2;
  }
  return bytes;
}

function fitsCallback(body) {
  return body.length <= CALLBACK_BYTES / 3 ||
    (body.length <= CALLBACK_BYTES && utf8Bytes(body) <= CALLBACK_BYTES);
}

/**
 * HTTP 正文和流式事件由归档代理采集，回调只发送其他报告字段。
 * 超限时先省略任务结果，仍超限则只发送回调控制字段和省略标记。
 * @param {Record<string, unknown>} payload 回调控制字段。
 * @param {Record<string, unknown>} context 可归档的网关上下文。
 * @param {Record<string, unknown>} record 网关报告。此函数不会修改原对象。
 * @returns {string} 发送给归档代理的 JSON。
 */
function encodeReport(payload, context, record) {
  const metadata = { ...record };
  if (record.request) {
    metadata.request = { ...record.request };
    delete metadata.request.body;
  }
  if (record.response) {
    metadata.response = { ...record.response };
    delete metadata.response.body;
    delete metadata.response.events;
  }

  const reportData = { context, record: metadata };
  const body = JSON.stringify({ ...payload, report_data: reportData });
  if (fitsCallback(body)) return body;

  if (metadata.task?.result != null) {
    metadata.task = { ...metadata.task };
    delete metadata.task.result;
    const reduced = JSON.stringify({ ...payload, report_data: reportData, report_data_omitted: ['task.result'] });
    if (fitsCallback(reduced)) return reduced;
  }
  return JSON.stringify({ ...payload, report_data_omitted: ['*'] });
}

/**
 * 将归档策略、请求结果和已启用的元数据来源上报给代理。
 * @param {{ config?: { archiveMode?: string, archiveFilter?: 'all' | 'success' | 'failure', archiveReportMetadata?: boolean, archiveLogMetadata?: boolean, archiveReportUrl?: string, archiveReportSecret?: string, archiveLogAccessToken?: string } } & Record<string, unknown>} ctx 插件实例配置及网关上下文。
 * @param {{ requestId: string, error?: object } & Record<string, unknown>} record New API 的请求结束报告。
 */
export function report(ctx, record) {
  const {
    archiveMode = 'raw', archiveFilter = 'all', archiveLogMetadata = true, archiveReportMetadata = true,
    archiveReportUrl, archiveReportSecret, archiveLogAccessToken,
  } = ctx.config ?? {};
  if (!archiveReportSecret || !record.requestId) return;

  const payload = {
    request_id: record.requestId,
    archive_mode: archiveMode,
    archive_filter: archiveFilter,
    request_failed: Boolean(record.error),
    log_access_token: archiveLogMetadata ? archiveLogAccessToken?.trim() || undefined : undefined,
  };
  let body;
  if (archiveReportMetadata) {
    // 仅归档网关上下文。插件配置包含回调密钥和使用日志访问令牌。
    const { stage, format, path, model, upstreamModel, group, channel, attempt, user, token, instance } = ctx;
    const context = { stage, format, path, model, upstreamModel, group, channel, attempt, user, token, instance };
    body = encodeReport(payload, context, record);
  } else {
    body = JSON.stringify(payload);
  }
  const response = utils.fetch({
    url: archiveReportUrl?.trim() || meta.configSchema.properties.archiveReportUrl.default,
    method: 'POST',
    headers: { Authorization: `Bearer ${archiveReportSecret}`, 'Content-Type': 'application/json' },
    body,
  });
  if (response.status !== 204) throw new Error(`Archive callback returned HTTP ${response.status}`);
}
