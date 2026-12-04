---
locale: zh-CN
---
# 请求参数详情

归档代理把客户端提交的 HTTP 正文和 New API 返回的 HTTP 正文直接写到文件，无需数据库。可选的 `plugin.js` 在「使用日志 → 请求处理」中显示常用参数摘要。

## 启动归档代理

在仓库根目录使用 Node.js 24，配置现有 New API 的地址和持久化归档路径。

```powershell
$env:NEW_API_URL = 'http://127.0.0.1:3000'
$env:ARCHIVE_DIR = 'D:\NewAPI\captures'
node meta-info/archive-proxy/proxy.mjs
```

把客户端的网关地址改为 `http://127.0.0.1:3100`。如果 SDK 的 Base URL 包含 `/v1`，则填 `http://127.0.0.1:3100/v1`。继续使用原来的 New API 密钥和模型。代理默认监听本机，可用 `LISTEN_HOST` 和 `LISTEN_PORT` 调整。远程接入时，由现有 HTTPS 入口转发到代理。

默认归档路径前缀为 `/v1/`、`/v1beta/`、`/v1alpha/`、`/gemini/v1/`、`/gemini/v1beta/` 的 POST 请求。可以通过 `ARCHIVE_PATH_PREFIXES` 替换为逗号分隔的前缀列表。其他 HTTP 请求直接转发。直接访问 New API 的调用不会进入归档。

## 查看归档

每次调用使用服务端生成的 UUID。响应头 `X-Archive-Request-Id` 对应该次调用的目录 `ARCHIVE_DIR/<UTC 日期>/<请求 ID>/`。

| 文件 | 内容 |
| --- | --- |
| `request.body` | 客户端提交的原始正文。代理先以流式方式写完请求文件，再转发给 New API。 |
| `response.body` | 代理向客户端转发的响应正文。普通 JSON 和 SSE 都按原始字节写入，并保留 gzip 等内容编码。 |
| `meta.json` | 不含查询参数的请求路径、两侧的 Content-Type 和 Content-Encoding、HTTP 状态、时间和完成标记。 |

SSE 逐块写入并转发。连接中断时保留已写部分，相应的 `request_complete` 或 `response_complete` 为 `false`。完成标记反映 HTTP 采集状态，模型协议自己的结束事件原样保存在正文里。没有 `meta.json` 的目录可能正在写入，也可能由进程退出时留下。

正文可能包含敏感数据。将归档放在仓库和 Web 根目录之外，为归档目录限制读取权限，并按需要清理旧文件。元数据不落盘 Authorization 和 Cookie 头，正文里的内容仍会原样保留。若响应只包含附件地址，归档保存该地址。

## 安装参数摘要插件

用 Root 账号在「插件管理」上传 `plugin.js`，然后在「请求处理」添加并启用「请求参数详情」实例。需要查看调用方原始参数时，将实例排在会改写入口请求体的插件前面。向已配置的模型发送一个含 `temperature: 0.4` 的 Chat Completions 请求，即可在该调用的使用日志中查看 `temperature=0.4`。摘要最多 200 字，只显示常用参数和消息、工具计数。旧版本已写入的提示词预览仍随历史日志保留。

## 本地验证

在仓库根目录运行。

```powershell
node --test meta-info/archive-proxy/proxy.test.mjs
new-api plugin lint meta-info/plugin.js
new-api plugin test meta-info/plugin.js --fixture meta-info/fixture.json
```
