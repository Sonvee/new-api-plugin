export const meta = {
  apiVersion: 1,
  key: 'sonvee_muse-video',
  name: { en: 'Muse Video', zh: 'Muse Video' },
  version: '1.0.0',
  author: { name: 'Sonvee', url: 'https://github.com/Sonvee' },
  description: {
    en: 'OpenAI-compatible video generation with Muse Video',
    zh: '通过 OpenAI 兼容视频接口调用 Muse Video'
  },
  baseUrl: 'https://api.yy2img.ai',
  models: ['muse-video-2.0'],
  fetchMode: 'per_task',
  protocols: [
    {
      name: 'openai_video',
      models: ['muse-video-2.0']
    }
  ],
  usageSchema: {
    resolution: {
      enum: ['720p'],
      description: { en: 'Video resolution', zh: '视频分辨率' }
    },

    image_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference image count', zh: '参考图片数量' }
    },
    video_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference video count', zh: '参考视频数量' }
    },
    audio_count: {
      type: 'number',
      unit: 'count',
      description: { en: 'Reference audio count', zh: '参考音频数量' }
    },
    seconds: {
      type: 'number',
      unit: 'second',
      description: { en: 'Requested video duration', zh: '请求的视频时长' }
    }
  },
  usageExamples: [
    {
      label: '5-second 720p text-to-video',

      facts: {
        resolution: '720p',

        image_count: 0,
        video_count: 0,
        audio_count: 0,
        seconds: 5
      }
    }
  ],
  auth: 'api_key',
  keyHint: {
    en: 'Bearer API key for the upstream video service',
    zh: '上游视频服务的 Bearer API Key'
  }
}

function trimTrailingSlash(value) {
  let result = String(value || '')
  while (result.endsWith('/')) result = result.slice(0, -1)
  return result
}

function requireObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(name + ' must be an object')
  }
  return value
}

function requireNonEmptyString(value, name) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(name + ' must be a non-empty string')
  }
  return value.trim()
}

function validateClientModel(value) {
  return requireNonEmptyString(value, 'model')
}

function resolveClientModel(ctx) {
  if (typeof ctx.model === 'string' && ctx.model.trim()) return ctx.model
  if (ctx.requestBody && typeof ctx.requestBody.model === 'string') {
    return ctx.requestBody.model
  }
  return ''
}

function resolveUpstreamModel(ctx) {
  const model = validateClientModel(resolveClientModel(ctx))
  const upstreamModel = typeof ctx.upstreamModel === 'string' ? ctx.upstreamModel.trim() : ''
  return upstreamModel || model
}

function decodeMultipartBody(body) {
  const fields = requireObject(body.fields, 'multipart fields')
  const payloadValues = fields.payload
  if (!Array.isArray(payloadValues) || payloadValues.length !== 1 || typeof payloadValues[0] !== 'string') {
    throw new Error('multipart field payload must contain exactly one JSON value')
  }

  let requestBody
  try {
    requestBody = JSON.parse(payloadValues[0])
  } catch {
    throw new Error('multipart field payload must contain valid JSON')
  }
  requireObject(requestBody, 'multipart payload')

  const filesByField = new Map()
  const files = Array.isArray(body.files) ? body.files : []
  for (const file of files) {
    requireObject(file, 'multipart file')
    const field = requireNonEmptyString(file.field, 'multipart file field')
    if (filesByField.has(field)) {
      throw new Error('multipart file fields must be unique')
    }
    filesByField.set(field, file)
  }

  if (Array.isArray(requestBody.media_inputs)) {
    for (const item of requestBody.media_inputs) {
      if (!item || typeof item !== 'object' || Array.isArray(item) || item.file == null) {
        continue
      }

      const field = requireNonEmptyString(item.file, 'media_inputs[].file')
      const file = filesByField.get(field)
      if (!file) throw new Error('multipart file field not found: ' + field)

      const fileRef = requireNonEmptyString(file.ref, 'multipart file reference')
      item.url = {
        __fileRef: fileRef,
        encoding: 'dataUrl',
        ...(typeof file.mimeType === 'string' && file.mimeType.trim() ? { mimeType: file.mimeType.trim() } : {})
      }
      delete item.file
    }
  }

  return requestBody
}

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key)
}

function assignAlias(target, canonical, alias) {
  if (target[canonical] == null && target[alias] != null) {
    target[canonical] = target[alias]
    delete target[alias]
  }
}

function appendStringMedia(target, source, kind, role) {
  if (!Array.isArray(source)) return false
  for (const value of source) {
    target.push({
      kind,
      role,
      url: value
    })
  }
  return true
}

function normalizeOpenAIRequestBody(value, model) {
  const body = requireObject(value, 'request body')
  const requestBody = { ...body }
  const hasOpenAIMedia = ['referenceImages', 'referenceVideos', 'referenceAudios', 'first_image', 'last_image'].some((key) =>
    hasOwn(body, key)
  )

  assignAlias(requestBody, 'duration_seconds', 'duration')
  assignAlias(requestBody, 'aspect_ratio', 'ratio')

  if (hasOpenAIMedia) {
    const mediaInputs = Array.isArray(body.media_inputs) ? body.media_inputs.slice() : []
    if (appendStringMedia(mediaInputs, body.referenceImages, 'image', 'reference')) {
      delete requestBody.referenceImages
    }
    if (appendStringMedia(mediaInputs, body.referenceVideos, 'video', 'reference')) {
      delete requestBody.referenceVideos
    }
    if (appendStringMedia(mediaInputs, body.referenceAudios, 'audio', 'audio_reference')) {
      delete requestBody.referenceAudios
    }

    if (body.first_image != null) {
      mediaInputs.push({
        kind: 'image',
        role: 'first_frame',
        url: body.first_image
      })
    }
    if (body.last_image != null) {
      mediaInputs.push({
        kind: 'image',
        role: 'last_frame',
        url: body.last_image
      })
    }

    if (mediaInputs.length > 0) requestBody.media_inputs = mediaInputs
  }

  delete requestBody.first_image
  delete requestBody.last_image
  return normalizeRequestBody(requestBody, model)
}

