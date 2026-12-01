// dingcard-mcp — MCP server exposing DingCard's freeform document model,
// template registry, reducer, and headless PNG rendering to AI clients.
//
// Protocol: stdio. All diagnostics go to stderr; stdout is JSON-RPC only.

import path from 'node:path'
import { realpathSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { version as packageVersion } from '../package.json'
import { MAX_FREEFORM_SLIDES } from '../../src/freeform/constants'
import { FREEFORM_DOCUMENT_VERSION } from '../../src/freeform/types'
import type { FreeformDocument, FreeformSceneNode, FreeformSlide } from '../../src/freeform/types'

/**
 * Every freeform node type, kept in the MCP's doc voice. The two assertions
 * below fail to compile when the scene union and this list disagree, so the
 * schema hint can never drift behind the types.
 */
type FreeformNodeType = FreeformSceneNode['type']
export const FREEFORM_NODE_TYPES = [
  'text', 'image', 'shape', 'line', 'path', 'qrcode',
  'chart', 'table', 'timeline', 'progress', 'group',
] as const satisfies readonly FreeformNodeType[]
type MissingNodeType = Exclude<FreeformNodeType, typeof FREEFORM_NODE_TYPES[number]>
/** Compiles only while every scene node type appears in FREEFORM_NODE_TYPES. */
export const assertNoMissingNodeType: MissingNodeType extends never ? true : ['漏了节点类型，请补进 FREEFORM_NODE_TYPES', MissingNodeType] = true
import { composeDeck } from './core/compose'
import { applyActions, inspectDocument, validateDocument } from './core/document'
import { DocumentStore, expandPath, resolveDocumentInput, writeDocumentFile, type DocumentInput, type StoredDocument } from './core/documents'
import { absolutizeRootRelativeImages, embedLocalHtmlImages, embedLocalImages } from './core/localImages'
import { listDecorations, placeDecorations } from './core/decorations'
import { iconCatalogue, listIcons } from './core/icons'
import { createDocumentFromOutline } from './core/outline'
import { composePoster } from './core/poster'
import { listCollages } from './core/collages'
import { serverClientFromEnv } from './core/serverClient'
import { importStockImage, searchStockImages } from './core/stock'
import { listFilterPresets, listStyles, listTextStyles } from './core/styles'
import { instantiateTemplate, listTemplates, templateCards, templateDetails, templatePages } from './core/templates'
import { checkDocument } from './render/check'
import { handOff, openInBrowser } from './render/handoff'
import { closeSharedBrowser, importHtml, renderDocument, renderMarkdownDocument, renderPreviews, type RenderPreview, type RenderResult } from './render/renderer'

// Answers are read by a model, not a person, so they carry no indentation:
// two-space indents were four tenths of a long answer.
function jsonResult(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] }
}

/** Previews shown to the model, at most this many per call. */
const MAX_PREVIEWS = 12

/** A render result as text plus the pages as small images, so the model can look at what it made. */
function renderResult(result: RenderResult, previews: boolean) {
  if (!result.ok) return jsonResult(result)
  const { previews: pages, ...rest } = result
  if (!previews) return jsonResult(rest)
  return withPreviews(rest, pages)
}

/** An answer as text with the pages after it as small JPEGs. */
function withPreviews(value: Record<string, unknown>, pages: readonly RenderPreview[]) {
  const shown = pages.slice(0, MAX_PREVIEWS)
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({
          ...value,
          previews: `下面附了 ${shown.length} 张缩略图（按页序）${pages.length > shown.length ? `，其余 ${pages.length - shown.length} 页没附` : ''}。`,
        }),
      },
      ...shown.map((page) => ({
        type: 'image' as const,
        data: page.dataUrl.slice(page.dataUrl.indexOf(',') + 1),
        mimeType: 'image/jpeg',
      })),
    ],
  }
}

function errorResult(error: unknown) {
  const message = error instanceof Error && error.message.trim()
    ? error.message
    : typeof error === 'string' && error.trim()
      ? error
      : '未知错误'
  return { content: [{ type: 'text' as const, text: message }], isError: true as const }
}

const SHADOW_HINT = "shadow?({ color, blur(0–400), offsetX(-1000–1000), offsetY(-1000–1000) } 投影)"
const FILTER_HINT = "filter?({ brightness?(0–3), contrast?(0–3), saturation?(0–3), blur?(0–100 px), hue?(0–360 色相环旋转), grayscale?(0–1 灰度), sepia?(0–1 复古黄) } 滤镜，至少一键；现成的滤镜预设见 list_assets 的 filter_presets)"
const BLEND_HINT = "blendMode?('normal'|'multiply'|'screen'|'overlay'|'darken'|'lighten'|'color-dodge'|'color-burn'|'hard-light'|'soft-light'|'difference'|'exclusion'|'hue'|'saturation'|'color'|'luminosity' 混合模式)"
const TEXT_STROKE_HINT = "stroke?(#RRGGBB 文字描边色；配 strokeWidth 使用), strokeWidth?(0.5–100 px 文字描边宽度), vertical?(true 竖排文字)"
const TEXT_EFFECT_HINT = `文字效果，一段文字一种：{ type: 'neon', color, amount } 发光 | { type: 'outline', color, amount } 字外描边（贴纸字） | { type: 'hollow', amount } 镂空（只留文字颜色的轮廓） | { type: 'splice', color, amount, angle } 镂空字叠在错开的实心字上 | { type: 'offset', color, amount, angle } 硬投影 | { type: 'echo', color, amount, angle } 两层渐淡的重影 | { type: 'glitch', color, color2, amount } 左右错开的双色故障 | { type: 'extrude', color, amount, angle } 立体 | { type: 'background', color, amount, radius } 每行文字后面一块底色（标签） | { type: 'marker', color, amount } 每行下半截的荧光笔；color/color2 为 #RRGGBB，amount 0–100（按字号比例的强度或大小，50 为默认），angle 0–360（0 向右、90 向下），radius 0–100（底色圆角）；node/update-style 的 effect 传 null 去掉。现成的花字见 list_assets 的 text_styles`

