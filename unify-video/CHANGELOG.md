---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.2"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.2.2]

### Changed

- Keep only the five mainstream resolution conditions `480p`, `720p`, `768p`, `1080p`, and `2k`.
- Order numeric billing fields as image, video, audio, seconds, and the per-request surcharge slot.
- Keep `options.generate_audio` as a passthrough request option without making it a billing dimension.

### Migration

- Recheck the provider billing expression after upgrading and configure the resolution, media-count, seconds, and surcharge values needed by each upstream model.
