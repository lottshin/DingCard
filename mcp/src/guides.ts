// English reference guides and schema hints for dingcard-mcp.
//
// Tool descriptions stay compact (a catalogue pointing to get_guide topics);
// complete reference texts live here and are shared by get_guide and the
// dingcard://schema/* MCP resources. Version numbers and node-type lists come
// from source constants so doc-drift tests catch any mismatch.

import { FREEFORM_DOCUMENT_VERSION, type FreeformSceneNode } from '../../src/freeform/types'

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
export const assertNoMissingNodeType: MissingNodeType extends never ? true : ['Missing node type in FREEFORM_NODE_TYPES', MissingNodeType] = true

/** Previews shown to the model, at most this many per render call. */
export const MAX_PREVIEWS = 12

const SHADOW_HINT = 'shadow?({ color, blur(0–400), offsetX(-1000–1000), offsetY(-1000–1000), opacity?(0–1, default 1), spread?(-100–200 px, box-shadow nodes), inset?(true, box-shadow nodes) }; presets in list_assets("shadow_presets"))'
const FILTER_HINT = 'filter?({ brightness?(0–3), contrast?(0–3), saturation?(0–3), blur?(0–100 px), hue?(0–360 deg), grayscale?(0–1), sepia?(0–1) }, at least one key; presets in list_assets("filter_presets"))'
const BLEND_HINT = "blendMode?('normal'|'multiply'|'screen'|'overlay'|'darken'|'lighten'|'color-dodge'|'color-burn'|'hard-light'|'soft-light'|'difference'|'exclusion'|'hue'|'saturation'|'color'|'luminosity')"
const TEXT_STROKE_HINT = 'stroke?(#RRGGBB text outline; pair with strokeWidth), strokeWidth?(0.5–100 px), vertical?(true for vertical CJK text), curve?(-100..100 circular arc; + arches up, - bowls down)'
const TEXT_EFFECT_HINT = `one effect per text node: { type: 'neon', color, amount } | { type: 'outline', color, amount } (sticker outline) | { type: 'hollow', amount } | { type: 'splice', color, amount, angle } | { type: 'offset', color, amount, angle } (hard drop shadow) | { type: 'echo', color, amount, angle } (two fading echoes) | { type: 'glitch', color, color2, amount } | { type: 'extrude', color, amount, angle } (3D) | { type: 'background', color, amount, radius } (per-line label pill) | { type: 'marker', color, amount } (highlighter); color/color2 #RRGGBB, amount 0–100 (default 50), angle 0–360 (0 right, 90 down), radius 0–100; pass null in node/update-style to clear. Presets in list_assets("text_styles")`

