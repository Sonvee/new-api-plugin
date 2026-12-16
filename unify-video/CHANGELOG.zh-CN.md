---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.1.0"
locale: "zh-CN"
---
# Changelog

## [0.1.0]

### Added

- 新增可复用的归一化 `video.v1` 上游视频 Task Plugin 渠道。
- 支持通过 New API 的 OpenAI 兼容视频接口创建任务、轮询任务并鉴权下载成片。
- 支持时长、分辨率、画幅、参考图片、参考视频、参考音频、首帧和尾帧输入。
- 已使用四个不同上游模型的文档验证相同的 `video.v1` 归一化协议，包括 `options.generate_audio` 等模型特定选项的透传。
- 通过 `seconds` 用量字段上报请求的视频时长，用于任务计费。
- 支持 Task Plugin 渠道直接服务任意遵循归一化视频协议的已配置上游模型 ID。
