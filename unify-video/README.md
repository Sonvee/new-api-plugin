---
locale: en
translations:
  zh-CN: README.zh-CN.md
---
# Unify Video

Unify Video connects a New API Task Plugin channel to an upstream service that implements the normalized `video.v1` protocol.

## Channel setup

Create a **Task Plugin** channel and bind `sonvee_unify-video`.

- Default Base URL is `https://api.yy2img.ai`.
- The channel key is sent upstream as `Authorization: Bearer <key>`.
- The plugin declares these selectable client-facing models: `seedance-2.5`, `seedance-2.5-flash`, `seedance-2.0`, `seedance-2.0-fast`, `seedance-2.0-mini`, `happywan`, `kling-4.5-preview`, `kling-4.5`, `minimax-h3`, `gemini-omni-1.2-flash`, `wan-3.0-video`, `happywan-prime`, and `muse-video-2.0`. New API uses this list for the channel model choices. Billing fields come from `usageSchema` and are configured in system model-pricing settings.
- Map each client-facing name to its upstream model ID in `model_mapping`, for example `minimax-h3 -> minimax-h3-lh` and `wan-3.0-video -> 官网GW-低价-wan-3.0`.
- Configure the billing mode and expression for each declared client-facing model separately in New API's model-pricing settings. Channel model mapping controls routing and does not choose a billing expression.
- Clients call one of the declared client-facing model names. New API passes the mapping target in `ctx.upstreamModel`, and the plugin sends that value as the upstream request's `model`.
- To add another selectable client-facing model and its pricing entry, add its name to both `meta.models` and the `openai_video` protocol's `models`, then publish a new plugin version. Its upstream ID remains configurable through channel `model_mapping`.
- The plugin does not maintain an upstream model whitelist. Any model implementing the same normalized protocol can use the same channel.
- The four model IDs in the bundled upstream documents are protocol-validation examples only. Their model-specific limits remain the upstream service's responsibility.

New API keeps the client-facing name in `ctx.model` for billing and display, and places the `model_mapping` target in `ctx.upstreamModel`. The plugin uses the mapped name for the upstream `model` field, so each declared client-facing name can target a different upstream model.

## Gateway endpoint

Clients use the OpenAI-compatible Video endpoint:

`POST /v1/videos`

Tasks can then be retrieved and downloaded through New API:

- `GET /v1/videos/{id}`
- `GET /v1/videos/{id}/content`

The gateway owns the public task ID, polling, authentication, task storage, billing, and artifact URL. The plugin submits and polls the upstream normalized API.

## Request fields

| Field | Required | Description |
| --- | --- | --- |
| `model` | yes | The client-facing model name configured on the channel |
| `prompt` | yes | Video prompt |
| `duration_seconds` | yes | Positive integer duration; the selected upstream model defines the supported range |
| `resolution` | no | A normalized resolution string accepted by the selected upstream model |
| `aspect_ratio` | no | A normalized aspect-ratio string accepted by the selected upstream model |
| `media_inputs` | no | Normalized media array; supported kinds, roles, and quantities depend on the selected upstream model |

Other fields in the normalized request are forwarded upstream as well, so model-specific normalized fields do not need to be hard-coded into the plugin one by one. The complete `options` object is also forwarded, including fields such as `options.generate_audio` from the reference documents.

Each `media_inputs` entry must provide non-empty `kind` and `role` strings plus an HTTPS `url`. The four reference documents currently use `image`, `video`, and `audio` kinds with roles such as `reference`, `audio_reference`, `first_frame`, and `last_frame`. The plugin does not keep a model-specific whitelist for these values, allowing other models on the same normalized protocol to introduce additional media kinds or roles.

The plugin does not impose limits on the number of reference images, videos, audio inputs, or frame inputs. Callers choose quantities appropriate for the target model and the upstream service performs the final capability validation.

The plugin always sends `version: "video.v1"` upstream.

## Billing

The plugin reports these usage facts for every task:

- `image_count` counts reference-image entries in `media_inputs`, including first-frame and last-frame images.
- `video_count` counts reference-video entries in `media_inputs`.
- `audio_count` counts reference-audio entries in `media_inputs`.
- `seconds` is the requested `duration_seconds`.

When `resolution` is one of `480p`, `720p`, `768p`, `1080p`, or `2k`, the plugin reports it as a billing condition. Omitted or unsupported resolution strings remain valid request values and are forwarded upstream without a resolution billing fact.

Build the usage expression from `image_count`, `video_count`, `audio_count`, and `seconds`, corresponding to reference image, reference video, reference audio, and video generation usage. `image_count` uniformly includes ordinary reference images plus first-frame and last-frame images. New API's built-in additional-charge field remains available directly in the billing editor and does not need a plugin usage field.

The plugin reports usage facts but does not set prices. Set the billing mode and usage expression for each declared client-facing model in New API's model-pricing settings. If multiple channels use the same client-facing model, mapping it to different upstream IDs does not give those channels separate expressions. New API's plugin provider override is keyed by plugin and model, so channel-specific prices for the same plugin model require gateway support.

## Example

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "wan-3.0-video",
    "prompt": "A paper boat drifts across a quiet lake at sunrise.",
    "duration_seconds": 5,
    "resolution": "1080p",
    "aspect_ratio": "16:9"
  }'
```

For image guidance:

```json
{
  "model": "wan-3.0-video",
  "prompt": "Keep the paper boat texture and move it under the bridge.",
  "duration_seconds": 6,
  "resolution": "720p",
  "aspect_ratio": "16:9",
  "media_inputs": [
    {
      "kind": "image",
      "role": "reference",
      "url": "https://media.example.org/boat.jpg"
    }
  ]
}
```

An upstream-specific option example:

```json
{
  "model": "wan-3.0-video",
  "prompt": "A paper boat drifts across a quiet lake.",
  "duration_seconds": 6,
  "resolution": "768p",
  "aspect_ratio": "16:9",
  "options": {
    "generate_audio": false
  }
}
```

## Upstream contract

The upstream must provide these normalized endpoints below the configured Base URL:

- `POST /v1/videos`
- `GET /v1/videos/{id}`
- `GET /v1/videos/{id}/content`

Submission must return a JSON object with a non-empty `id`. Query responses must expose `status` with one of `queued`, `in_progress`, `completed`, or `failed`. The plugin also treats `cancelled`, `canceled`, and `expired` as failures. Unknown statuses are reported as `UNKNOWN` so New API can apply its polling failure policy.

The content endpoint may return video bytes or a same-origin redirect. New API forwards the channel authorization when retrieving the artifact.

## Limits

This version accepts JSON video creation requests. Media inputs must be reachable HTTPS URLs. Multipart file uploads are not converted to upstream URLs by this plugin.