export const DOCUMENT_SCHEMA_HINT = `document: DingCard freeform v${FREEFORM_DOCUMENT_VERSION} JSON (v1–v${FREEFORM_DOCUMENT_VERSION - 1} inputs auto-migrate to v${FREEFORM_DOCUMENT_VERSION}).
Top-level: { documentVersion: ${FREEFORM_DOCUMENT_VERSION}, slides: [...], activeSlideId }; each slide: { id, name, width(128–4096), height(128–4096), background, texture?, nodes, guides? }.
guides?: editor ruler guides [{ id(non-empty, unique per slide), axis('x'|'y'), position(0..width or 0..height) }], max 64 per slide (editor snapping only, not rendered).
texture?: subtle tactile overlay above any background (including photos/gradients): { kind('grain'|'paper'|'halftone'), opacity?(0–1, default 0.35) }.
background: { type: 'solid', color, opacity?(0–1) } | { type: 'linear-gradient', from, to, angle } | { type: 'linear-gradient', stops: [{ offset(0–1 ascending), color, opacity?(0–1) }×2–8], angle } | { type: 'radial-gradient', stops: [{ offset(0–1 ascending), color, opacity?(0–1) }×2–8] } | { type: 'transparent' } | { type: 'image', src(URL, data URL, or local path), fit('cover'|'contain'), framing({ focusX(0–1), focusY(0–1), zoom(1–4) }) } | { type: 'pattern', color(#RRGGBB), patternColor(#RRGGBB), pattern('dots'|'grid'|'lines'|'checks'|'grain'|'paper'|'halftone'), size(8–64 px) }.
ColorPaint supports solid (with optional opacity 0–1), two-stop or multi-stop linear-gradient (with optional per-stop opacity 0–1 for photo scrims), and radial-gradient; usable for slide background, textFill, shape fill, and path fill.
${FREEFORM_NODE_TYPES.length} node types (${FREEFORM_NODE_TYPES.join(' / ')}). Keys must match strictly (no unknown or missing required keys; appearance keys are optional). Common required keys: id, name, locked, hidden, type, x, y, rotation(deg clockwise around box center), scale(>0).
- text: + width, height, text, spans?(optional rich runs [{ start, end, bold?(true), color?(#RRGGBB), highlight?(#RRGGBB), underline?(true), strike?(true), fontSize?(1–4096 px, scales proportionally with node fontSize) }], sorted non-overlapping [start, end) within text), fontSize, fontFamily, textFill(ColorPaint), align('left'|'center'|'right'|'justify'), fontWeight('normal'|'bold'), verticalAlign?('middle'|'bottom', default top), paragraphSpacing?(>0–1000 px between newline paragraphs), list?('bullet'|'number', automatic marker per non-empty line), lineHeight?(0.5–4), letterSpacing?(-50–200 px), italic?(true), ${TEXT_STROKE_HINT}, effect?(${TEXT_EFFECT_HINT}), opacity?(0–1), ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- image: + width, height, src(URL, data URL, or local path), alt, fit('cover'|'contain'), framing({ focusX, focusY, zoom(1–4) }), cornerRadius?(0–2000 px), stroke?(#RRGGBB), strokeWidth?(0.5–100 px), flipX?(true), flipY?(true), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- shape: + width, height, shape('rect'|'ellipse'|'triangle'|'diamond'|'pentagon'|'hexagon'|'star'|'heart'|'bubble'), fill(ColorPaint | { type: 'image', src, fit, framing } | { type: 'transparent' }), stroke, strokeWidth, cornerRadius?(0–2000 px, rect), cornerRadii?({ topLeft, topRight, bottomRight, bottomLeft } 0–2000 px, rect, overrides cornerRadius), backdropBlur?(>0–80 px glassmorphism blur), starInnerRatio?(0.15–0.85, default 0.38), bubbleTailX?(0.05–0.95, default 0.5), strokeDash?(1–500 px, dash = gap), flipX?(true), flipY?(true), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- line: + width, height, lineKind('line'|'arrow'), stroke, strokeWidth, dash?(1–500 px), cap?('round'|'butt'|'square', default round), startCap?/endCap?('none'|'arrow'|'dot'), points?([{ x, y }×2–64] polyline vertices in local box coords 0..width, 0..height), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
  Line geometry: a horizontal segment rotated around box center. From A to B: L=|AB|, rotation=atan2(By-Ay, Bx-Ax) deg, width=L+2*strokeWidth, height=strokeWidth*2.2, x=(Ax+Bx)/2-width/2, y=(Ay+By)/2-height/2. For polylines, set box to vertices' bounding box (+ stroke padding) and list local points.
- path: + width, height, d(SVG path data starting with M/m, <=20000 chars), viewBox({ x, y, width(>0), height(>0) }), fill(ColorPaint | { type: 'transparent' } | { type: 'image', src, fit, framing }), stroke(#RRGGBB), strokeWidth(0–10000 in viewBox units; 0 = no stroke), dash?(>0 in viewBox units), cap?('round'|'butt'|'square'), join?('round'|'miter'|'bevel'), fillRule?('nonzero'|'evenodd'), flipX?(true), flipY?(true), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
  Path tips: viewBox must enclose all drawn coordinates (otherwise check_document flags path-overflow). Built-in 24×24 icons come from list_assets("icons"); hand-drawn accents, stickers and labels come from list_assets("decorations") + add_decorations.
- qrcode: + width, height(rendered square and centered), payload(1–512 chars), dark(#RRGGBB, default #18181b), light(#RRGGBB, default #ffffff), ecl?('L'|'M'|'Q'|'H', default M), moduleStyle?('square'|'rounded'|'dot'), logoSrc?(URL or local path; auto-uses H ecl), quietZone?(0–4 modules, default 2), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- chart: + width, height, chartKind('bar'|'ring'|'line'|'radar'), labels([1–12 strings, each 1–24 chars]), series([{ name?(<=12 chars), values:[>=0 numbers matching labels], color:#RRGGBB }×1–3]), showValues?(true), barMode?('grouped'|'stacked'|'percent'), showLegend?(boolean; auto for >=2 named series, or single-series ring with >=2 labels), showTicks?(boolean, default true), ink?(#RRGGBB text/axis color, default #3f3f46; set light color on dark backgrounds), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- table: + width, height, rows(2–12), cols(1–6), cells([rows*cols strings, each 0–24 chars]), headerRow?(boolean, default true), striped?(boolean, default false), ink?(#RRGGBB, default #3f3f46), headerFill?(#RRGGBB), stripeFill?(#RRGGBB), colWidths?([>0 numbers × cols]), grid?('all'|'rows'|'three-line'|'none', default 'all'), lineColor?(#RRGGBB), lineWidth?(0.5–24 px, default 1), fontSize?(8–96 px, default auto), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- timeline: + width, height, items([{ label?(1–12 chars), text(1–48 chars) }×2–8]), accent?(#RRGGBB, default #1d4ed8), horizontal?(boolean, default vertical), ink?(#RRGGBB, default #3f3f46), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- progress: + width, height, progressKind('bar'|'ring'), value(0–100, <=1 decimal), label?(1–12 chars), accent?(#RRGGBB, default #1d4ed8), trackFill?(#RRGGBB), ink?(#RRGGBB, default #3f3f46), opacity?, ${SHADOW_HINT}, ${FILTER_HINT}, ${BLEND_HINT}
- group: + children(non-empty array of nodes; groups have no width/height)
All node ids must be unique across the entire document.`