const DOCUMENT_SCHEMA_HINT = `document：自由画布 v${FREEFORM_DOCUMENT_VERSION} 文档（JSON；v1–${FREEFORM_DOCUMENT_VERSION - 1} 输入会自动迁移为 v${FREEFORM_DOCUMENT_VERSION}）。
顶层 { documentVersion: ${FREEFORM_DOCUMENT_VERSION}, slides: [...], activeSlideId }；每页 { id, name, width(128–4096), height(128–4096), background, nodes, guides? }。
guides? 为该页编辑器参考线：[{ id(非空且页内唯一), axis('x' 竖线 | 'y' 横线), position(页面内坐标，x ∈ [0, 页宽]，y ∈ [0, 页高]) }]，每页至多 64 条；仅用于编辑器显示与吸附，不参与渲染导出。
background 为 { type: 'solid', color } | { type: 'linear-gradient', from, to, angle } | { type: 'linear-gradient', stops: [{ offset(0–1 递增), color }×2–8], angle }  | { type: 'radial-gradient', stops: [{ offset(0–1 递增), color }×2–8] } (居中圆 radial-gradient，半径为最远角) | { type: 'transparent' } | { type: 'image', src(URL 或 data URL), fit('cover' 铺满裁切 | 'contain' 完整显示，留空处透明), framing({ focusX(0–1), focusY(0–1), zoom(1–4) } 取景，默认 { focusX: 0.5, focusY: 0.5, zoom: 1 }) } (整页背景图，画在所有节点下面；混合模式会和它混合) | { type: 'pattern', color(底色 #RRGGBB), patternColor(图案色 #RRGGBB), pattern('dots' 圆点|'grid' 网格|'lines' 横线|'checks' 交叉网格), size(一个重复的 px，8–64) } (平色底上重复图案，画在所有节点下面)。
ColorPaint 渐变支持两段式 { from, to, angle }、多段式 { stops, angle }（多段 stops）与径向 { type: 'radial-gradient', stops }；可用于页面背景、文字填充、形状填充与图形填充。
节点 ${FREEFORM_NODE_TYPES.length} 选一（${FREEFORM_NODE_TYPES.join(' / ')}），键必须精确匹配（不允许多余/缺失键；外观键均可选、缺省即默认样式），公共键：id, name, locked, hidden, type, x, y, rotation(度，绕节点盒中心顺时针旋转), scale(>0)：
- text：+ width, height, text, spans?(可选富文本片段数组 [{ start, end, bold?(true), color?(#RRGGBB 文字色), highlight?(#RRGGBB 高亮底色), underline?(true 下划线), strike?(true 删除线), fontSize?(1–4096 这几个字自己的字号 px；整段的 fontSize 改变时按比例跟着变) }]：text 内字符区间 [start, end)，0≤start<end≤text 长度，按 start 排序且不重叠，至少含一种样式；用来强调关键词：加粗、换色、荧光笔式高亮、下划线、删除线（划掉的原价）、放大（价格里的数字）), fontSize, fontFamily, textFill(ColorPaint), align('left'|'center'|'right'|'justify'；justify 两端对齐中文正文常用，每段最后一行靠左), fontWeight('normal'|'bold'), verticalAlign?('middle'|'bottom' 框比文字高时文字垂直居中或靠下，缺省靠上), paragraphSpacing?(>0–1000 px 段间距：text 里每个换行分出一段，段与段之间多出这么多), list?('bullet'|'number' 每段一个列表项，前面自动加圆点或编号、换行悬挂缩进，空段不算；圆点和编号不要写进 text), lineHeight?(0.5–4 无单位行高倍数), letterSpacing?(-50–200 px 字距), italic?(true 斜体), ${TEXT_STROKE_HINT}, effect?(${TEXT_EFFECT_HINT}), opacity?(0–1 不透明度), ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- image：+ width, height, src(URL 或 data URL), alt, fit('cover'|'contain'), framing({ focusX, focusY, zoom(1–4) }), cornerRadius?(0–2000 px 圆角), stroke?(#RRGGBB 相框颜色), strokeWidth?(0.5–100 px 相框宽度，颜色和宽度都设置才显示), flipX?(true 左右镜像，v40), flipY?(true 上下镜像，v40), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- shape：+ width, height, shape('rect'|'ellipse'|'triangle'|'diamond'|'pentagon'|'hexagon'|'star'|'heart'|'bubble'；ellipse 拉伸后是椭圆，bubble 的尾巴画在框的底部), fill(ColorPaint 或 { type: 'image', src, fit, framing } 或 { type: 'transparent' } 无填充纯描边形状), stroke, strokeWidth, cornerRadius?(0–2000 px 圆角，作用于矩形), starInnerRatio?(0.15–0.85 五角星内径比，缺省 0.38), bubbleTailX?(0.05–0.95 对话气泡尾巴沿底边的位置，缺省 0.5 居中), flipX?(true 左右镜像，v40), flipY?(true 上下镜像，v40), strokeDash?(1–500 px 虚线长度，dash = gap，v41；所有形状都沿自己的轮廓按精确长度画), cornerRadii?({ topLeft, topRight, bottomRight, bottomLeft } 各 0–2000 px，仅 v42 的 rect，整体给出并覆盖 cornerRadius), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- line：+ width, height, lineKind('line'|'arrow'), stroke, strokeWidth, dash?(1–500 px 虚线长度，缺省实线), cap?('round'|'butt'|'square' 线帽，缺省圆头), startCap?/endCap?('none'|'arrow'|'dot' 端点装饰；缺省时终点装饰跟随 lineKind：'arrow' 即箭头、'line' 即无), points?([{ x, y }×2–64] 多段线顶点；坐标为节点盒内局部坐标，0≤x≤width、0≤y≤height，首末点即线段两端并承载端点装饰；盒子即顶点包围盒（建议留出描边宽度余量），node/update-geometry 改 width/height 时顶点按比例缩放), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
  线段几何：节点是「盒内水平线段」绕盒中心旋转。要画 A→B 的线段：L=|AB|，rotation=atan2(By-Ay, Bx-Ax)（度），width=L+2×strokeWidth，height=任意小正值（如 strokeWidth×2.2），x=(Ax+Bx)/2-width/2，y=(Ay+By)/2-height/2——圆头端点恰落在 A 与 B。要画折线/多段线：先算全部顶点的包围盒并加上描边余量得到节点盒（x,y,width,height），points 用相对盒左上角的局部坐标逐点列出。
- path：+ width, height, d(SVG 路径数据；M/L/H/V/C/S/Q/T/A/Z 及小写相对命令，必须以 M/m 开头，最长 20000 字符), viewBox({ x, y, width(>0), height(>0) }：d 所在的坐标系，渲染时拉伸铺满节点盒), fill(ColorPaint 或 { type: 'transparent' } 不填充，或 { type: 'image', src, fit, framing } 图片填充（任意轮廓变成图片框，取景与形状图片填充同一套）), stroke(#RRGGBB), strokeWidth(0–10000，viewBox 单位，随图形缩放；0 即不描边), dash?(>0 的 viewBox 单位虚线长度，缺省实线), cap?('round'|'butt'|'square'，缺省圆头), join?('round'|'miter'|'bevel' 拐角，缺省圆滑), fillRule?('nonzero'|'evenodd'，缺省 nonzero), flipX?(true 左右镜像，v40), flipY?(true 上下镜像，v40), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- qrcode：+ width, height（渲染时保持正方形，居中留白）, payload(要编码的文字或 URL，1–512 字符), dark(#RRGGBB 码点颜色，缺省 #18181b), light(#RRGGBB 背景色，缺省 #ffffff), ecl?('L'|'M'|'Q'|'H' 纠错级别，缺省 M), moduleStyle?('square'|'rounded'|'dot' 模块形状，缺省方块；三个定位角任何样式下都保持方块以便扫描), logoSrc?(中央 logo 的图片地址或 img: 引用；有 logo 时渲染自动按 H 级纠错生成，扫码不受影响), quietZone?(0–4 码边距（码四周留白的模块数），缺省 2；设 0 时码贴边，建议底色和码背景一致), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- chart：+ width, height, chartKind('bar'柱状|'ring'环形|'line'折线|'radar'雷达（维度蛛网，首轴朝上，一系一多边形）, labels([类目字符串×1–12，每个 1–24 字符，超宽自动折成两行]), series([{name?(图例名≤12 字), values:[≥0 数值×类目数], color:#RRGGBB}×1–3]；柱状按类目分组、折线一系一线、环形一系一环，两个以上带名系列自动画图例；只有一环时图例列出各类目，开着 showValues 时带占比), showValues?(true 每个点标注数值), barMode?('grouped' 并排|'stacked' 堆叠|'percent' 百分比堆叠，缺省并排；堆叠按类目一根柱并标合计，百分比每柱归一到 100% 并在 ≥10% 的段上标百分比), showLegend?(图例开关：true 从第一个带名系列起显示，false 隐藏，缺省自动——两个以上带名系列才显示；只有一环的环形图两个类目以上就显示), showTicks?(轴刻度开关：false 隐藏 y 轴网格线与刻度文字、图形占满整个宽度，缺省显示), ink?(类目、刻度、数值和图例文字的颜色 #RRGGBB，v43，缺省深灰 #3f3f46；深色底上要设浅色), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
  图形用法：图标、徽章、对话气泡、波浪分隔线、曲线箭头、折线图等任意矢量图。viewBox 要正好包住 d 用到的坐标（画到框外时 check_document 报 path-overflow）；节点盒与 viewBox 宽高比相同则不变形，不同则图形随盒子拉伸，描边粗细仍保持均匀。内置图标用 list_assets（icons）查：viewBox 0 0 24 24、strokeWidth 2、fill { type: 'transparent' }、圆头圆角，盒子取正方形（如 96×96）即可，换色只改 stroke。手绘圈、下划线、箭头、贴纸、标签等装饰用 list_assets（decorations）查、add_decorations 一次放好，不必手写 d。
- table：+ width, height, rows(2–12 行，含表头), cols(1–6 列), cells(按行展开的单元格文字 [字符串×rows×cols]，每个 1–24 字符、超宽自动折行，空字符串即空白格；第一行默认表头加粗), headerRow?(表头开关：false 去掉表头的加粗与底色，缺省显示), striped?(斑马纹开关：true 隔行铺浅底色，缺省无), ink?(文字与网格线的墨色 #RRGGBB，缺省深灰 #3f3f46), headerFill?(表头底色 #RRGGBB，缺省按墨色铺 8% 浅底), stripeFill?(斑马纹底色 #RRGGBB，缺省按墨色铺 4.5% 浅底), colWidths?(各列相对宽度 [{>0 数字}×cols]，按比例分整行宽，缺省均分；改 cols 时保留前几列的比例、新列均分), grid?(格线样式，v44：'all' 全框（缺省）| 'rows' 每行下面一条横线、没有竖线 | 'three-line' 三线表：顶线和底线粗、表头下一条细线 | 'none' 不画线), lineColor?(格线颜色 #RRGGBB，v44，缺省按墨色铺 28% 浅线), lineWidth?(格线粗细 0.5–24 px，v44，缺省 1；三线表的顶线底线是它的两倍), fontSize?(格子字号 8–96 px，v44，缺省按行高自动取、放不下才缩小), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- timeline：+ width, height, items([{label?(时间或步骤，1–12 字), text(内容，1–48 字，超宽自动折行)}×2–8]，整体替换), accent?(主线与圆点颜色 #RRGGBB，缺省蓝 #1d4ed8，时间标签也用此色), horizontal?(横排开关：true 主线横在顶部、条目并排、文字居中对齐各自圆点，缺省竖排；套图里六条以上的时间线会画成两个这样的元素并排成两栏), ink?(条目文字颜色 #RRGGBB，缺省深灰 #3f3f46), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- progress：+ width, height, progressKind('bar' 横条：按元素高度画圆角轨道、数字在充色段内或旁边 | 'ring' 圆环：从顶部顺时针画弧、数字居中), value(进度数值 0–100，最多一位小数，如 65、42.5), label?(目标名 1–12 字，横条画在轨道上方左对齐、圆环画在数字下方，缺省不画), accent?(进度颜色 #RRGGBB，缺省蓝 #1d4ed8，轨道用它铺 14% 浅底), trackFill?(轨道底色 #RRGGBB，缺省仍按进度色铺 14% 浅底), ink?(目标名的颜色 #RRGGBB，v43，缺省深灰 #3f3f46；深色底上要设浅色), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- group：+ children（非空节点数组；组没有 width/height）
全文档节点 id 必须唯一。`

const COMPOSE_HINT = `生成规则：模板里每块示例文字都会换成你的内容，或者连同只为它画的色块、线条一起删掉，不会留下模板原话；页码按页序自动更新；文字放不下时先占用旁边的空位，再缩小字号（最小到原字号的 72%；标题只在词和词之间换行，断不开时也缩小一点），仍放不下的会列在 summary.overflowing 里，请删短或换模板。要点优先放进模板的条目位（每页条目数见 list_templates 用 ids 取到的 capacity），多出来的接在正文或最后一条后面。没有给结尾页就不出结尾页。每套模板每页按内容挑版式（summary.pages[].layout）：一段话或一两条要点用观点页（页码放大、标题、正文），三条以上要点用清单页（要点少时在行间匀开），只带一个数据元素（最多一两条要点）用数据页（元素放大摆在中间，进度画成圆环），有引文的用内页；只有一两句话的结尾页用收尾页；page.layout 可以指定 section / statement / list / data。封面没给副标题时，导语位列出各页标题。每页还可以带一种数据元素（chart / table / timeline / progress 四选一）：生成器把编辑器同款的图表、表格、时间线或进度条放在这页文字的下面、沿模板的版心铺满宽度，颜色取这一页的正文色和强调色（没给颜色的系列先用浅的、最后一个用强调色），字号按卡片正文的大小画；放下了的在 summary.placed（带位置），放不下的在 summary.unplaced（删短文字或换更松的版式）。返回 { ok, document, summary }：summary.pages 是每页的 slideId、角色和版式，summary.shrunk 是被缩小的文字。生成后建议先 check_document，再 render_document 看缩略图。`

const OUTLINE_SCHEMA_HINT = `outline：Markdown 大纲文本。
- "# 总标题"：封面标题；它下面、第一个 "##" 之前的文字是封面副标题。
- "## 小节标题"：每个小节一页。小节下 "- 要点" 或 "1. 要点" 是要点（"要点：说明" 冒号后面是这一条的第二行），"> 引文" 是引文（"引文 —— 出处"），其他行是正文。
- 小节里的 Markdown 表格（第一行是表头、第二行是 | --- | 分隔线、之后每行一格）变成这一页的表格元素，和 chart / timeline / progress 一样放进文字留出的空位；同一节第二张表格的行接在第一张后面。
- "## 结尾：标题"：可选的结尾页，内容写法同小节。
templateId：list_templates 返回的自由画布模板 id（如 "editorial-freeform"），整套卡片沿用该模板的版式与风格。${COMPOSE_HINT}`

const CONTENT_SCHEMA_HINT = `content：{ title: 封面标题, subtitle?: 封面副标题, pages: [{ title, body?: 正文段落, points?: [要点…]（"要点：说明" 冒号后面是这一条的第二行）, quote?: 引文（"引文 —— 出处"）, templateId?: 这一页换用另一个套图模板的内页版式, layout?: 'section'|'statement'|'list'|'data'（指定版式，不给按内容挑）, chart?: { kind: 'bar'|'ring'|'line'|'radar', labels: [类目×1–12], series: [{ name?, values: [≥0 数值×类目数], color? }] }（这一页配一张图表）, table?: { header?: [表头], rows: [[每格 1–24 字]…] }（这一页配一张表格，含表头最多 12 行 6 列）, timeline?: [{ label?: 时间, text: 内容 }]×2–8（这一页配一条时间线）, progress?: { value: 0–100, label?: 目标名 }（这一页配一条进度条） }…], ending?: 结尾页（同 pages 的一项，templateId 换用那个模板的结尾页）}。每页最多带一种数据元素（chart / table / timeline / progress）。templateId：list_templates 返回的自由画布模板 id，封面和没写 templateId 的页都用它；不同页可以用不同的套图模板（kind 为 deck），最后用 document/restyle 把配色、字体统一起来。${COMPOSE_HINT}`


