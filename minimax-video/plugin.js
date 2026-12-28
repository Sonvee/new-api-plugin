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
  description: { en: 'Video generation duration', zh: '视频生成时长' }
}

const generationCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Video generation unit price per video', zh: '视频生成单价（按条）' }
}

export const meta = {
  apiVersion: 1,
  key: 'sonvee_minimax-video',
  name: { en: 'MiniMax Video', zh: 'MiniMax Video' },
  version: '1.1.0',
  author: { name: 'Sonvee', url: 'https://github.com/Sonvee' },
  description: {
    en: 'Video generation with the MiniMax Video normalized protocol',
    zh: '通过 MiniMax Video 归一化协议生成视频'
  },
  baseUrl: 'https://api.yy2img.ai',
  models: [
    'minimax-h3', 'minimax-h3-c',
    'minimax-h3-768p', 'minimax-h3-768p-c',
    'minimax-h3-2k', 'minimax-h3-2k-c'
  ],
  fetchMode: 'per_task',
  protocols: [
    {
      name: 'openai_video',
      models: [
        'minimax-h3', 'minimax-h3-c',
        'minimax-h3-768p', 'minimax-h3-768p-c',
        'minimax-h3-2k', 'minimax-h3-2k-c'
      ]
    }
  ],
  usageProfiles: [
    {
      models: ['minimax-h3'],
      schema: {
        resolution: {
          enum: ['480p', '768p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        seconds: secondsUsage
      },
      examples: [
        {
          label: '5-second 480p text-to-video',
          facts: {
            resolution: '480p',
            image_count: 0,
            video_count: 0,
            audio_count: 0,
            seconds: 5
          }
        },
        {
          label: '5-second 768p text-to-video',
          facts: {
            resolution: '768p',
            image_count: 0,
            video_count: 0,
            audio_count: 0,
            seconds: 5
          }
        }
      ]
    },
    {
      models: ['minimax-h3-768p'],
      schema: {
        resolution: {
          enum: ['768p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        seconds: secondsUsage
      },
      examples: [
        {
          label: '5-second 768p text-to-video',
          facts: {
            resolution: '768p',
            image_count: 0,
            video_count: 0,
            audio_count: 0,
            seconds: 5
          }
        }
      ]
    },
    {
      models: ['minimax-h3-2k'],
      schema: {
        resolution: {
          enum: ['2k'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        seconds: secondsUsage
      },
      examples: [
        {
          label: '5-second 2k text-to-video',
          facts: {
            resolution: '2k',
            image_count: 0,
            video_count: 0,
            audio_count: 0,
            seconds: 5
          }
        }
      ]
    },
    {
      models: ['minimax-h3-c'],
      schema: {
        resolution: {
          enum: ['480p', '768p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        count: generationCountUsage
      },
      examples: [
        {
          label: 'One 480p video',
          facts: { resolution: '480p', image_count: 0, video_count: 0, audio_count: 0, count: 1 }
        },
        {
          label: 'One 768p video',
          facts: { resolution: '768p', image_count: 0, video_count: 0, audio_count: 0, count: 1 }
        }
      ]
    },
    {
      models: ['minimax-h3-768p-c'],
      schema: {
        resolution: {
          enum: ['768p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        count: generationCountUsage
      },
      examples: [
        {
          label: 'One 768p video',
          facts: { resolution: '768p', image_count: 0, video_count: 0, audio_count: 0, count: 1 }
        }
      ]
    },
    {
      models: ['minimax-h3-2k-c'],
      schema: {
        resolution: {
          enum: ['2k'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage,
        count: generationCountUsage
      },
      examples: [
        {
          label: 'One 2k video',
          facts: { resolution: '2k', image_count: 0, video_count: 0, audio_count: 0, count: 1 }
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
  const model = requireNonEmptyString(value, 'model').toLowerCase()
  if (!meta.models.includes(model)) {
    throw new Error('model must be one of: ' + meta.models.join(', '))
  }
  return model
}

function resolveUpstreamModel(ctx) {
  const model = validateClientModel(ctx.model)
  const upstreamModel = typeof ctx.upstreamModel === 'string' ? ctx.upstreamModel.trim() : ''
  const targetModel = upstreamModel || model
  const alias = targetModel.toLowerCase()

  if (alias.endsWith('-c') && meta.models.includes(alias)) {
    return alias.slice(0, -2)
  }
  return targetModel
}

function isFileReference(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof value.__fileRef === 'string' &&
    value.__fileRef.trim() &&
    value.encoding === 'dataUrl'
  )
}

function validateMediaInputs(value) {
  if (value == null) return
  if (!Array.isArray(value)) throw new Error('media_inputs must be an array')

  const roles = { image: 'reference', video: 'reference', audio: 'audio_reference' }

  for (const item of value) {
    requireObject(item, 'media_inputs item')
    const kind = requireNonEmptyString(item.kind, 'media_inputs[].kind')
    const role = requireNonEmptyString(item.role, 'media_inputs[].role')

    if (!Object.prototype.hasOwnProperty.call(roles, kind)) {
      throw new Error('media_inputs[].kind must be image, video, or audio')
    }
    if (role !== roles[kind]) {
      throw new Error('media_inputs[].role is unsupported for ' + kind)
    }

    if (item.file != null) {
      throw new Error('media_inputs[].file requires multipart/form-data with a payload field')
    }

    const hasUrl = item.url != null
    const hasBase64 = item.base64 != null
    if (hasUrl === hasBase64) {
      throw new Error('media_inputs item must include exactly one of url or base64')
    }

    if (hasUrl) {
      if (!isFileReference(item.url)) {
        requireNonEmptyString(item.url, 'media_inputs[].url')
      }
      if (item.mime_type != null) {
        throw new Error('media_inputs[].mime_type can only be used with base64')
      }
    } else {
      requireNonEmptyString(item.base64, 'media_inputs[].base64')
      if (item.mime_type != null) {
        requireNonEmptyString(item.mime_type, 'media_inputs[].mime_type')
      }
    }
  }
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

      if (item.url != null || item.base64 != null) {
        throw new Error('media_inputs item must include exactly one of url, base64, or file')
      }

      const field = requireNonEmptyString(item.file, 'media_inputs[].file')
      const file = filesByField.get(field)
      if (!file) {
        throw new Error('multipart file field not found: ' + field)
      }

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

function countMediaInputs(value, kind) {
  if (!Array.isArray(value)) return 0

  return value.reduce((count, item) => {
    if (!item || typeof item.kind !== 'string') return count
    return item.kind.trim().toLowerCase() === kind ? count + 1 : count
  }, 0)
}

function normalizeUsageResolution(value, knownValues = ['480p', '768p', '2k']) {
  const normalized = String(value ?? '').trim().toLowerCase()
  return knownValues.includes(normalized) ? normalized : null
}

function normalizeRequestBody(value, model) {
  const body = requireObject(value, 'request body')
  if (body.version != null && body.version !== 'video.v1') {
    throw new Error('version must be video.v1')
  }
  const prompt = requireNonEmptyString(body.prompt, 'prompt')
  validateMediaInputs(body.media_inputs)

  const requestBody = {
    ...body,
    version: 'video.v1',
    model,
    prompt
  }

  if (String(model).toLowerCase() === 'minimax-h3-lh') {
    delete requestBody.options
    delete requestBody.generate_audio
    delete requestBody.reference_image_count
    delete requestBody.image_count
    delete requestBody.video_count
    delete requestBody.audio_count
    delete requestBody.seconds
  }

  return requestBody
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
  const model = resolveUpstreamModel(ctx)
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

  if (status === 'queued') return { status: 'QUEUED' }
  if (status === 'in_progress') return { status: 'IN_PROGRESS' }
  if (status === 'completed') return { status: 'SUCCESS' }

  if (status === 'failed') {
    let reason = 'Video generation failed'
    if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string') {
      reason = data.error.message
    } else if (typeof data.message === 'string') {
      reason = data.message
    }
    return { status: 'FAILURE', reason }
  }

  if (status === 'cancelled' || status === 'canceled' || status === 'expired') {
    return { status: 'FAILURE', reason: 'Video task ' + status }
  }

  return { status: 'UNKNOWN' }
}

export function extractUsage(ctx) {
  const body = requireObject(ctx.requestBody, 'request body')
  validateMediaInputs(body.media_inputs)

  const model = String(ctx.model || body.model || '').trim().toLowerCase()
  const upstreamModel = typeof ctx.upstreamModel === 'string' ? ctx.upstreamModel.trim() : ''
  const profile = meta.usageProfiles.find((entry) => entry.models.includes(upstreamModel)) ||
    meta.usageProfiles.find((entry) => entry.models.includes(model))
  const resolution = normalizeUsageResolution(body.resolution, profile?.schema.resolution.enum)
  const usage = {
    image_count: countMediaInputs(body.media_inputs, 'image'),
    video_count: countMediaInputs(body.media_inputs, 'video'),
    audio_count: countMediaInputs(body.media_inputs, 'audio'),
    ...(resolution ? { resolution } : {})
  }
  if (profile?.schema.count) {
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

  return {
    url: trimTrailingSlash(ctx.baseUrl) + '/v1/videos/' + encodeURIComponent(ctx.upstreamTaskId) + '/content',
    method: ctx.clientRequest.method,
    headers: { Authorization: ctx.authHeader }
  }
}
