---
changelogVersion: 1
plugin: data-archive
version: "0.7.5"
locale: en
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.7.5]

### Added

- Set the **Usage log access token** in the plugin configuration below **Archive callback secret**. The proxy uses the token from the matching callback to look up usage logs.

### Removed

- Removed environment variable configuration for the usage log token. Enter your existing token in the plugin panel when upgrading.
