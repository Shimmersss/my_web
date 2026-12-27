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

> The interface is in Chinese. The new workbench is available as a [local preview](#isolated-local-preview). The new features and design have not been deployed to production.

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

Tap the sun or moon on the home page to switch between day and night. Open the train window with 看风景 or choose one of four scenes below the timer. Draw fireflies at sunset or connect the stars at night. When it rains, wipe the mist from the glass. Press ⌘ K or Ctrl K and search for “aurora” to jump to the [northern lights](http://127.0.0.1:4173/focus?window=1&sky=aurora). Tap to hide or show the controls. Choose 拍明信片 and open 光绘 to draw in three colors of light. Add a short note and save the scene as a JPEG postcard in your browser. Sound starts only when you choose it. The view stays still when your device prefers reduced motion.

- The Vue 3 frontend calls the site's own `/api/*`. Spring Boot handles external requests, secrets, file proxies, queues and subprocesses.
- **Accounts and credits** — invite-code sign-up, HttpOnly cookie + CSRF sessions, daily check-in, credits reserved per task, and retryable refunds when a task fails.
- **Runs on small servers** — designed for **2 vCPU / 4 GB RAM**. Long jobs use bounded queues, single workers and disk-backed task files, with memory and swap guards.
- **Everywhere** — PWA support, dark mode, and an Android client built on GeckoView.

## Features

Start at the [coastal passport](http://127.0.0.1:4173/passport). Deliver a letter, finish a puzzle, connect the stars, solve a chess problem and shape an island. Collect all five stamps to unlock a fireworks postcard. For study sessions, turn a [mind map](http://127.0.0.1:4173/mind-map) into flashcards or speaker notes. The [illustrated guide](docs/plans/2026-12-27-coastal-study.md) covers all nine new pages.

| Module | Route | What it does | Status |
| --- | --- | --- | --- |
| My tasks | `/tasks` | Search and filter your own recent work, then return to the original tool | Local preview |
| Focus train | `/focus` | Focus sessions, breaks, cross-tab timer and [interactive train window](http://127.0.0.1:4173/focus?window=1) | Local preview |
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
| 🌙 Moonlit collection | `/moonlit-collection` | 22 Major Arcana × 5 independent themes = 110 theme cards, shown as holographic cards with tilt, thickness and foil effects | ✅ Live |
| ✨ Moonlit draw | `/moonlit-draw` | Spend credits to draw theme cards; the charge and the draw share one transaction, and the price is set in the admin console. Daily check-in also grants a card of the day, and duplicates add to your count. | ✅ Live |
| 🔮 Moonlit reading | `/tarot-reading` | Ask → choose a spread (single / three-card / either-or) → shuffle and cut → pick from the fan → 3D flip → instant meanings → optional AI deep reading. The server decides card order, orientation and theme; AI readings cost credits. | ✅ Live |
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

The images above show the local preview. The remaining screenshots show the tools in earlier builds.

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

The wall is grouped by the 22 base cards. Open one to switch between its five independent themes and read their meanings.

<img src="docs/images/screenshots/moonlit-collection.jpg" alt="Moonlit collection" width="860">

<table>
  <tr>
    <td width="55%"><img src="docs/images/screenshots/moonlit-detail.jpg" alt="Theme detail"></td>
    <td width="45%"><img src="docs/images/screenshots/moonlit-draw.jpg" alt="Credit draw result"></td>
  </tr>
  <tr>
    <td align="center">Theme detail: five independent themes and owned copies</td>
    <td align="center">Credit draw: reveal animation and theme meaning</td>
  </tr>
</table>

### 🔮 Moonlit reading

The page has a Canvas night sky, an astrolabe, a heptagram shuffle and FLIP fly-ins. Animations only change transform and opacity, and they respect the reduced-motion setting. These screenshots were taken locally with the frontend mock mode (`VITE_TAROT_MOCK=1`).

<table>
  <tr>
    <td width="68%"><img src="docs/images/screenshots/tarot-reading.jpg" alt="Three-card spread"><br><img src="docs/images/screenshots/tarot-shuffle.jpg" alt="Shuffle and cut"></td>
    <td width="32%"><img src="docs/images/screenshots/tarot-mobile.jpg" alt="Mobile reading"></td>
  </tr>
  <tr>
    <td align="center">Desktop: three-card spread, shuffle and cut</td>
    <td align="center">Mobile: instant meanings and series resonance</td>
  </tr>
</table>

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
  API --> Disk[(".run/ task files<br/>translations · decks · images")]
  API -- subprocess --> Babel["BabelDOC + Tesseract<br/>PDF translation"]
  API -- subprocess --> Worker["Node worker<br/>Codex CLI · reveal.js<br/>PPTD export · Chromium QA"]
  API --> Ext["External services<br/>Zotero · GitHub · LLM<br/>GPT Image · Tavily"]
```

- The browser never calls external services directly; downloads and attachments go through authenticated backend proxies.
- Each kind of long job has its own bounded queue and a single worker. Moonlit reading tasks recover from SQL, and refund claims are recorded separately.
- Unfinished jobs are re-queued after a backend restart. Refunds can be retried, and the UI never shows a refund as done before it is.

## Tech stack

| Layer | Stack |
| --- | --- |
| Frontend | Vue 3, Vite 5, Naive UI, Pinia, Vue Router, vue-i18n, PDF.js, Citation.js, marked + DOMPurify, Sass |
| Backend | Spring Boot 3.2, Java 17, MyBatis-Plus, Spring JDBC, PDFBox, BCrypt |
| Data | MySQL (production) / H2 (local), disk-backed task files |
| Documents and slides | BabelDOC, Tesseract, PyMuPDF, Docling / MarkItDown, Codex CLI, open-kimi-ppt-skill (PPTD), reveal.js, Playwright + Chromium, LibreOffice, Poppler |
| 3D cards | three.js (GLTF), Blender (offline authoring) |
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

Run the following commands from the repository root. Allow several GB of free space for dependencies and the bundled Moonlit artwork.

```bash
npm --prefix backen ci
npm --prefix front ci
mvn -B -ntp -f backen/pom.xml package
VITE_API_BASE_URL=/api npm --prefix front run build
npm --prefix front run preview:local
```

Open <http://127.0.0.1:4173/>. The terminal prints the path to a private file with a regular test account. Each launch starts a fresh in-memory H2 database. Logs, test credentials and any task files remain in a separate `.run/workbench-*/` directory. Keep that directory private. Press Ctrl+C to stop the preview.

- To explore the admin console, launch with `npm --prefix front run preview:local -- --with-admin`. The extra test account is saved in a separate owner-only file named `preview-admin.local`. Keep real credentials out of this sandbox.
- On macOS, double-click [preview.command](preview.command) after building to reopen the running preview or start a new instance.
- Set `SHIMMER_PREVIEW_PORT=4174` to use another port. With the server running, run `npm --prefix front run test:preview` from another terminal with the same port setting and an installed Chrome browser. Use `CHROME_PATH` for a custom Chromium executable.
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

> 💡 Just want to see the Moonlit reading UI? Start the frontend with `VITE_TAROT_MOCK=1 npm --prefix front run dev`. Draws and AI readings then use in-browser mock data and never reach the backend. Production builds do not include the mock code.

## Configuration

All secrets are read from the root `.env.local`, which Git ignores. [`.env.local.example`](.env.local.example) lists every variable (blank values and placeholders only) and doubles as a configuration checklist.

| Group | Main variables | Purpose |
| --- | --- | --- |
| Accounts | `ROOT_USERNAME`, `ROOT_PASSWORD`, `ADMIN_KEY`, `AUTH_COOKIE_SECURE` | root bootstrap, session cookie |
| Database | `DB_URL`, `DB_DRIVER`, `DB_USERNAME`, `DB_PASSWORD` | leave blank for H2; point to MySQL in production |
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
│   ├── src/views/          pages (Publications, Translate, PptGenerate, TarotReading, Moonlit* …)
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

For real MySQL transaction behaviour, run `MatchmakingMySqlIT` against an isolated test database (see WORKFLOW). Passing on H2 does not replace MySQL verification.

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
- [ ] Fully layered 3D theme assets for the remaining 21 cards ([art guidelines](docs/tarot-v2/README.md))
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
