/** New API 根据这些元信息识别并加载插件。 */
export const meta = {
  apiVersion: 1,
  key: 'data-archive',
  name: { en: 'Data Archive', zh: '数据归档' },
  version: '0.7.6',
  author: { name: 'Sonvee' },
  description: {
    en: 'Configure file archiving for New API requests',
    zh: '配置 New API 请求的文件归档',
  },
  optional: true,
  configSchema: {
    type: 'object',
    properties: {
      summaryFields: {
        type: 'string',
        title: { en: 'Archive fields', zh: '归档字段' },
        description: {
          en: 'To archive usage log fields, create a New API administrator personal access token with log:read permission and enter it under Usage log access token. Enter one exact field name per line, or leave this list blank to include all fields from the matching log. The proxy always keeps its capture metadata',
          zh: '归档使用日志字段前，必须先创建具有 log:read 权限的 New API 管理员个人访问令牌，并填入「使用日志访问令牌」。每行填写一个原字段名，留空则合并匹配日志的全部字段。代理始终保留采集元数据',
        },
        format: 'textarea',
        default: '',
        examples: ['model_name\nis_stream\nuser_id\nother'],
      },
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
          en: 'A complete HTTP 2xx exchange without a reported New API error counts as success. Requests without a matching callback keep their raw archives',
          zh: 'HTTP 请求与响应完整、状态为 2xx 且 New API 未报告错误时算成功。没有匹配回调的请求保留原始归档',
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
      archiveReportSecret: {
        type: 'string',
        title: { en: 'Archive callback secret', zh: '归档回调密钥' },
        description: {
          en: 'Required to include usage logs, save readable data, or filter by result. Generate with openssl rand -hex 32 and enter the same value as ARCHIVE_REPORT_SECRET on the archive proxy',
          zh: '归档使用日志、保存处理后数据或按结果筛选归档时必填。运行 openssl rand -hex 32 生成密钥，填写与归档代理的 ARCHIVE_REPORT_SECRET 相同的值',
        },
        format: 'password',
      },
      archiveLogAccessToken: {
        type: 'string',
        title: { en: 'Usage log access token', zh: '使用日志访问令牌' },
        description: {
          en: 'New API administrator personal access token with log:read permission. Requires a working archive callback. Leave blank to skip the usage log lookup',
          zh: '填写具有 log:read 权限的 New API 管理员个人访问令牌，需配置归档回调。留空则跳过使用日志查询',
        },
        format: 'password',
      },
    },
  },
};

function readSelectedFields(value) {
  return new Set((value ?? '').split('\n').map(name => name.trim()).filter(Boolean));
}

/**
 * 将字段名单、归档策略和可选的日志查询凭证上报给代理。
 * @param {{ config?: { summaryFields?: string, archiveMode?: string, archiveFilter?: 'all' | 'success' | 'failure', archiveReportUrl?: string, archiveReportSecret?: string, archiveLogAccessToken?: string } }} ctx 实例配置。
 * @param {{ requestId: string, error?: { status: number } }} record 用于关联归档和判断请求是否失败的 New API 报告。
 */
export function report(ctx, record) {
  const {
    summaryFields, archiveMode = 'raw', archiveFilter = 'all', archiveReportUrl, archiveReportSecret, archiveLogAccessToken,
  } = ctx.config ?? {};
  if (!archiveReportSecret || !record.requestId) return;

  const selected = readSelectedFields(summaryFields);
  const response = utils.fetch({
    url: archiveReportUrl?.trim() || meta.configSchema.properties.archiveReportUrl.default,
    method: 'POST',
    headers: { Authorization: `Bearer ${archiveReportSecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      request_id: record.requestId,
      archive_mode: archiveMode,
      archive_filter: archiveFilter,
      metadata_fields: selected.size === 0 ? null : [...selected],
      request_failed: Boolean(record.error),
      log_access_token: archiveLogAccessToken?.trim() || undefined,
    }),
  });
  if (response.status !== 204) throw new Error(`Archive callback returned HTTP ${response.status}`);
}
