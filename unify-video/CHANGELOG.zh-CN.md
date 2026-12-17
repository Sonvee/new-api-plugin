---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.1"
locale: "zh-CN"
---
# Changelog

## [0.2.1]

### Changed

- 新增输出分辨率及统一的图片/视频/音频参考素材数量等任务计费用量事实。
- 保留 `options.generate_audio` 作为透传请求选项，不将其作为计费维度。
- 对自动分辨率和未识别分辨率使用明确的枚举值，便于管理员配置兜底价格，同时不限制请求字段。

### Migration

- 升级后请重新检查渠道提供方计费表达式，并按每个上游模型的实际规则配置所需的分辨率以及图片、视频、音频数量计费项。
