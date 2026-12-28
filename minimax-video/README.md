---
locale: en
translations:
  zh-CN: README.zh-CN.md
---
# MiniMax Video

MiniMax Video connects a New API Task Plugin channel to the normalized `video.v1` service used by `unify-video`.

## Channel setup

Create a **Task Plugin** channel and bind `sonvee_minimax-video`.

- The default Base URL is `https://api.yy2img.ai`.
- The channel key is sent upstream as `Authorization: Bearer <key>`.
- Set `model_mapping` in the channel when the upstream uses a different model ID. By default the plugin sends the base model ID without the `-c` suffix.

## Models and endpoints

Clients use New API's OpenAI-compatible video endpoints.

| Endpoint | Model |
| --- | --- |
| `POST /v1/videos` | `minimax-h3`, `minimax-h3-768p`, `minimax-h3-2k`, `minimax-h3-c`, `minimax-h3-768p-c`, `minimax-h3-2k-c` |
| `GET /v1/videos/{id}` | Task status |
| `GET /v1/videos/{id}/content` | Generated video |

The configured upstream must implement `POST /v1/videos`, `GET /v1/videos/{id}`, and `GET /v1/videos/{id}/content` under the Base URL.

## Request fields

Send JSON with a non-empty `prompt` and use the normalized `video.v1` fields documented for the upstream model. `duration_seconds`, `resolution`, `aspect_ratio`, and media inputs are forwarded as supplied. Media inputs support a non-empty `url` or raw `base64` value, with optional `mime_type` for Base64. URL values are forwarded without scheme validation. The plugin checks the normalized media kind, role, and source shape, while upstream capability and count limits remain upstream concerns.

For local files, submit `multipart/form-data` with one `payload` field containing the JSON request and one file field for each `media_inputs[].file` value. The gateway converts those file references into Data URLs in the upstream JSON request. Include `version: "video.v1"` when sending local media.

## Billing

- `resolution` reports the supplied resolution when it is listed in the model's usage profile.
- Base models report the requested `duration_seconds` as `seconds`. Use `u("seconds")` for per-second pricing.
- Models ending in `-c` report `count: 1` per task. Use `u("count")` for per-video pricing.
- `image_count`, `video_count`, and `audio_count` count matching entries in `media_inputs`.

Configure billing expressions and prices for each model in New API's model-pricing settings. The plugin reports `count` when either the client model or mapped upstream model uses a per-video profile. A `-c` client alias mapped to its declared base model still reports `count: 1`, so `u("count")` remains available. With no channel mapping, the plugin removes `-c` from the outgoing upstream model ID.

For the documented fixed-768p model, use `minimax-h3-768p-c` with `u("count")`. The upstream receives `minimax-h3-768p` by default. It supports 4 to 15 seconds with up to nine reference images and three reference audio clips. The upstream charges a flat rate per video and includes reference media in that rate.

## Example

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "minimax-h3-768p-c",
    "prompt": "A quiet lake at sunrise",
    "duration_seconds": 5,
    "resolution": "768p",
    "aspect_ratio": "16:9"
  }'
```

## Limits

This plugin accepts JSON and multipart requests. Each multipart file field name must be unique and referenced by a `media_inputs[].file` value in the `payload` JSON. The upstream service determines supported duration, resolution, aspect-ratio, and media-input capabilities.
