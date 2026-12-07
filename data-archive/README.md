---
translations:
  zh-CN: README.zh-CN.md
---
# Data Archive

The archive proxy saves client requests and gateway responses, including streaming SSE, and enriches them with New API usage log and plugin callback fields. The plugin also sends the result filter, request error status, body format, and log settings through the callback.

## Run the file archive

From the repository root, use Node.js 24 and set the New API origin and a private, persistent archive directory.

```sh
NEW_API_URL=http://127.0.0.1:3000 ARCHIVE_DIR=/var/lib/new-api-captures \
  node data-archive/archive-proxy/proxy.mjs
```

Point the API client at `http://127.0.0.1:3100` and keep its existing API key and endpoint. If the client expects a base URL ending in `/v1`, use `http://127.0.0.1:3100/v1`. `LISTEN_HOST` and `LISTEN_PORT` configure the bind address. For remote clients, put the proxy behind your HTTPS ingress.

The proxy archives POST requests under `/v1/`, `/v1beta/`, `/v1alpha/`, `/gemini/v1/`, `/gemini/v1beta/`, and `/pg/` by default, including the Playground's `/pg/chat/completions`. `ARCHIVE_PATH_PREFIXES` replaces the default with a comma-separated list. If you set it, include `/pg/` to capture Playground requests. Other HTTP requests are forwarded without an archive. Requests sent directly to New API bypass the archive.

Each saved capture is written under `ARCHIVE_DIR/<UTC-date>/<request-id>/`. The `X-Archive-Request-Id` response header identifies an attempted capture and can correspond to a request excluded by the result filter.

- `request.body` contains the client's HTTP body. If New API ends the exchange before the full upload, the capture can be partial.
- `response.body` contains the HTTP body returned through the proxy. Bodies retain their content encoding, such as gzip.
- `request.json` contains the readable request body, with indented JSON or a JSON object containing text.
- `response.json` includes the response body in a readable format. Chat Completions merges text, reasoning, and tool call fragments by choice. Responses API streams use the final response from `response.completed` when available. Without that snapshot, received text is grouped by output item and content position in `output_text`. Events that could not be merged remain readable by event.
- `meta.json` records the path without its query string, content types and encodings, status, timestamps, and completion flags. The flags describe HTTP capture. A directory without `meta.json` may be in progress or left over from an interrupted process.

Raw and readable bodies up to 1 MiB use the filenames above. Larger bodies use numbered parts such as `response.json.part-000001` and `response.json.part-000002`, each at most 1 MiB. The `request_body_parts`, `response_body_parts`, `request_json_parts`, and `response_json_parts` fields in `meta.json` list the files in byte order when the corresponding body is split. Concatenate the listed files before decoding a raw body or parsing JSON.

The proxy continues forwarding if it cannot create an archive directory or write a body file. Check the proxy logs for the storage error. If metadata can still be written, `request_archive_error` or `response_archive_error` identifies the affected body and its completion flag is `false`.

The proxy saves the matching usage log in `log_data` and the plugin report in `report_data` within `meta.json`.

Use `new_api_request_id` to find the matching `request_id` in New API usage logs. The archive UUID is stored separately as `request_id`. Both metadata objects keep their original field names and structure.

Store the archive outside the repository and web root. Use a persistent disk with restricted access and your own retention policy. Authorization and Cookie headers are excluded from metadata. Contents submitted inside a body are retained verbatim.

## Install the plugin and configure archiving

1. Sign in as Root and upload `plugin.js` in **Plugin Management**.
   Select the companion `icon.svg` in the upload dialog's icon field, then activate version `0.9.2`. Install the companion proxy from `archive-proxy/` for a new setup. An existing `0.9.0` proxy also accepts `0.9.2` callbacks.