const ACTIONS_SCHEMA_HINT = `actions：FreeformAction 数组（与编辑器 UI 完全同一归约器）。常用动作：
- { type: 'document/find-replace', find, replace, slideId? } 整套（或 slideId 指定的这一页）读者看得到的所有文字里——文字框（组里的也算）、表格格子、时间线的时间和内容、图表类目和系列名、进度名——把 find 的每一次出现都换成 replace，换上的字沿用被换掉那几个字的样式（加粗、颜色、高亮等），其余字不变，一步撤销。换完会超出字数上限的格子（表格每格 24 字等）原样保留；一处都没换时 reasons 里写原因。find 为空串不改任何内容
- { type: 'slide/add-after-active', slideId? } 在当前页后新增空白页
- { type: 'slide/duplicate', slideId, duplicateSlideId? } 复制页
- { type: 'slide/insert', slides: FreeformSlide[], afterSlideId?, replaceSlideId? } 把整页（含 id、name、width、height、background、nodes）插在 afterSlideId 后面（都不给就是当前页后面），或换掉 replaceSlideId 那一页；页 id 不能和文档里的重复，第一页成为当前页。加模板的页用 add_template_pages 更省事
- { type: 'slide/delete', slideId } / { type: 'slide/select', slideId } / { type: 'slide/reorder', slideId, targetIndex }（把该页移动到 targetIndex，超出范围会收敛到末位）
- { type: 'slide/update', slideId, patch: { name?, background? } } / { type: 'slide/resize', slideId, width, height }
- { type: 'guides/set', slideId, guides: [{ id, axis('x'|'y'), position }] } 整体替换该页参考线（传 [] 清空；越界或重复 id 的整体提交会被忽略）
- { type: 'document/restyle', palette?, fontSet?, colors?, fonts? } 整套卡片一起换风格（所有页面，一步撤销）。palette / fontSet 用 list_assets（styles）返回的 id：配色把页面底色换成新底色、正文色换成新文字色，深浅灰按原来在两者之间的位置取色，其余颜色依次换成强调色，再把因此看不清的字调深或调浅；字体组合按字号分配，不小于正文字号 1.4 倍的文字用标题字体，其余用正文字体。colors: { "#原色": "#新色" } 精确替换颜色（文字、填充、描边、投影、渐变色标、高亮一起换），fonts: { "原字体": "新字体" } 精确替换字体，键是文档现有的颜色和字体（见 inspect_document 的 style）；同时给时先套 palette / fontSet，再按 colors / fonts 覆盖
- { type: 'node/insert-children', slideId, parentPath: string[], nodes: FreeformSceneNode[], index? } 插入节点
- { type: 'node/update-content', slideId, updates: [{ path, patch: { text?, src?, alt?, d?, viewBox?, payload?（qrcode 的编码内容）, labels?（chart 的整套类目 [{字符串}×1–12]）/ series?（chart 的整套系列 [{name?, values:[{≥0 数字}×类目数], color:#RRGGBB}×1–3]，整体替换）/ rows?/cols?（table 的行/列数 2–12 / 1–6；行列变化时原单元格按位置保留，多出的格子留空）/ cells?（table 的整套单元格 [{字符串}×rows×cols]，整体替换）/ colWidths?（table 的整套列宽比例 [{>0 数字}×cols]，整体替换，需与新列数一致）/ items?（timeline 的整套条目 [{label?, text}]×2–8，整体替换）/ value?（progress 的进度数值 0–100，最多一位小数）/ label?（progress 的目标名 1–12 字，传 '' 清除） } }] }（改 text 时已有 spans 会按编辑位置自动保留/收缩；d / viewBox 只用于 path）
- { type: 'node/update-style', slideId, updates: [{ path, patch: { fontSize?(片段自己的字号按比例跟着变), fontFamily?, textFill?, align?, fontWeight?, verticalAlign?('top'|'middle'|'bottom'), paragraphSpacing?(px，传 null 或 0 清除), list?('bullet'|'number'，传 null 变回普通段落), spans?(整体替换文本片段，传 [] 清空), lineHeight?(传 null 恢复默认行高), letterSpacing?(传 null 恢复默认字距), italic?(true 开启斜体，false 取消), cornerRadius?(矩形/图片统一圆角 px，图片传 null 恢复直角), cornerRadii?(rect 四角圆角 { topLeft, topRight, bottomRight, bottomLeft } 各 0–2000 px，仅 v42，整体给出，传 null 恢复统一圆角), starInnerRatio?(0.15–0.85 五角星内径比，传 null 恢复默认 0.38), bubbleTailX?(0.05–0.95 对话气泡尾巴位置，传 null 恢复默认 0.5), dark?/light?(qrcode 码点/背景色 #RRGGBB，传 null 恢复默认), ecl?(qrcode 纠错级别 'L'|'M'|'Q'|'H'，传 null 恢复 M), moduleStyle?(qrcode 模块形状 'square'|'rounded'|'dot'，传 null 恢复方块), logoSrc?(qrcode 中央 logo 图片地址，传 null 移除), quietZone?(qrcode 码边距 0–4 模块，传 null 恢复 2), chartKind?(chart 图表类型 'bar'|'ring'|'line'|'radar'), accent?(chart 主色 #RRGGBB，传 null 恢复 #1d4ed8；timeline 主线与圆点颜色，传 null 恢复蓝；progress 进度颜色，传 null 恢复蓝), progressKind?(progress 样式 'bar'|'ring'), trackFill?(progress 轨道底色 #RRGGBB，传 null 恢复按进度色铺 14% 浅底), horizontal?(timeline 横排开关：true 主线横在顶部、条目并排，传 null 或 false 恢复竖排), showValues?(true 在 chart 每个点上标数值，传 null 关闭), barMode?(chart 柱状堆叠方式 'grouped'|'stacked'|'percent'，传 null 恢复并排), showLegend?(chart 图例开关 true|false，传 null 恢复自动), showTicks?(chart 轴刻度开关，传 false 隐藏 y 轴网格线与刻度，传 null 恢复显示), headerRow?(table 表头开关，传 false 去掉表头加粗与底色，传 null 恢复显示), striped?(table 斑马纹开关，传 true 隔行铺浅底色，传 null 恢复无斑马纹), ink?/headerFill?/stripeFill?(table 墨色/表头底色/斑马纹底色 #RRGGBB，传 null 恢复缺省的深灰墨色及其浅底；grid?/lineColor?/lineWidth?(table 格线样式 'all'|'rows'|'three-line'|'none'、格线颜色、格线粗细，v44，传 null 恢复全框、墨色浅线、1px)；fontSize 用在 table 上是格子字号（v44，8–96，传 null 恢复按行高自动）；ink 也是 timeline 条目文字、chart 类目刻度图例文字（v43）和 progress 目标名（v43）的颜色，传 null 恢复深灰), opacity?(0–1 不透明度), shadow?(整体替换投影 { color, blur, offsetX, offsetY }，传 null 清除), filter?(整体替换滤镜 { brightness, contrast, saturation, blur, hue, grayscale, sepia } 至少一键，后三个传 null 清除), blendMode?(混合模式，传 null 恢复正常), fit?, framing?, shape?, fill?(path 接受 ColorPaint、{ type: 'transparent' } 或 { type: 'image', src, fit, framing }), stroke?, strokeWidth?(path 为 viewBox 单位；图片是相框), lineKind?, dash?(虚线长度，path 为 viewBox 单位，传 null 恢复实线), cap?('round'|'butt'|'square' 线帽), join?('round'|'miter'|'bevel' path 拐角), fillRule?('nonzero'|'evenodd' path 填充规则), startCap?/endCap?('none'|'arrow'|'dot' 线条端点装饰，传 null 恢复跟随 lineKind), points?(整体替换多段线顶点 [{ x, y }×2–64]，必须全部落在节点盒内), stroke?(文字描边色，传 null 清除), strokeWidth?(文字描边宽度，传 null 清除), vertical?(true 竖排文字，false 恢复横排) } }] }
- { type: 'node/update-geometry', slideId, updates: [{ path, patch: { x?, y?, width?, height?, rotation?, scale?, flipX?(true 左右镜像，false 恢复，仅 v40 的 image / shape / path), flipY?(true 上下镜像，false 恢复，仅 v40 的 image / shape / path) } }] }
- { type: 'node/rename' | 'node/set-locked' | 'node/set-hidden', slideId, path, ... }
- { type: 'node/delete', slideId, parentPath, nodeIds } / { type: 'node/clone', slideId, parentPath, nodeIds }
- { type: 'node/reorder', slideId, parentPath, nodeIds, direction: 'forward'|'backward'|'front'|'back' }
- { type: 'group/create', slideId, parentPath, nodeIds, name? } / { type: 'group/ungroup', slideId, parentPath, groupIds, mode: 'one-level'|'all-level' }
path 是从页面根到目标节点的节点 id 数组（[] 表示页面根）。无效动作会被静默忽略（changes 里对应 false），不会报错。`

/**
 * The guide sections get_guide hands out. Long "how to write it" texts live
 * here — and in the matching dingcard:// resource — never in tool
 * descriptions; a description only says what a tool does and which section
 * to read first.
 */
const HTML_IMPORT_GUIDE = `把你写的 HTML/CSS 网页转成叮卡自由画布文档的完整写法：
- 每页一个 <section>，放在 <body> 下面，用 CSS 写死宽高（px），如 1080×1440（小红书 3:4）、1080×1920（9:16）、1080×1080；没有 section 时整个 body 是一页，尺寸用 width / height。100vw、100vh 就是 width × height。
- 字体用内置的：苹方 "PingFang SC"、思源黑体 "Noto Sans SC"、思源宋体 "Noto Serif SC"、霞鹜文楷 "LXGW WenKai TC"、站酷小薇 "ZCOOL XiaoWei"、系统宋体 "Songti SC"；标题大字还能用西文的 "Playfair Display"、"Archivo Black"、"Great Vibes" 和站酷黄油体 "ZCOOL QingKe HuangYou"、马善政毛笔 "Ma Shan Zheng"；别的字体换成同类的内置字体（notes 里会写）。字重只有常规和粗体，600 及以上算粗体。
- 图片用 <img> 或 CSS background-image，object-fit、object-position、圆角和圆形裁切都照着来；src 写本机路径（相对路径按 htmlPath 所在目录或当前目录找）、http(s) URL 或 data URL，本机图片和本机样式表会嵌进来。
- 图标和图形写成内联 <svg>（path、rect、circle、ellipse、line、polyline、polygon），每个变成一个图形节点，一个 svg 里有几个就成一个组合；长短不一的虚线（环形进度条）照画出来的样子描成线段，SVG 里的 <text> 变成单行文字框，<use> 引用不转。
- <table> 能照原样画成表格元素时就变成一个可逐格编辑的表格（一种文字颜色和字号、<th> 表头一种底色或没有、正文行不铺色或隔行铺一种色、border-collapse: collapse 的实线格线是全框、每行下一条横线、三线表或没有线且一种颜色、行一样高、格子里的字居中或列宽正好包住字、2–12 行 1–6 列、每格 24 字以内、没有合并单元格），文字颜色和字号、表头底色、斑马纹、格线和列宽照网页来；画不出来的照网页原样导成文字和色块，notes 里会说。<progress> 变成进度条，颜色取 accent-color，aria-label 作图层名（网页上不显示，所以进度条上也不画）。
- 一段文字里的加粗、换色、行内底色（行内元素的 background）、下划线和删除线会变成文字片段，text-align: justify 照样两端对齐。一个块里只有这段文字、几种字号的行高倍数又一样时（价格里放大的数字），不同字号成为带字号的片段；否则同一行里的不同字号、和行内块（inline-block 标签）同一行的文字会拆成几个文字框，保证位置不变。整齐的 <ul> / <ol>（每项只有文字、样式一样、圆点或编号在外侧、间距一样）转成一个列表文字，其他列表的圆点和编号单独成字；::before / ::after 照常生效。
- data-name="主标题" 给图层起名，data-group 让一个元素连同里面的东西成为一个组合。
- 不支持的会写进 notes 并尽量近似：脚本和动画、clip-path、mask、backdrop-filter、内阴影、多层阴影（只留第一层）。透明度不一的渐变（比如照片上的渐隐遮罩）、平铺和锥形渐变会画成一张图。`

