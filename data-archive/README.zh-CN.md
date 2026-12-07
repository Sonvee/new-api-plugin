---
locale: zh-CN
---
# 数据归档

归档代理按结果筛选请求，保存客户端提交的 HTTP 正文和 New API 返回的 HTTP 正文，也可查询并保存对应的使用日志。插件通过回调发送筛选条件、请求错误状态、归档格式和日志设置。归档无需数据库。

## 启动归档代理

在仓库根目录使用 Node.js 24，配置现有 New API 的地址和持久化归档路径。

```powershell
$env:NEW_API_URL = 'http://127.0.0.1:3000'
$env:ARCHIVE_DIR = 'D:\NewAPI\captures'
node data-archive/archive-proxy/proxy.mjs
```

把客户端的网关地址改为 `http://127.0.0.1:3100`。如果 SDK 的 Base URL 包含 `/v1`，则填 `http://127.0.0.1:3100/v1`。继续使用原来的 New API 密钥和模型。代理默认监听本机，可用 `LISTEN_HOST` 和 `LISTEN_PORT` 调整。远程接入时，由现有 HTTPS 入口转发到代理。

默认归档路径前缀为 `/v1/`、`/v1beta/`、`/v1alpha/`、`/gemini/v1/`、`/gemini/v1beta/`、`/pg/` 的 POST 请求，包括 Playground 的 `/pg/chat/completions`。`ARCHIVE_PATH_PREFIXES` 会用逗号分隔的自定义列表替换默认前缀。若已配置该变量，请在列表中加入 `/pg/` 以归档 Playground 请求。其他 HTTP 请求直接转发。直接访问 New API 的调用不会进入归档。

## 查看归档

归档范围内的调用使用服务端生成的 UUID。响应头 `X-Archive-Request-Id` 提供本次调用的 ID。匹配筛选条件后，可在 `ARCHIVE_DIR/<UTC 日期>/<请求 ID>/` 查看归档。

| 文件 | 内容 |
| --- | --- |
| `request.body` | 客户端提交的原始正文。如果 New API 在上传结束前提前结束请求，可能只保存已收到的部分。 |
| `response.body` | 代理向客户端转发的响应正文。普通 JSON 和 SSE 都按原始字节写入，并保留 gzip 等内容编码。 |
| `request.json` | 易读的请求正文。JSON 按层级缩进，纯文本封装为 JSON。 |
| `response.json` | 易读的响应正文。Chat Completions 按 `choices` 合并正文、推理文本和工具调用。Responses API 优先保存 `response.completed` 中的最终响应。没有可用快照时，按输出项和内容位置将已收到的文本合并到 `output_text`。无法合并的数据仍按事件保存。 |
| `meta.json` | 请求路径、内容类型与编码、HTTP 状态、时间、完成标记及 New API 的请求 ID。可选的 `log_data` 和 `report_data` 分别保存使用日志和插件回调。 |

原始正文和可读正文不超过 1 MiB 时沿用上述文件名。超出时按顺序保存为 `response.json.part-000001`、`response.json.part-000002` 等文件，每片最多 1 MiB。`meta.json` 中对应的 `request_body_parts`、`response_body_parts`、`request_json_parts` 或 `response_json_parts` 按字节顺序列出分片。读取时先按列表拼接，再解码原文或解析 JSON。

`request_id` 是归档的 UUID，`new_api_request_id` 对应 New API 使用日志中的 `request_id`。两个元数据对象保留各自的原字段名和数据结构。

SSE 逐块转发。连接中断时，符合筛选条件的归档保留已采集部分，相应的 `request_complete` 或 `response_complete` 为 `false`。完成标记反映 HTTP 采集状态，模型协议自己的结束事件原样保存在正文里。没有 `meta.json` 的目录可能正在写入，也可能由进程退出时留下。

归档目录无法创建或正文无法写入时，代理仍会继续转发，具体原因可在代理日志中查看。如果 `meta.json` 仍能写入，`request_archive_error` 或 `response_archive_error` 会记录对应正文的写入错误，完成标记为 `false`。

正文可能包含敏感数据。将归档放在仓库和 Web 根目录之外，为归档目录限制读取权限，并按需要清理旧文件。元数据不落盘 Authorization 和 Cookie 头，正文里的内容仍会原样保留。若响应只包含附件地址，归档保存该地址。

## 安装插件与配置归档

