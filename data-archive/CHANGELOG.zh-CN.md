---
changelogVersion: 1
plugin: data-archive
version: "0.9.0"
locale: zh-CN
---
# Changelog

## [0.9.0]

### Added

- 可以分别启用或关闭日志和报告元数据，两项默认开启。

### Changed

- 将匹配的整条使用日志和插件报告分别保存到 `log_data` 和 `report_data`。

### Removed

- 移除了按字段名筛选元数据的配置。

### Migration

- 同时更新插件和配套代理。读取新归档元数据的脚本应改为读取 `log_data` 或 `report_data`。
