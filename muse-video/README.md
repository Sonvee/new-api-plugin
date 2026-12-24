---
locale: en
translations:
  zh-CN: README.zh-CN.md
---
# Muse Video

Muse Video connects a New API Task Plugin channel to the normalized `video.v1` service for the `muse-video-2.0` model.

## Channel setup

Create a **Task Plugin** channel and bind `sonvee_muse-video`.

- The default Base URL is `https://api.yy2img.ai`.
- The channel key is sent upstream as `Authorization: Bearer <key>`.
- Set a model mapping only when the upstream model name differs from `muse-video-2.0`.

## Models and endpoints

Clients use New API's OpenAI-compatible video endpoints.

| Endpoint | Model |
| --- | --- |
| `POST /v1/videos` | `muse-video-2.0` |
| `GET /v1/videos/{id}` | Task status |
| `GET /v1/videos/{id}/content` | Generated video |

The configured upstream must implement all three paths under the Base URL.

## Request fields

The OpenAI-compatible request accepts `prompt`, `duration`, `resolution`, `ratio`, `referenceImages`, `referenceVideos`, `referenceAudios`, `first_image`, and `last_image`. The plugin converts these fields to the normalized `video.v1` fields `duration_seconds`, `aspect_ratio`, and `media_inputs` before submission, and forwards user values for the upstream service to validate.

The upstream documentation describes first and last frame requests as a pair without a ratio, and documents the supported reference-media combinations. The plugin does not enforce those capability rules. JSON and multipart requests are supported. For multipart requests, put the JSON in a `payload` field and reference each uploaded file from `media_inputs[].file`.

## Billing

- `seconds` is the requested `duration_seconds` value. Configure the model price per second.
- `resolution` reports the requested resolution when supplied. The current upstream documentation lists `720p`.
- `image_count`, `video_count`, and `audio_count` count the corresponding entries in `media_inputs`. First and last frames count as images.

The plugin reports usage facts. Configure billing expressions and prices for `muse-video-2.0` in New API's model-pricing settings.

## Example

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "muse-video-2.0",
    "prompt": "A quiet harbor at sunrise",
    "duration": 5,
    "resolution": "720p",
    "ratio": "16:9"
  }'
```

## Limits

The upstream documentation allows 4 to 60 seconds, `720p`, up to 20 reference images, 5 reference videos, and 5 reference audios, with 30 total reference items. Requests over 30 seconds are joined by the upstream service. The upstream service remains responsible for content validation and generation limits.
