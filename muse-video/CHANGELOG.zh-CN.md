---
changelogVersion: 1
plugin: "sonvee_muse-video"
version: "1.0.0"
locale: "zh-CN"
---
# Changelog

## [1.0.0]

### Added

- 通过 New API 的 OpenAI 兼容视频接口生成 `muse-video-2.0` 视频。
- 将时长、画幅、参考素材和首尾帧字段转换为 `video.v1` 归一化请求。
- 支持 JSON 与 multipart 素材、任务轮询和鉴权视频下载。
