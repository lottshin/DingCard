# MCP Automation Guide

**English** · [简体中文](mcp.md)

DingCard ships an MCP (Model Context Protocol) server — `dingcard-mcp` — so AI clients (Claude Code, Codex, Grok Build (formerly Cursor), Claude Desktop, Trae, Cherry Studio, Qoder, CodeBuddy, or any stdio MCP host) can generate decks, posters, OG cards, and Markdown card sets without touching the browser UI, verify them in real headless Chrome, export finished files, and hand the exact editable layers to a human in the browser editor.

```text
list_templates → create_document_from_content / create_poster_from_content / create_document_from_html
      → check_document (real Chrome layout & contrast QA; fix: true auto-shrinks overflowing text)
      → apply_actions (same reducer as the browser editor)
      → render_document (PNG / JPG / PDF / long image / 3×3 grid + preview thumbnails)
      → open_in_editor (hand off to the browser) or share_document (mobile-ready link + QR)
```

The server keeps active documents in memory and passes lightweight `documentId` handles between tools (so clients don't shuffle large JSON blobs back and forth). Rendering uses the exact same pipeline as the editor: character-subset web font embedding, framed-image readiness waits, and full support for v44 freeform layers as well as DOM-measured Markdown pagination.

---

## Quick Setup

`dingcard-mcp` is published on npm with the built frontend bundled inside (`dist/app`) and listed in the official MCP Registry as `io.github.lottshin/dingcard`.

**Requirements**: **Node.js 22+** and a local **Google Chrome** installation (or set `DINGCARD_CHROME_PATH` to Chromium).

### Claude Code / Codex (one command)

```bash
claude mcp add dingcard -- npx -y dingcard-mcp
# or for Codex:
codex mcp add dingcard -- npx -y dingcard-mcp
```

### Grok Build (formerly Cursor) / Claude Desktop / Trae / Cherry Studio / Qoder / CodeBuddy

Paste this standard stdio block into any MCP client:

```json
{
  "mcpServers": {
    "dingcard": { "command": "npx", "args": ["-y", "dingcard-mcp"] }
  }
}
```

| Client | Where to paste |
| --- | --- |
| **Grok Build** (formerly Cursor) | `~/.cursor/mcp.json`, project `.mcp.json`, or **Settings → MCP** |
| **Claude Desktop** | `claude_desktop_config.json` (**Settings → Developer → Edit Config**) |
| **Trae** | AI sidebar **Settings → MCP → Add → Manual JSON** |
| **Cherry Studio** | **Settings → MCP Servers → Edit JSON** (works with DeepSeek, Qwen, Doubao, Claude, GPT, etc.) |
| **Qoder / CodeBuddy** | **Settings → MCP → Manual JSON**, `~/.qoder/settings.json`, or project `.mcp.json` |

Tip: in Mainland China networks where `fonts.googleapis.com` is slow or unreachable, add `"env": { "DINGCARD_FONTS_URL": "https://fonts.googleapis.cn" }` inside the `"dingcard"` entry.

### Lightweight CLI (`dingcard`)

The same npm package includes a `dingcard` CLI for shell scripts, CI pipelines, and terminal agents:

```bash
npx -y --package=dingcard-mcp dingcard templates --kind poster
npx -y --package=dingcard-mcp dingcard poster --template og-card-freeform \
  --title "Ship Faster" --subtitle "Editable cards for AI agents" --out ./out
npx -y --package=dingcard-mcp dingcard outline ./notes.md \
  --template founder-pitch-freeform --out ./out --format pdf
npx -y --package=dingcard-mcp dingcard html ./card.html --out ./out
npx -y --package=dingcard-mcp dingcard check ./deck.json --fix
npx -y --package=dingcard-mcp dingcard render ./deck.json --out ./out --format png --scale 2
```

### Built-in Prompts & Agent Skill

- **4 MCP Prompts** (available directly in MCP clients that support prompts): `make_card_deck`, `make_poster`, `markdown_to_cards`, `html_to_editable_design`.
- **Agent Skill**: this repository ships a standard skill file at [skills/dingcard/SKILL.md](../skills/dingcard/SKILL.md).

---

## Tools Overview (24 Tools)

Tool descriptions stay intentionally compact to keep context usage low; full schemas and examples live in `get_guide` and MCP resources.

| Category | Tool | Purpose |
| --- | --- | --- |
| **Guides & discovery** | `get_guide` | Read full reference guides on demand (`document-model`, `actions`, `deck-content`, `outline`, `poster-content`, `layered-poster`, `html-import`, `templates`, `check`, `render-export`). |
| | `list_templates` | Browse 118 built-in templates (`kind`, `format`, `q` filters); pass `ids` (up to 12) for full capacity, colors, and slide counts. |
| | `list_assets` | Search built-in `icons` (97), `decorations` (48), `styles` (palettes + font pairings), `text_styles` (16), `collages` (6), `mockups` (6 editable phone/browser/laptop/tablet frames), `image_masks` (8 shape masks), `filter_presets` (8), and `shadow_presets` (5). |
| **Create** | `create_document_from_template` | Instantiate a template as a fresh document (`documentId` for freeform; Markdown envelope for long reads). |
| | `create_document_from_content` | Build a full deck from structured JSON (`title`, `subtitle`, `pages[]`, `ending`), replacing all sample copy and picking page layouts automatically (`section`, `statement`, `list`, `data`, `closing`). |
| | `create_document_from_outline` | Same as above, authored as a Markdown outline (`#` cover, `##` pages, `-` points, `>` quote, `## 结尾：…` / closing). |
| | `create_poster_from_content` | Fill any single-page template (`title`, `subtitle`, `body`, `recipient`, `details`, `table`, `chart`, `cta`, `tag`, `brand`, `image`, plus layered `foregroundImage` & multiply `surfaceLabels`) and optionally emit multi-size campaigns via top-level `formats`, per-format Clean Plate `backgrounds`, and `tone` (`"light"`/`"dark"`). Pass `documentId` to append slide(s) to an existing deck. |
| | `create_document_from_html` | Lay out custom HTML/CSS in a sandboxed headless browser and convert every box, text run, list, table, image, and inline `<svg>` into editable freeform nodes. |
| | `add_template_pages` | Insert specific pages from any freeform template into an existing document (mix templates across pages). |
| **Inspect & edit** | `inspect_document` | Return page summaries, recursive node tree, and active colors/fonts/body size. |
| | `validate_document` | Strictly validate v44 JSON (auto-migrating v1–v43) and store it as a `documentId`. |
| | `apply_actions` | Apply `FreeformAction` operations using the exact reducer the browser UI runs (`node/update-content`, `node/update-style`, `node/align`, `node/distribute`, `node/apply-mask`, `document/restyle`, `slide/insert`, etc.). |
| | `add_decorations` | Place hand-drawn circles, underlines, arrows, stickers, and badges by ID, optionally `below` a target layer. |
| | `get_document` | Retrieve full document JSON or write it to a `.json` file on disk. |
| **Stock photos** | `search_images` | Search commercial-safe stock photos (via deployed server or Openverse CC0). |
| | `import_stock_image` | Import a stock photo result into a deployed server asset store. |
| **Image intelligence** | `analyze_image` | Inspect a photo (file/URL or document node) for dominant swatches, WCAG light/dark palettes, subject bounding box & focal point, and ranked negative-space safe text zones (`recommendedInk` + `needsScrim`). |
| | `remove_background` | Remove image backgrounds locally (`auto` / 0 MB instant `solid` / lazy open-source `ai` `hd` BiRefNet-lite, `general` u2netp, or `portrait` MODNet, or `mode: "none"` for fade/outline only, or `DINGCARD_REMOVE_BG_URL`), with tight margin trim, directional `edgeFade` (`bottom`/`top`/`left`/`right`/`vignette`), and circular sticker outlines; outputs a transparent PNG or updates a document image node in place. |
| **Check & export** | `check_document` | Measure every page in headless Chrome with export fonts and report visual issues (see below). `fix: true` auto-shrinks overflowing text and snaps near-misaligned edges. |
| | `render_document` | Export freeform pages as per-page PNG/JPG, a multi-page PDF, one tall stitched image (`long: true`), or a 3×3 WeChat Moments grid (`grid: true`), plus JPEG previews for visual inspection. |
| | `render_markdown` | Paginate and export a Markdown card envelope (`rednote`, `weibo`, `twitter` sizes; 9 built-in looks; `pixelRatio: 3`). |
| **Handoff & cloud** | `open_in_editor` | Serve the document on loopback and open it in the browser editor as a new editable project. |
| | `share_document` | Render, upload to a deployed DingCard server, and return a public link + scannable QR code (`action`: share / `list` / `revoke`). |
| | `server_projects` | List, open, or save projects stored on a deployed DingCard server (`action`: `list` / `open` / `save`). |

---

## MCP Resources (7 Read-Only URIs)

- `dingcard://schema/freeform` — complete v44 document schema and validation rules
- `dingcard://schema/actions` — `FreeformAction` union reference for `apply_actions`
- `dingcard://templates` — full catalog of all 118 templates
- `dingcard://examples/freeform` — complete v44 freeform document example
- `dingcard://examples/markdown` — complete Markdown card envelope example
- `dingcard://icons` — all 97 built-in line icons with 24×24 SVG paths
- `dingcard://decorations` — all 48 built-in hand-drawn decorations and badges

---

## Document Handles & Local Images

- **Handles**: Creation and editing tools store up to 32 active documents in memory (LRU) and return `{ documentId, version }`. Tools accept `documentId` (recommended), inline `document` JSON, or `documentPath` (a JSON file inside the document directory).
- **Local images**: Any `src` on an image node, shape image fill, or slide background can be a local path (`/path/to/photo.jpg`, `~/Pictures/a.png`, `./cover.webp`, or `file://…`). The server embeds PNG, JPEG, GIF, WebP, AVIF, and SVG files (up to 20 MB each) as data URLs so exported JSON stays portable.

---

## Layout QA (`check_document`)

`check_document` renders every page with the exact embedded export fonts and reports issues with `{ page, slideId, node, path, kind, message }`:

- **Text & clipping**: `text-overflow` (actual clipped ink + measured `fitFontSize`), `text-overlap`, `covered-text`, `off-page`, `tiny-text` (< 18px), `empty-text`, `sample-text` (leftover template placeholder copy).
- **Contrast**: `low-contrast` (< 4.5:1 for normal text and data elements, < 3:1 for large display text ≥ 48px or ≥ 40px bold; samples actual background pixels behind text over photos).
- **Composition & vectors**: `misalignment` (4–10px near-misses on added layers), `edge-margin` (2–14px awkward edge gap), `empty-band` (> 25% unintentional blank vertical strip), `empty-frame` (blank placeholder shape), `path-overflow` (returns exact fitting `viewBox`), `empty-path`, `image-failed`, `data-clipped`, `progress-label-overflow`, `tiny-qrcode` / `low-contrast-qrcode`, `too-many-fonts` / `too-many-colors` / `weak-heading`.

Pass `fix: true` to automatically apply `fitFontSize` for `text-overflow` and snap `misalignment`, then re-verify in one call.

---

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DINGCARD_CHROME_PATH` | *(auto)* | Path to Chrome/Chromium (e.g. `/usr/bin/chromium` on Linux). Falls back to system Google Chrome. |
| `DINGCARD_BROWSER_IDLE_MS` | `60000` | Warm browser reuse idle timeout (ms). Repeated `check_document` / `render_document` / `create_document_from_html` calls reuse one Chromium process with an isolated `BrowserContext` per call. Set `0` to close after every call. |
| `DINGCARD_FONTS_URL` | *(Google Fonts)* | Alternate CSS host replacing `https://fonts.googleapis.com` (e.g. `https://fonts.googleapis.cn` when Google Fonts is unreachable). |
| `DINGCARD_FONT_CACHE_DIR` | `~/.cache/dingcard/fonts` | Persistent local web-font cache (`$XDG_CACHE_HOME/dingcard/fonts` when XDG is set). Cached fonts work offline. |
| `DINGCARD_APP_URL` | *(bundled editor)* | Target DingCard editor URL for `open_in_editor` (defaults to the local bundled editor on loopback). |
| `DINGCARD_APP_PORT` | `5390` | Loopback port for the bundled editor served by `open_in_editor`. |
| `DINGCARD_DIST_DIR` | `<repo>/dist` or bundled `dist/app` | Custom frontend build directory for headless rendering. |
| `DINGCARD_SERVER_URL` | *(unset)* | Self-hosted DingCard server URL for `share_document` and `server_projects`. |
| `DINGCARD_SERVER_TOKEN` | *(unset)* | Scoped API token (`images`, `shares`, `drafts`) for `DINGCARD_SERVER_URL` (alternative: `DINGCARD_SERVER_USERNAME` + `DINGCARD_SERVER_PASSWORD`). |

---

## Running from Source

```bash
npm --prefix mcp ci
npm --prefix mcp run build
npm run mcp            # starts the stdio MCP server
npm --prefix mcp test  # fast unit suite
```

## Security & Boundaries

- Local static and `open_in_editor` servers bind exclusively to `127.0.0.1` with path-traversal guards and random per-document IDs.
- `create_document_from_html` renders HTML inside a script-disabled sandboxed frame (scripts and event handlers are stripped; only explicitly referenced local images/stylesheets are read).
- `stdout` is strictly reserved for JSON-RPC messages; all logs and diagnostics go to `stderr`.
- Without `DINGCARD_SERVER_URL`, the server never talks to any DingCard backend (only optional web-font fetches cached locally, with a 10s fallback to system fonts).

The MCP document directory defaults to `.dingcard-documents` under the working directory. Set `DINGCARD_DOCUMENT_DIR` to select a dedicated directory. The `get_document` tool creates new JSON files there and preserves existing files.
