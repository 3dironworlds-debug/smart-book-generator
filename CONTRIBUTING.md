# Contributing

Before contributing, check the repository license. If it is absent, contact the owner before redistributing or submitting code.

- Describe the problem and a reproducible scenario in an issue. Include the interface/output language, browser, server type and relevant settings; omit private prompts and credentials.
- Keep English/Persian UI labels and all three output-language paths consistent.
- Add tests for behavior changes, then run `npm run check` and `npm test`. For UI changes, run `python tests/browser_smoke.py` as described in the README.
- Make small, focused changes and describe testing and remaining limitations in your pull request. Do not commit models, manuscripts, credentials or local configuration.
