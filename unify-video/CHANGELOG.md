---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.7"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.2.7]

### Changed

- Keep only the five mainstream resolution conditions `480p`, `720p`, `768p`, `1080p`, and `2k`.
- Keep plugin numeric billing fields to reference image, reference video, reference audio, and video generation usage. Remove the duplicate surcharge usage field because New API already provides its built-in additional-charge setting.
- Keep `options.generate_audio` as a passthrough request option without making it a billing dimension.
- Expand the selectable client-facing model presets to `seedance-2.5`, `seedance-2.5-flash`, `seedance-2.0`, `seedance-2.0-fast`, `seedance-2.0-mini`, `happywan`, `kling-4.5-preview`, `kling-4.5`, `minimax-h3`, `gemini-omni-1.2-flash`, `wan-3.0-video`, `happywan-prime`, and `muse-video-2.0`. Each preset can map to a separate upstream model ID.
- Clarify that channel `model_mapping` controls routing, while billing mode and expressions are configured in New API's system model-pricing settings.

### Migration

- Recheck model pricing after upgrading. Configure resolution and plugin usage fields as needed, and use New API's built-in additional-charge setting for surcharges.
- Additional selectable client-facing models must be declared in `meta.models` and the OpenAI video protocol model list before release.