1. 用 Root 账号在「插件管理」上传 `plugin.js`，在上传窗口的图标字段选择 `icon.svg`，然后激活 `0.9.2`。首次部署归档代理时使用 `archive-proxy/` 中的运行文件。已有的 `0.9.0` 代理可接收 `0.9.2` 的回调。
2. 在「请求处理」添加并启用「数据归档」实例。
3. 根据需要勾选「归档日志元数据」和「归档报告元数据」。两项默认开启。
4. 归档日志或报告元数据、保存处理后数据或按结果筛选归档时，需要配置归档回调。首次配置时，运行 `openssl rand -hex 32` 生成独立的回调密钥。把同一个值填进 `docker-compose.yml` 的 `archive-proxy` 服务的 `environment.ARCHIVE_REPORT_SECRET` 和插件面板的「归档回调密钥」，然后重建 `archive-proxy` 使环境变量生效。
5. 「归档回调地址」留空时使用 `http://archive-proxy:3100/_archive/report`。默认地址适用于 New API 和 `archive-proxy` 共用 Docker 网络且 New API 的出站访问策略允许该地址的部署。其他部署可填写 New API 能访问的 `/_archive/report` 地址。
6. 在「归档类型」下拉菜单中选择新请求的正文格式。建议每条请求只匹配一个填有回调密钥的实例。
7. 在「数据归档」实例的「归档数据筛选」中选择「全部」（默认）、「仅成功」或「仅失败」。

| 归档类型 | 正文文件 |
| --- | --- |
| 仅原始数据（默认） | `request.body`、`response.body` |
| 仅处理后数据 | `request.json`、`response.json` |
| 原始和处理后数据 | 同时保存 `.body` 和 `.json` 文件 |

三种格式均保存 `meta.json`。代理未启用回调鉴权时，边转发边保存所有原始正文，此时插件面板的设置不会应用到代理。

代理启用回调鉴权后，收到回调且请求结果符合筛选条件时才发布正式归档。HTTP 传输不完整、状态码非 2xx 或 New API 报告错误时算失败。代理转发结束后最多在后台等待两秒。回调超时或响应没有 New API 请求 ID 时，代理放弃归档并记录 `Archive report missing`。因此，在插件能够上报前发生的网关故障可能不会归档。

等待结果期间，请求和响应正文各在内存暂存最多 1 MiB，每个代理进程共用 64 MiB。任一限制即将达到时，对应正文转入 `ARCHIVE_DIR` 下的私有 `.pending-*` 目录，继续分片保存。符合筛选条件时，代理把暂存目录移入正式归档位置。未命中筛选或回调超时时，代理清理临时文件。进程异常退出可能留下暂存目录。

选择「仅处理后数据」时，归档代理先生成可读 JSON，再清理可替代的原始文件。正文解压后超过 8 MiB、无法转换或仅收到部分内容时，保留对应的全部已采集原始文件或分片，并在 `raw_fallback` 中列出。Chat Completions 缺少 `[DONE]` 或 Responses API 缺少可用的 `response.completed` 最终响应时，也保留原始响应。

通过归档入口发送符合筛选条件的请求后，用响应头 `X-Archive-Request-Id` 找到本次归档，并检查 `meta.json` 的筛选结果。

## 日志与报告元数据

- **归档日志元数据**开启时，填写有 `log:read` 权限的 New API 管理员个人访问令牌。代理按 New API 请求 ID 查询 `GET /api/log/`，把匹配的整条日志保存到 `log_data`。存在多条匹配记录时优先保存消费记录，其次保存错误记录。令牌留空时跳过查询。查询错误可以按归档 UUID 在代理日志中定位。
- **归档报告元数据**开启时，代理将回调提供的 `record` 和网关上下文 `context` 保存到 `report_data`。插件在发送前移除 `request.body`、`response.body` 和 `response.events`，保留媒体描述、HTTP 状态、用量和耗时等字段。代理按所选归档类型单独保存 HTTP 正文。实例配置和鉴权凭证仅用于运行时。两个开关都关闭时，插件仍通过回调发送归档设置和请求结果。

单次回调负载上限为 1 MiB。超限时优先省略 `task.result`，如果省略后能发送，`report_data_omitted` 为 `["task.result"]`。`["*"]` 表示报告因大小限制而整体省略。代理对尚未匹配的报告数据另外按收到的字节数设置 64 MiB 缓存上限。

回调应使用可信内网地址，跨网络时使用 HTTPS。两个对象可包含请求内容、用户信息和费用数据，请限制归档目录的访问权限。

## 为旧归档生成可读文件

将单次请求的目录路径传给 `readable.mjs`。命令依据原始正文与 `meta.json` 中的 `archive_mode`、`path`、`request_content_type`、`response_content_type`、`request_content_encoding`、`response_content_encoding`、`request_complete` 和 `response_complete` 生成可读文件。

```powershell
node data-archive/archive-proxy/readable.mjs 'D:\NewAPI\captures\2026-12-04\<请求 ID>'
```

## 本地验证

在仓库根目录运行。

```powershell
node --test data-archive/test/proxy.test.mjs
new-api plugin lint data-archive/plugin.js
```
