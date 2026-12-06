---
translations:
  zh-CN: README.zh-CN.md
---
# Data Archive

The New API plugin shows selected parameters in **Usage Logs → Request Processing**. Its companion proxy archives client requests and gateway responses to files, including streaming SSE. A callback can add user, channel, and usage details to each archive.

## Run the file archive

From the repository root, use Node.js 24 and set the New API origin and a private, persistent archive directory.

```sh
NEW_API_URL=http://127.0.0.1:3000 ARCHIVE_DIR=/var/lib/new-api-captures \
  node data-archive/archive-proxy/proxy.mjs
```

Point the API client at `http://127.0.0.1:3100` and keep its existing API key and endpoint. If the client expects a base URL ending in `/v1`, use `http://127.0.0.1:3100/v1`. `LISTEN_HOST` and `LISTEN_PORT` configure the bind address. For remote clients, put the proxy behind your HTTPS ingress.

The proxy archives POST requests under `/v1/`, `/v1beta/`, `/v1alpha/`, `/gemini/v1/`, and `/gemini/v1beta/` by default. Set `ARCHIVE_PATH_PREFIXES` to a comma-separated list to replace that selection. Other HTTP requests are forwarded without an archive. Requests sent directly to New API bypass the archive.

Each capture is written under `ARCHIVE_DIR/<UTC-date>/<request-id>/`. The `X-Archive-Request-Id` response header identifies the directory.

- `request.body` contains the client's HTTP body. The proxy spools it to disk before forwarding it.
- `response.body` contains the HTTP body returned through the proxy. The proxy writes SSE chunks as it forwards them. Bodies retain their content encoding, such as gzip.
- `request.json` contains the readable request body, with indented JSON or a JSON object containing text.
- `response.json` includes the response body in a readable format. SSE is listed by event. Chat Completions also combines text and reasoning fragments for each choice.
- `meta.json` records the path without its query string, content types and encodings, status, timestamps, and completion flags. The flags describe HTTP capture. A directory without `meta.json` may be in progress or left over from an interrupted process.

When a callback arrives, `meta.json` also includes the following fields.

| Details | Fields |
| --- | --- |
| Caller and token | `user_id`, `username`, `token_id`, `token_name` |
| Model and last channel attempt | `model_name`, `upstream_model`, `group`, `channel` (ID), `channel_type`, `channel_attempt` (zero-based) |
| Streaming and usage | `is_stream`, `prompt_tokens`, `completion_tokens` |
| Charged quota and cost | `quota`, `cost_usd` |
| Gateway timing in milliseconds | `new_api_started_at_ms`, `duration_ms`, `first_response_ms` |

Use `new_api_request_id` to find the matching `request_id` in New API usage logs. The archive UUID is stored separately as `request_id`. Optional fields are saved when they have values, including `0` and `false`.

Store the archive outside the repository and web root. Use a persistent disk with restricted access and your own retention policy. Authorization and Cookie headers are excluded from metadata. Contents submitted inside a body are retained verbatim.

## Install the plugin and configure archiving

1. Sign in as Root and upload `plugin.js` in **Plugin Management**.
   Select the companion `icon.svg` in the upload dialog's icon field, then activate version `0.7.1`. Update the runtime files in `archive-proxy/` and restart the proxy as part of the same upgrade.
2. Add and enable a Data Archive instance under **Request Processing**. Place it before ingress plugins that rewrite the request to see client-supplied parameter values.
3. Enter one exact field name per line under **Summary and archive fields**, or leave it blank to keep all valid fields. After upgrading, review and save existing instances.
4. Set up callbacks to save readable data or filter archives by field or request result. For a new callback setup, generate a dedicated secret with `openssl rand -hex 32`. Set the same value in the proxy's `ARCHIVE_REPORT_SECRET` environment variable and the instance's **Archive callback secret**. In Docker Compose, add the variable to the `archive-proxy` service's `environment` and recreate that service to apply it.
5. Leave **Archive callback URL** blank to use `http://archive-proxy:3100/_archive/report`. The default assumes that New API shares a Docker network with a service named `archive-proxy` and that its outbound policy permits the address. Enter a reachable `/_archive/report` URL to override it.
6. Select an **Archive format**. Configure one callback-enabled instance per archived request.
7. Under **Archive result filter**, select **All** (default), **Successful only**, or **Failed only**. A complete HTTP request and response with a 2xx status and no reported New API error counts as success. Other outcomes count as failure.

