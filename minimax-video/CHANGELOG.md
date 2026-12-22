---
changelogVersion: 1
plugin: "sonvee_minimax-video"
version: "1.0.3"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.0.3]

### Added

- Add a read-only route that returns the upstream New API gateway's model list.

## [1.0.2]

### Changed

- Keep the MiniMax H3 client model and document the current upstream capability set.
- Accept Base64 media inputs and forward the documented audio-generation option.
- Accept multipart file references and pass non-empty media URL values without scheme validation.
- Reject unsupported MiniMax H3 first/last-frame roles before submitting an upstream request.
- Resolve the upstream model from channel configuration, falling back to the client model when no mapping is provided.
- Forward duration, resolution, aspect-ratio, and media-input counts without model-specific range limits.
