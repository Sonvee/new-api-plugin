---
changelogVersion: 1
plugin: data-archive
version: "0.7.4"
locale: en
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [0.7.4]

### Changed

- `meta.json` merges fields from the matching New API usage log at the top level, preserving their original names and values. The proxy keeps its own values for duplicate fields. The log's `request_id` corresponds to `new_api_request_id` in the archive.
- **Archive fields** selects usage log fields by exact name. Leave it blank to include all fields from the matching log. The proxy always keeps its capture metadata.