2. Add and enable a Data Archive instance under **Request Processing**.
3. Choose whether to **Save usage log metadata** and **Save report metadata**. Both are enabled by default.
4. Set up callbacks to include log or report metadata, save readable data, or filter archives by request result. For a new callback setup, generate a dedicated secret with `openssl rand -hex 32`. Set the same value in the proxy's `ARCHIVE_REPORT_SECRET` environment variable and the instance's **Archive callback secret**. In Docker Compose, add the variable to the `archive-proxy` service's `environment` and recreate that service to apply it.
5. Leave **Archive callback URL** blank to use `http://archive-proxy:3100/_archive/report`. The default assumes that New API shares a Docker network with a service named `archive-proxy` and that its outbound policy permits the address. Enter a reachable `/_archive/report` URL to override it.
6. Select an **Archive format**. Configure one callback-enabled instance per archived request.
7. In the Data Archive instance, set **Archive result filter** to **All** (default), **Successful only**, or **Failed only**.

| Archive format | Body files |
| --- | --- |
| Raw data only (default) | `request.body` and `response.body` |
| Readable data only | `request.json` and `response.json` |
| Raw and readable data | Both sets |

All three formats include `meta.json`. If the proxy is running without callback authentication, it saves raw bodies as it forwards them. In that setup, the plugin panel settings have no effect on the proxy.

With callback authentication enabled, the proxy publishes the archive after a matching callback arrives and its filter accepts the request. An incomplete HTTP exchange, a non-2xx status, or a New API error report counts as failure. The proxy waits up to two seconds after forwarding for the callback. If the callback does not arrive in time, or the response has no New API request ID, the proxy drops the capture and logs `Archive report missing`. Gateway failures that occur before the plugin can report them may therefore be absent from the archive.

While the result is pending, the proxy buffers up to 1 MiB per body and 64 MiB in total per process. Once either limit would be exceeded, it writes that body to a private `.pending-*` directory inside `ARCHIVE_DIR` and continues collecting it in parts. A matching capture moves into the final archive directory. Rejected or expired captures have their temporary files removed. An interrupted proxy process can leave temporary directories behind.

In readable-only mode the proxy publishes the readable files before deleting their raw counterparts. An incomplete, unsupported, or undecodable body, or one larger than 8 MiB after decompression, retains all captured raw files. The `raw_fallback` field lists the retained files. Chat Completions streams missing `[DONE]` and Responses API streams without a usable `response.completed` snapshot also retain their raw responses.

Send a test request that matches the filter through the proxy and use `X-Archive-Request-Id` to find the archive. Check the saved fields in `meta.json`.

To create readable files in an existing archive with raw bodies, run `node data-archive/archive-proxy/readable.mjs` with the path to the request's archive directory.

## Log and report metadata

- With **Save usage log metadata** enabled, enter a New API administrator personal access token with `log:read` permission. The proxy queries `GET /api/log/` by the New API request ID and saves the entire matching row in `log_data`. If several rows match, the proxy prefers a consumption record, then an error record. Leaving the token blank skips the lookup. Lookup errors are logged with the archive UUID.
- With **Save report metadata** enabled, `report_data` contains the New API callback's `record` and gateway `context` with `request.body`, `response.body`, and `response.events` removed. Fields such as media metadata, HTTP status, usage, and timing remain available. The selected archive format controls the separate HTTP body files. Instance configuration and authentication credentials stay out of the archive. The result filter still receives callback settings when both metadata options are disabled.

The callback payload is limited to 1 MiB. If it exceeds that limit, the plugin tries omitting `task.result` and sets `report_data_omitted` to `["task.result"]` if the reduced report fits. `["*"]` indicates that the entire report was omitted due to the size limit. The proxy also caps unmatched report data at 64 MiB of received bytes.

Use a trusted internal callback address or HTTPS across networks. Restrict access to the archive directory because the metadata can contain request contents, user information, and billing data.

See the [Chinese walkthrough](./README.zh-CN.md) for PowerShell and the verification commands.
