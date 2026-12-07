---
changelogVersion: 1
plugin: data-archive
version: "0.9.0"
locale: en
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.9.0]

### Added

- Control usage log and report metadata independently. Both settings default to enabled.

### Changed

- Save the matching usage log row and plugin report in separate `log_data` and `report_data` objects.

### Removed

- Removed the per-field metadata selection setting.

### Migration

- Update the plugin and companion proxy together. Readers of new archives should read `log_data` or `report_data` for this metadata.
