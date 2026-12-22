---
locale: zh-CN
---
# MiniMax 视频

MiniMax Video 将 New API 的 Task Plugin 渠道接入 `unify-video` 使用的归一化 `video.v1` 服务，仅提供 `MiniMax-H3` 客户端模型。

## 渠道配置

新建 **Task Plugin** 渠道并绑定 `sonvee_minimax-video`。

- 默认 Base URL 为 `https://api.yy2img.ai`。
- 渠道密钥会作为 `Authorization: Bearer <key>` 发送给上游。
- 上游模型 ID 由渠道的 `model_mapping` 或其他上游模型配置提供。没有显式映射时，插件透传 `MiniMax-H3` 客户端模型名。

## 模型与接口

客户端使用 New API 的 OpenAI 兼容视频接口。

| 接口 | 模型 |
| --- | --- |
| `POST /v1/videos` | `MiniMax-H3` |
| `GET /v1/videos/{id}` | 查询任务状态 |
| `GET /v1/videos/{id}/content` | 下载生成视频 |
| `GET /v1/upstream/models` | 查询上游 New API 网关提供的模型 |

配置的上游服务需要在 Base URL 下实现 `POST /v1/videos`、`GET /v1/videos/{id}` 和 `GET /v1/videos/{id}/content`。
模型列表路由会携带上游渠道鉴权信息请求上游 New API 的 `GET /v1/models`，并返回其 OpenAI 兼容模型列表。

## 请求字段

发送 JSON 请求，`prompt` 不能为空。`duration_seconds`、`resolution`、`aspect_ratio` 和 `options.generate_audio` 会按原值透传，由上游决定接受哪些值。素材项支持非空 `url` 或原始 `base64` 字段，Base64 可附带 `mime_type`。插件不会校验 URL 协议。插件只检查归一化素材的类型、角色和来源字段结构，素材数量及时长等能力限制由上游处理。

本地文件可通过 `multipart/form-data` 上传。表单中使用一个 `payload` 字段放完整 JSON 请求，并为每个 `media_inputs[].file` 填写的名称添加一个文件字段。网关会在上游 JSON 请求中将文件引用转换为 Data URL。发送本地素材时请带上 `version: "video.v1"`。

## 计费

- 传入 `resolution` 时，上报所选的 `480p` 或 `768p` 值。
- `seconds` 是请求中的 `duration_seconds`。
- `image_count`、`video_count` 和 `audio_count` 统计 `media_inputs` 中对应类型的素材项数量。

插件只上报用量事实。请在 New API 的“模型定价”中为 `MiniMax-H3` 配置计费表达式和价格。

## 示例

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "MiniMax-H3",
    "prompt": "日出时分，安静的湖面",
    "duration_seconds": 5,
    "resolution": "768p",
    "aspect_ratio": "16:9"
  }'
```

## 限制

插件接收 JSON 和 multipart 请求。每个 multipart 文件字段名必须唯一，并在 `payload` JSON 中由 `media_inputs[].file` 引用。具体的时长、分辨率、画幅和素材能力由上游决定。
