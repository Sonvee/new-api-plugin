---
translations:
  zh-CN: README.zh-CN.md
---
# Data Archive

The archive proxy saves client requests and gateway responses, including streaming SSE, and can include the matching New API usage log row. The plugin sends the archive settings to the proxy through a callback.

## Run the file archive

From the repository root, use Node.js 24 and set the New API origin and a private, persistent archive directory.

```sh
NEW_API_URL=http://127.0.0.1:3000 ARCHIVE_DIR=/var/lib/new-api-captures \
  node data-archive/archive-proxy/proxy.mjs
```

Point the API client at `http://127.0.0.1:3100` and keep its existing API key and endpoint. If the client expects a base URL ending in `/v1`, use `http://127.0.0.1:3100/v1`. `LISTEN_HOST` and `LISTEN_PORT` configure the bind address. For remote clients, put the proxy behind your HTTPS ingress.

The proxy archives POST requests under `/v1/`, `/v1beta/`, `/v1alpha/`, `/gemini/v1/`, `/gemini/v1beta/`, and `/pg/` by default, including the Playground's `/pg/chat/completions`. `ARCHIVE_PATH_PREFIXES` replaces the default with a comma-separated list. If you set it, include `/pg/` to capture Playground requests. Other HTTP requests are forwarded without an archive. Requests sent directly to New API bypass the archive.

Each capture is written under `ARCHIVE_DIR/<UTC-date>/<request-id>/`. The `X-Archive-Request-Id` response header identifies the directory.

- `request.body` contains the client's HTTP body. The proxy saves chunks as it forwards them to New API. If New API ends the exchange before the full upload, the capture can be partial.
- `response.body` contains the HTTP body returned through the proxy. The proxy writes SSE chunks as it forwards them. Bodies retain their content encoding, such as gzip.
- `request.json` contains the readable request body, with indented JSON or a JSON object containing text.
- `response.json` includes the response body in a readable format. Chat Completions merges text, reasoning, and tool call fragments by choice. Responses API streams use the final response from `response.completed` when available. Other SSE formats and Chat Completions events that could not be merged remain readable by event.
- `meta.json` records the path without its query string, content types and encodings, status, timestamps, and completion flags. The flags describe HTTP capture. A directory without `meta.json` may be in progress or left over from an interrupted process.

The proxy continues forwarding if it cannot create an archive directory or write a body file. Check the proxy logs for the storage error. If metadata can still be written, `request_archive_error` or `response_archive_error` identifies the affected body and its completion flag is `false`.

When the proxy finds a matching New API usage log, it merges the log fields into the top level of `meta.json`.

Use `new_api_request_id` to find the matching `request_id` in New API usage logs. The archive UUID is stored separately as `request_id`. Optional fields are saved when they have values, including `0` and `false`.

Store the archive outside the repository and web root. Use a persistent disk with restricted access and your own retention policy. Authorization and Cookie headers are excluded from metadata. Contents submitted inside a body are retained verbatim.

## Install the plugin and configure archiving

1. Sign in as Root and upload `plugin.js` in **Plugin Management**.
   Select the companion `icon.svg` in the upload dialog's icon field, then activate version `0.7.7`. Run the companion proxy from `archive-proxy/`.
2. Add and enable a Data Archive instance under **Request Processing**.
3. Enter one usage log field name per line under **Archive fields**, or leave it blank to include all fields from the matching log. The proxy always keeps its capture metadata.
4. Set up callbacks to include usage logs, save readable data, or filter archives by request result. For a new callback setup, generate a dedicated secret with `openssl rand -hex 32`. Set the same value in the proxy's `ARCHIVE_REPORT_SECRET` environment variable and the instance's **Archive callback secret**. In Docker Compose, add the variable to the `archive-proxy` service's `environment` and recreate that service to apply it.
5. Leave **Archive callback URL** blank to use `http://archive-proxy:3100/_archive/report`. The default assumes that New API shares a Docker network with a service named `archive-proxy` and that its outbound policy permits the address. Enter a reachable `/_archive/report` URL to override it.
6. Select an **Archive format**. Configure one callback-enabled instance per archived request.
7. Under **Archive result filter**, select **All** (default), **Successful only**, or **Failed only**. A complete HTTP request and response with a 2xx status and no reported New API error counts as success. Other outcomes count as failure.

| Archive format | Body files |
| --- | --- |
| Raw data only (default) | `request.body` and `response.body` |
| Readable data only | `request.json` and `response.json` |
| Raw and readable data | Both sets |

All three formats include `meta.json`. Callbacks run asynchronously. After a matching callback arrives, the proxy removes the capture if it fails the configured filter. Without a matching callback, the proxy uses **All** and keeps the raw bodies. Requests that fail authentication may have no callback, and New API can drop reports under load.

In readable-only mode the proxy publishes the readable files before deleting their raw counterparts. An incomplete, unsupported, or undecodable body, or one larger than 8 MiB after decompression, retains its raw file. The `raw_fallback` field lists these files when included. Chat Completions streams missing `[DONE]` and Responses API streams without a usable `response.completed` snapshot also retain their raw responses.

Send a test request that matches the filter through the proxy and use `X-Archive-Request-Id` to find the archive. Check the saved fields in `meta.json`.

To create readable files in an existing archive with raw bodies, run `node data-archive/archive-proxy/readable.mjs` with the path to the request's archive directory.

## Archive fields

After a matching callback, the field list selects usage log fields by exact key. For example, entering `model_name` and `username` on separate lines adds those two fields alongside the proxy's capture metadata. A blank list includes every field from the matching log, with capture metadata taking precedence on duplicate keys.

## Include the matching New API usage log

With the archive callback configured, enter a New API administrator personal access token with `log:read` permission in **Usage log access token**, below **Archive callback secret**. The proxy uses the token from the matching callback to query `GET /api/log/` at `NEW_API_URL` after response forwarding. Use a trusted internal callback address or HTTPS when the callback crosses networks.

Leave **Usage log access token** blank to skip the usage log lookup. The log token is used for authentication and stays out of the archive files.

The merged fields preserve the names, values, and types returned by the log API, including empty strings, `0`, and `false`. `request_id` keeps the archive UUID and `new_api_request_id` keeps the log's request ID. The log's `created_at` and `use_time` are in seconds. When several records match, consumption records take precedence over error records. Lookup errors are logged with the archive UUID.

See the [Chinese walkthrough](./README.zh-CN.md) for PowerShell and the verification commands.
