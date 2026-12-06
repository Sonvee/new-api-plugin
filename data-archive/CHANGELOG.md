---
changelogVersion: 1
plugin: data-archive
version: "0.7.1"
locale: en
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.7.1]

### Changed

- **Summary and archive fields** matches exact keys in the request summary and throughout `meta.json`. A blank selection keeps all valid fields, including captured identity information.

### Migration

- Update the plugin and archive proxy together. Check existing lists for exact names such as `model_name` and `is_stream` for archive metadata.
