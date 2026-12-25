const imageCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Reference image unit price', zh: '参考图片单价' }
}

const videoCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Reference video unit price', zh: '参考视频单价' }
}

const audioCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Reference audio unit price', zh: '参考音频单价' }
}

const secondsUsage = {
  type: 'number',
  unit: 'second',
  description: { en: 'Video generation unit price per second', zh: '视频生成单价（按秒）' }
}

const generationCountUsage = {
  type: 'number',
  unit: 'count',
  description: { en: 'Video generation unit price per video', zh: '视频生成单价（按条）' }
}

export const meta = {
  apiVersion: 1,
  key: 'sonvee_jw-video',
  name: { en: 'Jianwei Video', zh: '见微视频' },
  version: '1.1.5',
  author: { name: 'Sonvee', url: 'https://github.com/Sonvee' },
  description: {
    en: 'Video generation via the Jianwei Video API',
    zh: '通过见微视频接口生成视频'
  },
  baseUrl: 'https://transefr.api.g7zy.com',
  models: [
    'jw-happywan',
    'jw-happywan-c',
    'seedance_v2.6',
    'seedance_v2.6-c',
    'seedance_v2.5',
    'seedance_v2.5-c',
    'seedance_v2.5_full',
    'seedance_v2.5_full-c',
    'seedance_v2.0_fast',
    'seedance_v2.0_fast-c'
  ],
  fetchMode: 'per_task',
  protocols: ['openai_video'],
  auth: 'api_key',
  // Keep HappyWan on the default schema so an explicit jw-happywan-c → jw-happywan
  // channel mapping can fall back to the client model's per-video profile.
  usageSchema: {
    resolution: {
      enum: ['480p', '720p', '1080p'],
      description: { en: 'Video resolution', zh: '视频分辨率' }
    },
    seconds: secondsUsage,
    image_count: imageCountUsage,
    video_count: videoCountUsage,
    audio_count: audioCountUsage
  },
  usageExamples: [
    {
      label: '5-second 720p video with references',
      facts: { resolution: '720p', seconds: 5, image_count: 2, video_count: 1, audio_count: 1 }
    }
  ],
  usageProfiles: [
    {
      models: ['jw-happywan-c'],
      schema: {
        resolution: {
          enum: ['480p', '720p', '1080p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        count: generationCountUsage,
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage
      },
      examples: [
        {
          label: 'One 1080p video with references',
          facts: { resolution: '1080p', count: 1, image_count: 2, video_count: 1, audio_count: 1 }
        }
      ]
    },
    {
      models: ['seedance_v2.6', 'seedance_v2.5', 'seedance_v2.5_full'],
      schema: {
        resolution: {
          enum: ['720p', '1080p', '2k', '4k'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        seconds: secondsUsage,
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage
      },
      examples: [
        {
          label: '5-second 720p video with references',
          facts: { resolution: '720p', seconds: 5, image_count: 2, video_count: 1, audio_count: 1 }
        }
      ]
    },
    {
      models: ['seedance_v2.6-c', 'seedance_v2.5-c', 'seedance_v2.5_full-c'],
      schema: {
        resolution: {
          enum: ['720p', '1080p', '2k', '4k'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        count: generationCountUsage,
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage
      },
      examples: [
        {
          label: 'One 1080p video with references',
          facts: { resolution: '1080p', count: 1, image_count: 2, video_count: 1, audio_count: 1 }
        }
      ]
    },
    {
      models: ['seedance_v2.0_fast'],
      schema: {
        resolution: {
          enum: ['720p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        seconds: secondsUsage,
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage
      },
      examples: [
        {
          label: '5-second 720p video with references',
          facts: { resolution: '720p', seconds: 5, image_count: 2, video_count: 1, audio_count: 1 }
        }
      ]
    },
    {
      models: ['seedance_v2.0_fast-c'],
      schema: {
        resolution: {
          enum: ['720p'],
          description: { en: 'Video resolution', zh: '视频分辨率' }
        },
        count: generationCountUsage,
        image_count: imageCountUsage,
        video_count: videoCountUsage,
        audio_count: audioCountUsage
      },
      examples: [
        {
          label: 'One 720p video with references',
          facts: { resolution: '720p', count: 1, image_count: 2, video_count: 1, audio_count: 1 }
        }
      ]
    }
  ]
}

const submitFields = [
  'prompt',
  'seconds',
  'ratio',
  'aspect_ratio',
  'size',
  'resolution',
  'files',
  'images',
  'max_cost'
]

const referenceCountFields = new Map([
  ['image', 'image_count'],
  ['video', 'video_count'],
  ['audio', 'audio_count']
])

// New API's limit for one count usage fact.
const maxUsageCount = 128

function requireObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(label + ' must be a JSON object')
  }
  return value
}

function videosUrl(baseUrl) {
  return baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '') + '/v1/videos'
}

function contentUrl(data) {
  return data?.content_url || data?.download_url
}

function billingModeForModel(model) {
  return /-c$/i.test(model) ? 'per_video' : 'per_second'
}

export const protocols = {
  openai_video: {
    decodeRequest(ctx) {
      if (ctx.body.kind !== 'json') {
        throw new Error('JSON body required')
      }
      const requestBody = requireObject(ctx.body.value, 'Request body')
      return { kind: 'submit', model: ctx.model, action: 'video', requestBody }
    },

    render(ctx, task) {
      return task.data || {}
    }
  }
}

export function buildSubmitRequest(ctx) {
  const request = requireObject(ctx.requestBody, 'Request body')
  const model = ctx.model || request.model
  const billingMode = billingModeForModel(model)
  const upstreamModel = ctx.upstreamModel || model
  const body = {
    model: billingMode === 'per_video' && upstreamModel === model ? model.slice(0, -2) : upstreamModel,
    billing_mode: billingMode
  }
  for (const field of submitFields) {
    if (request[field] !== undefined) {
      body[field] = request[field]
    }
  }

  const idempotencyKey = ctx.requestHeaders?.['Idempotency-Key'] || ctx.publicTaskId
  if (!idempotencyKey) {
    throw new Error('An Idempotency-Key or New API public task ID is required')
  }

  return {
    url: videosUrl(ctx.baseUrl),
    method: 'POST',
    headers: {
      Authorization: ctx.authHeader,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey
    },
    body
  }
}

export function parseSubmitResponse(ctx, response) {
  const body = requireObject(response.body, 'Submit response')
  if (typeof body.id !== 'string' || !body.id.trim()) {
    throw new Error('Jianwei submit response is missing the task id')
  }
  return { taskId: body.id, taskData: body }
}

export function buildQueryRequest(ctx) {
  return {
    url: videosUrl(ctx.baseUrl) + '/' + encodeURIComponent(ctx.taskId),
    method: 'GET',
    headers: { Authorization: ctx.authHeader }
  }
}

export function parseTaskResult(ctx, body) {
  const data = requireObject(body, 'Query response')
  switch (data.status) {
    case 'processing':
      return { status: 'IN_PROGRESS' }
    case 'completed': {
      const url = contentUrl(data)
      return url ? { status: 'SUCCESS', url } : { status: 'SUCCESS' }
    }
    case 'failed':
    case 'cancelled':
      return {
        status: 'FAILURE',
        reason: data.error_message || data.error_code || 'Jianwei video task ' + data.status
      }
    default:
      return { status: 'UNKNOWN' }
  }
}

function addVideoUsage(usage, data, model, upstreamModel) {
  const profiles = meta.usageProfiles
  const profile = profiles.find(profile => profile.models.includes(upstreamModel)) ||
    profiles.find(profile => profile.models.includes(model))
  const schema = profile?.schema || meta.usageSchema
  const resolution = typeof data.resolution === 'string' ? data.resolution.toLowerCase() : ''
  if (schema.resolution.enum.includes(resolution)) {
    usage.resolution = resolution
  }
  // Leave out values the host would reject as usage facts. The request still goes upstream.
  if (
    billingModeForModel(model) === 'per_second' &&
    Number.isFinite(data.seconds) &&
    data.seconds >= 0 &&
    data.seconds <= 3600
  ) {
    usage.seconds = data.seconds
  }
  return usage
}

function referenceTypeFromName(value) {
  if (typeof value !== 'string') return undefined

  const name = value.trim()
  if (/\.(?:png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(name)) return 'image'
  if (/\.(?:mp4|mov|m4v|webm|mkv|avi)$/i.test(name)) return 'video'
  if (/\.(?:mp3|wav)$/i.test(name)) return 'audio'
  if (/\.(?:txt|md)$/i.test(name)) return 'text'
}

function addReferenceUsage(usage, references, types, defaultType) {
  if (!Array.isArray(references)) return

  for (const [index, reference] of references.entries()) {
    const url = typeof reference?.url === 'string' ? reference.url.trim() : ''
    const fileId = typeof reference?.file_id === 'string' ? reference.file_id.trim() : ''
    if (!url && !fileId) continue

    const path = url.replace(/^https?:\/\/[^/?#]*/i, '').split(/[?#]/, 1)[0]
    const hintedType = types[index]
    const type = referenceTypeFromName(reference.name) ||
      referenceTypeFromName(path) ||
      (referenceCountFields.has(hintedType) ? hintedType : defaultType)
    const field = referenceCountFields.get(type)
    if (field) {
      usage[field] = Math.min(usage[field] + 1, maxUsageCount)
    }
  }
}

export function extractUsage(ctx) {
  const request = requireObject(ctx.requestBody, 'Request body')
  const model = ctx.model || request.model
  const usage = { image_count: 0, video_count: 0, audio_count: 0 }
  if (billingModeForModel(model) === 'per_video') usage.count = 1

  // The canvas provides file types in request order, including for opaque file IDs.
  const typeHeader = ctx.requestHeaders?.['X-Jw-Reference-Types']
  const types = typeof typeHeader === 'string'
    ? typeHeader.split(',').map(type => type.trim().toLowerCase())
    : []
  const fileTypes = types.length === request.files?.length ? types : []
  addReferenceUsage(usage, request.files, fileTypes)
  addReferenceUsage(usage, request.images, [], 'image')

  return addVideoUsage(usage, request, model, ctx.upstreamModel)
}

export function extractUsageOnComplete(ctx, result, data) {
  // Completion facts overlay the submitted reference counts.
  return addVideoUsage({}, requireObject(data, 'Completed response'), ctx.model, ctx.upstreamModel)
}

export function listArtifacts(task) {
  if (task.status !== 'SUCCESS' || !contentUrl(task.data)) {
    return []
  }
  return [{ key: 'video', type: 'video', mimeType: 'video/mp4' }]
}

export function buildContentRequest(ctx) {
  const url = contentUrl(ctx.data)
  if (ctx.artifactKey !== 'video' || !url) {
    throw new Error('artifact_not_found')
  }
  return { url, method: ctx.clientRequest.method, credentialless: true }
}
