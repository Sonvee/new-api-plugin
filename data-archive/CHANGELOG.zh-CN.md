---
changelogVersion: 1
plugin: data-archive
version: "0.8.0"
locale: zh-CN
---
# Changelog

## [0.8.0]

### Changed

- 代理在写盘前应用「数据归档」面板的筛选条件。启用回调后，代理在内存暂存正文，归档时标记超出暂存上限的正文。

### Migration

- 插件和配套代理需一起更新。启用回调后，没有匹配回调的请求将跳过归档。
