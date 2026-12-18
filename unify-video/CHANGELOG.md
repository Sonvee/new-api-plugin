---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.4"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.2.4]

### Changed

- Keep only the five mainstream resolution conditions `480p`, `720p`, `768p`, `1080p`, and `2k`.
- Keep plugin numeric billing fields to reference image, reference video, reference audio, and video generation usage. Remove the duplicate surcharge usage field because New API already provides its built-in additional-charge setting.
- Keep `options.generate_audio` as a passthrough request option without making it a billing dimension.
- Accept any client-facing model listed on the channel and pass its channel `model_mapping` target through as the upstream model ID.

### Migration

- Recheck provider billing after upgrading. Configure resolution and plugin usage fields as needed, and use New API's built-in additional-charge setting for surcharges.
- Add each client-facing model name and its upstream model ID to the channel model list and `model_mapping`.
