export const meta = {
  apiVersion: 1,
  key: 'sonvee_deepseek_tools',
  name: { en: 'DeepSeek Tools', zh: 'DeepSeek Tools' },
  version: '1.0.0',
  author: { name: 'Sonvee', url: 'https://github.com/Sonvee' },
  description: {
    en: 'DeepSeek Search, Fetch, OCR, and speech recognition task APIs',
    zh: 'DeepSeek 网页搜索、网页抓取、OCR 和语音识别任务接口'
  },
  baseUrl: 'https://api.deepseek.com',
  auth: 'api_key',
  channelTypes: [43],
  keyHint: {
    en: 'DeepSeek API key sent as a Bearer token',
    zh: '作为 Bearer Token 发送的 DeepSeek API Key'
  },
  models: ['deepseek-search', 'deepseek-fetch', 'deepseek-ocr', 'deepseek-asr'],
  fetchMode: 'per_task',
  usageProfiles: [
    {
      models: ['deepseek-search'],
      schema: {
        search_requests: {
          type: 'number',
          unit: 'count',
          unitLabel: { en: 'request', zh: '次' },
          description: { en: 'Search request unit price', zh: '网页搜索单价' }
        }
      }
    },
    {
      models: ['deepseek-fetch'],
      schema: {
        fetch_requests: {
          type: 'number',
          unit: 'count',
          unitLabel: { en: 'request', zh: '次' },
          description: { en: 'Fetch request unit price', zh: '网页抓取单价' }
        }
      }
    },
    {
      models: ['deepseek-ocr'],
      schema: {
        ocr_pages: {
          type: 'number',
          unit: 'count',
          unitLabel: { en: 'page', zh: '页' },
          description: { en: 'OCR page unit price', zh: 'OCR 页单价' }
        }
      }
    },
    {
      models: ['deepseek-asr'],
      schema: {
        asr_seconds: {
          type: 'number',
          unit: 'second',
          unitLabel: { en: 'second', zh: '秒' },
          description: { en: 'ASR second unit price', zh: '语音识别秒数单价' }
        }
      }
    }
  ],
  routes: [
    {
      method: 'POST',
      path: '/v1/tools/search',
      type: 'submit',
      decode: 'decodeSearch',
      render: 'renderResult',
      retainResult: false
    },
    {
      method: 'POST',
      path: '/v1/tools/fetch',
      type: 'submit',
      decode: 'decodeFetch',
      render: 'renderResult',
      retainResult: false
    },
    {
      method: 'POST',
      path: '/v1/tools/ocr',
      type: 'submit',
      decode: 'decodeOcr',
      render: 'renderResult',
      retainResult: false
    },
    {
      method: 'POST',
      path: '/v1/tools/asr',
      type: 'submit',
      decode: 'decodeAsr',
      render: 'renderResult',
      retainResult: false
    }
  ]
};

const ENDPOINTS = {
  search: { path: '/v1/tools/search', contentType: 'application/json' },
  fetch: { path: '/v1/tools/fetch', contentType: 'application/json' },
  ocr: { path: '/v1/tools/ocr', multipart: true },
  asr: { path: '/v1/tools/asr', multipart: true }
};

const MODELS = {
  search: 'deepseek-search',
  fetch: 'deepseek-fetch',
  ocr: 'deepseek-ocr',
  asr: 'deepseek-asr'
};

function decodeJsonRequest(ctx, action) {
  if (!ctx.body || ctx.body.kind !== 'json') {
    throw new Error('JSON body required');
  }
  if (!ctx.body.value || typeof ctx.body.value !== 'object' || Array.isArray(ctx.body.value)) {
    throw new Error('JSON object body required');
  }

  return {
    kind: 'submit',
    model: MODELS[action],
    action,
    requestBody: ctx.body.value
  };
}

