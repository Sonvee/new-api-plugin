---
locale: en
translations:
  zh-CN: README.zh-CN.md
---
# Muse Video

Muse Video connects a New API Task Plugin channel to the normalized `video.v1` service for `muse-video-2.0` and `muse-video`, with per-generation aliases for both models.

## Channel setup

Create a **Task Plugin** channel and bind `sonvee_muse-video`.

- The default Base URL is `https://api.yy2img.ai`.
- The channel key is sent upstream as `Authorization: Bearer <key>`.
- The plugin sends `muse-video-2.0-c` upstream as `muse-video-2.0` and `muse-video-c` as `muse-video` by default. If a model mapping targets a model listed by the plugin, the destination model's usage profile applies.

## Models and endpoints

Clients submit the normalized `video.v1` request fields through New API's video endpoint.

| Endpoint | Model |
| --- | --- |
| `POST /v1/videos` | `muse-video-2.0`, `muse-video`, `muse-video-2.0-c`, `muse-video-c` |
| `GET /v1/videos/{id}` | Task status |
| `GET /v1/videos/{id}/content` | Generated video |

The configured upstream must implement all three paths under the Base URL.

## Request fields

The request body follows the documented normalized `video.v1` protocol. Supported protocol fields include `model`, `prompt`, `duration_seconds`, `resolution`, `aspect_ratio`, `version`, `operation`, and `media_inputs`. Media entries use `kind`, `role`, and one of the documented media source fields. User-provided protocol values are forwarded for the upstream service to validate.

Fields from other video models, including `options`, `generate_audio`, and top-level billing helper fields such as `reference_image_count`, `image_count`, `video_count`, `audio_count`, and `seconds`, are removed before the Muse request is sent upstream because they are not part of the documented Muse request schema.

A request can include `first_frame` on its own. Include `first_frame` whenever you provide `last_frame`. Omit `aspect_ratio` and keep ordinary reference media out of frame requests. JSON and multipart requests are supported. For multipart requests, put the JSON in a `payload` field and reference each uploaded file from `media_inputs[].file`.

## Billing

- For `muse-video-2.0` and `muse-video`, use `u("seconds")` to price the requested `duration_seconds` per second.
- For `muse-video-2.0-c` and `muse-video-c`, use `u("count")` to price each video generation. The plugin reports a count of `1` per generation and sends the requested duration upstream.
- `resolution` reports the requested resolution when supplied. The current upstream documentation lists `720p`.
- `image_count`, `video_count`, and `audio_count` count the corresponding entries in `media_inputs`. First and last frames count as images.

Configure billing expressions and prices in New API's model-pricing settings.

## Example

```bash
curl https://gateway.example.com/v1/videos \
  -H "Authorization: Bearer sk-..." \
  -H "Content-Type: application/json" \
  -d '{
    "model": "muse-video-2.0",
    "prompt": "A quiet harbor at sunrise",
    "version": "video.v1",
    "duration_seconds": 5,
    "resolution": "720p",
    "aspect_ratio": "16:9"
  }'
```

## Limits

The upstream documentation allows 4 to 60 seconds, `720p`, up to 20 reference images, 5 reference videos, and 5 reference audios, with 30 total reference items. Requests over 30 seconds are joined by the upstream service. The upstream service remains responsible for content validation and generation limits.
