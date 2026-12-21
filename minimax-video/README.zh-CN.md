---
locale: zh-CN
---
# MiniMax 视频

MiniMax Video 将 New API 的 Task Plugin 渠道接入 `unify-video` 使用的归一化 `video.v1` 服务，仅提供 `MiniMax-H3` 客户端模型。

## 渠道配置

新建 **Task Plugin** 渠道并绑定 `sonvee_minimax-video`。

- 默认 Base URL 为 `https://api.yy2img.ai`。
- 渠道密钥会作为 `Authorization: Bearer <key>` 发送给上游。
- 默认上游模型名为 `MiniMax-H3`。如果服务使用映射后的模型 ID，可配置 `model_mapping`，例如 `MiniMax-H3 -> minimax-h3-lh`。

## 模型与接口

客户端使用 New API 的 OpenAI 兼容视频接口。

| 接口 | 模型 |
| --- | --- |
| `POST /v1/videos` | `MiniMax-H3` |
| `GET /v1/videos/{id}` | 查询任务状态 |
| `GET /v1/videos/{id}/content` | 下载生成视频 |

配置的上游服务需要在 Base URL 下实现 `POST /v1/videos`、`GET /v1/videos/{id}` 和 `GET /v1/videos/{id}/content`。

## 请求字段

发送 JSON 请求，`prompt` 不能为空，`duration_seconds` 必须为正整数。`resolution` 可选，传入时只能是 `480p` 或 `768p`。可选的 `aspect_ratio`、`media_inputs` 和 `options` 会通过归一化协议透传。每个 `media_inputs[].url` 都必须是非空字符串，插件不会限制其协议并会原样透传。具体支持哪些 URL 格式由上游服务决定。

## 计费

- 传入 `resolution` 时，上报所选的 `480p` 或 `768p` 条件。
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
    "resolution": "480p",
    "aspect_ratio": "16:9"
  }'
```

## 限制

插件接收 JSON 请求，并将归一化请求字段透传给上游服务。具体支持的时长、画幅和素材能力由上游决定。插件不会将 multipart 上传文件转换为上游素材 URL。
