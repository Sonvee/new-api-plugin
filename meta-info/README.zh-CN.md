---
locale: zh-CN
---
# 请求参数详情

这是一个 New API 请求处理插件。它在客户端请求进入网关时读取常用参数，把摘要和该次调用一起显示在「使用日志 → 请求处理」。

## 1. 看懂插件入口

[plugin.js](./plugin.js) 是上传用的完整文件，无需安装依赖、打包或编译。

- `meta` 声明插件标识、版本和介绍。`optional: true` 让网关在已加载的插件实例运行失败时跳过它。
- `ingress(ctx, req)` 读取原协议的请求体。它返回 `{ action: 'continue', notice, findings }`。网关放行请求，并把摘要和识别到的参数项数保存到同一条日志。若前面的入口插件改过请求体，这个插件读到的是改动后的值。
- 参数选择集中在 `ingress`。在 `tuning` 中加一个数字字段即可记录它，例如 `top_logprobs: body.top_logprobs`。数字字段必须是 JSON 数字，布尔字段也按实际类型读取。

接口细节参见 [官方 Request processing part](https://github.com/QuantumNous/new-api-plugins/blob/main/docs/plugin-api/v1.md#request-processing-part)。

## 2. 上传并添加实例

后台菜单和试运行说明参见 [New API 请求处理文档](https://docs.newapi.ai/zh/docs/guide/feature-guide/admin/request-processing)。

1. 确认网关支持请求处理插件。New API `v1.0.0-rc.50` 引入了请求处理功能。本插件用 `v1.0.0-rc.52` 的官方 CLI 通过验证。
2. 用 Root 账号打开插件管理，选择「上传插件」，上传最新版 `plugin.js` 并启用。如果已经安装过该插件，在插件管理确认当前启用版本为 `0.1.2`。
3. 在「请求处理」里添加一个实例，选择「请求参数详情」。可以先选测试分组，或者只填一个测试模型。需要覆盖所有匹配的转发请求时，将「用在哪里」设为「所有请求」，将模型范围设为「所有模型」。
4. 如果已有会改写请求体的入口插件，把这个实例排在那些插件前面，以便记录调用方提交的值。

## 3. 试运行并检查日志

先保存并启用实例。在「请求处理」页点击「试运行」，选择 OpenAI Chat Completions 格式，填写与实例匹配的模型和分组，再粘贴以下请求体。试运行无需访问模型上游。

```json
{
  "model": "gpt-4o-mini",
  "stream": false,
  "temperature": 0.4,
  "top_p": 0.9,
  "max_tokens": 64,
  "messages": [{ "role": "user", "content": "只回复 OK" }]
}
```

在试运行结果的「用户在日志中看到的内容」中，应显示以下摘要。

```text
model=gpt-4o-mini, stream=false, temperature=0.4, top_p=0.9, max_tokens=64, messages=1, prompt=只回复 OK
```

用你的 New API 客户端发一条实际请求，例如 `POST /v1/chat/completions`。将示例模型替换为网关已配置且支持这些参数的模型。打开新生成的「使用日志」详情，展开「请求处理」，查看「请求参数详情」卡片。`request_parameters × N` 表示插件识别的参数项数，包含因长度上限而省略的项。

摘要记录常见采样参数、输出 token 上限、推理设置，以及消息或工具的数量。`prompt=` 显示最近一条含文本的用户消息，将换行和连续空白合并成空格。参数与提示词共用 200 字符，长提示词以 `…` 结尾，`… (+N)` 表示有 N 个参数项因长度被省略。

能查看对应使用日志的账号也能看到提示词预览。摘要随新请求生成，历史日志保留当时的记录。

## 4. 用官方 CLI 验证改动

在 `meta-info` 目录运行以下命令。`lint` 使用网关的插件加载器检查源码。`test` 用 `fixture.json` 调用 `ingress`，验证参数值、消息计数和提示词预览。

```powershell
new-api plugin lint plugin.js
new-api plugin test plugin.js --fixture fixture.json
```
