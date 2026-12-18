---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.7"
locale: "zh-CN"
---
# Changelog

## [0.2.7]

### Changed

- 只保留 `480p`、`720p`、`768p`、`1080p` 和 `2k` 五个主流分辨率计费条件。
- 将插件数值计费项调整为参考图片、参考视频、参考音频和视频生成，并移除重复声明的加收费用字段。New API 自带的“加收费用”继续直接使用。
- 保留 `options.generate_audio` 作为透传请求选项，不将其作为计费维度。
- 将可选择的客户端模型预设扩充为 `seedance-2.5`、`seedance-2.5-flash`、`seedance-2.0`、`seedance-2.0-fast`、`seedance-2.0-mini`、`happywan`、`kling-4.5-preview`、`kling-4.5`、`minimax-h3`、`gemini-omni-1.2-flash`、`wan-3.0-video`、`happywan-prime` 和 `muse-video-2.0`，每个预设都可以分别映射到不同的上游模型 ID。
- 明确渠道 `model_mapping` 只负责路由，计费模式和表达式需在 New API 系统“模型定价”中配置。

### Migration

- 升级后请重新检查模型定价。插件字段只负责分辨率、参考图片、参考视频、参考音频和视频生成用量，加收费用使用 New API 原生字段配置。
- 后续需要增加可选择的客户端模型时，发布前要将名称加入 `meta.models` 和 OpenAI 视频协议模型列表。