const COMPOSE_HINT = `Composition rules: every placeholder text in the template is replaced or removed with its backing card/line (no leftover sample copy); page numbers update automatically; overflowing text expands into adjacent free space then shrinks down to 72% (still-overflowing text appears in summary.overflowing). Points fill template item slots first (see list_templates with ids for capacity), spilling into body/list if extra. Omit ending for no closing page. Deck templates auto-pick per-page layouts (summary.pages[].layout): short text -> statement, 3+ points -> list, data element -> data (progress draws as a ring), quote -> section, short ending -> closing; override with page.layout ('section'|'statement'|'list'|'data'). Cover without subtitle lists page titles when a contents/lead slot exists. Each page accepts at most one data element (chart/table/timeline/progress), auto-colored to the slide and placed in available space (summary.placed / summary.unplaced). Run check_document(fix: true) then render_document to inspect thumbnails.`

const OUTLINE_SCHEMA_HINT = `outline: Markdown outline text.
- "# Deck Title": cover title; text below "#" before the first "##" becomes the cover subtitle.
- "## Section Title": one slide per heading. "- item" or "1. item" adds points ("Label: detail" splits onto two lines), "> quote" adds a quote ("quote — author"), other paragraphs become body text.
- Markdown pipe tables inside a section become a table element on that slide (a second table appends rows to the first).
- "## Ending: Title" (or "## 结尾：标题"): optional closing slide with the same syntax.
templateId: a freeform deck template id from list_templates (e.g. "editorial-freeform").
${COMPOSE_HINT}`

const CONTENT_SCHEMA_HINT = `content: { title, subtitle?, pages: [{ title, body?, points?: string[] ("Label: detail" splits into 2 lines), quote? ("quote — author"), templateId?(override deck template for this slide), layout?('section'|'statement'|'list'|'data'), chart?: { kind: 'bar'|'ring'|'line'|'radar', labels, series: [{ name?, values, color? }] }, table?: { header?, rows }, timeline?: [{ label?, text }]×2–8, progress?: { value: 0–100, label? } }], ending?(same shape as a page) }.
At most one data element (chart/table/timeline/progress) per page. templateId sets the default deck template; individual pages may mix other deck templates and unify styling with document/restyle.
${COMPOSE_HINT}`

