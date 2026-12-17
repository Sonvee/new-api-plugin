export const meta = {
  apiVersion: 1,
  key: 'sonvee_unify-video',
  name: { en: 'Unify Video', zh: '统一视频' },
  version: '0.2.0',
  author: { name: 'Sonvee', url: 'https://github.com/Sonvee' },
  description: {
    en: 'OpenAI video channel for normalized third-party video APIs',
    zh: '通过归一化第三方视频接口提供 OpenAI 视频渠道',
  },
  baseUrl: 'https://api.yy2img.ai',
  models: ['unify-video'],
  fetchMode: 'per_task',
  protocols: [{ name: 'openai_video', models: ['unify-video'] }],
  usageSchema: {
    seconds: {
      type: 'number',
      unit: 'second',
      description: { en: 'Video generation unit price', zh: '视频生成单价' },
    },
    resolution: {
      enum: ['auto', '360p', '480p', '540p', '576p', '720p', '768p', '1080p', '1440p', '2k', '2160p', '4k', 'other'],
      description: { en: 'Output video resolution', zh: '输出视频分辨率' },
    },
    image_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference image unit price', zh: '参考图片单价' },
    },
    video_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference video unit price', zh: '参考视频单价' },
    },
    audio_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference audio unit price', zh: '参考音频单价' },
    },
    media_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference media unit price', zh: '参考素材单价' },
    },
    reference_image_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference image unit price', zh: '普通参考图片单价' },
    },
    reference_video_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference video unit price', zh: '普通参考视频单价' },
    },
    reference_audio_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference audio unit price', zh: '普通参考音频单价' },
    },
    first_frame_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'First-frame image unit price', zh: '首帧图片单价' },
    },
    last_frame_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Last-frame image unit price', zh: '尾帧图片单价' },
    },
    generate_audio: {
      enum: ['unspecified', 'enabled', 'disabled'],
      description: { en: 'Generated audio mode', zh: '生成音轨模式' },
    },
  },
  usageExamples: [
    {
      label: '5-second 720p text-to-video',
      facts: {
        seconds: 5,
        resolution: '720p',
        image_count: 0,
        video_count: 0,
        audio_count: 0,
        media_count: 0,
        reference_image_count: 0,
        reference_video_count: 0,
        reference_audio_count: 0,
        first_frame_count: 0,
        last_frame_count: 0,
        generate_audio: 'unspecified',
      },
    },
    {
      label: '6-second 1080p with references',
      facts: {
        seconds: 6,
        resolution: '1080p',
        image_count: 2,
        video_count: 1,
        audio_count: 1,
        media_count: 4,
        reference_image_count: 2,
        reference_video_count: 1,
        reference_audio_count: 1,
        first_frame_count: 0,
        last_frame_count: 0,
        generate_audio: 'enabled',
      },
    },
  ],
  auth: 'api_key',
  keyHint: {
    en: 'Bearer API key for the upstream video service',
    zh: '上游视频服务的 Bearer API Key',
  },
};

function trimTrailingSlash(value) {
  let result = String(value || '');
  while (result.endsWith('/')) result = result.slice(0, -1);
  return result;
}

function requireObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(name + ' must be an object');
  }
  return value;
}

function requireNonEmptyString(value, name) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(name + ' must be a non-empty string');
  }
  return value.trim();
}

function resolveUpstreamModel(ctx) {
  const model = requireNonEmptyString(ctx.model, 'model');
  const upstreamModel = typeof ctx.upstreamModel === 'string'
    ? ctx.upstreamModel.trim()
    : '';

  if (upstreamModel && upstreamModel !== 'unify-video') return upstreamModel;
  if (model !== 'unify-video') return model;
  return upstreamModel || model;
}

function validateDuration(value) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error('duration_seconds must be a positive integer');
  }
  return value;
}

function validateResolution(value) {
  if (value == null) return;
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('resolution must be a non-empty string');
  }
}

function validateAspectRatio(value) {
  if (value == null) return;
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('aspect_ratio must be a non-empty string');
  }
}

function validateMediaInputs(value) {
  if (value == null) return;
  if (!Array.isArray(value)) throw new Error('media_inputs must be an array');

  for (const item of value) {
    requireObject(item, 'media_inputs item');
    requireNonEmptyString(item.kind, 'media_inputs[].kind');
    requireNonEmptyString(item.role, 'media_inputs[].role');
    const url = requireNonEmptyString(item.url, 'media_inputs[].url');

    if (!url.startsWith('https://')) {
      throw new Error('media_inputs[].url must use HTTPS');
    }
  }
}

function normalizeUsageResolution(value) {
  if (value == null || !String(value).trim()) return 'auto';

  const normalized = String(value).trim().toLowerCase();
  const knownValues = [
    '360p', '480p', '540p', '576p', '720p', '768p', '1080p',
    '1440p', '2k', '2160p', '4k',
  ];
  return knownValues.includes(normalized) ? normalized : 'other';
}

function countMediaInputs(value, kind) {
  if (!Array.isArray(value)) return 0;

  return value.reduce((count, item) => {
    if (!item || typeof item.kind !== 'string') return count;
    return item.kind.trim().toLowerCase() === kind ? count + 1 : count;
  }, 0);
}

