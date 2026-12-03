---
translations:
  zh-CN: README.zh-CN.md
---
# Request Parameters

Shows a short summary of client request parameters in Usage Logs → Request Processing on New API. It records selected model, sampling, token limit and reasoning values, plus message and tool counts. Message text, tool definitions, attachments, request headers and credentials are outside the summary. The gateway allows up to 200 characters per notice.

1. Sign in as Root and upload `plugin.js` in Plugin Management.
2. Add and enable a Request Parameters instance under Request Processing. Choose where it runs and which models it covers. Put it before any ingress plugin that rewrites the request body if you want to see the original values.
3. Use Dry Run, then send a real request through the gateway. Open its Usage Log entry and expand Request Processing.

The plugin uses your existing relay channels and billing. Try a supported model on `POST /v1/chat/completions` with `stream: false`, `temperature: 0.4` and one message. For a model named `gpt-4o-mini`, the notice includes `model=gpt-4o-mini, stream=false, temperature=0.4, messages=1`.

See the [Chinese walkthrough](./README.zh-CN.md) for the complete request and local validation commands.