function normalizeRequestBody(value, model) {
  const body = requireObject(value, 'request body')
  const requestBody = {
    ...body,
    version: body.version == null ? 'video.v1' : body.version,
    model
  }

  return requestBody
}

function normalizeForTask(value, model) {
  const body = requireObject(value, 'request body')
  const hasOpenAIAlias = ['duration', 'ratio', 'referenceImages', 'referenceVideos', 'referenceAudios', 'first_image', 'last_image'].some(
    (key) => hasOwn(body, key)
  )
  return hasOpenAIAlias ? normalizeOpenAIRequestBody(body, model) : normalizeRequestBody(body, model)
}

export const protocols = {
  openai_video: {
    decodeRequest(ctx) {
      const body = requireObject(ctx.body, 'request body')
      if (body.kind !== 'json' && body.kind !== 'multipart') {
        throw new Error('JSON or multipart body required')
      }

      const requestBody = body.kind === 'multipart' ? decodeMultipartBody(body) : body.value
      const clientModel = typeof ctx.model === 'string' && ctx.model.trim() ? ctx.model : requestBody?.model
      const model = validateClientModel(clientModel)
      return {
        kind: 'submit',
        model,
        action: 'video',
        requestBody: normalizeOpenAIRequestBody(requestBody, model)
      }
    },

    render(ctx, task) {
      const data = task.data
      if (!data || typeof data !== 'object' || Array.isArray(data)) return {}

      const result = { ...data }
      if (result.video_url && !result.url) result.url = result.video_url
      if (!result.video && result.url) result.video = result.url
      return result
    }
  }
}

export function buildSubmitRequest(ctx) {
  const model = resolveUpstreamModel(ctx)
  const body = normalizeForTask(ctx.requestBody, model)

  return {
    url: trimTrailingSlash(ctx.baseUrl) + '/v1/videos',
    method: 'POST',
    headers: {
      Authorization: ctx.authHeader,
      'Content-Type': 'application/json'
    },
    body
  }
}

export function parseSubmitResponse(ctx, response) {
  const body = requireObject(response.body, 'submit response')
  const taskId = requireNonEmptyString(body.id, 'submit response id')
  return { taskId, taskData: body }
}

export function buildQueryRequest(ctx) {
  return {
    url: trimTrailingSlash(ctx.baseUrl) + '/v1/videos/' + encodeURIComponent(ctx.taskId),
    method: 'GET',
    headers: { Authorization: ctx.authHeader }
  }
}

export function parseTaskResult(ctx, body) {
  const data = requireObject(body, 'query response')
  const status = typeof data.status === 'string' ? data.status.toLowerCase() : ''

  if (status === 'queued' || status === 'pending') return { status: 'QUEUED' }
  if (status === 'submitted') return { status: 'SUBMITTED' }
  if (status === 'in_progress' || status === 'processing' || status === 'running') {
    return { status: 'IN_PROGRESS' }
  }
  if (status === 'completed' || status === 'succeeded' || status === 'success') {
    return { status: 'SUCCESS' }
  }

  if (status === 'failed' || status === 'error') {
    let reason = 'Video generation failed'
    if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string') {
      reason = data.error.message
    } else if (typeof data.message === 'string' && data.message.trim()) {
      reason = data.message
    }
    return { status: 'FAILURE', reason }
  }

  if (status === 'cancelled' || status === 'canceled' || status === 'expired') {
    return { status: 'FAILURE', reason: 'Video task ' + status }
  }

  return { status: 'UNKNOWN' }
}

function countMediaInputs(value, kind) {
  if (!Array.isArray(value)) return 0
  return value.reduce((count, item) => (item && typeof item.kind === 'string' && item.kind.toLowerCase() === kind ? count + 1 : count), 0)
}

export function extractUsage(ctx) {
  const model = resolveUpstreamModel(ctx)
  const body = normalizeForTask(ctx.requestBody, model)
  const usage = {
    image_count: countMediaInputs(body.media_inputs, 'image'),

    video_count: countMediaInputs(body.media_inputs, 'video'),

    audio_count: countMediaInputs(body.media_inputs, 'audio')
  }

  if (typeof body.resolution === 'string' && body.resolution) {
    usage.resolution = body.resolution
  }

  if (typeof body.duration_seconds === 'number' && Number.isFinite(body.duration_seconds)) {
    usage.seconds = body.duration_seconds
  }
  return usage
}

export function listArtifacts(task) {
  if (task.status !== 'SUCCESS') return []
  return [{ key: 'video', type: 'video', mimeType: 'video/mp4' }]
}

export function buildContentRequest(ctx) {
  if (ctx.artifactKey !== 'video') throw new Error('artifact_not_found')
  const taskId = ctx.upstreamTaskId || ctx.taskId

  return {
    url: trimTrailingSlash(ctx.baseUrl) + '/v1/videos/' + encodeURIComponent(taskId) + '/content',
    method: ctx.clientRequest && ctx.clientRequest.method ? ctx.clientRequest.method : 'GET',
    headers: { Authorization: ctx.authHeader }
  }
}
