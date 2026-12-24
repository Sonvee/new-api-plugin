---
changelogVersion: 1
plugin: "sonvee_muse-video"
version: "1.0.0"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.0.0]

### Added

- Generate `muse-video-2.0` videos through New API's OpenAI-compatible video endpoints.
- Convert duration, aspect-ratio, reference-media, and first/last-frame fields to the normalized `video.v1` request.
- Support JSON and multipart media inputs with task polling and authenticated video downloads.
