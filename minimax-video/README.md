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
- The default upstream model is `MiniMax-H3`. If your service uses a mapped model ID, configure `model_mapping`, for example `MiniMax-H3 -> minimax-h3-lh`.

## Models and endpoints

Clients use New API's OpenAI-compatible video endpoints.

| Endpoint | Model |
| --- | --- |
| `POST /v1/videos` | `MiniMax-H3` |
| `GET /v1/videos/{id}` | Task status |
| `GET /v1/videos/{id}/content` | Generated video |

The configured upstream must implement `POST /v1/videos`, `GET /v1/videos/{id}`, and `GET /v1/videos/{id}/content` under the Base URL.

## Request fields

Send JSON with a non-empty `prompt` and positive integer `duration_seconds`. `resolution` is optional. When supplied, it must be `480p` or `768p`. The optional `aspect_ratio`, `media_inputs`, and `options` fields are forwarded through the normalized protocol. Each `media_inputs[].url` must be a non-empty string and is forwarded unchanged without scheme restrictions. Supported URL formats depend on the upstream service.

## Billing

- `resolution` reports the selected `480p` or `768p` condition when supplied.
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
    "resolution": "480p",
    "aspect_ratio": "16:9"
  }'
```

## Limits

This plugin accepts JSON requests and passes normalized request fields to the upstream service. Model-specific duration, aspect-ratio, and media-input capabilities are determined by that service. Multipart uploads are not converted into upstream media URLs.