function countMediaRole(value, kind, role) {
  if (!Array.isArray(value)) return 0;

  return value.reduce((count, item) => {
    if (!item || typeof item.kind !== 'string' || typeof item.role !== 'string') return count;
    const itemKind = item.kind.trim().toLowerCase();
    const itemRole = item.role.trim().toLowerCase();
    return itemKind === kind && itemRole === role ? count + 1 : count;
  }, 0);
}

function resolveGenerateAudio(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return 'unspecified';
  if (options.generate_audio === true) return 'enabled';
  if (options.generate_audio === false) return 'disabled';
  return 'unspecified';
}

function normalizeRequestBody(value, model) {
  const body = requireObject(value, 'request body');
  if (body.version != null && body.version !== 'video.v1') {
    throw new Error('version must be video.v1');
  }
  const prompt = requireNonEmptyString(body.prompt, 'prompt');
  const durationSeconds = validateDuration(body.duration_seconds);

  validateResolution(body.resolution);
  validateAspectRatio(body.aspect_ratio);
  validateMediaInputs(body.media_inputs);

  if (body.options != null) requireObject(body.options, 'options');

  return {
    ...body,
    version: 'video.v1',
    model,
    prompt,
    duration_seconds: durationSeconds,
  };
}

export const protocols = {
  openai_video: {
    decodeRequest(ctx) {
      if (ctx.body.kind !== 'json') throw new Error('JSON body required');

      const model = requireNonEmptyString(ctx.model, 'model');
      return {
        kind: 'submit',
        model,
        action: 'video',
        requestBody: normalizeRequestBody(ctx.body.value, model),
      };
    },

    render(ctx, task) {
      const data = task.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {};

      const result = { ...data };
      if (result.video_url && !result.url) result.url = result.video_url;
      if (!result.video && result.url) result.video = result.url;
      return result;
    },
  },
};

export function buildSubmitRequest(ctx) {
  const model = resolveUpstreamModel(ctx);
  const body = normalizeRequestBody(ctx.requestBody, model);

  return {
    url: trimTrailingSlash(ctx.baseUrl) + '/v1/videos',
    method: 'POST',
    headers: {
      Authorization: ctx.authHeader,
      'Content-Type': 'application/json',
    },
    body,
  };
}

export function parseSubmitResponse(ctx, response) {
  const body = requireObject(response.body, 'submit response');
  const taskId = requireNonEmptyString(body.id, 'submit response id');
  return { taskId, taskData: body };
}

export function buildQueryRequest(ctx) {
  return {
    url: trimTrailingSlash(ctx.baseUrl) + '/v1/videos/' + encodeURIComponent(ctx.taskId),
    method: 'GET',
    headers: { Authorization: ctx.authHeader },
  };
}

export function parseTaskResult(ctx, body) {
  const data = requireObject(body, 'query response');
  const status = typeof data.status === 'string' ? data.status.toLowerCase() : '';

  if (status === 'queued') return { status: 'QUEUED' };
  if (status === 'in_progress') return { status: 'IN_PROGRESS' };
  if (status === 'completed') return { status: 'SUCCESS' };

  if (status === 'failed') {
    let reason = 'Video generation failed';
    if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string') {
      reason = data.error.message;
    } else if (typeof data.message === 'string') {
      reason = data.message;
    }
    return { status: 'FAILURE', reason };
  }

  if (status === 'cancelled' || status === 'canceled' || status === 'expired') {
    return { status: 'FAILURE', reason: 'Video task ' + status };
  }

  return { status: 'UNKNOWN' };
}

export function extractUsage(ctx) {
  const body = requireObject(ctx.requestBody, 'request body');
  validateResolution(body.resolution);
  validateMediaInputs(body.media_inputs);

  return {
    seconds: validateDuration(body.duration_seconds),
    resolution: normalizeUsageResolution(body.resolution),
    image_count: countMediaInputs(body.media_inputs, 'image'),
    video_count: countMediaInputs(body.media_inputs, 'video'),
    audio_count: countMediaInputs(body.media_inputs, 'audio'),
    media_count: Array.isArray(body.media_inputs) ? body.media_inputs.length : 0,
    reference_image_count: countMediaRole(body.media_inputs, 'image', 'reference'),
    reference_video_count: countMediaRole(body.media_inputs, 'video', 'reference'),
    reference_audio_count: countMediaRole(body.media_inputs, 'audio', 'audio_reference'),
    first_frame_count: countMediaRole(body.media_inputs, 'image', 'first_frame'),
    last_frame_count: countMediaRole(body.media_inputs, 'image', 'last_frame'),
    generate_audio: resolveGenerateAudio(body.options),
  };
}

export function listArtifacts(task) {
  if (task.status !== 'SUCCESS') return [];
  return [{ key: 'video', type: 'video', mimeType: 'video/mp4' }];
}

export function buildContentRequest(ctx) {
  if (ctx.artifactKey !== 'video') throw new Error('artifact_not_found');

  return {
    url: trimTrailingSlash(ctx.baseUrl) + '/v1/videos/' + encodeURIComponent(ctx.upstreamTaskId) + '/content',
    method: ctx.clientRequest.method,
    headers: { Authorization: ctx.authHeader },
  };
}
