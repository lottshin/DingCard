<div align="center">
  <h1><img src="public/favicon.svg" width="40" height="40" alt="叮卡图标" align="absmiddle"> 叮卡 DingCard</h1>
  <p><a href="README.md"><strong>English</strong></a> · <strong>简体中文</strong></p>
  <p><strong>可编辑的卡片、海报与演示文稿——在浏览器里手排，或交给 AI 通过 MCP 直接出图。</strong></p>
  <p>AI 生成的作品与浏览器编辑器共用同一套图层模型、Chrome 排版体检和导出管线。字排错一行或想换个配色，直接在画布上改，不用重抽静态图。</p>
  <p>
    <a href="https://dingcard.vercel.app"><strong>在线 Demo</strong></a> ·
    <a href="https://dingcard.pages.dev">产品介绍</a> ·
    <a href="docs/mcp.md">MCP 文档</a> ·
    <a href="docs/deployment.md">部署指南</a> ·
    <a href="CHANGELOG.md">更新日志</a>
  </p>
  <p>
    <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/version-0.65.0-e2570f" alt="叮卡版本 0.65.0"></a>
    <a href="https://github.com/lottshin/DingCard/actions/workflows/ci.yml"><img src="https://github.com/lottshin/DingCard/actions/workflows/ci.yml/badge.svg" alt="GitHub CI"></a>
    <a href="https://dingcard.vercel.app"><img src="https://img.shields.io/badge/demo-online-2f855a" alt="在线 Demo"></a>
    <a href="https://github.com/lottshin/DingCard/pkgs/container/dingcard"><img src="https://img.shields.io/badge/GHCR-0.64.0-2496ED?logo=docker&amp;logoColor=white" alt="GHCR 镜像 0.64.0"></a>
    <a href="https://glama.ai/mcp/servers/lottshin/DingCard"><img src="https://glama.ai/mcp/servers/lottshin/DingCard/badges/score.svg" alt="Glama 上的叮卡 MCP 服务器评分"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555555" alt="MIT 许可"></a>
  </p>
</div>

![叮卡自由画布：音乐节海报的标题被选中，上方工具栏是字体、字号、对齐、不透明度、位置和层级](docs/assets/freeform-canvas.webp)

<p align="center"><strong>118</strong> 套模板 · <strong>23</strong> 个 MCP 工具 · <strong>10</strong> 种预设尺寸 · <strong>MIT</strong> 开源</p>

## 30 秒上手

