---
translations:
  zh-CN: README.zh-CN.md
---
# Request Parameters

The optional New API plugin shows selected parameters in **Usage Logs → Request Processing**. The companion archive proxy saves full client requests and gateway responses to files, including streaming SSE.

## Run the file archive

From the repository root, use Node.js 24 and set the New API origin and a private, persistent archive directory.

```sh
NEW_API_URL=http://127.0.0.1:3000 ARCHIVE_DIR=/var/lib/new-api-captures \
  node meta-info/archive-proxy/proxy.mjs
```

Point the API client at `http://127.0.0.1:3100` and keep its existing API key and endpoint. If the client expects a base URL ending in `/v1`, use `http://127.0.0.1:3100/v1`. `LISTEN_HOST` and `LISTEN_PORT` configure the bind address. For remote clients, put the proxy behind your HTTPS ingress.

The proxy archives POST requests under `/v1/`, `/v1beta/`, `/v1alpha/`, `/gemini/v1/`, and `/gemini/v1beta/` by default. Set `ARCHIVE_PATH_PREFIXES` to a comma-separated list to replace that selection. Other HTTP requests are forwarded without an archive. Requests sent directly to New API bypass the archive.

Each capture is written under `ARCHIVE_DIR/<UTC-date>/<request-id>/`. The `X-Archive-Request-Id` response header identifies the directory.

- `request.body` contains the client's HTTP body. The proxy spools it to disk before forwarding it.
- `response.body` contains the HTTP body returned through the proxy. The proxy writes SSE chunks as it forwards them. Bodies retain their content encoding, such as gzip.
- `meta.json` records the path without its query string, content types and encodings, status, timestamps, and completion flags. A partial transport or write leaves the corresponding flag false. A directory without `meta.json` can be in progress or left over from an interrupted process. The flags describe HTTP capture. They do not interpret model-specific SSE events.

Store the archive outside the repository and web root. Use a persistent disk with restricted access and your own retention policy. Authorization and Cookie headers are excluded from metadata. Contents submitted inside a body are retained verbatim.

## Install the optional summary

1. Sign in as Root and upload `plugin.js` in **Plugin Management**.
2. Add and enable a Request Parameters instance under **Request Processing**. Place it before ingress plugins that rewrite the request to see client-supplied parameter values.
3. Send a request and expand **Request Processing** in its usage log. Setting `temperature` to `0.4` on a supported model adds `temperature=0.4` to the summary. The notice is limited to 200 characters.

See the [Chinese walkthrough](./README.zh-CN.md) for PowerShell and the verification commands.
