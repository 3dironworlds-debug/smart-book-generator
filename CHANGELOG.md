# Changelog

## 1.0.1 — localization maintenance

- Persist interface language independently from book output language, while preserving direct Persian access.
- Confirm switching if a draft or generation is present; do not persist private draft text.
- Localize Persian interface settings, built-in API error messages and exported copy controls in all three output languages.
- Add 10 unit/regression tests and an HTTP navigation browser test. All 22 Node tests passed; the browser test requires a working Chromium installation.
- Document the creator and AI assistance in both languages and retain the prior real screenshots with version disclosure.

## 1.0.0 — bilingual publication candidate

- Added English UI and preserved Persian UI with shared JavaScript and styles.
- Localized book headers, fallback sections and export direction for English, Persian and Arabic.
- Preserved the local-model outline/chapter workflow, streaming preview and HTML/Markdown exports.
- Applied custom instructions to structured generation, normalized `/v1` server URLs, accepted non-stream JSON responses and rejected empty completions.
- Preserved streamed partial chapter text on request failure/cancellation; corrected outline fallback chapter counts.
- Added test suite, CI workflow, documentation, logo, social image and screenshots.

Version number is a proposed initial repository release, not a claim about historical upstream releases. Model quality and live-server compatibility require owner-side testing.