export const ACTIONS_SCHEMA_HINT = `actions: array of FreeformAction objects (exact same reducer as the editor UI). Common actions:
- { type: 'document/find-replace', find, replace, slideId? }: replace every occurrence across text nodes (including inside groups), table cells, timeline items, chart labels/series names, and progress labels while preserving span formatting; cells that would exceed max length stay unchanged.
- { type: 'slide/add-after-active', slideId? } | { type: 'slide/duplicate', slideId, duplicateSlideId? }
- { type: 'slide/insert', slides: FreeformSlide[], afterSlideId?, replaceSlideId? }: insert validated slides (unique slide ids) after afterSlideId or replacing replaceSlideId (for template pages, prefer add_template_pages).
- { type: 'slide/delete', slideId } | { type: 'slide/select', slideId } | { type: 'slide/reorder', slideId, targetIndex }
- { type: 'slide/update', slideId, patch: { name?, background?, texture?({ kind:'grain'|'paper'|'halftone', opacity? } | null) } } | { type: 'slide/resize', slideId, width, height }
- { type: 'guides/set', slideId, guides: [{ id, axis('x'|'y'), position }] }
- { type: 'document/restyle', palette?, fontSet?, colors?, fonts? }: restyle the entire deck at once. Use palette/fontSet ids from list_assets("styles"), or exact maps colors: { "#old": "#new" } / fonts: { "oldFont": "newFont" } (keys from inspect_document.style). If both are provided, palette/fontSet apply first and colors/fonts override.
- { type: 'node/insert-children', slideId, parentPath: string[], nodes: FreeformSceneNode[], index? }
- { type: 'node/update-content', slideId, updates: [{ path, patch: { text?, src?, alt?, d?, viewBox?, payload?, labels?, series?, rows?, cols?, cells?, colWidths?, items?, value?, label? } }] } (updating text preserves/adjusts spans automatically).
- { type: 'node/update-style', slideId, updates: [{ path, patch: { fontSize?, fontFamily?, textFill?, align?, fontWeight?, verticalAlign?, paragraphSpacing?(null|0 clears), list?('bullet'|'number'|null), spans?(replace array, [] clears), lineHeight?(null resets), letterSpacing?(null resets), italic?, stroke?(null clears), strokeWidth?(null clears), vertical?, curve?(-100..100, null|0 straightens), effect?(null clears), cornerRadius?(null resets on image), cornerRadii?(rect 4 corners, null resets), backdropBlur?(0–80 px, null|0 clears), starInnerRatio?(null resets), bubbleTailX?(null resets), dark?/light?/ecl?/moduleStyle?/logoSrc?/quietZone?(qrcode, null resets), chartKind?, accent?, progressKind?, trackFill?, horizontal?, showValues?, barMode?, showLegend?, showTicks?, headerRow?, striped?, ink?, headerFill?, stripeFill?, grid?, lineColor?, lineWidth?, opacity?, shadow?(null clears), filter?(null clears), blendMode?(null resets), fit?, framing?, shape?, fill?, lineKind?, dash?(null solid), cap?, join?, fillRule?, startCap?/endCap?(null follows lineKind), points?(polyline vertices) } }] }
- { type: 'node/update-geometry', slideId, updates: [{ path, patch: { x?, y?, width?, height?, rotation?, scale?, flipX?, flipY? } }] }
- { type: 'node/rename' | 'node/set-locked' | 'node/set-hidden', slideId, path, ... }
- { type: 'node/delete' | 'node/clone', slideId, parentPath, nodeIds }
- { type: 'node/reorder', slideId, parentPath, nodeIds, direction: 'forward'|'backward'|'front'|'back' }
- { type: 'node/align', slideId, parentPath, nodeIds, alignment: 'left'|'center'|'right'|'top'|'middle'|'bottom', relativeTo?: 'selection'|'slide' (default slide for 1 node, selection for 2+), margin?: px inset for slide }
- { type: 'node/distribute', slideId, parentPath, nodeIds, axis: 'horizontal'|'vertical', gap?: fixed px spacing (2+ nodes), bounds?: { start, end } span in px (2+ nodes) }
- { type: 'node/apply-mask', slideId, path, mask: 'rect'|'circle'|'arch'|'pill'|'diamond'|'hexagon'|'star'|'heart' }: reshape an image node (or image-filled shape/path) into a mask preset while keeping framing/filter/shadow; 'rect' restores plain image.
- { type: 'group/create', slideId, parentPath, nodeIds, name? } | { type: 'group/ungroup', slideId, parentPath, groupIds, mode: 'one-level'|'all-level' }
path is an array of node ids from the slide root ([] for slide root). Invalid actions are skipped cleanly with changes[i]=false and a detailed reasons[i].`

