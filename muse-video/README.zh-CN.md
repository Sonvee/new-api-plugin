---
locale: zh-CN
---
# Muse Video

Muse Video 将 New API 的 Task Plugin 渠道接入 `video.v1` 归一化服务，提供 `muse-video-2.0` 模型。

## 渠道配置

新建 **Task Plugin** 渠道并绑定 `sonvee_muse-video`。

- 默认 Base URL 为 `https://api.yy2img.ai`。
- 渠道密钥会作为 `Authorization: Bearer <key>` 发送给上游。
- 仅在上游模型名称不同于 `muse-video-2.0` 时配置模型映射。

## 模型与接口

客户端使用 New API 的 OpenAI 兼容视频接口。

| 接口 | 模型 |
| --- | --- |
| `POST /v1/videos` | `muse-video-2.0` |
| `GET /v1/videos/{id}` | 查询任务状态 |
| `GET /v1/videos/{id}/content` | 下载生成视频 |

配置的上游服务需要在 Base URL 下实现这三个接口。

## 请求字段

OpenAI 兼容请求支持 `prompt`、`duration`、`resolution`、`ratio`、`referenceImages`、`referenceVideos`、`referenceAudios`、`first_image` 和 `last_image`。插件会在提交前将这些字段转换为 `video.v1` 的 `duration_seconds`、`aspect_ratio` 和 `media_inputs`，并将用户填写的值交给上游服务校验。

上游文档将首尾帧描述为成对填写且省略画幅，并规定了参考素材的组合方式。插件不在本地执行这些能力限制。插件支持 JSON 和 multipart 请求。multipart 请求将完整 JSON 放在 `payload` 字段，并在 `media_inputs[].file` 中引用对应的上传文件。

## 计费

- `seconds` 是请求中的 `duration_seconds`，请按秒配置模型价格。
- `resolution` 在请求提供时上报对应分辨率。当前上游文档列出的分辨率为 `720p`。
- `image_count`、`video_count` 和 `audio_count` 统计 `media_inputs` 中对应类型的素材数量，首尾帧计入图片数量。

插件只上报用量事实。请在 New API 的“模型定价”中为 `muse-video-2.0` 配置计费表达式和价格。

## 示例

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "muse-video-2.0",
    "prompt": "日出时分的宁静港口",
    "duration": 5,
    "resolution": "720p",
    "ratio": "16:9"
  }'
```

## 限制

上游文档支持 4 至 60 秒、`720p`，最多 20 张参考图片、5 段参考视频和 5 段参考音频，参考素材总数最多 30 项。超过 30 秒的请求由上游自动拼接。内容校验和生成能力限制由上游服务负责。
