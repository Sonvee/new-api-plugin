---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.2.1"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.2.1]

### Changed

- Report output resolution and unified image/video/audio reference counts as task billing facts.
- Keep `options.generate_audio` as a passthrough request option without making it a billing dimension.
- Keep automatic and unrecognized resolutions in explicit enum values so administrators can configure fallback prices without restricting request fields.

### Migration

- Recheck the provider billing expression after upgrading and configure the resolution and image/video/audio count facts needed by each upstream model.
