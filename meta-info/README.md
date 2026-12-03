---
translations:
  zh-CN: README.zh-CN.md
---
# Request Parameters

Shows selected request parameters and a preview of the latest user message containing text in New API under Usage Logs → Request Processing. The parameters include model, sampling, token limits, reasoning settings, and message and tool counts. The summary and preview share a 200-character limit. Long prompts end with `…`. Accounts with access to the usage log can read the preview.


1. Sign in as Root and upload `plugin.js` in Plugin Management.
2. Add and enable a Request Parameters instance under Request Processing. Choose where it runs and which models it covers. Put it before any ingress plugin that rewrites the request body if you want to see the original values.
3. Use Dry Run, then send a real request through the gateway. Open its Usage Log entry and expand Request Processing.

The plugin uses your existing relay channels and billing. Try a supported model on `POST /v1/chat/completions` with `stream: false`, `temperature: 0.4` and one user message with the content `Reply only with OK`. For a model named `gpt-4o-mini`, the notice includes `model=gpt-4o-mini, stream=false, temperature=0.4, messages=1, prompt=Reply only with OK`.

See the [Chinese walkthrough](./README.zh-CN.md) for the complete request and local validation commands.
