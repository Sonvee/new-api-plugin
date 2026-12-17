---
locale: zh-CN
---
# 统一视频

统一视频把 New API 的 Task Plugin 渠道接到实现归一化 `video.v1` 协议的第三方视频服务。

## 渠道配置

新建 **Task Plugin** 渠道并绑定 `sonvee_unify-video`。

- 默认 Base URL 为 `https://api.yy2img.ai`。
- 渠道密钥会作为 `Authorization: Bearer <key>` 发送给上游。
- 插件 manifest 只声明一个内部路由锚点 `unify-video`，用于让 New API 识别该 Task Plugin 能处理视频请求。
- 在渠道的模型列表中填写你实际要对外使用的模型名，例如 `官网GW-低价-wan-3.0`、`kling-video-v4-1080p` 或其他模型。
- 在渠道的 `model_mapping` 中把这些模型名映射到 `unify-video`。例如把 `官网GW-低价-wan-3.0` 映射为 `unify-video`。
- 插件收到请求后会识别这种路由映射，并把客户端原始模型名重新写入上游请求的 `model` 字段，因此无需把几十或几百个真实模型写进 `meta.models`。
- 插件不维护上游模型白名单，只要模型实现相同的归一化协议，就可以通过同一个渠道使用。
- 随仓库附带的四个模型文档只用于验证归一化协议的一致性。模型自身的时长、分辨率、素材数量和其他能力限制仍由上游服务决定。

推荐的配置方式是让渠道中的真实模型名映射到 `unify-video`。例如 `官网GW-低价-wan-3.0 -> unify-video`。New API 会把客户端请求的真实模型名保留在 `ctx.model`，把路由锚点放在 `ctx.upstreamModel`。插件检测到这种映射后，会把 `ctx.model` 作为上游请求的 `model` 字段发送，因此客户端和第三方站点都继续使用真实模型名。插件也兼容原来的反向映射方式，即 `unify-video -> 真实上游模型 ID`。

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

- `seconds` 是请求中的 `duration_seconds`。
- `resolution` 在请求省略 `resolution` 时为 `auto`。常见分辨率会归一为独立枚举值，包括 `360p`、`480p`、`540p`、`576p`、`720p`、`768p`、`1080p`、`1440p`、`2k`、`2160p` 和 `4k`，其他分辨率使用 `other`。这只影响计费事实，不限制请求中可传的分辨率字符串。
- `image_count`、`video_count`、`audio_count` 分别统计 `media_inputs` 中对应类型的素材数量。图片数量包含参考图、首帧图和尾帧图。
- `media_count` 统计 `media_inputs` 的全部条目，也包含未来协议扩展的其他素材类型。
- `reference_image_count`、`reference_video_count`、`reference_audio_count` 分别统计普通参考图、参考视频和参考音频，便于某些模型只对这些素材单独加价。
- `first_frame_count` 和 `last_frame_count` 分别统计首帧、尾帧图片，避免把它们和普通参考图强制使用同一个价格。
- `generate_audio` 分为 `unspecified`、`enabled`、`disabled`。这样没有传 `options.generate_audio` 时不会被误认为关闭音轨，也可以让需要区分音轨价格的模型按明确开启或关闭状态计费。

请根据实际模型使用的计费规则配置渠道提供方表达式。任务计费编辑器可以先按 `resolution` 创建不同分辨率档位，再把 `u("seconds")` 与素材数量字段组合。比如一个模型可以按 480p、720p、1080p 分别设置不同的每秒单价，再额外叠加 `u("reference_image_count")`、`u("reference_video_count")` 或 `u("reference_audio_count")`。只按时长收费的模型仍然只需要使用 `u("seconds")`。

插件不设置价格，也不施加模型专属的素材数量限制。每个已配置模型和渠道提供方的表达式由网关管理员单独设置。

## 示例

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "unify-video",
    "prompt": "清晨湖面，一只纸船缓缓漂过。",
    "duration_seconds": 5,
    "resolution": "1080p",
    "aspect_ratio": "16:9"
  }'
```

参考图示例：

```json
{
  "model": "unify-video",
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
  "model": "unify-video",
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
