---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.0"
locale: "zh-CN"
---
# Changelog

## [0.2.0]

### Changed

- 新增输出分辨率、素材总数、普通参考素材数量、首尾帧数量及生成音轨状态等任务计费用量事实。
- 对自动分辨率和未识别分辨率使用明确的枚举值，便于管理员配置兜底价格，同时不限制请求字段。

### Migration

- 升级后请重新检查渠道提供方计费表达式，并按每个上游模型的实际规则配置所需的分辨率和素材数量计费项。
