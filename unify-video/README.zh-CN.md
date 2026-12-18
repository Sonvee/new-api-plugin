---
locale: zh-CN
---
# 统一视频

统一视频把 New API 的 Task Plugin 渠道接到实现归一化 `video.v1` 协议的第三方视频服务。

## 渠道配置

新建 **Task Plugin** 渠道并绑定 `sonvee_unify-video`。

- 默认 Base URL 为 `https://api.yy2img.ai`。
- 渠道密钥会作为 `Authorization: Bearer <key>` 发送给上游。
- 插件预设了这些可选择的客户端模型名：`seedance-2.5`、`seedance-2.5-flash`、`seedance-2.0`、`seedance-2.0-fast`、`seedance-2.0-mini`、`happywan`、`kling-4.5-preview`、`kling-4.5`、`minimax-h3`、`gemini-omni-1.2-flash`、`wan-3.0-video`、`happywan-prime`、`muse-video-2.0`。New API 根据这个列表提供渠道模型选项。计费字段来自 `usageSchema`，需要在系统“模型定价”中配置。
- 在 `model_mapping` 中把每个客户端名称映射到上游模型 ID，例如 `minimax-h3 -> minimax-h3-lh`、`wan-3.0-video -> 官网GW-低价-wan-3.0`。
- 每个已声明客户端模型的计费模式与表达式，需要在 New API 的“模型定价”中分别配置。渠道模型映射只负责路由，不会选择计费表达式。
- 客户端调用任一已声明的客户端模型名时，New API 会把映射目标放入 `ctx.upstreamModel`，插件将其作为上游请求的 `model` 字段发送。
- 如果要增加可选择的客户端模型及其定价项，需要把名称同时加入 `meta.models` 和 `openai_video` 协议的 `models`，再发布新插件版本。对应的上游模型 ID 仍通过渠道 `model_mapping` 配置。
- 插件不维护上游模型白名单，只要模型实现相同的归一化协议，就可以通过同一个渠道使用。
- 随仓库附带的四个模型文档只用于验证归一化协议的一致性。模型自身的时长、分辨率、素材数量和其他能力限制仍由上游服务决定。

New API 会把客户端调用的名称放在 `ctx.model`，用于计价和显示，并把 `model_mapping` 配置的目标名称放在 `ctx.upstreamModel`。插件使用映射后的名称填写上游请求的 `model` 字段，因此每个已声明的客户端模型名都可以映射到不同上游模型。

## 网关接口

客户端使用 OpenAI 兼容的视频接口：

`POST /v1/videos`

任务创建后可通过 New API 查询与下载：

- `GET /v1/videos/{id}`
- `GET /v1/videos/{id}/content`

New API 负责公开任务 ID、轮询、鉴权、任务存储、计费和成片下载地址。插件负责向上游归一化接口提交和查询任务。

## 请求字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `model` | 是 | 渠道中配置的客户端模型名 |
| `prompt` | 是 | 视频提示词 |
| `duration_seconds` | 是 | 正整数时长，具体支持范围由所选上游模型决定 |
| `resolution` | 否 | 由所选上游模型支持的归一化画质字符串 |
| `aspect_ratio` | 否 | 由所选上游模型支持的归一化画幅字符串 |
| `media_inputs` | 否 | 归一化素材数组，支持的 kind、role 和数量由所选上游模型决定 |

归一化请求中的其他字段会继续透传给上游，因此不同模型新增的归一化字段无需在插件中逐个写死。`options` 也会整体透传，例如文档中的 `options.generate_audio`。

每个 `media_inputs` 项至少包含非空的 `kind`、`role` 和 HTTPS `url`。当前四份文档已经出现 `image`、`video`、`audio`，以及 `reference`、`audio_reference`、`first_frame`、`last_frame` 等取值。插件不对这些值建立模型白名单，以便其他遵循同一归一化协议的模型扩展素材类型或角色。

插件不限制参考图片、参考视频、参考音频或首尾帧的数量。不同模型支持 9 张、10 张或其他数量时，由调用方按目标模型能力提交，上游负责最终校验。

插件始终向上游发送 `version: "video.v1"`。

## 计费

插件会为每个任务上报以下用量事实：

- `image_count` 统计 `media_inputs` 中的参考图片数量，其中也包含首帧图和尾帧图。
- `video_count` 统计 `media_inputs` 中的参考视频数量。
- `audio_count` 统计 `media_inputs` 中的参考音频数量。
- `seconds` 是请求中的 `duration_seconds`。

当 `resolution` 是 `480p`、`720p`、`768p`、`1080p` 或 `2k` 时，插件会把它作为计费条件上报。省略分辨率或传入其他分辨率仍然可以正常请求，上游字段会继续透传，但不会产生分辨率计费事实。

计费表达式可使用 `image_count`、`video_count`、`audio_count` 和 `seconds` 这几个用量字段，分别统计参考图片、参考视频、参考音频和视频生成用量。其中 `image_count` 统一统计普通参考图、首帧图和尾帧图。New API 计费界面自带的“加收费用”继续直接使用，无需由插件额外声明。

插件只上报用量事实，不直接设置价格。管理员可在 New API 的“模型定价”中为每个已声明的客户端模型分别设置计费模式和用量表达式。同一个客户端模型被多个渠道使用时，即使映射到不同上游模型，这些渠道也不会因此获得彼此独立的表达式。New API 的插件提供方覆盖项按“插件 + 模型”区分，因此同一插件模型需要按渠道分别计价时，还需要网关支持渠道级覆盖。

## 示例

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "wan-3.0-video",
    "prompt": "清晨湖面，一只纸船缓缓漂过。",
    "duration_seconds": 5,
    "resolution": "1080p",
    "aspect_ratio": "16:9"
  }'
```

参考图示例：

```json
{
  "model": "wan-3.0-video",
  "prompt": "保持纸船纹理，让它穿过石桥。",
  "duration_seconds": 6,
  "resolution": "720p",
  "aspect_ratio": "16:9",
  "media_inputs": [
    {
      "kind": "image",
      "role": "reference",
      "url": "https://media.example.org/boat.jpg"
    }
  ]
}
```

上游特定选项示例：

```json
{
  "model": "wan-3.0-video",
  "prompt": "一只纸船缓缓漂过安静的湖面。",
  "duration_seconds": 6,
  "resolution": "768p",
  "aspect_ratio": "16:9",
  "options": {
    "generate_audio": false
  }
}
```

## 上游协议

上游服务需要在配置的 Base URL 下提供：

- `POST /v1/videos`
- `GET /v1/videos/{id}`
- `GET /v1/videos/{id}/content`

创建响应必须返回包含非空 `id` 的 JSON。查询响应的 `status` 支持 `queued`、`in_progress`、`completed` 和 `failed`。插件也会把 `cancelled`、`canceled` 和 `expired` 视为失败。未知状态会返回 `UNKNOWN`，由 New API 按轮询失败策略处理。

成片接口可以直接返回视频二进制，也可以返回同源重定向。New API 下载成片时会携带渠道鉴权。

## 限制

当前版本接受 JSON 视频创建请求。素材必须是可读取的 HTTPS URL。插件当前不会把 multipart 上传文件转换为上游 URL。
