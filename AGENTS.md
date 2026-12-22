# AGENTS.md

## Skills

- 开发、调试、测试或发布 New API 插件时，用户明确指定使用 `.agents\skills\newapi-plugin-dev` 中的 `newapi-plugin-dev` skill 时，AI 需要遵循其中的工作流与约束。
- 非 New API 插件禁止使用 `newapi-plugin-dev` skill。
- 不运行官方 new-api plugin lint，new-api CLI，Docker daemon。

## GitHub 身份信息

- GitHub 用户名为 `Sonvee`。编写 New API 插件时，如需生成社区插件 `meta.key`、作者信息、仓库路径或发布资料，应使用该用户名。

## 文件编码与换行规范

- 项目文本文件统一使用 UTF-8 无 BOM 编码。编辑现有文本文件时，必须确保保存结果仍为 UTF-8 无 BOM，不得写入 BOM、乱码或发生意外编码转换。
- Windows 文本文件若使用 CRLF，写入时必须确保每个换行仅为 `\r\n`，严禁生成 `\r\r\n`（CRCRLF）或混用异常行尾。
- 使用文本替换工具修改包含换行的内容时，不得在已有 `\r` 的基础上再次拼接 `\r\n`。优先使用工具对换行的原生处理，并在必要时用原始字节或十六进制视图检查实际行尾。

## apply_patch 使用规范

- 使用 `apply_patch` 时，补丁控制标记（如 `*** Begin Patch`、`*** End Patch`）必须独占一行，不得添加 `+` 或 `-` 前缀；仅实际新增或删除的文件内容行使用相应前缀。
- 遇到补丁结构错误时，先检查控制标记与内容行前缀，再判断工具或环境问题。
