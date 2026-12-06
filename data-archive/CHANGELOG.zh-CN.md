---
changelogVersion: 1
plugin: data-archive
version: "0.7.1"
locale: zh-CN
---
# Changelog

## [0.7.1]

### Changed

- 「摘要与归档字段」按原字段名精确筛选请求摘要和整个 `meta.json`。留空时保留所有有效字段，包括已采集的身份信息。

### Migration

- 同步更新插件和归档代理。检查已有名单并补上想保留的原字段名，例如归档使用的 `model_name` 和 `is_stream`。
