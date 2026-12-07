---
changelogVersion: 1
plugin: data-archive
version: "0.8.0"
locale: en
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.8.0]

### Changed

- The proxy applies the result filter from the Data Archive panel before writing any files. With callbacks enabled, the proxy buffers bodies in memory and marks truncated bodies in retained archives.

### Migration

- Update the plugin and companion proxy together. With callbacks enabled, a request without a matching callback is skipped.
