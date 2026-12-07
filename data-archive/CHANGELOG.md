---
changelogVersion: 1
plugin: data-archive
version: "0.9.2"
locale: en
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.9.2]

### Changed

- Place the report metadata switch before the callback secret, followed by the usage log switch and its access token.

### Fixed

- Exclude HTTP request bodies, response bodies, and stream events from `report_data`. Find archived HTTP content in the separate body files.
