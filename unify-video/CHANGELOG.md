---
changelogVersion: 1
plugin: "sonvee_unify-video"
version: "0.1.0"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.1.0]

### Added

- Add a reusable Task Plugin channel for normalized `video.v1` upstream video APIs.
- Support OpenAI-compatible video creation, task polling, and authenticated video content downloads through New API.
- Support duration, resolution, aspect ratio, reference images, reference videos, reference audio, first-frame, and last-frame inputs.
- Validate the shared normalized `video.v1` contract against four different upstream model documents, including passthrough of model-specific options such as `options.generate_audio`.
- Report requested video duration through the `seconds` usage field for task billing.
- Allow a Task Plugin channel to serve any configured upstream model ID that follows the normalized video protocol.