| Archive format | Body files |
| --- | --- |
| Raw data only (default) | `request.body` and `response.body` |
| Readable data only | `request.json` and `response.json` |
| Raw and readable data | Both sets |

All three formats include `meta.json`. Callbacks run asynchronously. After a matching callback arrives, the proxy removes the capture if it fails the configured filter. Without a matching callback, the proxy uses **All** and keeps the raw bodies. Requests that fail authentication may have no callback, and New API can drop reports under load.

In readable-only mode the proxy publishes the readable files before deleting their raw counterparts. An incomplete, unsupported, or undecodable body, or one larger than 8 MiB after decompression, retains its raw file. The `raw_fallback` field lists these files when included. Chat Completions SSE without `[DONE]` also retains its raw response.

Send a test request that matches the filter through the proxy and use `X-Archive-Request-Id` to find the archive. Check the saved fields in `meta.json`.

To create readable files in an existing archive with raw bodies, run `node data-archive/archive-proxy/readable.mjs` with the path to the request's archive directory. For later regeneration, retain `archive_mode`, `path`, `request_content_type`, `response_content_type`, `request_content_encoding`, `response_content_encoding`, `request_complete`, and `response_complete` in `meta.json`.

## Summary and archive fields

Enter one field name per line. Unknown names, blank lines, and duplicates are skipped. The summary under **Usage Logs → Request Processing** shows recognized fields with values in the order entered. A blank selection shows all available summary fields in the default order.

- Basic fields include `model` and `stream`.
- Generation parameters include `temperature`, `top_p`, `top_k`, `max_tokens`, `max_completion_tokens`, `max_output_tokens`, `thinking_budget`, `reasoning_effort`, `thinking`, `response_format`, `parallel_tool_calls`, `frequency_penalty`, `presence_penalty`, `seed`, and `n`.
- Count fields include `messages`, `input_items`, `contents`, and `tools`. Each shows the number of items in the corresponding array. `input_items` counts the request's `input` array.

The summary is limited to 200 characters and indicates how many fields were omitted when it runs out of space. When a list is configured and none of its fields has a valid value, the summary is omitted.

After a matching callback, the same list filters `meta.json` and fields inside `usage_log` by exact key. A blank list keeps all valid captured fields, including identity fields and `ip` and `content` from the usage log. The proxy preserves valid `0` and `false` values.

The summary uses `model` and `stream`. The archive uses `model_name` and `is_stream`. Enter `model` and `model_name` on separate lines to include the model in both places.

## Include the matching New API usage log

Set `ARCHIVE_LOG_ACCESS_TOKEN` on the `archive-proxy` service to a New API administrator personal access token with the `log:read` permission. After completing response forwarding, the proxy looks up the gateway's request ID using `GET /api/log/` at `NEW_API_URL`. This setting works independently of the plugin callback.

The `usage_log` object in `meta.json` preserves up to 19 log API fields using their original names and values.

- `id`, `user_id`, `created_at`, `type`, `content`, `username`, `token_name`
- `model_name`, `quota`, `prompt_tokens`, `completion_tokens`, `use_time`, `is_stream`
- `channel`, `channel_name`, `token_id`, `group`, `ip`, `request_id`

Selecting `usage_log` keeps all its valid fields. Selecting individual log field names keeps those fields inside the `usage_log` object.

The archive also shows `channel_name` next to `channel` at the top level of `meta.json` when the usage log matches that channel ID.

`usage_log.request_id` comes from the New API log. The log's `created_at` and `use_time` are in seconds. When several records match, consumption records take precedence over error records. Lookup errors are logged with the archive UUID.

See the [Chinese walkthrough](./README.zh-CN.md) for PowerShell and the verification commands.
