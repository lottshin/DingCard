---
name: dingcard
description: Design and export social cards, posters, slide decks, and paginated Markdown long-read cards using DingCard (MCP or CLI). Use when asked to create Xiaohongshu/RedNote carousels, posters, event flyers, menus, certificates, OG images, LinkedIn/X cards, slide decks, or turn Markdown/HTML into editable visual designs and PNG/JPG/PDF files.
---

# DingCard Design Skill

DingCard turns structured briefs, Markdown outlines, long-form articles, or custom HTML/CSS into pixel-verified, editable card decks and posters — via **MCP (`dingcard-mcp`)** or the **CLI (`dingcard`)** — and lets humans fine-tune the result in the browser editor.

## Choosing the interface

- **Preferred (MCP connected)**: Use the `dingcard` MCP tools (`list_templates`, `create_document_from_content`, `create_poster_from_content`, `create_document_from_html`, `check_document`, `render_document`, `open_in_editor`, `share_document`).
- **Shell / CI / no MCP**: Run the bundled CLI from the same npm package:
  - `npx -y --package=dingcard-mcp dingcard templates --kind poster`
  - `npx -y --package=dingcard-mcp dingcard poster --template <id> --title "..." --out ./out`
  - `npx -y --package=dingcard-mcp dingcard outline ./notes.md --template editorial-freeform --out ./out`
  - `npx -y --package=dingcard-mcp dingcard markdown ./article.md --template column-markdown --platform rednote --out ./out`

Requirements: Node.js 22+ and a local Google Chrome/Chromium installation (override path with `DINGCARD_CHROME_PATH`; set `DINGCARD_FONTS_URL=https://fonts.googleapis.cn` if Google Fonts is unreachable).

## Core MCP Workflows

### 1. Multi-page social card set or slide deck
1. Call `list_templates(kind="deck")` (optionally filter by `format`, e.g. `"xhs"`, `"landscape"`, `"square"`).
2. Shortlist 2–3 ids and call `list_templates(ids=[...])` to check `capacity` (point limits, quote slot, supported layouts).
3. Compose using `create_document_from_content` (structured JSON, supports per-slide `chart` / `table` / `timeline` / `progress`) or `create_document_from_outline` (Markdown `# Title` + `## Slide` outline).
4. **Always quality-check**: call `check_document(documentId, fix=true)`. Review any remaining issues (`text-overlap`, `low-contrast`, `empty-band`, `sample-text`, etc.) and resolve them with `apply_actions` (read `get_guide("actions")` before complex patches).
5. Render with `render_document(documentId, outputDir="./dingcard-out")` and visually inspect the attached JPEG thumbnails.
6. Offer `open_in_editor(documentId)` if the user wants to tweak layers visually, or `share_document(documentId)` when a DingCard server is configured (`DINGCARD_SERVER_URL`).

### 2. Single-page poster, cover, menu, or certificate
1. Call `list_templates(kind="poster", q="<keyword>")` or filter by `format` (`xhs`, `story`, `square`, `landscape`, `wechat-cover`, `a4`, `a4-landscape`, `moments-grid`, `og`, `linkedin`).
2. Call `list_templates(ids=[...])` to inspect `posterCapacity` (`details`, `table`, `chart`, `recipient`, `image`).
3. Need a photo? Call `search_images(query="...")` (uses CC0 Openverse with no API key when no server is configured). No photo? Photo-backed posters automatically switch to a typography-led `text-only` layout.
4. Call `create_poster_from_content`, check `summary.moved` / `summary.unplaced` / `summary.shrunk`, then run `check_document(documentId, fix=true)` and `render_document`.

### 3. Long-form Markdown article -> paginated cards
1. Pick a Markdown look via `list_templates` (ids ending in `-markdown`, e.g. `column-markdown`, `midnight-markdown`, `letter-markdown`, `swiss-markdown`, `journal-markdown`).
2. Call `create_document_from_template(templateId)` to get a valid Markdown envelope.
3. Replace `source` with the user's Markdown (`---` inserts a manual page break) and set `platformId` (`rednote` | `weibo` | `twitter`).
4. Call `render_markdown(document, outputDir="./dingcard-out")` and inspect thumbnails.

### 4. Bespoke design from HTML/CSS -> editable canvas
1. Call `get_guide("html-import")` first.
2. Put one `<section>` per page with explicit CSS `px` width and height, use DingCard's built-in font families, inline `<svg>` for vector shapes, and `data-name` / `data-group` for clean layers.
3. Call `create_document_from_html`, review `notes` and thumbnails, then run `check_document(documentId, fix=true)` and `render_document` / `open_in_editor`.

## Quality & Style Tips
- **Preserve the user's language**: all tools work seamlessly with English, Chinese, or mixed copy.
- **Avoid walls of text**: keep slide headlines crisp and respect template `capacity`; split dense material across more slides rather than shrinking text below readability.
- **Restyle consistently**: call `list_assets(kind="styles")` and apply `document/restyle` via `apply_actions` to unify mixed-template decks in one action.
- **Never skip visual verification**: inspect the inline thumbnails returned by `render_document` / `render_markdown` before finishing.
