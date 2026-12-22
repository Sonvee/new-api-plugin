---
locale: en
translations:
  zh-CN: README.zh-CN.md
---
# MiniMax Video

MiniMax Video connects a New API Task Plugin channel to the normalized `video.v1` service used by `unify-video`. It exposes only the `MiniMax-H3` client model.

## Channel setup

Create a **Task Plugin** channel and bind `sonvee_minimax-video`.

- The default Base URL is `https://api.yy2img.ai`.
- The channel key is sent upstream as `Authorization: Bearer <key>`.
- The upstream model ID comes from the channel's `model_mapping` or other upstream model configuration. Without an explicit mapping, the plugin forwards the `MiniMax-H3` client model name.

## Models and endpoints

Clients use New API's OpenAI-compatible video endpoints.

| Endpoint | Model |
| --- | --- |
| `POST /v1/videos` | `MiniMax-H3` |
| `GET /v1/videos/{id}` | Task status |
| `GET /v1/videos/{id}/content` | Generated video |
| `GET /v1/upstream/models` | Models exposed by the upstream New API gateway |

The configured upstream must implement `POST /v1/videos`, `GET /v1/videos/{id}`, and `GET /v1/videos/{id}/content` under the Base URL.
The model-list route sends an authenticated `GET /v1/models` request to the upstream New API gateway and returns its OpenAI-compatible model list.

## Request fields

Send JSON with a non-empty `prompt`. `duration_seconds`, `resolution`, `aspect_ratio`, and `options.generate_audio` are forwarded as supplied, so the upstream service decides which values it accepts. Media inputs support a non-empty `url` or raw `base64` value, with optional `mime_type` for Base64. URL values are forwarded without scheme validation. The plugin checks the normalized media kind, role, and source shape, while upstream capability and count limits remain upstream concerns.

For local files, submit `multipart/form-data` with one `payload` field containing the JSON request and one file field for each `media_inputs[].file` value. The gateway converts those file references into Data URLs in the upstream JSON request. Include `version: "video.v1"` when sending local media.

## Billing

- `resolution` reports the selected `480p` or `768p` value when supplied.
- `seconds` is the requested `duration_seconds`.
- `image_count`, `video_count`, and `audio_count` count matching entries in `media_inputs`.

The plugin reports usage facts. Configure billing expressions and prices for `MiniMax-H3` in New API's model-pricing settings.

## Example

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "MiniMax-H3",
    "prompt": "A quiet lake at sunrise",
    "duration_seconds": 5,
    "resolution": "768p",
    "aspect_ratio": "16:9"
  }'
```

## Limits

This plugin accepts JSON and multipart requests. Each multipart file field name must be unique and referenced by a `media_inputs[].file` value in the `payload` JSON. The upstream service determines supported duration, resolution, aspect-ratio, and media-input capabilities.
