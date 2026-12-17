---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.0"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.2.0]

### Changed

- Report output resolution, unified image/video/audio reference counts, and generated-audio state as task billing facts.
- Keep automatic and unrecognized resolutions in explicit enum values so administrators can configure fallback prices without restricting request fields.

### Migration

- Recheck the provider billing expression after upgrading and configure the resolution and image/video/audio count facts needed by each upstream model.
