---
changelogVersion: 1
plugin: data-archive
version: "0.9.2"
locale: zh-CN
---
# Changelog

## [0.9.2]

### Changed

- 将「归档报告元数据」放在「归档回调密钥」之前，后面依次显示「归档日志元数据」和「归档日志访问令牌」。

### Fixed

- 从 `report_data` 移除 HTTP 请求正文、响应正文和流式事件。归档的 HTTP 内容可在独立正文文件中查看。
