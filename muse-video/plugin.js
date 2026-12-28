const imageCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Reference image count', zh: '参考图片数量' }
}

const videoCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Reference video count', zh: '参考视频数量' }
}

const audioCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Reference audio count', zh: '参考音频数量' }
}

const secondsUsage = {
  type: 'number',
  unit: 'second',
  description: { en: 'Requested video duration', zh: '请求的视频时长' }
}

const generationCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Video generation unit price per video', zh: '视频生成单价（按条）' }
}

export const meta = {
  apiVersion: 1,
  key: 'sonvee_muse-video',
  name: { en: 'Muse Video', zh: 'Muse Video' },
  version: '1.1.2',
  author: { name: 'Sonvee', url: 'https://github.com/Sonvee' },
  description: {
    en: 'Video generation with the Muse Video normalized protocol',
    zh: '通过 Muse Video 归一化协议生成视频'
  },
  baseUrl: 'https://api.yy2img.ai',
  models: ['muse-video-2.0', 'muse-video-2.0-c', 'muse-video', 'muse-video-c'],
  fetchMode: 'per_task',
  protocols: [
    {
      name: 'openai_video',
      models: ['muse-video-2.0', 'muse-video-2.0-c', 'muse-video', 'muse-video-c']
    }
  ],
  usageProfiles: [
    {
      models: ['muse-video-2.0'],
      schema: {
        resolution: {
          enum: ['720p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        seconds: secondsUsage
      },
      examples: [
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
      ]
    },
    {
      models: ['muse-video'],
      schema: {
        resolution: {
          enum: ['720p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        seconds: secondsUsage
      },
      examples: [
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
      ]
    },
    {
      models: ['muse-video-2.0-c'],
      schema: {
        resolution: {
          enum: ['720p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        count: generationCountUsage
      },
      examples: [
        {
          label: 'One 720p text-to-video generation',
          facts: { resolution: '720p', image_count: 0, video_count: 0, audio_count: 0, count: 1 }
        }
      ]
    },
    {
      models: ['muse-video-c'],
      schema: {
        resolution: {
          enum: ['720p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        count: generationCountUsage
      },
      examples: [
        {
          label: 'One 720p text-to-video generation',
          facts: { resolution: '720p', image_count: 0, video_count: 0, audio_count: 0, count: 1 }
        }
      ]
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

function normalizeRequestBody(value, model) {
  const body = requireObject(value, 'request body')
  let mediaInputs = body.media_inputs

  const hasFirstImage = body.first_image !== undefined
  const hasLastImage = body.last_image !== undefined
  const firstFrame = hasFirstImage ? body.first_image : body.first_frame
  const lastFrame = hasLastImage ? body.last_image : body.last_frame

  if (firstFrame !== undefined || lastFrame !== undefined) {
    mediaInputs = Array.isArray(mediaInputs) ? mediaInputs.slice() : []

    if (firstFrame !== undefined && !mediaInputs.some((item) => item && item.role === 'first_frame')) {
      mediaInputs.push({ kind: 'image', role: 'first_frame', url: firstFrame })
    }
    if (lastFrame !== undefined && !mediaInputs.some((item) => item && item.role === 'last_frame')) {
      mediaInputs.push({ kind: 'image', role: 'last_frame', url: lastFrame })
    }
  }

  const hasFrameInput = Array.isArray(mediaInputs) && mediaInputs.some((item) =>
    item?.kind === 'image' && (item.role === 'first_frame' || item.role === 'last_frame')
  )
  const operation = body.operation === undefined && hasFrameInput ? 'image_to_video' : body.operation

  return {
    model,
    ...(body.prompt !== undefined ? { prompt: body.prompt } : {}),
    ...(body.duration_seconds !== undefined ? { duration_seconds: body.duration_seconds } : {}),
    ...(body.resolution !== undefined ? { resolution: body.resolution } : {}),
    ...(!hasFrameInput && body.aspect_ratio !== undefined ? { aspect_ratio: body.aspect_ratio } : {}),
    version: body.version == null ? 'video.v1' : body.version,
    ...(operation !== undefined ? { operation } : {}),
    ...(mediaInputs !== undefined ? { media_inputs: mediaInputs } : {})
  }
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
        requestBody: normalizeRequestBody(requestBody, model)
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
  const targetModel = resolveUpstreamModel(ctx)
  const alias = targetModel.toLowerCase()
  const model = alias.endsWith('-c') && meta.models.includes(alias) ? alias.slice(0, -2) : targetModel
  const body = normalizeRequestBody(ctx.requestBody, model)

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

  switch (status) {
    case 'queued':
    case 'pending':
      return { status: 'QUEUED' }
    case 'submitted':
      return { status: 'SUBMITTED' }
    case 'in_progress':
    case 'processing':
    case 'running':
      return { status: 'IN_PROGRESS' }
    case 'completed':
    case 'succeeded':
    case 'success':
      return { status: 'SUCCESS' }
    case 'failed':
    case 'error': {
      let reason = 'Video generation failed'
      if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string') {
        reason = data.error.message
      } else if (typeof data.message === 'string' && data.message.trim()) {
        reason = data.message
      }
      return { status: 'FAILURE', reason }
    }
    case 'cancelled':
    case 'canceled':
    case 'expired':
      return { status: 'FAILURE', reason: 'Video task ' + status }
    default:
      return { status: 'UNKNOWN' }
  }
}

function countMediaInputs(value, kind) {
  if (!Array.isArray(value)) return 0
  return value.reduce((count, item) => (item && typeof item.kind === 'string' && item.kind.toLowerCase() === kind ? count + 1 : count), 0)
}

export function extractUsage(ctx) {
  const targetModel = resolveUpstreamModel(ctx)
  const clientModel = resolveClientModel(ctx).trim().toLowerCase()
  const upstreamModel = targetModel.trim().toLowerCase()
  const clientProfile = meta.usageProfiles.find((entry) => entry.models.includes(clientModel))
  const upstreamProfile = meta.usageProfiles.find((entry) => entry.models.includes(upstreamModel))
  const reportsCount = Boolean(clientProfile?.schema.count || upstreamProfile?.schema.count)
  const body = normalizeRequestBody(ctx.requestBody, targetModel)
  const usage = {
    image_count: countMediaInputs(body.media_inputs, 'image'),
    video_count: countMediaInputs(body.media_inputs, 'video'),
    audio_count: countMediaInputs(body.media_inputs, 'audio')
  }

  if (typeof body.resolution === 'string' && body.resolution) {
    usage.resolution = body.resolution
  }

  if (reportsCount) {
    usage.count = 1
  } else if (typeof body.duration_seconds === 'number' && Number.isFinite(body.duration_seconds)) {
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
