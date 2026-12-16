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
- The plugin declares the public model alias `unify-video`.
- Configure the channel with `unify-video`, then map that alias to the exact upstream model ID you want to call.
- The plugin does not maintain an upstream model whitelist. Any upstream model that implements the same normalized protocol can use this channel mapping.
- The four model IDs in the bundled upstream documents are protocol-validation examples only. Their model-specific limits remain the upstream service's responsibility.

The plugin sends `ctx.upstreamModel` as the upstream `model` field when the channel maps `unify-video`. Without a mapping, it sends `unify-video`.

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
| `model` | yes | `unify-video` |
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

The usage field is `seconds`. Its value is the requested `duration_seconds`.

Configure a per-second task billing expression for the `unify-video` provider variant.

## Example

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "unify-video",
    "prompt": "A paper boat drifts across a quiet lake at sunrise.",
    "duration_seconds": 5,
    "resolution": "1080p",
    "aspect_ratio": "16:9"
  }'
```

For image guidance:

```json
{
  "model": "unify-video",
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
  "model": "unify-video",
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
