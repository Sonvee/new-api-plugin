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
- The plugin manifest declares `unify-video` as an internal routing anchor so New API can identify requests handled by this Task Plugin.
- Put the real client-facing model names you want to use in the channel model list, such as `官网GW-低价-wan-3.0`, `kling-video-v4-1080p`, or any other compatible model.
- In the channel `model_mapping`, map each of those model names to `unify-video`. For example, map `官网GW-低价-wan-3.0` to `unify-video`.
- The plugin recognizes this routing mapping and restores the original client model name in the upstream `model` field, so dozens or hundreds of real model IDs do not need to be hard-coded into `meta.models`.
- The plugin does not maintain an upstream model whitelist. Any model implementing the same normalized protocol can use the same channel.
- The four model IDs in the bundled upstream documents are protocol-validation examples only. Their model-specific limits remain the upstream service's responsibility.

The recommended setup maps each real client-facing model name to `unify-video`. For example, map `官网GW-低价-wan-3.0 -> unify-video`. New API keeps the original client model name in `ctx.model` and places the routing anchor in `ctx.upstreamModel`. The plugin detects this mapping and sends `ctx.model` as the upstream `model` field, so both clients and the third-party service continue to use the real model name. The plugin also remains compatible with the older reverse mapping form, `unify-video -> real upstream model ID`.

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

- `seconds` is the requested `duration_seconds`.
- `resolution` is `auto` when omitted. Common values are normalized to independent enum values including `360p`, `480p`, `540p`, `576p`, `720p`, `768p`, `1080p`, `1440p`, `2k`, `2160p`, and `4k`; other values use `other`. This affects billing facts only and does not restrict request resolution strings.
- `image_count`, `video_count`, and `audio_count` count the corresponding entries in `media_inputs`. Image counts include reference images and first or last frame images.
- `media_count` counts every `media_inputs` entry, including kinds added by future protocol extensions.
- `reference_image_count`, `reference_video_count`, and `reference_audio_count` count ordinary reference media separately.
- `first_frame_count` and `last_frame_count` count first-frame and last-frame images separately.
- `generate_audio` is `unspecified`, `enabled`, or `disabled`, preserving the difference between an omitted upstream option and an explicit audio-generation choice.

Configure the provider billing expression with the fields your upstream model uses. The task billing editor can create separate resolution tiers and combine `u("seconds")` with the media-count facts. A model can therefore charge different per-second rates for 480p, 720p, and 1080p and add separate reference-image, video, or audio charges. A duration-only model can continue to use only `u("seconds")`.

The plugin does not set prices or impose model-specific media limits. The gateway administrator chooses the expression for each configured model and provider variant.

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