- **浏览器直接使用**：打开 [在线 Demo](https://dingcard.vercel.app)，免注册、自动存本地浏览器，右上角可切换中英文界面。
- **Claude Code / Codex 一行接入 MCP**：
  ```bash
  claude mcp add dingcard -- npx -y dingcard-mcp
  ```
- **Grok Build（原 Cursor）/ Claude Desktop / Trae / Cherry Studio / Qoder / CodeBuddy**（及任意 stdio MCP 客户端）：
  ```json
  {
    "mcpServers": {
      "dingcard": { "command": "npx", "args": ["-y", "dingcard-mcp"] }
    }
  }
  ```
- **命令行 / CI（内置 `dingcard` CLI）**：
  ```bash
  npx -y --package=dingcard-mcp dingcard poster \
    --template og-card-freeform \
    --title "Editable Cards For AI Agents" \
    --out ./out
  ```

无头检查与导出需要 **Node.js 22+** 和本机 **Google Chrome**。

## 为什么做「可编辑的 AI 出图」

1. **不是死图，是活图层**：MCP 工具输出的是真实的文字、形状、图表、表格和 SVG 路径节点，调用 `open_in_editor` 就能在浏览器里接着改最后 10% 的细节。
2. **真 Chrome 排版体检**：`check_document` 用导出时的真实字体渲染测量，自动找出裁字、重叠、低对比度（<4.5:1）、残留示例文字和大片意外留白；加 `fix: true` 自动把放不下的字缩到刚好放下。
3. **本地优先、无厂商锁定**：开放 JSON 文档格式，纯浏览器即可离线使用；需要多端同步、图库搜索和手机扫码分享链接时，可通过 Docker Compose 自部署。

## MCP 实拍输出

### 一行命令套模板出图

<p align="center">
  <img src="docs/assets/showcase-ink-salon-zh.webp" width="31%" alt="使用 DingCard 与 ink-salon-freeform 模板生成的宋韵水墨秋山茶事海报">
  <img src="docs/assets/showcase-sonic-art-zh.webp" width="31%" alt="使用 DingCard 与 sonic-art-freeform 模板生成的声景共振节视听海报">
  <img src="docs/assets/showcase-kinetic-type-zh.webp" width="31%" alt="使用 DingCard 与 kinetic-type-freeform 模板生成的动态字体与平面设计展海报">
</p>

<p align="center">
  <img src="docs/assets/showcase-vinyl-zh.webp" width="32.5%" alt="使用 dingcard CLI 与 vinyl-cover-freeform 模板生成的黑胶歌单封面">
  <img src="docs/assets/showcase-ticket-zh.webp" width="58%" alt="使用 dingcard CLI 与 event-banner-freeform 模板生成的打孔票根横幅">
</p>

纯矢量宋韵水墨山水（`ink-salon-freeform`）、暗黑声景电子艺术节（`sonic-art-freeform`）、欧普动态字体展（`kinetic-type-freeform`）、黑胶歌单（`vinyl-cover-freeform`）与打孔票根（`event-banner-freeform`）——零位图依赖，每一条曲线与文字都在画布里保持可编辑。

### 一次调用生成多页套图与可编辑图表

<p align="center">
  <img src="docs/assets/showcase-deck-spotlight-zh.webp" width="96%" alt="使用 DingCard MCP 与 spotlight-freeform 生成的 16:9 第三季度业务回顾三页演示套图：封面、观点页与可编辑矢量柱状图">
</p>

<p align="center">
  <img src="docs/assets/showcase-deck-blueprint-zh.webp" width="96%" alt="使用 DingCard MCP 与 blueprint-freeform 生成的 3:4 装修预算四页蓝图套图：封面、可编辑矢量环形图、三条铁律清单与 APPROVED 印章收尾">
</p>

调用 `create_document_from_content` 配合 `check_document(fix: true)` 一次生成：16:9 演示套图（`spotlight-freeform`，含实时可编辑柱状图）与 3:4 工程蓝图套图（`blueprint-freeform`，含实时可编辑环形图与自动版式切换：封面、观点、图表、清单、收尾）。整份文档在 [docs/assets/blueprint-deck-zh.json](docs/assets/blueprint-deck-zh.json)，拖进「我的项目」即可直接改数据、配色和任意文字图层。

## 双工作台

### 自由画布

点选任意元素就地修改，多页作品支持每页独立尺寸。

- **文字与字体**：选中局部加粗、标色、荧光高亮、下划线、删除线和独立字号；16 种花字一键套用；支持导入自有字体（`TTF / OTF / WOFF / WOFF2`）并同步用于导出。
- **图片**：独立图片进入裁剪后，可以在原画框里移动图片、拖动八个黑柄或按比例调整画框，支持圆角、相框、滤镜、一键异形蒙版（圆/拱门/胶囊/星形/心形等）、边缘渐隐、从主图一键取色并换整套配色，以及本地一键抠图（0 MB 极速纯色去背、按需懒加载 Apache-2.0 AI 通用/人像抠图与圆滑贴纸白边）；自部署后可在抽屉里直接搜可商用图库。
- **画笔、素材与数据**：支持直接在画布上自由手绘（钢笔与正片叠底荧光笔，自动平滑为可编辑矢量路径）、97 个可搜索的线性图标、48 个手绘线条、贴纸和标签；柱状/环形/折线/雷达图表（支持从表格整列粘贴）、可编辑表格、时间线和二维码。
- **整套换风**：一键替换整套卡片的配色或字体组合，修改单个颜色/字体时支持「全部替换」。
- **图层、排版体检与导出**：改名、编组、锁定、隐藏；导出前支持一键排版体检（扫描裁字、重叠、遮挡、低对比度、残留示例字、未对齐等 20 项问题，点击直达对应图层并一键自动修复）；导出 PNG、JPG、PDF、ZIP、拼长图或朋友圈九宫格切图。

### Markdown 长文

左边粘贴 Markdown，右边按小红书、微博或推特卡片尺寸实时分页。

- `---` 手动分页，标题绝不单独掉在页底。
- 超过一页高度的长引用、代码块和表格在实测边界自动拆开续页（续页表格自动重复表头）。
- 图片始终完整显示不裁切，超高图按比例缩小，粘贴后可在预览里直接拖拽调宽。
- 内置九套长文版式（专栏、备忘录、信笺、夜读、极光、文档、宣纸、瑞士、手账），正文一个字不动即可切换。

![叮卡 Markdown 工作台：左边是源文，版式面板列出九套长文版式，右边是夜读版式的分页预览](docs/assets/markdown-looks.webp)

## 模板

**118 套模板，都在仓库里维护。**

- **Markdown 长文版式** 9 套。
- **三页套图** 自由画布有十套：编辑部、清单、信号、夜航、粗野、蓝图，16:9 演示套图聚光、答辩和英文路演，以及 4:5 海外轮播。MCP 生成整套卡片时，内页自动适配为观点页、清单页、数据页或收尾页。
- **单页模板** 99 张，覆盖 10 种尺寸：小红书 `3:4`、竖版海报 `9:16`、方图 `1:1`、横版 `16:9`、公众号首图 `2.35:1`、A4 竖版/横版、朋友圈九宫格、OG 预览图 `1.91:1`（`1200×630`）和海外竖卡 `4:5`（`1080×1350`）。包含 4 张商业景深叠层套图海报（`3:4` / `16:9` / `1:1` / `9:16`，支持透明前景抠图遮挡、正片叠底标贴与多尺寸一次延展）、12 张画廊级与先锋纯矢量主视觉海报（蓝调孔版爵士、建筑双年展、35mm 独立影展、动态字体展、秋山茶事、声景共振节、酸性花、蓝晒植物志、纸上剧场、字体暴动、汉字裂隙、轨道之外），以及 Bento 特性总览、版本更新卡、三档价格表、系统架构图、视频封面、应用展示、菜单与贺卡。

模板中心按当前界面语言自然排序（英文界面优先国际模板，且招牌海报与套图自动切换为英文示例文案），全部支持按名称、用途、尺寸、风格、颜色和收藏检索。欢迎按 [贡献模板](docs/templates.md) 提交 PR。

![叮卡模板中心展示全部 118 套模板（Markdown 卡片 9 套、自由编辑 109 套）：搜索、按用途分类、按尺寸风格颜色筛选，画廊级活动海报与卡片按自己的比例排开](docs/assets/template-center-zh.webp)

## MCP 自动化

`dingcard-mcp` 发布在 npm 上，提供 23 个工具、4 个内置 Prompts（`make_card_deck`、`make_poster`、`markdown_to_cards`、`html_to_editable_design`）、7 个只读 schema/素材资源和 `dingcard` 轻量 CLI；已登记到 MCP 官方注册表 `io.github.lottshin/dingcard`，仓库提供标准 Agent Skill：[skills/dingcard/SKILL.md](skills/dingcard/SKILL.md)。

| 核心工具 | 做什么 |
| --- | --- |
| `list_templates` | 按尺寸、类型或关键词挑模板，按 ID 查看精确文字容量 |
| `create_document_from_content` | 按结构化内容生成整套卡片，替换模板全部示例文案 |
| `create_poster_from_content` | 填充任意单页模板（OG 图、发布卡、海报、菜单、图表） |
| `create_document_from_html` | 将自定义 HTML/CSS 在无头浏览器中排版并转为可编辑图层 |
| `check_document` | 按导出效果实测裁字、重叠、对比度和大片留白（`fix: true` 自动缩字号） |
| `render_document` | 导出逐页 PNG / JPG、单个 PDF、长图或九宫格，并附缩略图供模型审阅 |
| `open_in_editor` | 在浏览器里的叮卡编辑器打开，交给人接着改 |

同一会话内连续调用复用常驻无头浏览器（按次隔离 `BrowserContext`）并本地缓存网页字体。完整工具清单、环境变量与安全边界见 [MCP 自动化接口](docs/mcp.md)。

## 使用与部署

### 在线使用

打开 [在线 Demo](https://dingcard.vercel.app) 免登录即用，作品存在当前浏览器；也可以一键部署属于自己的纯前端静态版到 Vercel（无需环境变量）：

<a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Flottshin%2FDingCard"><img src="https://vercel.com/button" alt="Deploy with Vercel"></a>

### Docker 部署

需要账号、跨设备同步和手机扫码分享时，Compose 会分别启动 `app` 和断网的 `renderer`。`.env.example` 中的 `DINGCARD_VERSION=0.64.0` 对应旧镜像 `ghcr.io/lottshin/dingcard:0.64.0`，缺少隔离服务的入口。在 Linux 上试用本版时，请从包含该改动的源码构建。

```bash
git clone https://github.com/lottshin/DingCard.git
cd DingCard

cp .env.example .env
JWT_SECRET="$(openssl rand -hex 32)"
sed -i "s/^JWT_SECRET=.*/JWT_SECRET=${JWT_SECRET}/" .env
unset JWT_SECRET

chmod 600 .env
sed -i 's/^DINGCARD_VERSION=.*/DINGCARD_VERSION=isolated-local/' .env
docker compose build app
docker compose up -d --no-build --pull never
curl -f http://127.0.0.1:8080/api/health
```

健康检查返回 `{"ok":true}` 后访问 `http://服务器地址:8080`。HTTPS、备份恢复、升级和在线图库配置见 [部署指南](docs/deployment.md)。

### 作品存在哪里

在线 Demo 与本地开发默认使用本地模式（`LocalStore`），账号和作品存在当前浏览器，清理站点数据会一并清除；自部署后端使用服务器模式（`RemoteStore`），数据存在服务端并支持跨设备同步。两边是独立数据源，切换模式不会迁移已有的账号、作品或图片。

## 本地开发

需要 Git、Node.js 22+ 和 npm，无需启动后端：

```bash
git clone https://github.com/lottshin/DingCard.git
cd DingCard
npm ci
npm run dev
```

测试命令、后端联调与存储细节见 [开发指南](docs/development.md)。

## 文档

- **中文文档**：[MCP 自动化接口](docs/mcp.md) · [Docker 部署与维护](docs/deployment.md) · [开发指南](docs/development.md) · [贡献模板](docs/templates.md) · [自由画布数据模型](docs/freeform-editor.md) · [后端接入方案](docs/backend-plan.md) · [更新日志](CHANGELOG.md)
- **English**: [MCP Guide](docs/mcp.en.md) · [Docker Deployment](docs/deployment.en.md) · [Agent Skill](skills/dingcard/SKILL.md) · [Product Page](https://dingcard.pages.dev/en/)

基于 React、TypeScript、Vite、Fastify 与 SQLite 构建，以 [MIT](LICENSE) 许可开源。
