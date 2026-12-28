---
locale: zh-CN
---
# MiniMax 视频

MiniMax Video 将 New API 的 Task Plugin 渠道接入 `unify-video` 使用的归一化 `video.v1` 服务。

## 渠道配置

新建 **Task Plugin** 渠道并绑定 `sonvee_minimax-video`。

- 默认 Base URL 为 `https://api.yy2img.ai`。
- 渠道密钥会作为 `Authorization: Bearer <key>` 发送给上游。
- 上游使用不同模型 ID 时，请在渠道里配置 `model_mapping`。默认向上游发送去掉 `-c` 后缀的基础模型 ID。

## 模型与接口

客户端使用 New API 的 OpenAI 兼容视频接口。

| 接口 | 模型 |
| --- | --- |
| `POST /v1/videos` | `minimax-h3`、`minimax-h3-768p`、`minimax-h3-2k`、`minimax-h3-c`、`minimax-h3-768p-c`、`minimax-h3-2k-c` |
| `GET /v1/videos/{id}` | 查询任务状态 |
| `GET /v1/videos/{id}/content` | 下载生成视频 |

配置的上游服务需要在 Base URL 下实现 `POST /v1/videos`、`GET /v1/videos/{id}` 和 `GET /v1/videos/{id}/content`。

## 请求字段

发送 JSON 请求时，`prompt` 不能为空，请按上游型号文档填写 `video.v1` 归一化字段。`duration_seconds`、`resolution`、`aspect_ratio` 和素材字段会按原值透传。素材项支持非空 `url` 或原始 `base64` 字段，Base64 可附带 `mime_type`。插件不会校验 URL 协议。插件只检查归一化素材的类型、角色和来源字段结构，素材数量及时长等能力限制由上游处理。

本地文件可通过 `multipart/form-data` 上传。表单中使用一个 `payload` 字段放完整 JSON 请求，并为每个 `media_inputs[].file` 填写的名称添加一个文件字段。网关会在上游 JSON 请求中将文件引用转换为 Data URL。发送本地素材时请带上 `version: "video.v1"`。

## 计费

- 请求提供的 `resolution` 在模型用量配置中列出时才上报。
- 基础模型将请求的 `duration_seconds` 上报为 `seconds`，用 `u("seconds")` 按秒计费。
- 带 `-c` 后缀的模型每个任务上报 `count: 1`，用 `u("count")` 按次计费。
- `image_count`、`video_count` 和 `audio_count` 统计 `media_inputs` 中对应类型的素材项数量。

请在 New API 的“模型定价”中分别配置各模型的计费表达式和价格。客户端模型或映射后的上游模型使用按条 profile 时，插件会上报 `count`。即使将 `-c` 客户端别名映射到对应基础模型，插件仍会根据客户端 profile 上报 `count: 1`，因此 `u("count")` 可正常取值。未配置渠道模型映射时，插件会在发送上游请求时去掉 `-c`。

接入文档中的固定 768p 型号时，使用 `minimax-h3-768p-c` 和 `u("count")`。默认情况下，上游收到的模型 ID 为 `minimax-h3-768p`。上游支持 4 至 15 秒，最多 9 张参考图和 3 段参考音频，并按条收取固定费用，参考素材包含在单条费用内。

## 示例

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "minimax-h3-768p-c",
    "prompt": "日出时分，安静的湖面",
    "duration_seconds": 5,
    "resolution": "768p",
    "aspect_ratio": "16:9"
  }'
```

## 限制

插件接收 JSON 和 multipart 请求。每个 multipart 文件字段名必须唯一，并在 `payload` JSON 中由 `media_inputs[].file` 引用。具体的时长、分辨率、画幅和素材能力由上游决定。
