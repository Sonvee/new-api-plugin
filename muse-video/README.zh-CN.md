---
locale: zh-CN
---
# Muse Video

Muse Video 将 New API 的 Task Plugin 渠道接入 `video.v1` 归一化服务，提供 `muse-video-2.0`、`muse-video` 及其按次计费别名。

## 渠道配置

新建 **Task Plugin** 渠道并绑定 `sonvee_muse-video`。

- 默认 Base URL 为 `https://api.yy2img.ai`。
- 渠道密钥会作为 `Authorization: Bearer <key>` 发送给上游。
- 插件默认将 `muse-video-2.0-c` 发往上游的 `muse-video-2.0`，将 `muse-video-c` 发往上游的 `muse-video`。如果模型映射指向插件声明的模型，按映射目标的用量配置计费。

## 模型与接口

客户端通过 New API 视频接口提交 `video.v1` 归一化协议请求。

| 接口 | 模型 |
| --- | --- |
| `POST /v1/videos` | `muse-video-2.0`、`muse-video`、`muse-video-2.0-c`、`muse-video-c` |
| `GET /v1/videos/{id}` | 查询任务状态 |
| `GET /v1/videos/{id}/content` | 下载生成视频 |

配置的上游服务需要在 Base URL 下实现这三个接口。

## 请求字段

请求体只按文档中的 `video.v1` 归一化协议处理。协议字段包括 `model`、`prompt`、`duration_seconds`、`resolution`、`aspect_ratio`、`version`、`operation` 和 `media_inputs`。素材项使用文档定义的 `kind`、`role` 和对应素材来源字段。用户填写的协议值直接交给上游服务校验。

来自其他视频模型的字段，例如 `options`、`generate_audio`，以及顶层的 `reference_image_count`、`image_count`、`video_count`、`audio_count`、`seconds` 等计费用辅助字段，会在 Muse 请求发往上游前移除，因为这些字段不属于文档定义的 Muse 请求结构。

可以只传 `first_frame`。传入 `last_frame` 时须同时提供 `first_frame`。首尾帧请求省略 `aspect_ratio`，并与普通参考素材分开提交。插件支持 JSON 和 multipart 请求。multipart 请求将完整 JSON 放在 `payload` 字段，并在 `media_inputs[].file` 中引用对应的上传文件。

## 计费

- `muse-video-2.0` 和 `muse-video` 使用 `u("seconds")`，按请求中的 `duration_seconds` 计费。
- `muse-video-2.0-c` 和 `muse-video-c` 使用 `u("count")`，每次生成上报 `count: 1`，并将请求时长传给上游。
- `resolution` 在请求提供时上报对应分辨率。当前上游文档列出的分辨率为 `720p`。
- `image_count`、`video_count` 和 `audio_count` 统计 `media_inputs` 中对应类型的素材数量，首尾帧计入图片数量。

请在 New API 的“模型定价”中配置计费表达式和价格。

## 示例

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "muse-video-2.0",
    "prompt": "日出时分的宁静港口",
    "version": "video.v1",
    "duration_seconds": 5,
    "resolution": "720p",
    "aspect_ratio": "16:9"
  }'
```

## 限制

上游文档支持 4 至 60 秒、`720p`，最多 20 张参考图片、5 段参考视频和 5 段参考音频，参考素材总数最多 30 项。超过 30 秒的请求由上游自动拼接。内容校验和生成能力限制由上游服务负责。