function decodeMultipartRequest(ctx, action) {
  if (!ctx.body || ctx.body.kind !== 'multipart') {
    throw new Error('multipart/form-data body required');
  }

  const files = Array.isArray(ctx.body.files)
    ? ctx.body.files.map((file) => ({ field: file.field, ref: file.ref }))
    : [];

  return {
    kind: 'submit',
    model: MODELS[action],
    action,
    requestBody: {
      fields: ctx.body.fields || {},
      files
    }
  };
}

function trimTrailingSlash(value) {
  return String(value || '').replace(/\/+$/, '');
}

function buildMultipartParts(ctx) {
  const requestBody = ctx.requestBody || {};
  const fields = requestBody.fields || {};
  const parts = [];

  for (const name of Object.keys(fields)) {
    for (const value of fields[name]) {
      parts.push({ name, value });
    }
  }

  const availableFiles = Array.isArray(ctx.files) ? ctx.files : [];
  const filesByRef = new Map(availableFiles.map((file) => [file.ref, file]));

  for (const uploadedFile of requestBody.files || []) {
    const file = filesByRef.get(uploadedFile.ref);
    if (!file) {
      throw new Error('Uploaded file reference not found');
    }

    const part = { name: uploadedFile.field, fileRef: file.ref };
    if (typeof file.filename === 'string' && file.filename) {
      part.filename = file.filename;
    }
    parts.push(part);
  }

  return parts;
}

export function buildSubmitRequest(ctx) {
  const endpoint = ENDPOINTS[ctx.action];
  if (!endpoint) {
    throw new Error('Unsupported DeepSeek tool action');
  }

  const request = {
    url: trimTrailingSlash(ctx.baseUrl) + endpoint.path,
    method: 'POST',
    headers: { Authorization: ctx.authHeader }
  };

  if (endpoint.multipart) {
    request.bodyType = 'multipart';
    request.parts = buildMultipartParts(ctx);
    return request;
  }

  request.headers['Content-Type'] = endpoint.contentType;
  request.body = ctx.requestBody;
  return request;
}

export function parseSubmitResponse(ctx, response) {
  return {
    taskId: utils.uuid(),
    taskData: response.body,
    immediate: { status: 'SUCCESS', progress: '100%' }
  };
}

export function extractUsageOnComplete(task, result, data) {
  if (!result || result.status !== 'SUCCESS') {
    return null;
  }

  const action = task && task.action;
  const body = data && typeof data === 'object' ? data : task && task.data;
  if (!body || typeof body !== 'object') {
    return null;
  }

  if (action === 'search') {
    if (body.error) return { search_requests: 0 };
    if (!Array.isArray(body.results)) return null;
    return { search_requests: body.results.length > 0 ? 1 : 0 };
  }

  if (action === 'fetch') {
    if (body.error) return { fetch_requests: 0 };
    if (typeof body.content !== 'string') return null;
    return { fetch_requests: body.content.length > 0 ? 1 : 0 };
  }

  if (action === 'ocr') {
    if (body.error) return { ocr_pages: 0 };
    if (!Number.isFinite(body.page_count)) return null;
    return { ocr_pages: Math.max(0, body.page_count) };
  }

  if (action === 'asr') {
    if (body.error) return { asr_seconds: 0 };
    if (!Number.isFinite(body.duration_ms)) return null;
    return { asr_seconds: Math.ceil(Math.max(0, body.duration_ms) / 1000) };
  }

  return null;
}

export function buildQueryRequest() {
  throw new Error('DeepSeek tool APIs complete in the submit response');
}

export function parseTaskResult() {
  return { status: 'UNKNOWN', reason: 'DeepSeek tool APIs do not have a polling endpoint' };
}

export const native = {
  decodeSearch(ctx) {
    return decodeJsonRequest(ctx, 'search');
  },
  decodeFetch(ctx) {
    return decodeJsonRequest(ctx, 'fetch');
  },
  decodeOcr(ctx) {
    return decodeMultipartRequest(ctx, 'ocr');
  },
  decodeAsr(ctx) {
    return decodeMultipartRequest(ctx, 'asr');
  },
  renderResult(ctx, task) {
    return task && task.data !== undefined ? task.data : {};
  }
};