const GUIDE_SECTIONS = {
  'document-model': { title: '文档模型：怎么写一份自由画布文档', text: DOCUMENT_SCHEMA_HINT },
  'actions': { title: '动作清单：apply_actions 的每个动作怎么写', text: ACTIONS_SCHEMA_HINT },
  'deck-content': { title: '套图内容：create_document_from_content 的 content 怎么写', text: CONTENT_SCHEMA_HINT },
  'outline': { title: 'Markdown 大纲：create_document_from_outline 的 outline 怎么写', text: OUTLINE_SCHEMA_HINT },
  'poster-content': {
    title: '海报内容：create_poster_from_content 的 content 怎么写',
    text: `海报（单页模板）的 content 写法：
- title：海报标题；两行时可以自己写换行。subtitle：副标题或一句导语。body：一段正文（模板有正文位时）。recipient：证书上的姓名（模板有获得者位时；不给时证书留一条空白姓名线）。cta：按钮文字，如 "扫码报名"。tag：角标——活动类型、价格、期数等短词；数据盘点、成长记录的 tag 是顶上的大年份，如 "2026"。brand：主办方、品牌或落款。image：主图——本机文件路径（/、~/、./、file://）、http(s) URL 或 data URL，主图位放它。没给图时，有照片或插画的海报换成只用文字排的一版（summary.layout 为 "text-only"）：标题放大到原来照片的位置，商品主图的价格、促销的标题放进圆里；展览、节气、九宫格这类插画本身就是设计，留着。金句、邀请函和只用文字排的海报，标题短时放大到填满它的位置，在词与词之间换行。
- details：信息行，一条一行，如 "时间：10 月 18 日 14:00"、"地点：…"，冒号前是标签；菜单、价目表写 "拿铁：28"；成长记录一条一个节点，如 "3 月：接到第一单商单"，最多 5 条。
- table：表格（课程表、对比表）：第一行是表头，如 ["节次", "周一", …]，之后每行第一格是节次，如 ["第 1 节\\n8:00", "语文", …]；课程表按给的行数列数重画、同一科目同一个颜色；对比表换成表格元素本身，最多 12 行 6 列、每格 24 字，参差的行按最宽的行补齐、只有一行时补一个空行，超出 12 行 6 列的格子列在 summary.unplaced，模板的配色和列宽比例保留（加列时新列均分），没给 table 时对比表的示例表格原样保留。
- chart：图表（数据盘点）：{ kind?: "bar" | "ring" | "line" | "radar", labels?: 类目数组, series: [{ name?, values: 数值数组, color? }] }，替换模板图表的类目和系列，颜色缺省沿用模板的，kind 换图表类型，不给时跟模板走，堆叠方式跟模板走。
- 位置不够时：页面有空就照最后一行的样子接着往下排，没空就放进下面空着的署名、正文或副标题位；模板没有位置的文字放进空着的同类位置（按钮、署名放进空着的信息行，正文、获得者放进空着的副标题），放到哪里写在 summary.moved；还放不下的信息和画不下的表格格子列在 summary.unplaced，没有位置的内容列在 summary.unused，这时 summary.hint 说明怎么办。缩小的文字在 summary.shrunk（角标最多缩到 50%，其余 72%；标题只在词和词之间换行，断不开时也缩小一点），还放不下的在 summary.overflowing。
- 给 documentId 时海报加成那份文档的一页（放在 afterSlideId 后面或最后），返回的 added 是这一页的 slideId。`,
  },
  'html-import': { title: '网页转文档：create_document_from_html 的 HTML 怎么写', text: HTML_IMPORT_GUIDE },
  'templates': {
    title: '模板清单：list_templates 返回的字段怎么读',
    text: `list_templates 默认给每个模板一张简卡，挑模板用：id、title、description、kind、format、uses（用途）、styles（风格）。id 以 -freeform 结尾的是自由画布模板；以 -markdown 结尾的是 Markdown 长文版式，用 create_document_from_template 拿文档、render_markdown 渲染。
- kind：deck 一整套（封面、内页、结尾页）或 poster 单页。
- format：页面尺寸 id——xhs 小红书 3:4、story 竖版海报 9:16、square 方图 1:1、landscape 横版 16:9、wechat-cover 公众号首图 2.35:1、a4 A4 印刷、a4-landscape A4 横版、moments-grid 朋友圈九宫格 3240×3240（这一种用 render_document 的 grid: true 切成九张发朋友圈）。
- 挑出两三个候选后，用 ids（最多 12 个）取详情，每个多出 series、workspace、pageCount、tags、colors、format 的名称和像素宽高，以及：
- 套图模板的 capacity：内页最多几个要点（sectionPoints）、有没有引文位（sectionQuote）、结尾页能放几个要点（endingPoints）、按内容挑的版式（layouts）等。
- 海报模板的 posterCapacity：有没有副标题、正文、获得者（recipient）、按钮、角标、署名、主图位，能放几行信息（details），有没有表格（table：最多几行几列）、图表位（chart）、时间线位（timeline，吃 details 行）。`,
  },
  'check': {
    title: '检查项：check_document 报的每种问题是什么、怎么改',
    text: `check_document 每条问题的 kind：
- text-overflow：字被文本框裁掉了笔画；fitFontSize 是能放下的最大字号，fix: true 会改成它。行高超出文本框、笔画还在框里的不算。
- text-overlap：两段文字叠在一起。
- covered-text：文字被上层不透明的色块、图片或图形挡住三成以上；图形按真正画到的地方算，圈住文字的手绘圈、正片叠底的荧光笔不算。
- off-page：文字跑出页面。
- low-contrast：文字和身后的底板、页面背景或背景图对比低于 4.5:1（48 号以上或 40 号以上粗体放宽到 3:1）；表格、时间线、图表、进度条的字色（ink）也这样算，改法写明该用浅色还是深色。
- sample-text：还是模板里的示例文字。
- empty-text：空文本框。
- image-failed：这一页有图片没加载出来。
- path-overflow：图形画到了自己的框外（viewBox 没包住 d），改法给出正好包住它的 viewBox。
- empty-path：图形既无填充也无描边，看不见。
- tiny-qrcode / low-contrast-qrcode：二维码小于 120×120，或码点色和背景对比低于 3:1，手机扫不稳。
- progress-label-overflow：进度条的目标名比元素宽。
- data-clipped：表格的格子、时间线的条目放不下，被省略号截掉（写明第几行第几列、第几条）。
- tiny-text：正文小于 18px；表格、时间线、图表、进度条里的字也算。
- misalignment：几个对象的边差 4–10px；alignment 写着吸齐时挪哪个、挪到哪，fix: true 照着挪。
- edge-margin：对象离页边只有 2–14px，不像出血也不像留白。
- too-many-fonts / too-many-colors：一页的字体超过 3 种，或文字颜色超过 6 种。
- weak-heading：最大的字不到正文的 1.25 倍，标题和正文拉不开层级。
- empty-band：页面上一整条横向空白高过页高的四分之一，看着没排完，写明从哪到哪、占页高多少；整块居中、上下留白一样多（每边不超过 35%）不算，文字旁边的小图形（证书角上的奖章）不影响算不算居中；卡片、色块按里面放的东西算（东西排在它正中时整张卡算满），背景是图片的页不查。
- empty-frame：一块纯色的方块或圆（占页面 5% 以上、不到六成）上几乎什么都没有，多半是该放图片的位置空着；改法给出换成图片填充的写法。
模板原样保留的装饰文字、模板自己的配色不算问题，报出来的都是内容带来的。fix: true 只改 text-overflow（记在 fixed）和 misalignment（记在 snapped），其余按每条的改法用 apply_actions 改，改完再查一遍。`,
  },
  'render-export': {
    title: '渲染与导出：render_document 的输出方式',
    text: `渲染与导出：默认输出 <baseName>-01.png、<baseName>-02.png… 到 outputDir；format: 'jpeg' 输出 .jpg（白底）；format: 'pdf' 输出一个 <baseName>.pdf，每页一张、页面和卡片一样大；long: true（png / jpeg）把所有页从上到下拼成一张长图 <baseName>-long.png（太长时自动降低倍率，返回实际 scale）；grid: true（png / jpeg，只用于正方形页面）把每页切成九宫格 <baseName>-01-1.png … -01-9.png，从左到右、从上到下，按这个顺序发朋友圈就拼回一整张（朋友圈九宫格模板 3240×3240 切出九张 1080×1080）；scale: 2 输出两倍像素。默认附上每页的小缩略图（JPEG，最多 ${MAX_PREVIEWS} 张）供你直接查看效果。仅支持自由画布文档；文档中的图片 src 必须是浏览器可加载的 URL 或 data URL。网页字体（思源宋体、霞鹜文楷等）下载过一次就存在本机；连不上字体源时用系统字体出图，结果里多一个 fonts，写明换掉了哪些字体，把它的 note 告诉用户。`,
  },
} satisfies Record<string, { title: string; text: string }>

type GuideId = keyof typeof GUIDE_SECTIONS
const GUIDE_IDS = Object.keys(GUIDE_SECTIONS) as [GuideId, ...GuideId[]]
/** The topics as get_guide's description lists them: each id with the start of its title. */
const GUIDE_TOPICS = Object.entries(GUIDE_SECTIONS).map(([id, guide]) => `${id} ${guide.title.split('：')[0]}`).join('、')

/** Where the tools that take a document point for how to write one. */
const DOCUMENT_GUIDE_POINTER = '文档怎么写见 dingcard://schema/freeform 资源或 get_guide("document-model")'

/**
 * Pages into a document with slide/insert: after a page (the last one when
 * none is named) or in place of one. Says where they went, or why not.
 */
function insertPages(
  document: FreeformDocument,
  slides: FreeformSlide[],
  where: { afterSlideId?: string; replaceSlideId?: string },
): { ok: true; document: FreeformDocument; added: Array<{ slideId: string; name: string; page: number; width: number; height: number }> } | { ok: false; error: string } {
  const anchor = where.replaceSlideId ?? where.afterSlideId
  if (anchor !== undefined && !document.slides.some((slide) => slide.id === anchor)) {
    return { ok: false, error: `文档里没有 id 为 ${anchor} 的页（inspect_document 列出每页的 id）` }
  }
  const applied = applyActions(document, [{
    type: 'slide/insert',
    slides,
    ...(where.replaceSlideId !== undefined
      ? { replaceSlideId: where.replaceSlideId }
      : { afterSlideId: where.afterSlideId ?? document.slides[document.slides.length - 1].id }),
  }])
  if (!applied.ok) return applied
  if (!applied.changes[0]) return { ok: false, error: `加不进去：一份文档最多 ${MAX_FREEFORM_SLIDES} 页` }
  const ids = new Set(slides.map((slide) => slide.id))
  return {
    ok: true,
    document: applied.document,
    added: applied.document.slides.flatMap((slide, index) => (
      ids.has(slide.id) ? [{ slideId: slide.id, name: slide.name, page: index + 1, width: slide.width, height: slide.height }] : []
    )),
  }
}

