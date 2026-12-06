/** New API 根据这些元信息识别并加载插件。 */
export const meta = {
  apiVersion: 1,
  key: 'data-archive',
  name: { en: 'Data Archive', zh: '数据归档' },
  version: '0.7.1',
  author: { name: 'Sonvee' },
  description: {
    en: 'Show request parameters in usage logs and send usage details to the archive proxy',
    zh: '在使用日志中显示请求参数，并为文件归档补充调用信息',
  },
  optional: true,
  configSchema: {
    type: 'object',
    properties: {
      summaryFields: {
        type: 'string',
        title: { en: 'Summary and archive fields', zh: '摘要与归档字段' },
        description: {
          en: 'Enter one exact field name per line to filter the request summary and meta.json. Archive filtering requires a callback. Leave blank to keep all available fields',
          zh: '每行填写一个原字段名，精确筛选请求摘要和 meta.json。归档字段筛选需配置回调。留空时保留所有有效字段',
        },
        format: 'textarea',
        default: '',
        examples: ['model\nmodel_name\nis_stream\nuser_id'],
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
          en: 'Receives archive settings and usage details from New API. Leave blank to use the default address on the shared Docker network',
          zh: '接收 New API 发来的归档设置和调用信息。与归档代理共用 Docker 网络时可留空，使用默认地址',
        },
        format: 'url',
        default: 'http://archive-proxy:3100/_archive/report',
      },
      archiveReportSecret: {
        type: 'string',
        title: { en: 'Archive callback secret', zh: '归档回调密钥' },
        description: {
          en: 'Required for readable data and archive field or result filtering. Generate with openssl rand -hex 32 and enter the same value as ARCHIVE_REPORT_SECRET on the archive proxy',
          zh: '保存处理后数据、按字段或按结果筛选归档时必填。运行 openssl rand -hex 32 生成密钥，填写与归档代理的 ARCHIVE_REPORT_SECRET 相同的值',
        },
        format: 'password',
      },
    },
  },
};

const NOTICE_LIMIT = 200;
const SIMPLE_MODEL_NAME = /^[a-zA-Z0-9_.:/@+-]+$/;
const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const THINKING_TYPES = ['enabled', 'disabled', 'adaptive'];
const OUTPUT_FORMATS = ['text', 'json_object', 'json_schema'];
// 代理采集和使用日志提供的字段用于限定回调名单的大小。
const OTHER_ARCHIVE_FIELDS = [
  'request_id', 'new_api_request_id', 'archive_mode', 'archive_filter', 'started_at', 'finished_at',
  'method', 'path', 'request_content_type', 'request_content_encoding', 'request_complete',
  'response_status', 'response_content_type', 'response_content_encoding', 'response_complete',
  'error', 'readable_error', 'raw_fallback', 'channel_name', 'usage_log', 'id', 'created_at', 'type',
  'content', 'use_time', 'ip',
];

function readSelectedFields(value) {
  return new Set((value ?? '').split('\n').map(name => name.trim()).filter(Boolean));
}

/**
 * 在长度限制内保留完整的参数键值对，并注明省略项数。
 * @param {string[]} parts 常用参数的键值对。
 * @returns {string} 符合日志长度上限的摘要。
 */
function formatNotice(parts) {
  let notice = parts.join(', ');
  for (let visible = parts.length - 1; notice.length > NOTICE_LIMIT; visible -= 1) {
    notice = [...parts.slice(0, visible), `… (+${parts.length - visible})`].join(', ');
  }
  return notice;
}

/**
 * 记录客户端请求中的常用参数。说明会出现在调用者的使用日志中。
 * @param {{ model?: string, config?: { summaryFields?: string } }} ctx 请求上下文。字段列表按行填写，留空时使用默认字段顺序。
 * @param {{ body?: Record<string, unknown> | null }} req 当前阶段的请求视图。
 * @returns {{ action: 'continue', notice?: string, findings?: { rule: string, category: string, count: number }[] }} 放行请求。指定的字段都没有有效值时省略摘要。
 */
