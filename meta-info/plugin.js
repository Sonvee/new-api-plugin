/** New API 根据这些元信息识别并加载插件。 */
export const meta = {
  apiVersion: 1,
  key: 'meta-info',
  name: { en: 'Request Parameters', zh: '请求参数详情' },
  version: '0.2.0',
  author: { name: 'Sonvee' },
  description: {
    en: 'Show client request parameters in the usage log',
    zh: '在使用日志中显示常用请求参数',
  },
  optional: true,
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
 * @param {{ model?: string }} ctx New API 的请求上下文。
 * @param {{ body?: Record<string, unknown> | null }} req 当前阶段的请求视图。
 * @returns {{ action: 'continue', notice: string, findings: { rule: string, category: string, count: number }[] }} 放行请求并记录摘要和识别到的参数项数。
 */
export function ingress(ctx, req) {
  const body = req.body ?? {};
  const generation = body.generationConfig ?? body.generation_config;
  const model = body.model ?? ctx.model;
  const effort = body.reasoning_effort ?? body.reasoning?.effort;
  const thinkingType = body.thinking?.type;
  const outputFormat = body.response_format?.type ?? body.text?.format?.type;

  const parts = [];
  if (typeof model === 'string' && model.length > 0 && model.length <= 128) {
    const label = SIMPLE_MODEL_NAME.test(model) ? model : JSON.stringify(model);
    if (label.length <= NOTICE_LIMIT - 'model='.length) parts.push(`model=${label}`);
  }
  if (typeof body.stream === 'boolean') parts.push(`stream=${body.stream}`);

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

  if (EFFORTS.includes(effort)) parts.push(`reasoning_effort=${effort}`);
  if (THINKING_TYPES.includes(thinkingType)) parts.push(`thinking=${thinkingType}`);
  if (OUTPUT_FORMATS.includes(outputFormat)) parts.push(`response_format=${outputFormat}`);
  if (typeof body.parallel_tool_calls === 'boolean') parts.push(`parallel_tool_calls=${body.parallel_tool_calls}`);

  const counts = {
    messages: body.messages,
    input_items: body.input,
    contents: body.contents,
    tools: body.tools,
  };

  for (const [key, value] of Object.entries(counts)) {
    if (Array.isArray(value)) parts.push(`${key}=${value.length}`);
  }

  const sampling = {
    frequency_penalty: body.frequency_penalty,
    presence_penalty: body.presence_penalty,
    seed: body.seed,
    n: body.n,
  };

  for (const [key, value] of Object.entries(sampling)) {
    if (Number.isFinite(value)) parts.push(`${key}=${value}`);
  }

  return {
    action: 'continue',
    notice: formatNotice(parts) || '未找到可记录的请求参数',
    // New API rc.52 只会保存包含发现项等内容的记录，单独的 notice 会被过滤。
    findings: [{ rule: 'parameter-summary', category: 'request_parameters', count: parts.length }],
  };
}