// The page shape of create_document_from_content, used for every page and the ending.
// zod 4 writes a schema used twice out in full in tools/list unless it has an id; with
// one, both places point at #/definitions/deckPage. It lives out here so that every
// server shares the one registered schema.
const pageSchema = z.object({
  title: z.string().describe('这一页的标题'),
  body: z.string().optional().describe('正文段落'),
  points: z.array(z.string()).optional().describe('要点，一条一项；"要点：说明" 冒号后面是第二行'),
  quote: z.string().optional().describe('引文；"引文 —— 出处" 会把出处放在下面'),
  templateId: z.string().optional().describe('这一页换用另一个套图模板（kind 为 deck）的版式；不给就用整套的 templateId'),
  layout: z.enum(['section', 'statement', 'list', 'data']).optional().describe('版式：section 内页、statement 观点页、list 清单页、data 数据页；不给按内容挑，模板没有这种版式时用内页'),
  chart: z.object({
    kind: z.enum(['bar', 'ring', 'line', 'radar']).describe('图表类型：柱状 / 环形 / 折线 / 雷达'),
    labels: z.array(z.string()).min(1).describe('类目名，1–12 个，每个 1–24 字'),
    series: z.array(z.object({
      name: z.string().optional().describe('系列名，≤12 字；两个以上带名系列自动画图例'),
      values: z.array(z.number()).describe('数值，长度和 labels 一致'),
      color: z.string().optional().describe('#RRGGBB；缺省用模板蓝 #1d4ed8'),
    })).min(1).describe('1–3 个系列'),
  }).optional().describe('这一页配一张图表，放在文字留出的空位'),
  table: z.object({
    header: z.array(z.string()).optional().describe('表头行；不给就整表无表头'),
    rows: z.array(z.array(z.string())).min(1).describe('数据行；每格 1–24 字，行按最宽的补齐，含表头最多 12 行 6 列'),
  }).optional().describe('这一页配一张表格，放在文字留出的空位'),
  timeline: z.array(z.object({
    label: z.string().optional().describe('时间或步骤，1–12 字，可省略'),
    text: z.string().describe('内容，1–48 字'),
  })).min(2).optional().describe('这一页配一条时间线（2–8 步），放在文字留出的空位'),
  progress: z.object({
    value: z.number().describe('进度 0–100，最多一位小数'),
    label: z.string().optional().describe('目标名，1–12 字'),
  }).optional().describe('这一页配一条进度条，放在文字留出的空位'),
}).meta({ id: 'deckPage' })

