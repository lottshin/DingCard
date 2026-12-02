# dingcard-mcp

**English** · [简体中文](#简体中文)

The MCP server for [DingCard](https://github.com/lottshin/DingCard) — an open-source browser editor for social cards, posters, and slide decks. AI clients build real editable layers from templates or HTML, run headless Chrome layout checks, export PNG / JPG / PDF / long images / 3×3 grids, and hand the exact file to the browser editor for a human to finish.

## Quick Setup

Requires **Node.js 22+** and a local **Google Chrome** installation (or `DINGCARD_CHROME_PATH`).

**Claude Code / Codex:**
```bash
claude mcp add dingcard -- npx -y dingcard-mcp
```

**Grok Build (formerly Cursor) / Claude Desktop / Trae / Cherry Studio / Qoder / CodeBuddy / stdio MCP JSON:**
```json
{
  "mcpServers": {
    "dingcard": { "command": "npx", "args": ["-y", "dingcard-mcp"] }
  }
}
```

**Shell / CI (`dingcard` CLI bundled in the same package):**
```bash
npx -y --package=dingcard-mcp dingcard templates --kind poster
npx -y --package=dingcard-mcp dingcard poster --template og-card-freeform --title "Ship Faster" --out ./out
npx -y --package=dingcard-mcp dingcard outline ./notes.md --template founder-pitch-freeform --out ./out --format pdf
```

## Capabilities

- **Create (6 tools)**: `create_document_from_template`, `create_document_from_content`, `create_document_from_outline`, `create_poster_from_content`, `create_document_from_html`, `add_template_pages`
- **Inspect & edit**: `inspect_document`, `validate_document`, `apply_actions` (same reducer as the browser UI), `add_decorations`, `list_templates`, `list_assets`, `get_guide`
- **Check**: `check_document` — lays out pages with the actual export fonts and flags clipped glyphs, overlapping text, low contrast, leftover sample copy, and empty bands (`fix: true` auto-shrinks overflowing text)
- **Export**: `render_document` (PNG, JPG, PDF, stitched long image, 3×3 Moments grid + preview thumbnails), `render_markdown`
- **Handoff & server**: `open_in_editor`, `share_document`, `server_projects`, `search_stock_photos`, `import_stock_photo`, `get_document`
- **Prompts & Skill**: 4 built-in MCP prompts (`make_card_deck`, `make_poster`, `markdown_to_cards`, `html_to_editable_design`) + official Agent Skill at [skills/dingcard/SKILL.md](https://github.com/lottshin/DingCard/blob/master/skills/dingcard/SKILL.md)

Active documents live in server memory behind lightweight `documentId` handles, local image paths are embedded automatically, and repeated renders reuse a warm Chromium instance (with isolated `BrowserContext` per call).

## Environment Variables

- `DINGCARD_CHROME_PATH`: custom Chrome/Chromium binary path.
- `DINGCARD_BROWSER_IDLE_MS`: idle time (ms) before closing the warm browser (`60000` default; `0` disables reuse).
- `DINGCARD_FONTS_URL`: alternate host replacing `https://fonts.googleapis.com` (e.g. `https://fonts.googleapis.cn`). Downloaded fonts cache locally (`DINGCARD_FONT_CACHE_DIR`).
- `DINGCARD_SERVER_URL` + `DINGCARD_SERVER_TOKEN` (or `DINGCARD_SERVER_USERNAME` / `DINGCARD_SERVER_PASSWORD`): connect `share_document` and `server_projects` to a self-hosted DingCard server.

Full documentation: [MCP Guide (English)](https://github.com/lottshin/DingCard/blob/master/docs/mcp.en.md) · [MCP 文档（中文）](https://github.com/lottshin/DingCard/blob/master/docs/mcp.md).

---

## 简体中文

[叮卡（DingCard）](https://github.com/lottshin/DingCard)的 MCP 服务器：让 AI 客户端直接生成、用真实 Chrome 检查、修改和导出可编辑的卡片/海报/演示文稿，再一步交给浏览器编辑器让人接着改。

- **生成**：`create_document_from_template`、`create_document_from_content`、`create_document_from_outline`、`create_poster_from_content`、`create_document_from_html`、`add_template_pages`
- **查看与修改**：`inspect_document`、`validate_document`、`apply_actions`（与编辑器同一归约器）、`add_decorations`、`list_templates`、`list_assets`、`get_guide`
- **排版体检**：`check_document`（用真实导出字体测量裁字、重叠、对比度、示例字残留与大片留白，`fix: true` 自动缩字号）
- **导出**：`render_document`（逐页 PNG / JPG、一个 PDF、拼长图或九宫格，附缩略图）、`render_markdown`
- **交接与云端**：`open_in_editor`、`share_document`、`server_projects`、`search_stock_photos`、`import_stock_photo`、`get_document`
- **Prompts 与 CLI**：内置 4 个 MCP Prompts，同包附带 `dingcard` 轻量命令行工具

服务端在内存中保存文档句柄（`documentId`），本机图片路径自动嵌入，连续渲染复用常驻浏览器并隔离上下文。需要 Node.js 22+ 与本机 Chrome；连不上 Google Fonts 时设 `DINGCARD_FONTS_URL`（如 `https://fonts.googleapis.cn`）。完整说明见 [docs/mcp.md](https://github.com/lottshin/DingCard/blob/master/docs/mcp.md)。