export function ingress(ctx, req) {
  const selected = readSelectedFields(ctx.config?.summaryFields);
  const body = req.body ?? {};
  const fields = new Map();
  for (const model of [body.model, ctx.model]) {
    if (typeof model !== 'string' || model.length > 128 || model.trim() === '') continue;
    const label = SIMPLE_MODEL_NAME.test(model) ? model : JSON.stringify(model);
    if (label.length > NOTICE_LIMIT - 'model='.length) continue;
    fields.set('model', label);
    break;
  }
  if (typeof body.stream === 'boolean') fields.set('stream', body.stream);

  const generation = body.generationConfig ?? body.generation_config;
  const tuning = {
    temperature: body.temperature ?? generation?.temperature,
    top_p: body.top_p ?? generation?.topP ?? generation?.top_p,
    top_k: body.top_k ?? generation?.topK ?? generation?.top_k,
    max_tokens: body.max_tokens,
    max_completion_tokens: body.max_completion_tokens,
    max_output_tokens: body.max_output_tokens ?? generation?.maxOutputTokens ?? generation?.max_output_tokens,
    thinking_budget: body.thinking?.budget_tokens,
  };
  for (const [name, value] of Object.entries(tuning)) {
    if (Number.isFinite(value)) fields.set(name, value);
  }

  const effort = body.reasoning_effort ?? body.reasoning?.effort;
  const thinkingType = body.thinking?.type;
  const outputFormat = body.response_format?.type ?? body.text?.format?.type;
  if (EFFORTS.includes(effort)) fields.set('reasoning_effort', effort);
  if (THINKING_TYPES.includes(thinkingType)) fields.set('thinking', thinkingType);
  if (OUTPUT_FORMATS.includes(outputFormat)) fields.set('response_format', outputFormat);
  if (typeof body.parallel_tool_calls === 'boolean') fields.set('parallel_tool_calls', body.parallel_tool_calls);

  const counts = {
    messages: body.messages,
    input_items: body.input,
    contents: body.contents,
    tools: body.tools,
  };
  for (const [name, value] of Object.entries(counts)) {
    if (Array.isArray(value)) fields.set(name, value.length);
  }

  const sampling = {
    frequency_penalty: body.frequency_penalty,
    presence_penalty: body.presence_penalty,
    seed: body.seed,
    n: body.n,
  };
  for (const [name, value] of Object.entries(sampling)) {
    if (Number.isFinite(value)) fields.set(name, value);
  }

  const names = selected.size > 0 ? selected : fields.keys();
  const parts = [];
  for (const name of names) {
    if (fields.has(name)) parts.push(`${name}=${fields.get(name)}`);
  }
  if (selected.size > 0 && parts.length === 0) return { action: 'continue' };

  return {
    action: 'continue',
    notice: formatNotice(parts) || '未找到可记录的请求参数',
    // New API rc.52 只会保存包含发现项等内容的记录，单独的 notice 会被过滤。
    findings: [{ rule: 'parameter-summary', category: 'request_parameters', count: parts.length }],
  };
}

/**
 * 将字段名单、归档策略及本次调用信息上报给代理。留空时上报所有可用的调用字段。
 * @param {{ config?: { summaryFields?: string, archiveMode?: string, archiveFilter?: 'all' | 'success' | 'failure', archiveReportUrl?: string, archiveReportSecret?: string }, model?: string, upstreamModel?: string, group?: string, channel?: { id: number, type: number }, attempt?: number }} ctx 实例配置及最后一次渠道尝试的上下文。
 * @param {{ requestId: string, user?: { id: number, username: string }, token?: { id: number, name: string }, startedAt: number, durationMs: number, firstResponseMs?: number, response?: { stream: boolean }, error?: { status: number }, usage?: { promptTokens: number, completionTokens: number }, cost: { quota: number, usd: number } }} record New API 的请求结束报告。
 */
export function report(ctx, record) {
  const {
    summaryFields, archiveMode = 'raw', archiveFilter = 'all', archiveReportUrl, archiveReportSecret,
  } = ctx.config ?? {};
  if (!archiveReportSecret || !record.requestId) return;

  const selected = readSelectedFields(summaryFields);
  const metadata = {
    user_id: record.user?.id,
    username: record.user?.username,
    token_id: record.token?.id,
    token_name: record.token?.name,
    model_name: ctx.model ?? null,
    upstream_model: ctx.upstreamModel ?? null,
    group: ctx.group ?? null,
    channel: ctx.channel?.id ?? null,
    channel_type: ctx.channel?.type ?? null,
    channel_attempt: ctx.attempt ?? null,
    is_stream: record.response?.stream ?? null,
    prompt_tokens: record.usage?.promptTokens ?? null,
    completion_tokens: record.usage?.completionTokens ?? null,
    quota: record.cost?.quota ?? null,
    cost_usd: record.cost?.usd ?? null,
    new_api_started_at_ms: record.startedAt ?? null,
    duration_ms: record.durationMs ?? null,
    first_response_ms: record.firstResponseMs ?? null,
  };
  // null 表示留空，空数组表示已填写字段但没有匹配的归档字段。
  const metadataFields = selected.size === 0 ? null : [...selected]
    .filter(name => Object.hasOwn(metadata, name) || OTHER_ARCHIVE_FIELDS.includes(name));
  const response = utils.fetch({
    url: archiveReportUrl?.trim() || meta.configSchema.properties.archiveReportUrl.default,
    method: 'POST',
    headers: { Authorization: `Bearer ${archiveReportSecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      request_id: record.requestId,
      archive_mode: archiveMode,
      archive_filter: archiveFilter,
      metadata_fields: metadataFields,
      request_failed: Boolean(record.error),
      // 代理使用渠道 ID 核对迟到的渠道名称，字段名单仍决定最终写入内容。
      ...(metadataFields === null ? metadata : Object.fromEntries(
        Object.entries(metadata).filter(([name]) => selected.has(name) || name === 'channel'),
      )),
    }),
  });
  if (response.status !== 204) throw new Error(`Archive callback returned HTTP ${response.status}`);
}
