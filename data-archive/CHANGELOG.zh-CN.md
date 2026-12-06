---
changelogVersion: 1
plugin: data-archive
version: "0.6.0"
locale: zh-CN
---
# Changelog

## [0.6.0]

### Changed

- 在「请求摘要字段」中每行填写一个字段名即可筛选摘要。留空时展示所有已识别且有有效值的字段。此设置替代原有的两个摘要开关。

### Migration

- 重新打开并保存已有「数据归档」实例，清理旧的摘要开关。需要限制摘要范围时，填写「请求摘要字段」。