const HTML_IMPORT_GUIDE = `Writing HTML/CSS for create_document_from_html:
- Pages: put one <section> per page directly under <body> with explicit CSS pixel width & height (e.g. 1080×1440, 1080×1920, 1080×1080, 1200×630). Without <section>, <body> is one page sized by width/height (default 1080×1440; 100vw/100vh match it).
- Built-in fonts: "PingFang SC", "Noto Sans SC", "Noto Serif SC", "LXGW WenKai TC", "ZCOOL XiaoWei", "Songti SC", plus display fonts "Playfair Display", "Archivo Black", "Great Vibes", "ZCOOL QingKe HuangYou", "Ma Shan Zheng". Unknown fonts map to the nearest built-in family (logged in notes). Weights map to normal (<600) or bold (>=600).
- Images: <img> and CSS background-image preserve object-fit, object-position, rounded corners, and circular clips. Local paths (relative to htmlPath or cwd), http(s) URLs, and data URLs all work; local images and <link rel="stylesheet"> are embedded automatically.
- SVG: inline <svg> shapes (path, rect, circle, ellipse, line, polyline, polygon) convert to vector path nodes (grouped when multiple), and <text> becomes text nodes; <use> and <foreignObject> are skipped.
- Tables & progress: regular <table> (2–12 rows, 1–6 cols, <=24 chars/cell, uniform styling, no merged cells) converts to an editable table node; complex tables convert to exact text+shape nodes (logged in notes). <progress> becomes a progress node using accent-color.
- Text & lists: inline bold, color, highlight background, underline, strikethrough, and uniform-lineHeight fontSize become rich text spans; text-align: justify is preserved. Clean <ul>/<ol> convert to native list text nodes; ::before/::after render as text.
- Layer metadata: data-name="Hero Title" names the layer; data-group wraps an element and its children into a group.
- Approximations (reported in notes): scripts/animations do not run; clip-path, mask, non-blur backdrop-filter functions, and 2nd+ shadows are dropped (first box-shadow preserves opacity, spread, and inset; backdrop-filter: blur() and alpha-varying linear/radial gradients convert natively); repeating, off-center radial, or conic gradients rasterize to images.`

