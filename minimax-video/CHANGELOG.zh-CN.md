---
changelogVersion: 1
plugin: "sonvee_minimax-video"
version: "1.0.3"
locale: "zh-CN"
---
# Changelog

## [1.0.3]

### Added

- 新增只读路由，返回上游 New API 网关的模型列表。

## [1.0.2]

### Changed

- 保留 MiniMax H3 客户端模型，并记录当前上游能力说明。
- 支持 Base64 素材输入并透传文档规定的音轨生成选项。
- 支持 multipart 文件引用，且不校验素材 URL 的协议。
- 在请求上游前拒绝 MiniMax H3 不支持的首尾帧角色。
- 上游模型优先使用渠道配置，没有映射时回退到客户端模型名。
- 透传时长、分辨率、画幅和素材数量，不在插件中写死型号范围。
