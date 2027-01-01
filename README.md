<div align="center">

# Shimmer Desk · 闪闪小站

**A coastal workspace for reading papers, making slides, drawing and taking a break.**

**English** · [简体中文](README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Assets: CC BY-NC-SA 4.0](https://img.shields.io/badge/assets-CC%20BY--NC--SA%204.0-lightgrey.svg)](LICENSE-ASSETS.md)
![Vue 3](https://img.shields.io/badge/Vue-3.5-42b883?logo=vuedotjs&logoColor=white)
![Spring Boot 3](https://img.shields.io/badge/Spring%20Boot-3.2-6db33f?logo=springboot&logoColor=white)
![Java 17](https://img.shields.io/badge/Java-17-orange?logo=openjdk&logoColor=white)
![Node.js 20.19+](https://img.shields.io/badge/Node.js-20.19%2B-339933?logo=nodedotjs&logoColor=white)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

<img src="docs/images/screenshots/home-station.jpg" alt="Shimmer Desk home page" width="860">

</div>

> The interface is in Chinese. The workbench, study tools, coastal games, Moonlit redesign and screening room are available in the [local preview](#isolated-local-preview). These changes have not been deployed.

## Contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Repository layout](#repository-layout)
- [Tests and checks](#tests-and-checks)
- [Deployment](#deployment)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License and credits](#license-and-credits)

## Overview

Use ⌘ K or Ctrl K to find a tool, then star it to keep it at the front of your desk. Import a BibTeX or RIS reading list and pick passages from a PDF in your browser. Sign in to follow your translation, presentation and image jobs from one place.

In 摘录整理, open 试读手册 to try the four-page coastal field guide. Choose 原页阅读 to zoom up to 300% and drag or long-press to select text on the page. Tap a page number in the excerpt list to revisit it. Supported browsers highlight unique matches. Scanned images need OCR first.

To make slides from just a few passages, select a PDF in PPT 生成, choose 从 PDF 选段, then review and reorder the excerpts. Confirming 使用摘录 attaches a text file containing the chosen passages and page numbers. To switch back to the full PDF, choose 改用原件 and confirm. The selection stays in the form, so you can return to it with 改用摘录. Nothing is uploaded until you request generation. Leaving the original PDF attached sends the entire document when you submit.

After signing in, check in from the navigation bar or the home leaderboard. The daily card comes with a stamped ticket. Save it as a PNG with the date, card and theme. The image omits the account name and credit balance. Opening the card again returns the same daily draw.

Tap the sun or moon on the home page to switch between day and night. Open the train window with 看风景 or choose one of four scenes below the timer. Draw fireflies at sunset or connect the stars at night. When it rains, wipe the mist from the glass. Press ⌘ K or Ctrl K and search for “aurora” to jump to the [northern lights](http://127.0.0.1:4175/focus?window=1&sky=aurora). Tap to hide or show the controls. Choose 拍明信片 and open 光绘 to draw in three colors of light. Add a short note and save the scene as a JPEG postcard in your browser. Sound starts only when you choose it. The view stays still when your device prefers reduced motion.

- The Vue 3 frontend calls the site's own `/api/*`. Spring Boot handles external requests, secrets, file proxies, queues and subprocesses.
- **Accounts and credits** — invite-code sign-up, HttpOnly cookie + CSRF sessions, daily check-in, credits reserved per task, and retryable refunds when a task fails.
- **Runs on small servers** — designed for **2 vCPU / 4 GB RAM**. Long jobs use bounded queues, single workers and disk-backed task files, with memory and swap guards.
- **Everywhere** — PWA support, dark mode, and an Android client built on GeckoView.

## Features

Start at the [coastal passport](http://127.0.0.1:4175/passport). Deliver a letter, finish a puzzle, connect the stars, solve a chess problem and shape an island. Collect all five stamps to unlock a fireworks postcard. For study sessions, turn a [mind map](http://127.0.0.1:4175/mind-map) into flashcards or speaker notes. The [illustrated guide](docs/plans/2026-12-27-coastal-study.md) covers all nine new pages.

| Module | Route | What it does | Status |
| --- | --- | --- | --- |
| My tasks | `/tasks` | Search and filter your own recent work, then return to the original tool | Local preview |
| Focus train | `/focus` | Focus sessions, breaks, cross-tab timer and [interactive train window](http://127.0.0.1:4175/focus?window=1) | Local preview |
| Excerpts | `/excerpt` | Read a PDF text layer, pick passages, repair line breaks and undo changes. Includes a four-page illustrated sample. | Local preview |
| Mind maps | `/mind-map` | Move branches, exchange text outlines, save a PNG and turn the map into cards or a talk | Local preview |
| Flashcards | `/recall` | Write questions and cloze cards, schedule reviews with FSRS, save locally or export JSON | Local preview |
| Rehearsal | `/rehearsal` | Practice with a PDF or script, compare runs and optionally record and replay sections | Local preview |
| Sea mail | `/post-game` | Aim twelve deliveries in changing winds and take a daily challenge | Local preview |
| Jigsaws | `/puzzle` | Six landscapes, four sizes, personal photos and a custom island puzzle | Local preview |
| Observatory | `/observatory` | Change the time and location, follow the Moon and planets and trace eight star patterns | Local preview |
| Chess | `/chess` | Two players on one screen, three computer levels, replay and eight mate-in-one puzzles | Local preview |
| Pocket island | `/island` | Sculpt a coastline, adjust the tide and lighting, save artwork or exchange editable islands | Local preview |
| Coastal passport | `/passport` | Earn five stamps, arrange them on a landscape, add a message and print a postcard as PNG | Local preview |
| Local references | `/publications` | Import, deduplicate and export BibTeX and RIS in the browser. Up to 1 MB per file and 500 entries total. | Local preview |
| 📚 Library | `/publications` | Syncs a private Zotero library; browse by collection, keyword and type. The backend proxies PDF / Markdown / snapshot attachments on demand. Citation export included. | ✅ Live |
| 🌐 Translation | `/translate` | BabelDOC produces Chinese-only and bilingual PDFs that keep layout, figures and formulas. Scanned pages without a text layer go through Tesseract OCR first, and appendices after the references are translated too. PNG/JPG images go through a vision model. | ✅ Live |
| 📊 Slides | `/contact` | Start from a prompt and/or uploaded material (PDF, Word, PPT, Excel, Markdown, web pages…). **PPTX**: Codex lays out the deck in one of ~30 PPTD design systems, which is then exported as an editable file. **HTML**: 13 reveal.js themes, 13 semantic layouts and four motion levels. Pick 3–30 slides or let it decide, with optional web research and GPT Image 2 visuals. Real renders are quality-checked, and revisions are versioned. | ✅ Live |
| 🎨 Image studio | `/image-generate` | Text-to-image and reference-image editing with size and quality options. History is kept, downloads require auth, and failed tasks refund credits. | ✅ Live |
| 🌙 Moonlit collection | `/moonlit-collection` | 22 Major Arcana with five themes each. Explore 110 animated cards with tilt, depth, side-by-side comparisons and a personal selection. | Original live · redesign local |
| ✨ Moonlit draw | `/moonlit-draw` | Draw 1, 5 or 10 cards for credits. Review the charge, reveal each card or the whole set, then revisit your history. Daily check-in still uses the main site. | Original live · redesign local |
| 🔮 Moonlit reading | `/tarot-reading` | Ask a question, pick a spread and cut the deck. Choose from the fan and read the cards together. The server determines order, theme and orientation. AI reports are optional and cost credits. | Original live · redesign local |
| 🎬 Screening room | `/media` | A private media library, resumable uploads, streaming, playback history, episode matching and search across five public catalogues. | Local preview |
| 🐙 GitHub radar | `/news` | Featured repositories plus weekly and monthly star rankings of new GitHub projects, with AI summaries. READMEs are fetched through the backend. | ✅ Live |
| 💬 Guestbook | `/guestbook` | Public messages with single-level replies, likes and in-site notifications. Authors can delete their own posts; root moderates everything. | ✅ Live |
| 🛠️ Admin | `/admin` | Cumulative credits and charges, settings search, visibility, models, retention, pricing, check-in, invites, users and ledger | Existing tools live, redesigned console in local preview |
| 📱 Android | `/download-app` | GeckoView shell with file upload/download and App Links; it refreshes automatically when brought back to the foreground. | ✅ Beta `0.3.7-internal` |

## Screenshots

### Along the coast

<img src="docs/images/screenshots/coastal-passport.jpg" alt="A fireworks postcard with all five challenge stamps and a departure stamp" width="860">

| Pocket island | Mind maps |
| --- | --- |
| ![Island and landscape tools](docs/images/screenshots/coastal-island.jpg) | ![An outline ready for practice](docs/images/screenshots/coastal-mind-map.jpg) |

[All nine new pages](docs/plans/2026-12-27-coastal-study.md) · [Eleven illustrations and their prompts](docs/plans/2026-12-27-coastal-art.md)

### The view from the train

<img src="docs/images/screenshots/night-train.jpg" alt="A heart traced in starlight over a moonlit sea" width="860">

<img src="docs/images/screenshots/aurora-postcard.jpg" alt="A postcard saved from the browser after drawing a heart and five stars" width="650">

<img src="docs/images/screenshots/daily-ticket.png" alt="Daily card and a dated, stamped souvenir ticket" width="600">

The workbench, Moonlit and screening room images show the local preview. The other screenshots show earlier builds.

### 📚 Zotero library

Collections, tags, attachments and citation export on one page. Attachments are streamed on demand, so browser and JVM memory use stays bounded.

<img src="docs/images/screenshots/publications.jpg" alt="Zotero library" width="860">

### 🌐 PDF and image translation

Four steps: upload, configure, translate, preview. Choose the page range, target font style and speed mode. Long documents are queued page by page and slow down automatically when memory is tight.

<img src="docs/images/screenshots/translate.jpg" alt="PDF translation settings" width="680">

### 📊 Material to slides

Give it a prompt, some material, or both. In the local preview, 选择风格 opens the style library. The 30 PPTX styles use illustrative layouts and palettes. Each of the 13 HTML themes includes five rendered samples. Once a job completes, the preview comes from its output.

<img src="docs/images/screenshots/ppt-generate.jpg" alt="Slide generation" width="700">

### 🎨 Image studio

<img src="docs/images/screenshots/image-generate.jpg" alt="Image studio" width="860">

### 🌙 Moonlit collection and draws

Open 深海幻月, touch the water and press F to enter the immersive gallery. Step through the cards or compare all five themes for the same card. Each has its own choreography, timing and composition. The selection stays in your browser. The server stores the actual collection.

<img src="docs/images/screenshots/moon-cinema.jpg" alt="The Moon underwater in the immersive gallery" width="860">

Confirm the price before drawing. One transaction records the debit, the cards and the count for each theme. After an interruption you can check the original request.

<img src="docs/images/screenshots/moon-cinema-draw.jpg" alt="Ten-card draw with first encounters marked" width="860">

### 🔮 Moonlit reading

A crystal ball, an astrolabe and a 22-card fan guide single-card, three-card and choice spreads. Use the arrow keys and Enter to pick cards. Reduced motion is supported. The captures below use the isolated local backend.

<table>
  <tr>
    <td width="50%"><img src="docs/images/screenshots/moon-cinema-fan.jpg" alt="Choosing from the fan"></td>
    <td width="50%"><img src="docs/images/screenshots/moon-cinema-reading.jpg" alt="Revealing the first card and its orientation"></td>
  </tr>
</table>

### 🎬 Screening room

Start with two original shorts. Create a private series, add authorized files in a batch and check episode gaps and duplicates against a public guide. Search Bangumi, TVmaze, Wikimedia Commons, NASA and Internet Archive. Each result links to its source.

In the persistent local preview, choose **全网搜索 → 公开视频** or try **溪谷瀑布**. Eligible videos support same-origin playback and an optional private copy. Review the size and credit before saving. Queue multiple clips and resume within 24 hours of pausing. You can play saved clips without an external connection while signed in to the running local server. See [video sources and caching](docs/plans/2027-01-01-discovery-video.md).

<img src="docs/images/screenshots/cinema-library.jpg" alt="Resuming a private series" width="860">

Enter lines such as `00:00 Opening` and `00:05 Coast` in an episode description to jump to or loop a chapter. Import a local SRT or WebVTT file and seek by dialogue. The browser decodes the original file using authenticated byte-range requests.

<img src="docs/images/screenshots/cinema-player.jpg" alt="Chapter list and active two-second loop" width="860">

See the [design and references](docs/plans/2026-12-27-moon-cinema.md), [media API](docs/plans/2026-12-27-media-api.md) and [asset tools](tools/cinema/README.md).

### 🐙 GitHub radar

<img src="docs/images/screenshots/github.jpg" alt="GitHub radar" width="860">

## Architecture

```mermaid
flowchart LR
  subgraph Client["Clients"]
    Web["Vue 3 + Vite<br/>Naive UI · Pinia · PWA"]
    App["Android<br/>GeckoView shell"]
  end
  Web -- "/api/* · cookie + CSRF" --> API
  App --> Web
  subgraph Server["Spring Boot 3 · Java 17"]
    API["REST / SSE API<br/>auth · credits · queues"]
    Cache["In-memory cache<br/>Zotero snapshot"]
  end
  API --> Cache
  API --> SQL[("MySQL / H2<br/>accounts · credits · tasks · collections")]
  API --> Disk[("Task files and media<br/>documents · images · episodes · covers")]
  API -- subprocess --> Babel["BabelDOC + Tesseract<br/>PDF translation"]
  API -- subprocess --> Worker["Node worker<br/>Codex CLI · reveal.js<br/>PPTD export · Chromium QA"]
  API --> Ext["External services<br/>Zotero · GitHub · LLM<br/>GPT Image · Tavily"]
```

- The browser calls the site API. The server handles catalogue requests, thumbnails and authenticated file access. Public source pages open separately when clicked.
- Each kind of long job has its own bounded queue and a single worker. Moonlit reading tasks recover from SQL, and refund claims are recorded separately.
- Unfinished jobs are re-queued after a backend restart. Refunds can be retried, and the UI never shows a refund as done before it is.

## Tech stack

| Layer | Stack |
| --- | --- |
| Frontend | Vue 3, Vite 5, Naive UI, Pinia, Vue Router, vue-i18n, PDF.js, Citation.js, marked + DOMPurify, Sass |
| Backend | Spring Boot 3.2, Java 17, MyBatis-Plus, Spring JDBC, PDFBox, BCrypt |
| Data | MySQL (production) / H2 (local), disk-backed tasks and media, HTTP Range playback |
| Documents and slides | BabelDOC, Tesseract, PyMuPDF, Docling / MarkItDown, Codex CLI, open-kimi-ppt-skill (PPTD), reveal.js, Playwright + Chromium, LibreOffice, Poppler |
| Moonlit | Canvas 2D, WebGL, CSS 3D and WebP layers. Blender and GLB remain part of the offline art pipeline. |
| Mobile | Android + Mozilla GeckoView |
| Ops | `project.sh` local orchestration, systemd + Nginx, release scripts with backup and rollback |

## Quick start

### Requirements

| Required | Optional (only for that feature) |
| --- | --- |
| Java 17, Maven 3.9+ | [uv](https://github.com/astral-sh/uv) + BabelDOC 0.6.2, Tesseract (`eng`) — PDF translation |
| Node.js 20.19+ and npm | LibreOffice, Poppler, Google Chrome / Chromium, Noto CJK fonts — slide rendering and QA |
| macOS or Linux (bash) | MySQL 8 — a production-like local database |

### Isolated local preview

**Windows x64.** Open the latest passing push on the [development branch in Actions](https://github.com/Shimmersss/my_web/actions?query=workflow%3A%22Shimmer+Web+CI%22+branch%3Acodex%2Fshimmer-workbench). Download `Shimmer-Windows-x64.zip` under Artifacts, extract the whole folder and run `Shimmer.exe`. Select **查看账号** for local credentials. Close the window to stop the service. Node.js and Java are bundled. The executable is unsigned. Verify the source and checksum before running it.

- Stop the app before backing up the entire `%LOCALAPPDATA%\ShimmerWeb\cinema-local` folder. Extract updates to a new program folder. On Windows, `%LOCALAPPDATA%\ShimmerWeb` replaces `.run` for preview data. Browser-only data remains tied to the browser profile and port.
- Console launchers are [cinema.cmd](cinema.cmd) for a persistent library and [preview.cmd](preview.cmd) for a temporary session. Type `q` and press Enter to quit. See [Windows and Ubuntu builds in CI](docs/plans/2026-12-27-windows-ci.md) for source builds.

**Ubuntu 24.04 x64.** Download `Shimmer-Ubuntu-x64.tar.gz` from the same successful [Actions run](https://github.com/Shimmersss/my_web/actions?query=workflow%3A%22Shimmer+Web+CI%22+branch%3Acodex%2Fshimmer-workbench). Match its SHA-256 to the build log, then run these commands as your regular user. Both Node.js and Java are included.

```bash
tar -xzf Shimmer-Ubuntu-x64.tar.gz
cd Shimmer-Ubuntu-x64
sha256sum --check --strict --quiet SHA256SUMS.txt && ./cinema.sh
```

Press Ctrl+C to stop. Use `./cinema.sh --no-open` to skip the browser or `./preview.sh` for a temporary session. Before upgrading, stop the app and back up `~/.local/share/ShimmerWeb/cinema-local` (or `$XDG_DATA_HOME/ShimmerWeb/cinema-local` when configured). Unpack the new version into a separate folder.

**From source on macOS or Linux**

Run the following commands from the repository root. Allow several GB of free space for dependencies and the bundled Moonlit artwork.

```bash
npm --prefix backen ci
npm --prefix front ci
mvn -B -ntp -f backen/pom.xml package
VITE_API_BASE_URL=/api npm --prefix front run build
npm --prefix front run preview:library
```

From [Home](http://127.0.0.1:4175/), open the [coastal passport](http://127.0.0.1:4175/passport), [Moonlit](http://127.0.0.1:4175/moonlit-collection?card=major-18-theme-02) or the [screening room](http://127.0.0.1:4175/media). On macOS, double-click [cinema.command](cinema.command) to start or reopen this preview after building. Press Ctrl+C in its terminal to stop it.

Browsers keep separate local data for each port. To move a deck or an island from another preview, export a JSON backup on its original port and import it on the new one. Other scores and stamps stay in the original browser and port.

- An ordinary account starts with 600 test credits. Its initial credentials live in `.run/cinema-local/preview.local`. The local administrator uses a separate `preview-admin.local` file. Both files are owner-only. Keep credentials out of source control.
- This profile keeps the database, cards, library and playback history across restarts. Stop the preview before backing up the whole `.run/cinema-local/` directory, including `server/` and `library/`. Use a separate profile for integration tests.

- To try a temporary workspace, run `npm --prefix front run preview:local` or use [preview.command](preview.command) on macOS. Open <http://127.0.0.1:4173/>. This starts a fresh in-memory H2 database. The terminal prints the path to the test account in a private `.run/workbench-*/` folder. Append `-- --with-admin` to the npm command to include an administrator.
- In another terminal, run `SHIMMER_PREVIEW_PORT=4175 npm --prefix front run test:preview` with Chrome installed. Match the port to your instance. Use `CHROME_PATH` to select a Chromium executable.
- The service binds to loopback and uses its own home directory. Jobs requiring paid model credentials, a signed-in CLI or a private Zotero account will report their actual configuration errors. Try the excerpts, local references and train window without credentials. Rebuild the sample with `uv run front/scripts/build-reading-sample.py`.

### Run

```bash
git clone https://github.com/Shimmersss/my_web.git
cd my_web
cp .env.local.example .env.local      # set at least ROOT_PASSWORD
chmod 600 .env.local
npm --prefix backen install           # slide worker dependencies (optional)
PROJECT_DB_MODE=h2 ./project.sh start # in-memory H2, no MySQL required
```

The first start installs frontend dependencies and packages the backend automatically. Then:

- Frontend: <http://localhost:3000>
- Backend: <http://localhost:8080> (`/api/health`)
- Sign in as root with `ROOT_USERNAME` / `ROOT_PASSWORD` from `.env.local`, then create invite codes in the admin console to register regular accounts.

Useful commands:

```bash
./project.sh status            # frontend, backend and MySQL status
./project.sh restart backend   # restart only the backend
./project.sh logs backend      # follow backend logs
./project.sh stop              # stop everything
```

> For Moonlit, use the [isolated preview](#isolated-local-preview) to test actual server draws and recovery. No paid model credentials are provided.

## Configuration

All secrets are read from the root `.env.local`, which Git ignores. [`.env.local.example`](.env.local.example) lists every variable (blank values and placeholders only) and doubles as a configuration checklist.

| Group | Main variables | Purpose |
| --- | --- | --- |
| Accounts | `ROOT_USERNAME`, `ROOT_PASSWORD`, `ADMIN_KEY`, `AUTH_COOKIE_SECURE` | root bootstrap, session cookie |
| Database | `DB_URL`, `DB_DRIVER`, `DB_USERNAME`, `DB_PASSWORD` | H2 for development, MySQL in production |
| Screening room | `MEDIA_STORAGE_DIR`, `MEDIA_MAX_BYTES`, `MEDIA_MAX_FILE_BYTES`, `MEDIA_MIN_FREE_BYTES` | Private media path, per-owner limit, file limit and minimum free space. The optional loopback catalogue is off by default. |
| Public videos | `MEDIA_DISCOVERY_VIDEO` | Off by default. The persistent local launcher enables [streaming and private copies](docs/plans/2027-01-01-discovery-video.md). The temporary preview keeps this off. |
| Library | `ZOTERO_API_KEY`, `ZOTERO_USER_ID` | Zotero sync |
| Text model | `LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`, `LLM_VISION_*` | OpenAI-compatible API for image translation, summaries and readings |
| PDF translation | `BABELDOC_*`, `TRANSLATION_*` | BabelDOC command, model, chunking and resource guards |
| Slides | `PPT_GENERATION_*`, `TAVILY_*`, `SEMANTIC_SCHOLAR_API_KEY` | Codex, rendering tools, research and slide visuals |
| Images | `IMAGE_GENERATION_*`, `PPT_GENERATION_IMAGE_GENERATION_*` | GPT Image 2 endpoint and queue limits |

Most models, prices, retention periods and section visibility can also be changed live in `/admin`.

## Repository layout

```text
.
├── backen/                 Spring Boot backend (package com.web.backen; the directory is intentionally "backen")
│   ├── src/main/java/      auth · zotero · translate · ppt · imagegen · moonlit · matchmaking · guestbook · github …
│   ├── src/main/resources/ application.yml, schema.sql, deck and theme data
│   └── scripts/            BabelDOC runner, OCR, document parsing, ppt-agent / ppt-codex workers
├── front/                  Vue 3 frontend
│   ├── src/views/          pages (Publications, Translate, PptGenerate, TarotReading, Media, Moonlit* …)
│   ├── src/components/     shared, tarot and Moonlit components
│   └── public/             PWA, template previews, tarot assets and holographic flashcards
├── android/                GeckoView Android client
├── vendor/                 third-party runtime (open-kimi-ppt-skill)
├── deploy/                 release, origin hardening and APK publishing scripts
├── docs/                   workflow, specs, tarot art guidelines and screenshots
├── output/                 tarot art production projects and review evidence
└── project.sh              local start / stop / status
```

> `backen` is not a typo — please don't rename it to `backend`.

## Tests and checks

Pick checks by what you changed; the full table is in the [validation matrix](docs/WORKFLOW.md#验证矩阵):

```bash
npm --prefix front run build      # frontend build plus navigation, PWA, PDF preview and reading-flow gates
mvn -f backen/pom.xml test        # backend tests
npm --prefix backen test          # PPT / HTML worker tests
```

Use an [isolated MySQL instance](docs/WORKFLOW.md#验证矩阵) for transaction and migration tests, including `MatchmakingMySqlIT`, `WorkspaceRecoveryMySqlIT`, `MoonlitMySqlIT` and `MediaMySqlIT`. See the [browser test guide](docs/plans/2026-12-27-moon-cinema.md#可复现的检查) for authenticated draws, media and search.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for production steps, backups (always back up both SQL and `.run/`), resource settings and rollback. Android builds and releases are covered in [android/README.md](android/README.md).

- The repository contains no production hosts or credentials. Release targets come only from a local mode-`0600` `.deploy.local` or the current shell (template: [`.deploy.local.example`](.deploy.local.example)).
- A 200 from `/api/health` is not proof of a good release: also check the four task types and pending compensations, and run one real task.
- BabelDOC's working set can approach 2.8 GB per document. On 4 GB machines, keep single-page chunks and the cgroup / swap guards.

## Roadmap

- [x] Zotero library, PDF / image translation, OCR for scanned pages
- [x] Dual-pipeline decks: PPTX (PPTD) and HTML (reveal.js)
- [x] Image studio, guestbook with notifications, Android client
- [x] Moonlit collection: 110 independent theme cards, credit draws, daily check-in
- [x] Moonlit reading: server-side draws, upright/reversed cards, AI deep readings ([spec](docs/plans/2026-10-13-moonlit-divination.md))
- [x] Local preview of 110 card animations, portable layers and the screening room
- [ ] Complete the separate [3D art review](docs/tarot-v2/README.md) for all Blender and GLB projects
- [ ] Per-task container isolation and egress limits for PPTX generation, before opening it to regular users

## Contributing

Issues and pull requests are welcome! Before you start, please read:

- [Contributing guide](CONTRIBUTING.md) — workflow, checks and ground rules
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security policy](SECURITY.md) — report vulnerabilities privately, not in public issues
- [Docs index](docs/README.md) and [project workflow](docs/WORKFLOW.md) (in Chinese)

## License and credits

- **Code**: [MIT License](LICENSE) © 2026 Li Zexuan (Shimmersss)
- **Artwork and screenshots**: [CC BY-NC-SA 4.0](LICENSE-ASSETS.md), covering the tarot faces, the 110 theme cards, flashcard assets, site icons and README screenshots
- **Third-party components** keep their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full list

Special thanks to [Vue](https://vuejs.org/), [Naive UI](https://www.naiveui.com/), [Spring Boot](https://spring.io/projects/spring-boot), [BabelDOC](https://github.com/funstory-ai/BabelDOC), [open-ppt-skill](https://github.com/jinwyp/open-ppt-skill), [reveal.js](https://revealjs.com/), [OpenAI Codex](https://github.com/openai/codex), [PDF.js](https://mozilla.github.io/pdf.js/), [three.js](https://threejs.org/), [Tesseract](https://github.com/tesseract-ocr/tesseract), [GeckoView](https://mozilla.github.io/geckoview/), [Zotero](https://www.zotero.org/), the [Tarotoo tarot dataset](https://github.com/Tarotoo-com/tarotoo-tarot-dataset) and [BJTU-Slides-Template](https://github.com/Allenpandas/BJTU-Slides-Template).

> ⚠️ Per upstream, the editor assets in `vendor/open-kimi-ppt-skill/editor/` are reverse-engineered from Kimi/neo-ppt and are not covered by MIT. Read [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) before you fork or redistribute.
