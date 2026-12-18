<p align="center"><img src="assets/social-preview.png" alt="Smart Book Generator — Local AI, chapter by chapter" width="100%"></p>

# Smart Book Generator

[فارسی](README.fa.md) · [Setup](#quick-start) · [Architecture](#how-it-works) · [Tests](#tests) · [Limitations](#limitations)

A lightweight, bilingual browser application by **Iron Crow** for drafting long-form educational and technical books with a local Llama/llama.cpp model server. Instead of asking the model to write an entire book in one request, it builds a structured outline and generates chapters sequentially, with live progress and an escaped Markdown preview.

## Features

- English and Persian interfaces, with left-to-right and right-to-left layouts.
- English, Persian and Arabic book output; localized generated headings and HTML direction.
- Structured generation: 1–30 chapters, 1–12 sections per chapter, and an approximate 5–1,000 page target.
- General/educational and technical/programming book modes; beginner, intermediate and advanced audience levels.
- Suggested prompts, custom instructions, and a single-request mode for custom-prompt-only input.
- Streaming text through an OpenAI-compatible chat-completions endpoint; cancellation, progress, word count and activity log.
- Preview of headings, lists, tables and fenced code, with raw HTML escaped.
- HTML and Markdown exports; settings stored locally in the browser when storage is available.
- No frontend build step, external CDN or paid API subscription required for a compatible local server.

## Screenshots

Actual application screens captured in Chromium for v1.0.0 using synthetic test responses. They do not demonstrate the quality of a real model.

| English interface | Persian interface |
| --- | --- |
| ![English book settings](assets/interface-en.png) | ![Persian book settings](assets/interface-fa.png) |

<details><summary>Example book preview (fixture content)</summary>

![Example rendered chapter with code and table](assets/preview-example.png)

</details>

## Quick start

1. Install [Python](https://www.python.org/downloads/) (for the static file server) and a compatible local model server, such as [llama.cpp](https://github.com/ggml-org/llama.cpp). Download a model that supports your intended output language. The model and inference server are not included.
2. Start the model server. For example, using a llama.cpp build with the `llama-server` executable:

   ```sh
   llama-server -m /path/to/model.gguf --host 127.0.0.1 --port 8080
   ```

   Use the appropriate executable path and supported arguments for your installed build. The server must permit the app's origin through CORS. Do not expose an unauthenticated server to the public Internet.
3. In the project directory, start the static server:

   ```sh
   python -m http.server 5500 --bind 127.0.0.1
   ```

   Windows users can instead use `Start-Book-Generator.cmd` if Python is available through `py` or `python`.
4. Open [http://127.0.0.1:5500/](http://127.0.0.1:5500/) in your browser. Choose **English** or **فارسی** at the top. Set the model URL to `http://localhost:8080` (a trailing `/v1` is also accepted) and select **Test connection**.
5. Enter a topic and configure the chapter count, sections, output language and page target. Set a realistic per-request token limit for your model. Select **Generate book**; export the result as HTML or Markdown.

A topic triggers outline + chapter generation; a custom prompt alongside a topic adds instructions to that workflow. A custom prompt without a topic triggers one model request. The language links remember the interface preference separately from the book output language. Opening the main URL restores the saved selection when storage is available. Switching reloads the page; if an unsaved draft or generation is present, the app requests confirmation. Export any current book before switching.

## How it works

```mermaid
flowchart LR
    A[Browser settings] --> B[Outline request]
    B --> C[Parse and normalize outline]
    C --> D[Sequential chapter requests]
    D --> E[Streaming Markdown preview]
    E --> F[HTML and Markdown export]
    D --> G[Local model server]
    G --> D
```

| File | Responsibility |
| --- | --- |
| `index.html`, `fa.html` | English and Persian interfaces |
| `interface-language.js` | Interface language preference and page selection |
| `app.js` | Generation state, outline fallback, rendering and export |
| `api.js` | Connection check, prompts, HTTP streaming and cancellation |
| `locales.js` | English/Persian/Arabic output labels |
| `style.css`, `atoms.js` | Responsive dark theme and optional animation |
| `tests/` | Node tests and optional browser smoke harness |
| `assets/` | Logo, social preview and real UI screenshots |

The API helper probes `GET /health` and `GET /v1/models`, then sends `POST /v1/chat/completions`. It expects a server that can select its loaded/default model without an explicit `model` field. No API key field is provided by this version.

## Tests

Node.js 20+ is required only for the test suite:

```sh
npm run check
npm test
```

Optional Chromium smoke test (uses in-memory application assets and mocked responses, not a live model):

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
python tests/language_browser.py
```

Verification for v1.0.1: 22 Node tests passed (12 original and 10 new), and JavaScript syntax checks passed. Browser execution was blocked in the update environment by a missing Chromium executable; the actual navigation and generation smoke tests still need to run in a compatible browser. Existing screenshots are from v1.0.0. To regenerate screenshots, add `--screenshots` to `browser_smoke.py`. Set `CHROMIUM_PATH` to an installed Chromium executable if necessary. The GitHub Actions workflow runs syntax checks and Node tests on pushes and pull requests.

## Privacy and safety

The frontend contains no analytics, third-party scripts or built-in cloud provider. Book topics and prompts are sent to the model server URL you configure; a remote URL is not local/private. Settings are stored in browser local storage; generated manuscripts are held in memory until exported. Do not enter secrets into prompts or expose an unauthenticated inference server to untrusted networks. Review model-generated text and code before using or publishing it.

## Limitations

- This application is a frontend, not a model or model installer. A running compatible server is required. CORS, context length, output quality and throughput depend on the selected server/model. A successful health probe does not guarantee inference compatibility.
- Page and word targets are approximate. The app requests complete chapters but cannot guarantee length, correctness, absence of hallucinations, or that a model will obey every instruction. A token cap may truncate a chapter. Outline fallbacks can supply generic chapter/section titles.
- There is no automatic manuscript save/resume, persistent conversation, PDF/EPUB generation, citation verification, or support for authenticated inference servers in this release.
- The Markdown renderer supports a subset of Markdown, not the complete CommonMark specification.
- The browser harness is designed to validate the interface and export blob contents with mock responses. Technical messages returned directly by a model server or browser may retain their original language. Real llama.cpp inference and Windows launch/publish scripts must be verified on the owner's machine.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Released under the [MIT License](LICENSE).


## About the Creator & AI-Assisted Development

**Iron Crow — Unity Game Developer & AI-Assisted Project Engineer**

My primary professional specialization is game development in Unity.

I engineered this project: its concept, functional requirements, workflows, design decisions, feature roadmap, and overall direction.

Coding and software implementation were carried out with the assistance of OpenAI's GPT models (ChatGPT), under my direction.

All the software projects in my GitHub portfolio are AI-assisted creations.

My goal is to demonstrate how human creativity, project engineering, game development experience, and artificial intelligence can work together to create practical, innovative, and accessible software.

**Project Engineering & Direction:** Iron Crow

**Primary Specialization:** Unity Game Development

**Coding & Implementation Assistance:** OpenAI GPT / ChatGPT

**Human Engineering × Artificial Intelligence**