/** Build a dingcard MCP server with all tools registered. */
export function createDingcardServer(): McpServer {
  const server = new McpServer({
    name: 'dingcard-mcp',
    version: packageVersion,
  })
  const documents = new DocumentStore()

  const documentInput = {
    documentId: z.string().optional().describe('创建或修改文档的工具返回的 documentId（推荐：不必来回传整份文档）'),
    document: z.unknown().optional().describe(`完整的 v${FREEFORM_DOCUMENT_VERSION}（或 v1–${FREEFORM_DOCUMENT_VERSION - 1} 旧版）文档 JSON，可替代 documentId`),
    documentPath: z.string().optional().describe('文档 JSON 文件的路径，可替代 documentId'),
  }
  const includeDocument = z.boolean().optional().describe('同时返回完整文档 JSON（默认只返回 documentId 和 version）')

  /** A tool's document, validated, with its pictures on disk embedded; or why not. */
  const documentFor = async (input: DocumentInput) => {
    const resolved = await resolveDocumentInput(input, documents)
    if (!resolved.ok) return resolved
    const validated = validateDocument(resolved.value)
    if (!validated.ok) return validated
    const embedded = await embedLocalImages(validated.document, resolved.baseDir)
    if (!embedded.ok) return embedded
    return { ok: true as const, document: embedded.document, documentId: resolved.documentId, baseDir: resolved.baseDir }
  }
  /** Keep what a tool made or changed: in place when it came by id, else under a new id. */
  const keep = (document: FreeformDocument, documentId: string | null): StoredDocument =>
    documentId ? documents.update(documentId, document) : documents.add(document)
  /** The part of an answer naming the kept document, with the whole document if asked for. */
  const handleOf = (stored: StoredDocument, withDocument: boolean | undefined) => ({
    documentId: stored.documentId,
    version: stored.version,
    ...(withDocument ? { document: stored.document } : {}),
  })

  server.tool(
    'get_guide',
    `按主题读一份使用指南：文档怎么写、每个动作怎么发、content / outline / 海报内容怎么填、HTML 怎么写、模板字段和检查项是什么意思、渲染导出有哪些方式。工具说明里只写了做什么；要动手写参数之前，先来这里读对应主题的完整写法。section 给主题 id（不给就列出全部主题 id 和标题）：${GUIDE_TOPICS}。`,
    {
      section: z.enum(GUIDE_IDS).optional().describe('主题 id，如 "actions"；不给就列出全部主题'),
    },
    async ({ section }) => {
      if (section === undefined) {
        return jsonResult({ sections: Object.entries(GUIDE_SECTIONS).map(([id, guide]) => ({ id, title: guide.title })) })
      }
      const guide = GUIDE_SECTIONS[section]
      return jsonResult({ ok: true, section, title: guide.title, text: guide.text })
    },
  )

  server.tool(
    'list_templates',
    '列出叮卡内置模板，按内容和尺寸挑模板、拿 templateId。默认每个模板一张简卡：id、标题、描述、kind、format（尺寸 id）、uses（用途）、styles（风格）。kind 是 deck（一整套，用 create_document_from_content / create_document_from_outline 生成）或 poster（单页，用 create_poster_from_content 生成）。kind / format / q 只取子集（如 kind: "poster"、format: "xhs"、q: "菜单"）。挑出两三个候选后用 ids 取详情：每页能放多少要点（capacity）、海报有哪些位置（posterCapacity）、颜色、标签和像素尺寸，字段含义见 get_guide("templates")。不同页可以用不同模板：create_document_from_content 的每页可以写自己的 templateId，add_template_pages 把任何模板的某几页加进已有文档。',
    {
      kind: z.enum(['deck', 'poster']).optional().describe('只列这一类：deck 整套卡片，poster 单页海报'),
      format: z.string().optional().describe('按页面尺寸 id 筛选（不区分大小写的子串匹配，如 "xhs"、"a4"）'),
      q: z.string().optional().describe('关键词，匹配标题、标签、用途、风格和描述（如 "菜单"、"国风"）'),
      ids: z.array(z.string()).min(1).max(12).optional().describe('要看详情的模板 id；给了就只返回这几个模板的完整信息，不看 kind / format / q'),
    },
    async ({ kind, format, q, ids }) => {
      if (!ids) return jsonResult({ templates: templateCards({ kind, format, q }) })
      const { templates, unknown } = templateDetails(ids)
      return jsonResult({ templates, ...(unknown.length > 0 ? { unknown, hint: '没有这些 id 的模板：不带 ids 再调一次，看全部模板的 id。' } : {}) })
    },
  )

  server.tool(
    'create_document_from_template',
    '按模板 id 实例化一份完整的可编辑文档：自由画布模板保存在服务端，返回 documentId（之后传给 inspect_document / apply_actions / check_document / render_document 等）和各页 id、名称；Markdown 模板返回 { source, platformId, themeId, fontFamily, radius, profile, images? } 信封（可用 render_markdown 无头渲染）。',
    {
      templateId: z.string().describe('list_templates 返回的模板 id，如 "editorial-freeform"'),
      includeDocument,
    },
    async ({ templateId, includeDocument: withDocument }) => {
      try {
        const instance = instantiateTemplate(templateId)
        if (instance.workspace !== 'freeform') return jsonResult(instance)
        const stored = documents.add(instance.document)
        return jsonResult({
          workspace: 'freeform',
          ...handleOf(stored, withDocument),
          slides: stored.document.slides.map((slide) => ({ id: slide.id, name: slide.name })),
        })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'add_template_pages',
    '把模板的页面加进一份自由画布文档，和编辑器模板面板里点一页一样：套图模板可以只加某几页（再来一张内页、换个结尾页），单页海报加进来就是新的一页。页面保留模板自己的尺寸和示例文字，之后用 inspect_document 找到图层、apply_actions 改字，check_document 会把没改的示例文字报出来。要直接按内容填好：套图的页用 create_document_from_content 每页的 templateId，海报用 create_poster_from_content 的 documentId。返回加进来的页（slideId、名称、在文档里是第几页），默认附上这些页的缩略图。',
    {
      ...documentInput,
      templateId: z.string().describe('list_templates 返回的自由画布模板 id'),
      pages: z.array(z.number().int().min(1)).optional().describe('加模板的第几页，从 1 起（套图是 1 封面、2 内页、3 结尾），可以重复；不给就加全部'),
      afterSlideId: z.string().optional().describe('加在这一页后面；不给就加在最后'),
      replaceSlideId: z.string().optional().describe('换掉这一页（比如一张空白页），不能和 afterSlideId 同时给'),
      previews: z.boolean().optional().describe('是否附上加进来的页的缩略图，默认 true'),
      includeDocument,
    },
    async ({ templateId, pages, afterSlideId, replaceSlideId, previews, includeDocument: withDocument, ...input }) => {
      try {
        if (afterSlideId && replaceSlideId) return jsonResult({ ok: false, error: 'afterSlideId 和 replaceSlideId 只能给一个' })
        const resolved = await documentFor(input)
        if (!resolved.ok) return jsonResult(resolved)
        const picked = templatePages(templateId, pages)
        if (!picked.ok) return jsonResult(picked)
        const placed = insertPages(resolved.document, picked.slides, { afterSlideId, replaceSlideId })
        if (!placed.ok) return jsonResult(placed)
        const stored = keep(placed.document, resolved.documentId)
        const answer = { ok: true, ...handleOf(stored, withDocument), added: placed.added, slideCount: stored.document.slides.length }
        if (previews === false) return jsonResult(answer)
        const shown = stored.document.slides.filter((slide) => placed.added.some((entry) => entry.slideId === slide.id))
        return withPreviews(answer, await renderPreviews({ ...stored.document, activeSlideId: shown[0].id, slides: shown }).catch(() => []))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'create_document_from_html',
    `把你写的 HTML/CSS 网页转成在叮卡里能逐个修改的自由画布文档（v${FREEFORM_DOCUMENT_VERSION}）。适合模板排不出来的版式：直接用网页写法排版，叮卡在浏览器里排好后，把每个色块、文字、图片和 SVG 图形读成形状、文字框、图片和图形节点，位置、字号、颜色、圆角、阴影、渐变等全部照网页来，层叠顺序按 CSS（含 z-index）。返回 documentId、每页 id 和尺寸、notes（哪里没转过来），默认附缩略图。之后 check_document 检查、apply_actions 修改、render_document 出图、open_in_editor 交给人。HTML 怎么写（section 分页、内置字体、图片、svg、表格、data-name）见 get_guide("html-import")。`,
    {
      html: z.string().optional().describe('网页源码（可以只写 <style> 和若干 <section>）'),
      htmlPath: z.string().optional().describe('网页文件路径，可替代 html；里面的相对路径按这个文件所在的目录找'),
      width: z.number().int().min(128).max(4096).optional().describe('没写尺寸的页面的宽度，也是 100vw，默认 1080'),
      height: z.number().int().min(128).max(4096).optional().describe('没写尺寸的页面的高度，也是 100vh，默认 1440'),
      previews: z.boolean().optional().describe('是否附上缩略图，默认 true'),
      includeDocument,
    },
    async ({ html, htmlPath, width, height, previews, includeDocument: withDocument }) => {
      try {
        if (!html && !htmlPath) return jsonResult({ ok: false, error: '给 html 或 htmlPath 其中一个' })
        let source = html ?? ''
        let baseDir = process.cwd()
        if (htmlPath) {
          const file = expandPath(htmlPath, process.cwd())
          source = await readFile(file, 'utf8')
          baseDir = path.dirname(file)
        }
        const embedded = await embedLocalHtmlImages(source, baseDir)
        const imported = await importHtml(embedded.html, { width, height })
        if (!imported.ok) return jsonResult(imported)
        const stored = documents.add(imported.document)
        const answer = {
          ok: true,
          ...handleOf(stored, withDocument),
          slides: stored.document.slides.map((slide) => ({ id: slide.id, name: slide.name, width: slide.width, height: slide.height })),
          notes: [
            ...embedded.missing.map((missing) => ({ page: 0, target: missing, message: '这张本机图片读不了，没有放进来' })),
            ...imported.notes,
          ],
          ...(imported.fonts ? { fonts: imported.fonts } : {}),
        }
        if (previews === false) return jsonResult(answer)
        return withPreviews(answer, await renderPreviews(stored.document).catch(() => []))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'create_document_from_content',
    `按结构化内容生成一整套自由画布卡片（v${FREEFORM_DOCUMENT_VERSION}）：封面 + 每个 page 一页 + 可选结尾页，风格沿用所选模板。适合已经整理好标题、正文、要点的内容；每页还能配一种数据元素（chart / table / timeline / progress）。content 的完整写法（页面字段、版式选择、数据元素、生成规则）见 get_guide("deck-content")。生成后建议先 check_document，再 render_document 看缩略图。`,
    {
      templateId: z.string().describe('list_templates 返回的自由画布模板 id，如 "editorial-freeform"'),
      content: z.object({
        title: z.string().describe('封面标题'),
        subtitle: z.string().optional().describe('封面副标题'),
        pages: z.array(pageSchema).min(1).describe('内页，一项一页'),
        ending: pageSchema.optional().describe('结尾页；不给就没有结尾页'),
      }),
      includeDocument,
    },
    async ({ templateId, content, includeDocument: withDocument }) => {
      const composed = composeDeck(templateId, content)
      if (!composed.ok) return jsonResult(composed)
      const { document, ...rest } = composed
      return jsonResult({ ...rest, ...handleOf(documents.add(document), withDocument) })
    },
  )

  server.tool(
    'create_poster_from_content',
    '按内容生成一张海报（单页模板：小红书封面、菜单、价目表、证书、九宫格、课程表、各种海报、请柬、贺卡、封面、宣传单、数据盘点、对比表、成长记录等），尺寸跟模板走。模板里的示例文字全部换成内容，没给的连同它的底板、按钮一起删掉。不同模板吃不同的字段（菜单的 details、课程表的 table、数据盘点的 chart、证书的 recipient），content 每个字段的写法和放不下时怎么排见 get_guide("poster-content")；summary.moved / unplaced / shrunk 说明文字放到了哪里、缩了多少。给 documentId 时海报加成那份文档的一页。',
    {
      templateId: z.string().describe('list_templates 里 kind 为 poster 的模板 id，如 "talk-poster-freeform"'),
      content: z.object({
        title: z.string().describe('海报标题；两行时可以自己写换行'),
        subtitle: z.string().optional().describe('副标题或一句导语'),
        body: z.string().optional().describe('一段正文（模板有正文位时）'),
        recipient: z.string().optional().describe('证书上的姓名（模板有获得者位时）'),
        details: z.array(z.string()).optional().describe('信息行，一条一行，如 "时间：10 月 18 日 14:00"、"拿铁：28"；成长记录如 "3 月：接到第一单商单"'),
        table: z.array(z.array(z.string())).optional().describe('表格（课程表）：第一行是表头，每行第一格是节次'),
        chart: z.object({
          kind: z.enum(['bar', 'ring', 'line', 'radar']).optional(),
          labels: z.array(z.string()).optional(),
          series: z.array(z.object({ name: z.string().optional(), values: z.array(z.number()), color: z.string().optional() })).min(1),
        }).optional().describe('图表（数据盘点），写法见 get_guide("poster-content")'),
        cta: z.string().optional().describe('按钮文字，如 "扫码报名"'),
        tag: z.string().optional().describe('角标：活动类型、价格、期数等短词'),
        brand: z.string().optional().describe('主办方、品牌或落款'),
        image: z.string().optional().describe('主图：本机文件路径（/、~/、./、file://）、http(s) URL 或 data URL'),
      }),
      ...documentInput,
      documentId: z.string().optional().describe('给了就把海报加成这份文档的一页（就地更新，海报保留自己的尺寸）；documentId、document、documentPath 都不给就新建一份文档'),
      afterSlideId: z.string().optional().describe('加进已有文档时放在这一页后面；不给就加在最后'),
      includeDocument,
    },
    async ({ templateId, content, afterSlideId, includeDocument: withDocument, ...input }) => {
      try {
        const composed = composePoster(templateId, content)
        if (!composed.ok) return jsonResult(composed)
        const embedded = await embedLocalImages(composed.document, process.cwd())
        if (!embedded.ok) return jsonResult(embedded)
        if (input.documentId === undefined && input.document === undefined && input.documentPath === undefined) {
          return jsonResult({ ok: true, summary: composed.summary, ...handleOf(documents.add(embedded.document), withDocument) })
        }
        const resolved = await documentFor(input)
        if (!resolved.ok) return jsonResult(resolved)
        const placed = insertPages(resolved.document, embedded.document.slides, { afterSlideId })
        if (!placed.ok) return jsonResult(placed)
        return jsonResult({ ok: true, summary: composed.summary, ...handleOf(keep(placed.document, resolved.documentId), withDocument), added: placed.added })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'create_document_from_outline',
    `按 Markdown 大纲生成一整套自由画布卡片（v${FREEFORM_DOCUMENT_VERSION}）：封面 + 每个 "## 小节" 一页 + 可选结尾页，风格沿用所选模板；小节里的 Markdown 表格也变成这一页的表格元素。大纲的完整语法（小节、要点、引文、表格、结尾页）见 get_guide("outline")。生成后建议先 check_document，再 render_document 看缩略图。`,
    {
      outline: z.string().describe('Markdown 大纲：# 总标题 + 若干 ## 小节（小节下正文行填入该页正文）'),
      templateId: z.string().describe('list_templates 返回的自由画布模板 id，如 "editorial-freeform"'),
      includeDocument,
    },
    async ({ outline, templateId, includeDocument: withDocument }) => {
      try {
        const composed = createDocumentFromOutline(outline, templateId)
        if (!composed.ok) return jsonResult(composed)
        const { document, ...rest } = composed
        return jsonResult({ ...rest, ...handleOf(documents.add(document), withDocument) })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'list_assets',
    '查内置素材与样式清单，kind 选一类：icons 内置图标（query 中文或英文搜、ids 按 id 取；example 是可直接 node/insert-children 的完整 path 节点）、decorations 装饰素材（手绘线条、贴纸、标签；category 只看一类，用 add_decorations 放置）、styles 配色与字体组合（document/restyle 一键套用）、text_styles 现成花字（patch 直接作为 node/update-style 的补丁）、collages 拼图版式（example 是完整的拼图组节点，格子换图片填充）、filter_presets 照片滤镜预设（patch 同样给 node/update-style）。不给 kind 返回每类的条数和用法。',
    {
      kind: z.enum(['icons', 'decorations', 'styles', 'text_styles', 'collages', 'filter_presets']).optional().describe('素材类别；不给返回各类简介'),
      query: z.string().optional().describe('icons / decorations：中文或英文关键词，空格分隔的多个词需同时命中'),
      ids: z.array(z.string()).optional().describe('icons / decorations：按 id 精确取'),
      category: z.enum(['hand-drawn', 'sticker', 'label']).optional().describe('decorations：只看一类'),
      pageWidth: z.number().optional().describe('collages：页面宽 px（默认 1080）'),
      pageHeight: z.number().optional().describe('collages：页面高 px（默认 1440）'),
    },
    async ({ kind, query, ids, category, pageWidth, pageHeight }) => {
      switch (kind) {
        case 'icons':
          return jsonResult(listIcons({ query, ids }))
        case 'decorations':
          return jsonResult(listDecorations({ query, category, ids }))
        case 'styles':
          return jsonResult(listStyles())
        case 'text_styles':
          return jsonResult(listTextStyles())
        case 'collages':
          return jsonResult(listCollages(pageWidth, pageHeight))
        case 'filter_presets':
          return jsonResult(listFilterPresets())
        default:
          return jsonResult({
            kinds: {
              icons: '内置图标：query 搜、ids 取，example 直接插入',
              decorations: '装饰素材：query / category / ids，add_decorations 放置',
              styles: '配色与字体组合：document/restyle 一键套用',
              text_styles: '花字：patch 给 node/update-style',
              collages: '拼图版式：example 给 node/insert-children',
              filter_presets: '滤镜预设：patch 给 node/update-style',
            },
          })
      }
    },
  )

  server.tool(
    'add_decorations',
    '把装饰素材放到一页上（一次可放多个，按顺序叠放；list_assets 的 decorations 查 id）：每项给 decoration、x、y（盒子左上角的页面坐标）、width（不给按页面短边的默认比例），高度按装饰的宽高比算。color（#RRGGBB）换掉装饰本来的主色（手绘线条和贴纸换整体颜色，标签换底色，字色自动取黑或白）；text 换标签上的字；rotation 旋转（度）；below 填同页一个顶层节点的 id 或图层名，装饰就放在它下面一层（荧光笔、胶带、色块垫在文字下面时用），不给则放在最上层。用 documentId 时就地更新这份文档，返回每个装饰的 nodeId、path 和盒子；之后可以用 apply_actions 改，用 check_document 检查有没有压住文字。',
    {
      ...documentInput,
      slideId: z.string().optional().describe('放在哪一页，默认文档当前页（activeSlideId）'),
      items: z.array(z.object({
        decoration: z.string().describe('list_assets（decorations）返回的装饰 id'),
        x: z.number().describe('盒子左边，页面坐标'),
        y: z.number().describe('盒子上边，页面坐标'),
        width: z.number().positive().optional().describe('盒子宽度（px）；不给按默认比例'),
        height: z.number().positive().optional().describe('只对 stretches 为 true 的单笔画有效：拉伸到这个高度'),
        color: z.string().optional().describe('主色 #RRGGBB'),
        text: z.string().optional().describe('标签上的字'),
        rotation: z.number().optional().describe('旋转角度（度，顺时针）'),
        below: z.string().optional().describe('放在这个顶层节点（id 或图层名）下面一层'),
      })).min(1).describe('要放的装饰，按顺序叠放'),
      includeDocument,
    },
    async ({ slideId, items, includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const placed = placeDecorations(resolved.document, slideId, items)
      if (!placed.ok) return jsonResult(placed)
      const { document, ...rest } = placed
      return jsonResult({ ...rest, ...handleOf(keep(document, resolved.documentId), withDocument) })
    },
  )

  server.tool(
    'validate_document',
    `校验文档是否为合法的自由画布 v${FREEFORM_DOCUMENT_VERSION} 文档（v1–${FREEFORM_DOCUMENT_VERSION - 1} 自动迁移，src 是本机路径的图片读进来嵌入）；合法时保存在服务端并返回 documentId（已有 documentId 的照旧），非法时返回原因：第几页、哪个节点、多了或缺了哪个键，或者该写哪个 documentVersion。
文档速写：{ documentVersion: ${FREEFORM_DOCUMENT_VERSION}, slides: [{ id, name, width(128–4096), height(128–4096), background, nodes, guides? }], activeSlideId }；节点 ${FREEFORM_NODE_TYPES.length} 选一（${FREEFORM_NODE_TYPES.join(' / ')}），公共必填键 id, name, locked, hidden, type, x, y, rotation, scale，其余键按节点类型精确匹配（不多不少），全文档节点 id 唯一。每种节点的完整键表见 dingcard://schema/freeform 资源或 get_guide("document-model")，写之前先读；拿不准就先写个大概来校验，按返回的原因改。`,
    { ...documentInput, includeDocument },
    async ({ includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const stored = resolved.documentId ? documents.get(resolved.documentId)! : documents.add(resolved.document)
      return jsonResult({ ok: true, ...handleOf(stored, withDocument) })
    },
  )

  server.tool(
    'inspect_document',
    `检查文档结构：页面摘要（尺寸/背景/节点数）与递归节点树（id、name、type、几何、文本摘要；内置图标标出 icon id，装饰素材标出 decoration id，组成装饰的组也标在组上），以及整套卡片的 style：用到的颜色（按占的面积排序，附 share 和用在 background/fill/text/line/shadow 哪些地方）、字体（texts 用了几段文字、largest 最大字号）和正文字号 bodySize。改文档前先 inspect，拿到节点 id / 路径再发动作。${DOCUMENT_GUIDE_POINTER}。`,
    documentInput,
    async (input) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      return jsonResult({ ...inspectDocument(resolved.document), ...(resolved.documentId ? { documentId: resolved.documentId } : {}) })
    },
  )

  server.tool(
    'apply_actions',
    `对文档应用一串编辑动作（与编辑器 UI 同一归约器，语义完全一致），返回每个动作是否生效（changes）和没生效的原因（reasons，与 changes 一一对应：没改动时是 null，被拒时写清哪个键、哪条规则）。用 documentId 时就地更新这份文档（version 加一），传 document / documentPath 时另存为一份新文档并返回它的 documentId；动作里图片 src 写成本机文件路径的会读进来嵌入。常用：node/insert-children（插入节点）、node/update-content（改字/改数据元素内容）、node/update-style（改样式）、node/update-geometry（改位置尺寸）、slide/*（页的增删换序）、document/find-replace（整套查找替换）、document/restyle（整套换配色字体）。每个动作的完整写法见 get_guide("actions")。${DOCUMENT_GUIDE_POINTER}。`,
    {
      ...documentInput,
      actions: z.array(z.unknown()).describe('FreeformAction 数组'),
      includeDocument,
    },
    async ({ actions, includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const applied = applyActions(resolved.document, actions)
      if (!applied.ok) return jsonResult(applied)
      const embedded = await embedLocalImages(applied.document, resolved.baseDir)
      if (!embedded.ok) return jsonResult(embedded)
      return jsonResult({
        ok: true,
        ...handleOf(keep(embedded.document, resolved.documentId), withDocument),
        changes: applied.changes,
        reasons: applied.reasons,
      })
    },
  )

  server.tool(
    'check_document',
    `检查自由画布文档排出来的样子：在与导出相同的页面里排版后，逐页列出读者会注意到的问题——文字放不下、叠住、被挡住或跑出页面，对比度太低，还留着示例文字，图片没加载出来，图形、二维码、表格、图表画坏了，对齐差几 px，标题和正文拉不开层级，页面上一大片空白，该放图片的色块空着。每条带 kind、page、slideId、node（图层名）、path（apply_actions 用的节点路径）和改法，每种 kind 是什么意思见 get_guide("check")。fix: true 时把放不下的文字缩到能放下的字号、把差几 px 的对齐吸齐，并保存（用 documentId 时就地更新，返回 documentId 和 version），附改了哪些（fixed 是缩过的字号，snapped 是挪过的位置）和剩下的问题。${DOCUMENT_GUIDE_POINTER}。`,
    {
      ...documentInput,
      fix: z.boolean().optional().describe('把放不下的文字缩到能放下的字号、把差几 px 的对齐吸齐（改动保存回这份文档，返回 documentId 和 version）'),
      includeDocument,
    },
    async ({ fix, includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const checked = await checkDocument(resolved.document, { fix })
      // Resized text and snapped edges both change the deck; either is saved.
      const changed = checked.ok && ((checked.fixed?.length ?? 0) > 0 || (checked.snapped?.length ?? 0) > 0)
      if (!checked.ok || !checked.document || !changed) {
        const { document: _unchanged, ...rest } = checked as typeof checked & { document?: unknown }
        return jsonResult(rest)
      }
      const { document, ...rest } = checked
      return jsonResult({ ...rest, ...handleOf(keep(document, resolved.documentId), withDocument) })
    },
  )

  server.tool(
    'render_document',
    `把自由画布 v${FREEFORM_DOCUMENT_VERSION} 文档（v1–${FREEFORM_DOCUMENT_VERSION - 1} 输入自动迁移）无头渲染为图片或 PDF（与编辑器导出同一管线：网页字体按字符子集嵌入、图片就绪等待、逐页导出），默认逐页 PNG 到 outputDir，另附每页小缩略图供你直接查看效果。长图、九宫格、PDF、JPEG、倍率等输出方式见 get_guide("render-export")。仅支持自由画布文档；文档中的图片 src 必须是浏览器可加载的 URL 或 data URL。${DOCUMENT_GUIDE_POINTER}。`,
    {
      ...documentInput,
      outputDir: z.string().describe('输出目录（不存在会创建）'),
      baseName: z.string().optional().describe('输出文件名前缀，默认 "dingcard"'),
      slideIds: z.array(z.string()).optional().describe('只渲染这些页（默认全部，按文档页序）；长图和 PDF 也只包含这些页'),
      format: z.enum(['png', 'jpeg', 'pdf']).optional().describe('png（默认，保留透明）、jpeg（白底）或 pdf（所有页在一个文件里）'),
      scale: z.union([z.literal(1), z.literal(2)]).optional().describe('像素倍率，默认 1'),
      quality: z.number().min(0.5).max(1).optional().describe('jpeg 和 pdf 的 JPEG 质量，默认 0.92'),
      long: z.boolean().optional().describe('png / jpeg：所有页拼成一张长图，代替逐页文件'),
      grid: z.boolean().optional().describe('png / jpeg：每个正方形页面切成九宫格（九个文件），代替逐页文件'),
      previews: z.boolean().optional().describe('是否附上缩略图，默认 true'),
    },
    async ({ outputDir, baseName, slideIds, format, scale, quality, long, grid, previews, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      return renderResult(await renderDocument(resolved.document, { outputDir, baseName, slideIds, format, scale, quality, long, grid }), previews !== false)
    },
  )

  server.tool(
    'get_document',
    '取回一份文档的完整 JSON：给 path 时写成 JSON 文件（目录不存在会创建）并返回路径，不给时直接返回文档。写成文件的文档可以拖进叮卡「我的项目」，或之后用 documentPath 传回来。',
    {
      ...documentInput,
      path: z.string().optional().describe('写到这个 .json 文件，而不是直接返回文档'),
    },
    async ({ path: filePath, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const named = resolved.documentId ? { documentId: resolved.documentId } : {}
      if (filePath) return jsonResult({ ok: true, ...named, ...(await writeDocumentFile(resolved.document, filePath)) })
      return jsonResult({ ok: true, ...named, document: resolved.document })
    },
  )

  server.tool(
    'open_in_editor',
    '在叮卡编辑器里打开这份自由画布文档，方便人接着手改：服务端把文档放在本机地址上，在浏览器里打开编辑器的导入链接，编辑器读进来存成一个新项目（不登录也行，存在这台设备的浏览器里）。默认打开服务端自带的编辑器 http://127.0.0.1:5390（DINGCARD_APP_PORT 可改端口，被占用时换一个空闲端口）；设了环境变量 DINGCARD_APP_URL 或传 appUrl，就在那个叮卡里打开。open: false 只返回链接（url）不打开浏览器。',
    {
      ...documentInput,
      title: z.string().optional().describe('项目名，默认「导入的设计」'),
      appUrl: z.string().optional().describe('在这个叮卡编辑器里打开，如 http://127.0.0.1:5173'),
      open: z.boolean().optional().describe('是否打开浏览器，默认 true'),
    },
    async ({ title, appUrl, open, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      try {
        const handed = await handOff(resolved.document, { title, appUrl })
        const opened = open === false ? false : openInBrowser(handed.url)
        return jsonResult({ ok: true, ...handed, opened, ...(resolved.documentId ? { documentId: resolved.documentId } : {}) })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ---- Delivery to a human anywhere: put the deck behind a share link on
  // the deployed server. Configure once with environment variables; the
  // link (or its QR code) then opens on any device, no account needed. ----

  const SHARE_SERVER_UNCONFIGURED = {
    ok: false as const,
    error: '未配置服务端：设置环境变量 DINGCARD_SERVER_URL（部署的叮卡地址，如 https://cards.example.com）和 DINGCARD_SERVER_TOKEN（一个 API 令牌），或 DINGCARD_SERVER_USERNAME 和 DINGCARD_SERVER_PASSWORD（一个叮卡账号），重启 MCP 后再使用服务端功能。',
  }

  server.tool(
    'share_document',
    `把文档渲染成图片、上传到部署的叮卡服务端，生成一个不用登录就能打开的分享链接：手机扫码或点链接就能看整套卡片、长按存图——「电脑做图、手机发图」的最后一公里。自由画布文档（documentId 或 v${FREEFORM_DOCUMENT_VERSION} 文档）和 Markdown 卡片信封（source、platformId、themeId 等，与 render_markdown 的 document 相同）都可以。返回 { ok, share: { id, url, expiresAt, imageCount } } 并附上二维码图片，给用户扫即可。expiresInHours 是有效期（小时，1–720，默认 24，最长一个月），过期后链接打不开、图片仍留在账号里。action 另选 list（列出账号已有的分享）、revoke（按 id 撤销：链接立刻打不开、图片等回收清理）。需要环境变量 DINGCARD_SERVER_URL（部署的服务端地址）和账号或令牌环境变量。`,
    {
      action: z.enum(['share', 'list', 'revoke']).optional().describe('share 分享（默认）、list 列出已有分享、revoke 撤销一个'),
      id: z.string().optional().describe('revoke：要撤销的分享 id（list 里查）'),
      ...documentInput,
      title: z.string().optional().describe('分享页标题，默认「叮卡分享」'),
      expiresInHours: z.number().int().min(1).max(720).optional().describe('链接有效期（小时），1–720，默认 24，最长一个月'),
      qr: z.boolean().optional().describe('是否附上二维码图片，默认 true'),
    },
    async ({ action, id, title, expiresInHours, qr, ...input }) => {
      const client = serverClientFromEnv()
      if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
      if (action === 'list') {
        try {
          return jsonResult({ ok: true, shares: await client.listShares() })
        } catch (error) {
          return errorResult(error)
        }
      }
      if (action === 'revoke') {
        if (!id) return jsonResult({ ok: false, error: 'revoke 要给 id（list 里查）' })
        try {
          await client.revokeShare(id)
          return jsonResult({ ok: true, id })
        } catch (error) {
          return errorResult(error)
        }
      }
      const resolved = await resolveDocumentInput(input, documents)
      if (!resolved.ok) return jsonResult(resolved)
      // The pages only need to exist until they are uploaded.
      let tempDir: string | null = null
      try {
        tempDir = await mkdtemp(path.join(tmpdir(), 'dingcard-share-'))
        // A Markdown card envelope (no slides, a source and a platform) goes
        // down the Markdown pipeline; everything else is a freeform document.
        const isMarkdown = typeof (resolved.value as { slides?: unknown })?.slides === 'undefined'
          && typeof (resolved.value as { source?: unknown })?.source === 'string'
          && typeof (resolved.value as { platformId?: unknown })?.platformId === 'string'
        const rendered = isMarkdown
          ? await renderMarkdownDocument(resolved.value, { outputDir: tempDir })
          : await (async () => {
            const embedded = await embedLocalImages(resolved.value as FreeformDocument, resolved.baseDir)
            if (!embedded.ok) return embedded
            const validated = validateDocument(embedded.document)
            if (!validated.ok) return validated
            return renderDocument(validated.document, { outputDir: tempDir, format: 'png' })
          })()
        if (!rendered.ok) return jsonResult(rendered)
        const urls: string[] = []
        for (const [index, file] of rendered.files.entries()) {
          const bytes = await readFile(file.path)
          urls.push(await client.uploadImage(bytes, `page-${String(index + 1).padStart(2, '0')}.png`))
        }
        if (urls.length === 0) throw new Error('渲染没有产出任何页面，无法分享')
        const share = await client.createShare(title ?? '叮卡分享', urls, expiresInHours)
        const value = {
          ok: true as const,
          share: { id: share.id, url: share.url, expiresAt: share.expiresAt, imageCount: share.imageCount },
          note: '链接不用登录就能打开；给用户扫下面的二维码，或在任何浏览器点开。随时可用本工具的 revoke 撤销。',
          ...(resolved.documentId ? { documentId: resolved.documentId } : {}),
          ...(rendered.fonts ? { fonts: rendered.fonts } : {}),
        }
        if (qr === false) return jsonResult(value)
        const QRCode = await import('qrcode')
        const dataUrl = await QRCode.toDataURL(share.url, { margin: 1, width: 480 })
        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(value) },
            { type: 'image' as const, data: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/png' },
          ],
        }
      } catch (error) {
        return errorResult(error)
      } finally {
        if (tempDir !== null) await rm(tempDir, { recursive: true, force: true })
      }
    },
  )

  // ---- Reading the account's saved work: pick up a deck a human started in
  // the editor and continue on it — inspect, change, render, re-share. ----

  const openServerProject = async (id: string, withDocument: boolean | undefined) => {
    const client = serverClientFromEnv()
    if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
    try {
      const draft = await client.getDraft(id)
      if (draft.mode === 'markdown-card') {
        return jsonResult({
          ok: true,
          mode: 'markdown-card',
          title: draft.title,
          markdownDocument: draft.document,
          note: 'Markdown 作品不能用在自由画布工具上：把 markdownDocument 交给 render_markdown 渲染（source、platformId、themeId 等都在里面）。',
        })
      }
      if (draft.mode === 'freeform-slide') {
        // A same-origin deployment saves root-relative "/uploads/…" picture
        // srcs; against any other origin they would render as broken images.
        const relocated = absolutizeRootRelativeImages(draft.document as FreeformDocument, client.serverUrl)
        const validated = validateDocument(relocated)
        if (!validated.ok) return jsonResult(validated)
        const stored = documents.add(validated.document)
        return jsonResult({
          ok: true,
          mode: 'freeform-slide',
          title: draft.title,
          // The server draft's own id: hand it to server_projects 的 save
          // to write changes back over the same project.
          projectId: draft.id,
          ...handleOf(stored, withDocument),
          slides: stored.document.slides.map((slide) => ({ id: slide.id, name: slide.name })),
          note: '已载入：inspect_document 看结构，apply_actions 修改，share_document 直接再分享，server_projects 的 save 存回服务端，open_in_editor 交给人接着手改。',
        })
      }
      return jsonResult({ ok: false, error: `未知的作品类型：${draft.mode}` })
    } catch (error) {
      return errorResult(error)
    }
  }

  const listServerProjects = async (query: string | undefined) => {
    const client = serverClientFromEnv()
    if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
    try {
      const needle = query?.trim().toLowerCase() ?? ''
      const drafts = await client.listDrafts()
      const matched = needle === ''
        ? drafts
        : drafts.filter((draft) => draft.title.toLowerCase().includes(needle))
      return jsonResult({
        ok: true,
        ...(needle !== '' ? { query: needle, matched: matched.length, total: drafts.length } : {}),
        projects: matched.map((draft) => ({
          id: draft.id,
          title: draft.title,
          mode: draft.mode,
          updatedAt: draft.updatedAt,
        })),
      })
    } catch (error) {
      return errorResult(error)
    }
  }

  const saveServerProject = async (
    input: DocumentInput,
    title: string | undefined,
    projectId: string | undefined,
  ) => {
    const client = serverClientFromEnv()
    if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
    const resolved = await documentFor(input)
    if (!resolved.ok) return jsonResult(resolved)
    try {
      const saved = await client.saveDraft({
        ...(projectId !== undefined ? { id: projectId } : {}),
        ...(title !== undefined ? { title } : {}),
        mode: 'freeform-slide',
        document: resolved.document,
      })
      return jsonResult({
        ok: true,
        project: { id: saved.id, title: saved.title, mode: saved.mode, updatedAt: saved.updatedAt },
        ...(resolved.documentId ? { documentId: resolved.documentId } : {}),
        note: projectId !== undefined
          ? '已写回服务端那一份：人在编辑器里打开就是最新版本。'
          : '已存成新作品：server_projects 的 list 能看到，open 随时载入。',
      })
    } catch (error) {
      return errorResult(error)
    }
  }

  server.tool(
    'server_projects',
    '管部署的叮卡服务端账号里存的作品（人在编辑器里存的，AI 接着做）：action 选操作——list 列出作品（id、标题、类型 mode、更新时间，query 按标题过滤，这是接着做已有作品的第一步）、open 按 id 载入（自由画布作品返回 documentId，之后 inspect_document / apply_actions / render_document / share_document 都能用；Markdown 作品返回 markdownDocument 信封，交给 render_markdown）、save 把一份文档存回账号（不给 projectId 存成新作品，给 open 返回的 projectId 时覆盖那一份）。需要环境变量 DINGCARD_SERVER_URL 加 DINGCARD_SERVER_TOKEN（带 drafts 权限的 API 令牌）或账号环境变量。',
    {
      action: z.enum(['list', 'open', 'save']).describe('要做的操作'),
      query: z.string().optional().describe('list：按标题关键词过滤，不区分大小写；不给就列全部'),
      id: z.string().optional().describe('open：要打开的作品 id（list 里查）'),
      projectId: z.string().optional().describe('save：要覆盖的服务端作品 id（open 返回的 projectId）；不给就存成新作品'),
      title: z.string().optional().describe('save：作品名；不给时按第一页的名称自动起'),
      ...documentInput,
      includeDocument,
    },
    async ({ action, query, id, projectId, title, includeDocument: withDocument, ...input }) => {
      if (action === 'list') return listServerProjects(query)
      if (action === 'open') {
        if (!id) return jsonResult({ ok: false, error: 'open 要给 id（list 里查）' })
        return openServerProject(id, withDocument)
      }
      return saveServerProject(input, title, projectId)
    },
  )

  server.tool(
    'search_images',
    '搜索在线图库的照片，给卡片配图：返回缩略图和能直接使用的图片地址，把它们填进图片字段（create_poster_from_content 的 image、图片节点的 src、页面的图片背景都接受 http(s) 地址）。配置了 DINGCARD_SERVER_URL（和账号）时走部署服务端的图库代理（Pixabay / Unsplash / Pexels / Openverse，密钥留在服务端），选中的图用 import_stock_image 转存成账号里的稳定地址；没配置时直连 Openverse（免密钥、只搜 CC0 可商用图），结果里的 url 可以直接用、无需转存。搜索词用中英文内容词都行，如 "咖啡馆 内景"、"city night skyline"。',
    {
      query: z.string().min(1).describe('搜索词，如 "咖啡馆 内景"、"city skyline night"'),
      page: z.number().int().min(1).max(50).optional().describe('页码，默认 1；一页约 12 张'),
      source: z.string().optional().describe('图库源 id（服务端模式下可换源，如 pixabay / unsplash / pexels / openverse）；不填用默认源'),
    },
    async ({ query, page, source }) => {
      const result = await searchStockImages(query, { page, source, server: serverClientFromEnv() })
      return jsonResult(result)
    },
  )

  server.tool(
    'import_stock_image',
    '把 search_images 选中的一张照片通过部署的服务端转存到账号的图片库里，得到稳定的原图地址（比缩略图清晰，也不会因为图库改链接而失效）。返回的 url 直接填进图片字段。需要 DINGCARD_SERVER_URL（和账号）；没配置时不用转存，直接用 search_images 结果里的 url。',
    {
      source: z.string().describe('search_images 结果里的图库源 id（如 pixabay / openverse）'),
      id: z.string().describe('search_images 结果里这一张的 id'),
    },
    async ({ source, id }) => {
      return jsonResult(await importStockImage(source, id, { server: serverClientFromEnv() }))
    },
  )

  server.tool(
    'render_markdown',
    `把 Markdown 文档信封无头渲染为一套卡片 PNG（与 Markdown 工作台导出同一管线：DOM 实测分页、平台头部与主题、网页字体按字符子集嵌入、逐页 pixelRatio 3 导出）。输出 <baseName>-01.png、<baseName>-02.png… 到 outputDir；页数由分页决定。
document 为 Markdown 文档信封：{ source: Markdown 文本（--- 为手动分页）, platformId: 'rednote'|'weibo'|'twitter', themeId: 主题 id（如 'light'）, fontFamily, radius: 数字圆角, profile: { nickname, handle, location, avatarColor, avatarImage: dataURL 或 null, verified, headerFirstPageOnly }, images?: { "img:<id>": dataURL } }。`,
    {
      document: z.unknown().describe('Markdown 文档信封 JSON'),
      outputDir: z.string().describe('PNG 输出目录（不存在会创建）'),
      baseName: z.string().optional().describe('输出文件名前缀，默认 "dingcard"'),
      previews: z.boolean().optional().describe('是否附上缩略图，默认 true'),
    },
    async ({ document, outputDir, baseName, previews }) =>
      renderResult(await renderMarkdownDocument(document, { outputDir, baseName }), previews !== false),
  )

  // ---- Resources: let clients discover the document schema, action union,
  // template list, and full example documents without guessing from tool
  // descriptions. Static URIs, read-only, same data the tools return. ----
  const textResource = (text: string) => async (uri: URL) => ({
    contents: [{ uri: uri.href, mimeType: 'text/markdown', text }],
  })

  server.registerResource(
    'freeform-schema',
    'dingcard://schema/freeform',
    { description: `自由画布 v${FREEFORM_DOCUMENT_VERSION} 文档模型与校验规则说明` },
    textResource(DOCUMENT_SCHEMA_HINT),
  )
  server.registerResource(
    'actions-schema',
    'dingcard://schema/actions',
    { description: 'FreeformAction 动作联合类型说明（apply_actions 的入参结构）' },
    textResource(ACTIONS_SCHEMA_HINT),
  )
  server.registerResource(
    'templates',
    'dingcard://templates',
    { description: '内置模板全集：每个模板的完整信息（与 list_templates 用 ids 取到的相同）', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify({ templates: listTemplates() }),
      }],
    }),
  )
  server.registerResource(
    'icons',
    'dingcard://icons',
    { description: '内置图标全集（每个图标的 id、中英文名、关键词与 24×24 路径数据 d）', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(iconCatalogue()),
      }],
    }),
  )
  server.registerResource(
    'decorations',
    'dingcard://decorations',
    { description: '内置装饰素材全集（手绘线条、贴纸、标签：id、中英文名、分类、宽高比、主色、示例文字）', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(listDecorations()),
      }],
    }),
  )
  server.registerResource(
    'freeform-example',
    'dingcard://examples/freeform',
    { description: `完整自由画布 v${FREEFORM_DOCUMENT_VERSION} 文档示例（编辑部模板实例）`, mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(instantiateTemplate('editorial-freeform').document),
      }],
    }),
  )
  server.registerResource(
    'markdown-example',
    'dingcard://examples/markdown',
    { description: '完整 Markdown 文档信封示例（专栏模板实例）', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(instantiateTemplate('column-markdown').document),
      }],
    }),
  )

  return server
}

async function main() {
  const server = createDingcardServer()
  let shuttingDown = false
  const shutdown = (exitCode?: number) => {
    if (shuttingDown) return
    shuttingDown = true
    void closeSharedBrowser().finally(() => {
      if (exitCode !== undefined) process.exit(exitCode)
    })
  }
  process.stdin.once('end', () => shutdown())
  process.stdin.once('close', () => shutdown())
  process.once('SIGINT', () => shutdown(0))
  process.once('SIGTERM', () => shutdown(0))
  await server.connect(new StdioServerTransport())
}

/** Whether this module is the program being run (through any symlink, like npx's bin); tests import it instead. */
function runDirectly(): boolean {
  const entryPath = process.argv[1]
  if (!entryPath) return false
  try {
    return realpathSync(path.resolve(entryPath)) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (runDirectly()) {
  main().catch((error) => {
    console.error('[dingcard-mcp] 启动失败：', error)
    process.exit(1)
  })
}
