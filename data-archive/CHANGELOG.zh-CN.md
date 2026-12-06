---
changelogVersion: 1
plugin: data-archive
version: "0.7.4"
locale: zh-CN
---
# Changelog

## [0.7.4]

### Changed

- `meta.json` 在顶层合并匹配的 New API 使用日志字段，保留原字段名和值。同名字段以代理采集值为准，日志的 `request_id` 对应归档中的 `new_api_request_id`。
- 「归档字段」按原字段名筛选使用日志。留空时合并匹配日志的全部字段。代理始终保留采集元数据。
