---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.4"
locale: "zh-CN"
---
# Changelog

## [0.2.4]

### Changed

- 只保留 `480p`、`720p`、`768p`、`1080p` 和 `2k` 五个主流分辨率计费条件。
- 将插件数值计费项调整为参考图片、参考视频、参考音频和视频生成，并移除重复声明的加收费用字段。New API 自带的“加收费用”继续直接使用。
- 保留 `options.generate_audio` 作为透传请求选项，不将其作为计费维度。
- 渠道模型列表中的客户端名称均可使用，并将各自 `model_mapping` 的目标作为上游模型 ID 发送。

### Migration

- 升级后请重新检查渠道提供方计费配置。插件字段只负责分辨率、参考图片、参考视频、参考音频和视频生成用量，加收费用使用 New API 原生字段配置。
- 在渠道模型列表中添加客户端名称，并在 `model_mapping` 中配置对应的上游模型 ID。
