---
locale: zh-CN
---
# 数据归档

归档代理把客户端提交的 HTTP 正文和 New API 返回的 HTTP 正文写到文件。`plugin.js` 在「使用日志 → 请求处理」中显示常用参数摘要，并通过归档回调为请求文件补充用户、渠道和用量信息。归档无需数据库。

## 启动归档代理

在仓库根目录使用 Node.js 24，配置现有 New API 的地址和持久化归档路径。

```powershell
$env:NEW_API_URL = 'http://127.0.0.1:3000'
$env:ARCHIVE_DIR = 'D:\NewAPI\captures'
node data-archive/archive-proxy/proxy.mjs
```

把客户端的网关地址改为 `http://127.0.0.1:3100`。如果 SDK 的 Base URL 包含 `/v1`，则填 `http://127.0.0.1:3100/v1`。继续使用原来的 New API 密钥和模型。代理默认监听本机，可用 `LISTEN_HOST` 和 `LISTEN_PORT` 调整。远程接入时，由现有 HTTPS 入口转发到代理。

默认归档路径前缀为 `/v1/`、`/v1beta/`、`/v1alpha/`、`/gemini/v1/`、`/gemini/v1beta/` 的 POST 请求。可以通过 `ARCHIVE_PATH_PREFIXES` 替换为逗号分隔的前缀列表。其他 HTTP 请求直接转发。直接访问 New API 的调用不会进入归档。

## 查看归档

每次调用使用服务端生成的 UUID。响应头 `X-Archive-Request-Id` 对应该次调用的目录 `ARCHIVE_DIR/<UTC 日期>/<请求 ID>/`。

| 文件 | 内容 |
| --- | --- |
| `request.body` | 客户端提交的原始正文。代理先以流式方式写完请求文件，再转发给 New API。 |
| `response.body` | 代理向客户端转发的响应正文。普通 JSON 和 SSE 都按原始字节写入，并保留 gzip 等内容编码。 |
| `request.json` | 易读的请求正文。JSON 按层级缩进，纯文本封装为 JSON。 |
| `response.json` | 易读的响应正文。SSE 按事件展开，Chat Completions 还会按 `choices` 合并输出文本和推理文本。 |
| `meta.json` | 请求路径、内容类型与编码、HTTP 状态、时间、完成标记及 New API 的请求 ID。配置回调后还包含下表中的信息。 |

| 排查信息 | `meta.json` 字段 |
| --- | --- |
| 调用者及令牌 | `user_id`、`username`、`token_id`、`token_name` |
| 模型及最后一次渠道尝试 | `model_name`、`upstream_model`、`group`、`channel`（渠道 ID）、`channel_type`、`channel_attempt`（从 `0` 开始） |
| 流式状态及用量 | `is_stream`、`prompt_tokens`、`completion_tokens` |
| 扣减额度及费用 | `quota`、`cost_usd` |
| 网关时间及延迟（毫秒） | `new_api_started_at_ms`、`duration_ms`、`first_response_ms` |

`request_id` 是归档的 UUID，`new_api_request_id` 对应 New API 使用日志中的 `request_id`。附加字段在有值时保存，有效的 `0` 和 `false` 原样保存。

SSE 逐块写入并转发。连接中断时保留已写部分，相应的 `request_complete` 或 `response_complete` 为 `false`。完成标记反映 HTTP 采集状态，模型协议自己的结束事件原样保存在正文里。没有 `meta.json` 的目录可能正在写入，也可能由进程退出时留下。

正文可能包含敏感数据。将归档放在仓库和 Web 根目录之外，为归档目录限制读取权限，并按需要清理旧文件。元数据不落盘 Authorization 和 Cookie 头，正文里的内容仍会原样保留。若响应只包含附件地址，归档保存该地址。

## 安装插件与配置归档

1. 用 Root 账号在「插件管理」上传 `plugin.js`，在上传窗口的图标字段选择 `icon.svg`，然后激活 `0.7.1`。同时将 `archive-proxy/` 中的运行文件同步到服务器并重启 `archive-proxy`。
2. 在「请求处理」添加并启用「数据归档」实例。需要查看调用方原始参数时，将实例排在会改写入口请求体的插件前面。
3. 在「摘要与归档字段」中每行填写一个原字段名，或留空保留所有有效字段。升级后请检查并重新保存实例。
4. 保存处理后数据、按字段或按结果筛选归档时，需要配置归档回调。首次配置时，运行 `openssl rand -hex 32` 生成独立的回调密钥。把同一个值填进 `docker-compose.yml` 的 `archive-proxy` 服务的 `environment.ARCHIVE_REPORT_SECRET` 和插件面板的「归档回调密钥」，然后重建 `archive-proxy` 使环境变量生效。
5. 「归档回调地址」留空时使用 `http://archive-proxy:3100/_archive/report`。默认地址适用于 New API 和 `archive-proxy` 共用 Docker 网络且 New API 的出站访问策略允许该地址的部署。其他部署可填写 New API 能访问的 `/_archive/report` 地址。
6. 在「归档类型」下拉菜单中选择新请求的正文格式。建议每条请求只匹配一个填有回调密钥的实例。
7. 在「归档数据筛选」中选择「全部」（默认）、「仅成功」或「仅失败」。HTTP 请求与响应完整、状态为 2xx 且 New API 未报告错误时算成功，其余算失败。

