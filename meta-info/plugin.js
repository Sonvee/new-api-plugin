/** New API 根据这些元信息识别并加载插件。 */
export const meta = {
  apiVersion: 1,
  key: 'meta-info',
  name: { en: 'Request Parameter Archive', zh: '请求参数归档' },
  version: '0.4.2',
  author: { name: 'Sonvee' },
  description: {
    en: 'Show request parameters in usage logs and send usage details to the archive proxy',
    zh: '在使用日志中显示请求参数，并为文件归档补充调用信息',
  },
  optional: true,
  configSchema: {
    type: 'object',
    properties: {
      showModelAndStream: {
        type: 'boolean',
        title: { en: 'Model and streaming', zh: '模型与流式状态' },
        default: true,
      },
      showGenerationParameters: {
        type: 'boolean',
        title: { en: 'Generation parameters', zh: '生成参数' },
        description: {
          en: 'Includes sampling, token limits, reasoning options, and output format',
          zh: '包括采样、Token 上限、推理选项和输出格式',
        },
        default: true,
      },
      showMessageAndToolCounts: {
        type: 'boolean',
        title: { en: 'Message and tool counts', zh: '消息与工具数量' },
        description: {
          en: 'Counts messages, input items, and tools in the request',
          zh: '统计请求中的消息、输入项和工具数量',
        },
        default: true,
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
      archiveReportUrl: {
        type: 'string',
        title: { en: 'Archive callback URL', zh: '归档回调地址' },
        description: {
          en: 'Receives the archive format and usage details from New API. Leave blank to use the default address on the shared Docker network',
          zh: '接收 New API 发来的归档类型和调用信息。与归档代理共用 Docker 网络时可留空，使用默认地址',
        },
        format: 'url',
        default: 'http://archive-proxy:3100/_archive/report',
      },
      archiveReportSecret: {
        type: 'string',
        title: { en: 'Archive callback secret', zh: '归档回调密钥' },
        description: {
          en: 'Authenticates archive callbacks and is required for readable data. Generate with openssl rand -hex 32 and enter the same value as ARCHIVE_REPORT_SECRET on the archive proxy',
          zh: '用于验证归档回调，保存处理后数据时必填。运行 openssl rand -hex 32 生成密钥，填写与归档代理的 ARCHIVE_REPORT_SECRET 相同的值',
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
 * @param {{ model?: string, config?: { showModelAndStream?: boolean, showGenerationParameters?: boolean, showMessageAndToolCounts?: boolean } }} ctx New API 的请求上下文与实例配置。
 * @param {{ body?: Record<string, unknown> | null }} req 当前阶段的请求视图。
 * @returns {{ action: 'continue', notice?: string, findings?: { rule: string, category: string, count: number }[] }} 放行请求。启用至少一组参数时返回摘要与参数项数。
 */
export function ingress(ctx, req) {
  const {
    showModelAndStream = true,
    showGenerationParameters = true,
    showMessageAndToolCounts = true,
  } = ctx.config ?? {};
  if (!showModelAndStream && !showGenerationParameters && !showMessageAndToolCounts) {
    return { action: 'continue' };
  }

  const body = req.body ?? {};
  const parts = [];
  if (showModelAndStream) {
    const model = body.model ?? ctx.model;
    if (typeof model === 'string' && model.length > 0 && model.length <= 128) {
      const label = SIMPLE_MODEL_NAME.test(model) ? model : JSON.stringify(model);
      if (label.length <= NOTICE_LIMIT - 'model='.length) parts.push(`model=${label}`);
    }
    if (typeof body.stream === 'boolean') parts.push(`stream=${body.stream}`);
  }

  if (showGenerationParameters) {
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

    for (const [key, value] of Object.entries(tuning)) {
      if (Number.isFinite(value)) parts.push(`${key}=${value}`);
    }

    const effort = body.reasoning_effort ?? body.reasoning?.effort;
    const thinkingType = body.thinking?.type;
    const outputFormat = body.response_format?.type ?? body.text?.format?.type;
    if (EFFORTS.includes(effort)) parts.push(`reasoning_effort=${effort}`);
    if (THINKING_TYPES.includes(thinkingType)) parts.push(`thinking=${thinkingType}`);
    if (OUTPUT_FORMATS.includes(outputFormat)) parts.push(`response_format=${outputFormat}`);
    if (typeof body.parallel_tool_calls === 'boolean') parts.push(`parallel_tool_calls=${body.parallel_tool_calls}`);
  }

  if (showMessageAndToolCounts) {
    const counts = {
      messages: body.messages,
      input_items: body.input,
      contents: body.contents,
      tools: body.tools,
    };

    for (const [key, value] of Object.entries(counts)) {
      if (Array.isArray(value)) parts.push(`${key}=${value.length}`);
    }
  }

  if (showGenerationParameters) {
    const sampling = {
      frequency_penalty: body.frequency_penalty,
      presence_penalty: body.presence_penalty,
      seed: body.seed,
      n: body.n,
    };

    for (const [key, value] of Object.entries(sampling)) {
      if (Number.isFinite(value)) parts.push(`${key}=${value}`);
    }
  }

  return {
    action: 'continue',
    notice: formatNotice(parts) || '未找到可记录的请求参数',
    // New API rc.52 只会保存包含发现项等内容的记录，单独的 notice 会被过滤。
    findings: [{ rule: 'parameter-summary', category: 'request_parameters', count: parts.length }],
  };
}

/**
 * 将归档类型及排查调用所需的字段上报给归档代理。
 * @param {{ config?: { archiveMode?: string, archiveReportUrl?: string, archiveReportSecret?: string }, model?: string, upstreamModel?: string, group?: string, channel?: { id: number, type: number }, attempt?: number }} ctx 实例配置及最后一次渠道尝试的上下文。
 * @param {{ requestId: string, user?: { id: number, username: string }, token?: { id: number, name: string }, startedAt: number, durationMs: number, firstResponseMs?: number, response?: { stream: boolean }, usage?: { promptTokens: number, completionTokens: number }, cost: { quota: number, usd: number } }} record New API 的请求结束报告。
 */
export function report(ctx, record) {
  const { archiveMode = 'raw', archiveReportUrl, archiveReportSecret } = ctx.config ?? {};
  if (!archiveReportSecret || !record.requestId) return;

  const response = utils.fetch({
    url: archiveReportUrl?.trim() || meta.configSchema.properties.archiveReportUrl.default,
    method: 'POST',
    headers: { Authorization: `Bearer ${archiveReportSecret}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      request_id: record.requestId,
      archive_mode: archiveMode,
      user_id: record.user?.id ?? null,
      username: record.user?.username ?? null,
      token_id: record.token?.id ?? null,
      token_name: record.token?.name ?? null,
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
    }),
  });
  if (response.status !== 204) throw new Error(`Archive callback returned HTTP ${response.status}`);
}