export const GUIDE_SECTIONS = {
  'document-model': { title: 'Document model: freeform JSON schema and node keys', text: DOCUMENT_SCHEMA_HINT },
  'actions': { title: 'Actions: FreeformAction reference for apply_actions', text: ACTIONS_SCHEMA_HINT },
  'deck-content': { title: 'Deck content: structured payload for create_document_from_content', text: CONTENT_SCHEMA_HINT },
  'outline': { title: 'Outline: Markdown outline syntax for create_document_from_outline', text: OUTLINE_SCHEMA_HINT },
  'poster-content': {
    title: 'Poster content: fields and overflow rules for create_poster_from_content',
    text: `Fields inside \`content\` for create_poster_from_content (single-page poster templates and multi-size layered campaigns):
- title (required): main headline (explicit "\\n" line breaks respected). subtitle: subhead or lead. body: body paragraph (when the template has a body slot). recipient: awardee/name on certificates (omitting leaves a blank signature line). cta: button text. tag: badge/pill/year (for data recaps & milestones, tag is the large header year). brand: organizer/footer credit. image: local file path (/, ~/, ./, file://), http(s) URL, or data URL. When image is omitted on photo-backed posters (talk, promo, product, wechat cover, flyer, photo cover, portfolio, magazine), the layout automatically switches to a typography-led text-only variant (summary.layout = "text-only"); illustrative and layered studio posters keep their built-in artwork.
- foregroundImage / surfaceLabels (inside \`content\`, layered templates): transparent PNG/WebP/SVG cutout subject layered above the display title, plus 1–3 editable multiply-blended label lines printed onto the subject surface. See get_guide("layered-poster").
- details: array of info lines such as "Date: Oct 18, 14:00", "Latte: $5", or "Mar: Shipped v1" (part before colon becomes the label; colon-free lines fill the value and hide the label).
- table: 2D string array for timetable/comparison posters (row 0 is header; comparison table supports up to 12×6 cells, <=24 chars/cell; overflow listed in summary.unplaced).
- chart: { kind?: "bar"|"ring"|"line"|"radar", labels?, series: [{ name?, values, color? }] } for data posters.
- Overflow & fallback: extra detail rows flow downward if space allows or into unused brand/body/subtitle slots; unmapped fields move into empty compatible slots (logged in summary.moved); remaining items appear in summary.unplaced / summary.unused with summary.hint. Auto-shrunk text is listed in summary.shrunk (badges down to 50%, others 72%); still-clipping text appears in summary.overflowing.
Top-level tool arguments (siblings of \`content\`, NOT inside \`content\`):
- formats / backgrounds / tone: pass formats (e.g. ["xhs", "landscape", "square", "story"]) on layered templates to emit a multi-size campaign in one document, optional per-format Clean Plate backgrounds ({ xhs: "…", landscape: "…" }), and tone ("light" | "dark" for dark/moody photo backdrops).
- documentId (+ optional afterSlideId): append the generated poster slide(s) inside an existing document (returns added).`,
  },
  'layered-poster': {
    title: 'Layered posters: 2D depth compositing, surface labels, and multi-size campaigns',
    text: `DingCard turns AI-generated photography and product cutouts into controllable, editable commercial poster campaigns across 4 companion templates:
- layered-hero-freeform (xhs 3:4, 1080×1440), layered-banner-freeform (landscape 16:9, 1920×1080), layered-square-freeform (square 1:1, 1080×1080), layered-story-freeform (story 9:16, 1080×1920).
- 5-layer depth stack: (1) full-bleed Clean Plate backdrop (image / backgrounds[format]) -> (2) giant midground display title -> (3) grounding soft+contact shadows & transparent foregroundImage cutout ABOVE the display title -> (4) editable blendMode:"multiply" surfaceLabels printed onto the product/packaging -> (5) crisp editorial copy & CTA.
- Clean Plate rule (avoid double-subject ghosting): when compositing foregroundImage across multiple aspect ratios, give each format a subject-free Clean Plate via backgrounds ({ xhs: "plate-3x4.png", landscape: "plate-16x9.png", ... }). Never reuse a hero photo that already has the subject baked in behind an offset cutout.
- Flexible inputs:
  - remove_background -> foregroundImage: if you start from a regular photo (e.g. a studio product shot or portrait), call remove_background first (0 MB instant solid removal on clean backdrops, or local Apache-2.0 AI u2netp/MODNet cached on disk; optional sticker outline & tight margin trim) and pass the returned transparent PNG path straight into foregroundImage.
  - image + foregroundImage + surfaceLabels: full depth-layered compositing (Clean Plate + cutout + multiply surface labels).
  - foregroundImage only (omit image): stages your cutout cleanly on the built-in sunlit travertine Clean Plate.
  - image only (omit foregroundImage): removes the template's built-in SVG bottle, shadows, and surfaceLabels so your full-shot photo stays unobstructed.
- Multi-size one-call reflow: call create_poster_from_content with templateId="layered-hero-freeform", formats=["xhs","landscape","square","story"], backgrounds={...}, and tone="dark" (for dark/moody photo backdrops — switches poster typography & CTA to warm ivory while keeping multiply surfaceLabels dark on light packaging; default "light" for bright studio plates).
- Fine-tuning & checks: adjust subject box, shadow, or surface label positions per slide via apply_actions; run check_document(fix: true) (giant display titles >=100px layered <=65% behind transparent PNG/WebP/SVG cutouts pass cleanly) and render_document to inspect thumbnails.`,
  },
  'html-import': { title: 'HTML import: writing HTML/CSS for create_document_from_html', text: HTML_IMPORT_GUIDE },
  'templates': {
    title: 'Templates: reading list_templates cards and capacity fields',
    text: `list_templates returns compact cards by default: id, title, description, kind, format, uses, styles.
- IDs ending in -freeform are freeform canvas templates; IDs ending in -markdown are long-read Markdown looks (instantiate with create_document_from_template and render with render_markdown).
- kind: "deck" (multi-page series: cover, inner, ending) or "poster" (single page).
- format: page size id — xhs (3:4 1080×1440), story (9:16 1080×1920), square (1:1 1080×1080), landscape (16:9 1920×1080), wechat-cover (2.35:1 1800×766), a4 (1240×1754), a4-landscape (1754×1240), moments-grid (3240×3240, export with grid: true), og (1.91:1 1200×630 Open Graph), portrait-4x5 (4:5 1080×1350 LinkedIn/Instagram).
- After shortlisting candidates, call list_templates with ids (up to 12) for full metadata: series, workspace, pageCount, tags, colors, format dimensions, plus:
  - capacity (deck): sectionPoints, sectionBody, sectionQuote, endingPoints, coverSubtitle, coverContents, layouts.
  - posterCapacity (poster): subtitle, body, recipient, details count, cta, tag, brand, image, foregroundImage, surfaceLabels, campaignFormats, darkTone, table limits, chart, timeline.`,
  },
  'check': {
    title: 'Layout check: every issue kind check_document reports and how to fix it',
    text: `Issue kinds returned by check_document:
- text-overflow: glyphs clipped by text box; fitFontSize gives the largest size that fits (fix: true applies it).
- text-overlap: two text boxes overlap each other.
- covered-text: >=30% of a text box is occluded by an opaque shape, image or path above it (hollow hand-drawn circles, multiply highlighters, and display headlines >=100px partially layered <=65% behind a transparent-capable foreground image are excluded).
- off-page: text extends outside slide bounds.
- low-contrast: text/data ink contrast against its card, background, or backdrop image is below 4.5:1 (3:1 for >=48px or bold >=40px).
- sample-text: leftover placeholder copy from the template.
- empty-text: empty text box.
- image-failed: an image on the slide failed to load.
- path-overflow: vector path draws outside its viewBox (fix gives the exact enclosing viewBox).
- empty-path: path has neither fill nor stroke.
- tiny-qrcode / low-contrast-qrcode: QR code smaller than 120×120 or contrast under 3:1.
- progress-label-overflow: progress label wider than the node.
- data-clipped: table cell or timeline item truncated with ellipsis.
- tiny-text: body or data text smaller than 18px.
- misalignment: neighboring edges off by 4–10px (fix: true snaps them using alignment.moves).
- edge-margin: element sits 2–14px from the slide edge (neither bleed nor clear margin).
- too-many-fonts / too-many-colors: more than 3 fonts or 6 text colors on one slide.
- weak-heading: largest text is less than 1.25× body text size.
- empty-band: a blank horizontal band taller than 25% of slide height (centered compositions with balanced top/bottom margin <=35% each are exempt; photo-background slides are skipped).
- empty-frame: a solid box or circle (5–60% of slide area) with nothing inside, likely a missing photo slot.
Decorative template labels and native template palettes are ignored. fix: true auto-fixes text-overflow (recorded in fixed) and misalignment (recorded in snapped); fix other issues via apply_actions and re-check.`,
  },
  'render-export': {
    title: 'Render & export: output formats and options for render_document',
    text: `render_document exports freeform v${FREEFORM_DOCUMENT_VERSION} documents (v1–v${FREEFORM_DOCUMENT_VERSION - 1} auto-migrate) using the exact editor export pipeline:
- Default: per-page PNG (<baseName>-01.png, -02.png…) in outputDir.
- format: "jpeg" writes white-backed .jpg; "pdf" writes a single <baseName>.pdf sized to each slide.
- long: true (png/jpeg) stitches all slides vertically into <baseName>-long.<ext> (auto-reduces scale if very tall, reporting actual scale).
- grid: true (png/jpeg, square slides only) slices each slide into 9 tiles (<baseName>-01-1..9.<ext>) in reading order.
- scale: 1 (default) or 2; slideIds filters pages for per-page, PDF, and long-image outputs.
- Previews: returns up to ${MAX_PREVIEWS} JPEG thumbnails inline by default (previews: false to disable) so the model can visually inspect results.
- Web fonts are cached locally after first download; if unreachable, rendering falls back to system fonts and returns a fonts field explaining which families fell back.`,
  },
} satisfies Record<string, { title: string; text: string }>

export type GuideId = keyof typeof GUIDE_SECTIONS
export const GUIDE_IDS = Object.keys(GUIDE_SECTIONS) as [GuideId, ...GuideId[]]

/** Compact topic list for get_guide's tool description. */
export const GUIDE_TOPICS = Object.entries(GUIDE_SECTIONS)
  .map(([id, guide]) => `${id} (${guide.title.split(':')[0]})`)
  .join(', ')

/** Short pointer appended to document-taking tools. */
export const DOCUMENT_GUIDE_POINTER = 'Schema: dingcard://schema/freeform or get_guide("document-model")'