| 归档类型 | 正文文件 |
| --- | --- |
| 仅原始数据（默认） | `request.body`、`response.body` |
| 仅处理后数据 | `request.json`、`response.json` |
| 原始和处理后数据 | 同时保存 `.body` 和 `.json` 文件 |

三种类型均保存 `meta.json`。回调异步执行，归档代理在回调匹配后移除本次采集但不符合筛选条件的归档。未收到匹配回调时，代理沿用「全部」并保留原始正文。未通过鉴权的请求可能没有回调，高负载时 New API 也可能丢弃报告。

选择「仅处理后数据」时，归档代理先生成可读 JSON，再清理可替代的原始文件。正文超过解压后的 8 MiB、无法转换或仅收到部分内容时，保留对应原文。`raw_fallback` 字段可列出这些原始文件。对于 Chat Completions SSE，缺少 `[DONE]` 的响应也保留原文。

通过归档入口发送符合筛选条件的请求后，用响应头 `X-Archive-Request-Id` 找到本次归档，并检查 `meta.json` 的筛选结果。

## 摘要与归档字段

每行填写一个字段名。系统跳过未识别的名称、空行和重复项。「使用日志 → 请求处理」里的摘要按填写顺序展示有值的字段。留空时按默认顺序展示所有有值的摘要字段。

- 基础字段包括 `model`、`stream`。
- 生成参数包括 `temperature`、`top_p`、`top_k`、`max_tokens`、`max_completion_tokens`、`max_output_tokens`、`thinking_budget`、`reasoning_effort`、`thinking`、`response_format`、`parallel_tool_calls`、`frequency_penalty`、`presence_penalty`、`seed`、`n`。
- 数量字段包括 `messages`、`input_items`、`contents`、`tools`，仅展示对应数组的项数。`input_items` 对应请求中的 `input` 数组。

摘要最多 200 字符。超出长度时，末尾会标明省略的字段数。填写了字段名但本次请求没有匹配到有效值时，省略本次摘要。

归档回调匹配后，代理用同一份名单按原键名筛选整个 `meta.json` 和 `usage_log` 内的字段。留空时保留采集到的所有有效字段，包括身份信息以及使用日志里的 `ip`、`content`。有效的 `0` 和 `false` 原样保留。

摘要使用 `model` 和 `stream`，归档使用 `model_name` 和 `is_stream`。要在摘要和归档中都看到模型，分两行填写 `model` 和 `model_name`。

## 保存对应的 New API 使用日志

在 `archive-proxy` 服务中设置 `ARCHIVE_LOG_ACCESS_TOKEN`，填写具有 `log:read` 权限的 New API 管理员个人访问令牌。归档代理会在完成正文转发后，使用网关响应头返回的请求 ID，从 `NEW_API_URL` 上的 `GET /api/log/` 查询日志。启用此功能只需为归档代理配置令牌，插件回调可单独配置。

`meta.json` 的 `usage_log` 最多保留日志接口返回的 19 个字段，使用原字段名和原值。

- `id`、`user_id`、`created_at`、`type`、`content`、`username`、`token_name`
- `model_name`、`quota`、`prompt_tokens`、`completion_tokens`、`use_time`、`is_stream`
- `channel`、`channel_name`、`token_id`、`group`、`ip`、`request_id`

填写 `usage_log` 可保留整条日志的有效字段。填写单个日志字段名时，对应字段保留在 `usage_log` 对象内。

使用日志与归档的渠道 ID 一致时，`meta.json` 顶层的 `channel` 旁也会显示 `channel_name`。

`usage_log.request_id` 是 New API 日志的请求 ID。`usage_log.created_at` 和 `usage_log.use_time` 沿用日志的秒单位。存在多条匹配记录时，优先保存消费记录，其次保存错误记录。查询错误可以按归档 UUID 在代理日志中定位。

## 为旧归档生成可读文件

将单次请求的目录路径传给 `readable.mjs`。命令依据原始正文与 `meta.json` 中的 `archive_mode`、`path`、`request_content_type`、`response_content_type`、`request_content_encoding`、`response_content_encoding`、`request_complete` 和 `response_complete` 生成可读文件。使用字段名单时请保留这些字段，以便之后运行该命令。

```powershell
node data-archive/archive-proxy/readable.mjs 'D:\NewAPI\captures\2026-12-04\<请求 ID>'
```

## 本地验证

在仓库根目录运行。

```powershell
node --test data-archive/archive-proxy/proxy.test.mjs
new-api plugin lint data-archive/plugin.js
new-api plugin test data-archive/plugin.js --fixture data-archive/fixture.json
```
