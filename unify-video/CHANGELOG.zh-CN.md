---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.2"
locale: "zh-CN"
---
# Changelog

## [0.2.2]

### Changed

- 只保留 `480p`、`720p`、`768p`、`1080p` 和 `2k` 五个主流分辨率计费条件。
- 将数值计费项顺序调整为图片、视频、音频、秒数和任务加收费用。
- 保留 `options.generate_audio` 作为透传请求选项，不将其作为计费维度。

### Migration

- 升级后请重新检查渠道提供方计费表达式，并按每个上游模型的实际规则配置分辨率、素材数量、秒数和加收费用。
