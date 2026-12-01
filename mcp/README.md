# dingcard-mcp

**English** · [简体中文](#简体中文)

The MCP server for [DingCard](https://github.com/lottshin/DingCard), an open-source design editor for social cards, posters and slide decks. AI clients build documents from templates or HTML, run real browser layout checks, export PNG / JPG / PDF / long images / 3×3 grids, and hand the result to the browser editor for a person to finish.

- **Create**: `create_document_from_template`, `create_document_from_content`, `create_document_from_outline`, `create_poster_from_content`, `create_document_from_html`
- **Inspect & edit**: `inspect_document`, `apply_actions` (the same reducer as the editor), `list_assets` (icons, decorations, style presets, text styles, collages, filters)
- **Reference**: `get_guide` (complete topic guides for the document model, actions, content formats, checks and export)
- **Check**: `check_document` (lays out pages the way they export and reports clipped or overlapping text, low contrast, leftover sample copy and large empty bands)
- **Render**: `render_document` (PNG / JPG per page, one PDF, one long image or a 3×3 grid), `render_markdown`
- **Handoff & share**: `open_in_editor`, `share_document`, `server_projects`, `get_document`

- **Prompts**: 4 built-in MCP prompts (`make_card_deck`, `make_poster`, `markdown_to_cards`, `html_to_editable_design`)
- **CLI**: the same package exposes a `dingcard` command (`dingcard templates`, `poster`, `outline`, `html`, `markdown`, `check`, `render`) for shell workflows and CI pipelines

The server holds created and edited documents in memory so tools pass a `documentId` instead of copying full JSON back and forth. Local image paths are embedded automatically. Tool descriptions and guides are in English and work with Chinese, English, or any other language content.

## Setup

```json
{
  "mcpServers": {
    "dingcard": { "command": "npx", "args": ["-y", "dingcard-mcp"] }
  }
}
```

Requirements: **Node.js 22+** and a local **Google Chrome** installation (for checks and renders).

Optional environment variables:

- `DINGCARD_CHROME_PATH`: path to Chrome/Chromium when it is not installed in the default location.
- `DINGCARD_FONTS_URL`: alternate web-font host when `https://fonts.googleapis.com` is unreachable (for example `https://fonts.googleapis.cn`). Downloaded fonts are cached locally (`DINGCARD_FONT_CACHE_DIR`).
- `DINGCARD_SERVER_URL` + `DINGCARD_SERVER_TOKEN` (or `DINGCARD_SERVER_USERNAME` / `DINGCARD_SERVER_PASSWORD`): connect `share_document` and `server_projects` to a deployed DingCard server.

Full documentation: [docs/mcp.md](https://github.com/lottshin/DingCard/blob/master/docs/mcp.md). An official Agent Skill is also available at [skills/dingcard/SKILL.md](https://github.com/lottshin/DingCard/blob/master/skills/dingcard/SKILL.md).

---

## 简体中文

叮卡（[DingCard](https://github.com/lottshin/DingCard)）的 MCP 服务器：让 AI 客户端直接生成、检查、修改和导出叮卡的自由画布卡片，再一步交给编辑器让人接着改。

- **生成**：`create_document_from_template`、`create_document_from_content`、`create_document_from_outline`、`create_poster_from_content`、`create_document_from_html`
- **查看与修改**：`inspect_document`、`apply_actions`（与编辑器同一个归约器）、`list_assets`（图标、装饰、配色字体、花字、拼图、滤镜）
- **写法**：`get_guide`（按主题读文档、动作、内容和导出的完整写法）
- **检查**：`check_document`（按导出的样子排版后列出看得见的问题）
- **导出**：`render_document`（逐页 PNG / JPG、一个 PDF、一张长图或九宫格）、`render_markdown`
- **交给人**：`open_in_editor`（在浏览器里的叮卡编辑器打开）、`share_document`、`server_projects`、`get_document`

服务端保存它创建和修改的文档，工具之间传 `documentId` 即可，不必来回传整份 JSON；图片可以直接写本机文件路径，会自动嵌入。

需要 Node.js 22 以上和本机安装的 Chrome（渲染、检查用）。渲染用到的网页字体从 Google Fonts 下载，下载过的存在本机；连不上时设 `DINGCARD_FONTS_URL`（例如 `https://fonts.googleapis.cn`）换一个字体源。要使用 `share_document` 或 `server_projects`，再设 `DINGCARD_SERVER_URL`（部署的叮卡地址）和 `DINGCARD_SERVER_TOKEN`（API 令牌，需要 images、shares 或 drafts 权限），或 `DINGCARD_SERVER_USERNAME` / `DINGCARD_SERVER_PASSWORD`。完整说明见 [docs/mcp.md](https://github.com/lottshin/DingCard/blob/master/docs/mcp.md)。
