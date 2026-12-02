// Six high-craft modern templates completing the 100-template milestone:
// Bento Grid feature overview, GitHub Release Notes card, YouTube/Bilibili
// editorial thumbnail, 3-tier Pricing showcase, System Architecture pipeline,
// and 4:5 App Showcase frame.

import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import type {
  ColorPaint,
  FreeformDocument,
  FreeformSceneNode,
  FreeformShapeElement,
  FreeformSlide,
  FreeformTextElement,
  PathFill,
  ShadowPaint,
  ShapeFill,
  SlideBackground,
} from '../freeform/types'
import { randomId } from '../uid'

const SANS = "'Noto Sans SC', sans-serif"
const PLAYFAIR = "'Playfair Display', serif"
const ARCHIVO = "'Archivo Black', sans-serif"

const LANDSCAPE = { width: 1920, height: 1080 }
const OG = { width: 1200, height: 630 }
const PORTRAIT_4X5 = { width: 1080, height: 1350 }

const solid = (color: string): ColorPaint => ({ type: 'solid', color })
const stopsPaint = (stops: Array<[number, string]>, angle: number): ColorPaint => ({
  type: 'linear-gradient',
  stops: stops.map(([offset, color]) => ({ offset, color })),
  angle,
})

function circlePath(cx: number, cy: number, r: number): string {
  return `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`
}

function textNode(
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: Partial<Pick<FreeformTextElement,
    'fontSize' | 'fontFamily' | 'textFill' | 'align' | 'fontWeight' | 'rotation' | 'name'
    | 'lineHeight' | 'letterSpacing' | 'italic' | 'opacity' | 'shadow' | 'verticalAlign'
  >> = {},
): FreeformTextElement {
  return {
    id: randomId(),
    name: options.name ?? 'Text',
    locked: false,
    hidden: false,
    type: 'text',
    x,
    y,
    width,
    height,
    rotation: options.rotation ?? 0,
    scale: 1,
    text,
    fontSize: options.fontSize ?? 36,
    fontFamily: options.fontFamily ?? SANS,
    textFill: options.textFill ?? solid('#14171f'),
    align: options.align ?? 'left',
    fontWeight: options.fontWeight ?? 'normal',
    ...(options.lineHeight !== undefined ? { lineHeight: options.lineHeight } : {}),
    ...(options.letterSpacing !== undefined ? { letterSpacing: options.letterSpacing } : {}),
    ...(options.italic ? { italic: true } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.verticalAlign ? { verticalAlign: options.verticalAlign } : {}),
  }
}

function shapeNode(
  shape: FreeformShapeElement['shape'],
  x: number,
  y: number,
  width: number,
  height: number,
  fill: ShapeFill,
  options: {
    name?: string
    rotation?: number
    stroke?: string
    strokeWidth?: number
    cornerRadius?: number
    opacity?: number
    shadow?: ShadowPaint
  } = {},
): FreeformSceneNode {
  return {
    id: randomId(),
    name: options.name ?? 'Shape',
    locked: false,
    hidden: false,
    type: 'shape',
    shape,
    x,
    y,
    width,
    height,
    rotation: options.rotation ?? 0,
    scale: 1,
    fill,
    stroke: options.stroke ?? '#18181b',
    strokeWidth: options.strokeWidth ?? 0,
    ...(options.cornerRadius !== undefined ? { cornerRadius: options.cornerRadius } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
  }
}

function lineNode(
  x: number,
  y: number,
  width: number,
  stroke: string,
  strokeWidth = 2,
  options: {
    name?: string
    rotation?: number
    lineKind?: 'line' | 'arrow'
    dash?: number
    opacity?: number
  } = {},
): FreeformSceneNode {
  const height = Math.max(12, strokeWidth * 3)
  return {
    id: randomId(),
    name: options.name ?? 'Line',
    locked: false,
    hidden: false,
    type: 'line',
    x,
    y,
    width,
    height,
    rotation: options.rotation ?? 0,
    scale: 1,
    lineKind: options.lineKind ?? 'line',
    stroke,
    strokeWidth,
    cap: 'butt',
    ...(options.dash !== undefined ? { dash: options.dash } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
  }
}

function pathNode(
  d: string,
  x: number,
  y: number,
  width: number,
  height: number,
  viewBox: [number, number],
  fill: PathFill,
  options: { name?: string; stroke?: string; strokeWidth?: number; opacity?: number } = {},
): FreeformSceneNode {
  return {
    id: randomId(),
    name: options.name ?? 'Path',
    locked: false,
    hidden: false,
    type: 'path',
    x,
    y,
    width,
    height,
    rotation: 0,
    scale: 1,
    d,
    viewBox: { x: 0, y: 0, width: viewBox[0], height: viewBox[1] },
    fill,
    stroke: options.stroke ?? '#18181b',
    strokeWidth: options.strokeWidth ?? 0,
    cap: 'round',
    join: 'round',
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
  }
}

function makeSlide(name: string, size: { width: number; height: number }, background: SlideBackground, nodes: FreeformSceneNode[]): FreeformSlide {
  return { id: randomId(), name, width: size.width, height: size.height, background, nodes }
}

function buildDoc(slides: FreeformSlide[]): FreeformDocument {
  return normalizeFreeformDocumentV44({
    documentVersion: 44,
    activeSlideId: slides[0].id,
    slides,
  })!
}

/** 1. Editorial Bento Grid Feature Showcase (1920x1080 landscape). */
export function createBentoGridDocument(): FreeformDocument {
  const cardShadow: ShadowPaint = { color: '#78716c', blur: 24, offsetX: 0, offsetY: 10 }
  const slide = makeSlide('Bento Grid', LANDSCAPE, solid('#f3f1ec'), [
    // Main left hero tile (white)
    shapeNode('rect', 72, 72, 920, 560, solid('#ffffff'), {
      name: '主卡片',
      cornerRadius: 28,
      stroke: '#e4e0d8',
      strokeWidth: 2,
      shadow: cardShadow,
    }),
    shapeNode('rect', 120, 122, 230, 44, solid('#16181d'), { name: '角标底', cornerRadius: 22 }),
    textNode('RELEASE 2.4', 120, 130, 230, 32, {
      name: '角标',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'center',
      textFill: solid('#ffffff'),
    }),
    textNode('Built For\nFast Visual\nWorkflows', 120, 198, 820, 260, {
      name: '标题',
      fontSize: 78,
      fontFamily: ARCHIVO,
      lineHeight: 1.06,
      textFill: solid('#14161b'),
    }),
    textNode('One shared canvas for AI agents and human designers—every chart, headline, and card stays editable.', 120, 488, 800, 108, {
      name: '副标题',
      fontSize: 28,
      lineHeight: 1.42,
      textFill: solid('#4b5563'),
    }),

    // Top-right vermilion metric tile (detail 1)
    shapeNode('rect', 1020, 72, 400, 320, solid('#e84c22'), {
      name: '卡片一',
      cornerRadius: 28,
      shadow: cardShadow,
    }),
    textNode('100', 1064, 126, 312, 118, {
      name: '标签一',
      fontSize: 96,
      fontFamily: ARCHIVO,
      lineHeight: 1.0,
      textFill: solid('#ffffff'),
    }),
    lineNode(1064, 264, 312, '#ffffff', 2, { name: '隔线一', opacity: 0.45 }),
    textNode('Built-in templates across 10 sizes', 1064, 286, 312, 82, {
      name: '信息一',
      fontSize: 24,
      fontWeight: 'bold',
      lineHeight: 1.35,
      textFill: solid('#ffffff'),
    }),

    // Top-far-right dark charcoal tile (detail 2)
    shapeNode('rect', 1448, 72, 400, 320, solid('#16181d'), {
      name: '卡片二',
      cornerRadius: 28,
      shadow: cardShadow,
    }),
    textNode('0.4s', 1492, 126, 312, 118, {
      name: '标签二',
      fontSize: 92,
      fontFamily: ARCHIVO,
      lineHeight: 1.0,
      textFill: solid('#fbbf24'),
    }),
    lineNode(1492, 264, 312, '#ffffff', 2, { name: '隔线二', opacity: 0.25 }),
    textNode('Warm headless Chrome checks', 1492, 286, 312, 82, {
      name: '信息二',
      fontSize: 24,
      fontWeight: 'bold',
      lineHeight: 1.35,
      textFill: solid('#ffffff'),
    }),

    // Middle-right wide feature tile (detail 3)
    shapeNode('rect', 1020, 420, 828, 212, solid('#ffffff'), {
      name: '卡片三',
      cornerRadius: 28,
      stroke: '#e4e0d8',
      strokeWidth: 2,
      shadow: cardShadow,
    }),
    textNode('EDITABLE LAYERS', 1068, 460, 420, 38, {
      name: '标签三',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#e84c22'),
    }),
    textNode('Fix a typo or drag a chart bar in the browser—never regenerate a flat PNG.', 1068, 512, 720, 92, {
      name: '信息三',
      fontSize: 30,
      fontWeight: 'bold',
      lineHeight: 1.35,
      textFill: solid('#14161b'),
    }),

    // Bottom-left feature tile (detail 4)
    shapeNode('rect', 72, 660, 920, 348, solid('#16181d'), {
      name: '卡片四',
      cornerRadius: 28,
      shadow: cardShadow,
    }),
    pathNode(circlePath(60, 60, 48), 838, 704, 108, 108, [120, 120], { type: 'transparent' }, {
      name: '圆环装饰',
      stroke: '#e84c22',
      strokeWidth: 6,
      opacity: 0.9,
    }),
    textNode('MCP + CLI READY', 120, 706, 540, 38, {
      name: '标签四',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#fbbf24'),
    }),
    textNode('Connect Claude Code, Codex, Grok Build, Trae, or Cherry Studio with one command.', 120, 758, 700, 148, {
      name: '信息四',
      fontSize: 30,
      fontWeight: 'bold',
      lineHeight: 1.38,
      textFill: solid('#ffffff'),
    }),
    lineNode(120, 924, 824, '#ffffff', 1, { name: '底线一', opacity: 0.2 }),
    textNode('DINGCARD · OPEN SOURCE MIT', 120, 944, 620, 38, {
      name: '品牌',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#ffffff'),
      opacity: 0.78,
    }),

    // Bottom-right soft sage architectural callout card
    shapeNode('rect', 1020, 660, 828, 348, solid('#e7ece5'), {
      name: '卡片五',
      cornerRadius: 28,
      stroke: '#cfd8cc',
      strokeWidth: 2,
    }),
    textNode('OVERVIEW', 1068, 714, 640, 36, {
      name: '副卡眉标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#4b5563'),
    }),
    textNode('Zero vendor lock-in. Open JSON format, offline browser editing, or one Docker container.', 1068, 772, 720, 128, {
      name: '正文',
      fontSize: 32,
      lineHeight: 1.4,
      textFill: solid('#14161b'),
    }),
    shapeNode('rect', 1068, 916, 260, 56, solid('#16181d'), { name: '按钮底板', cornerRadius: 28 }),
    textNode('Try Live Demo →', 1068, 930, 260, 34, {
      name: '按钮文字',
      fontSize: 22,
      fontWeight: 'bold',
      align: 'center',
      textFill: solid('#ffffff'),
    }),
  ])
  return buildDoc([slide])
}

/** 2. GitHub Release Notes / Changelog Card (1200x630 OG format). */
export function createReleaseNotesDocument(): FreeformDocument {
  const slide = makeSlide('Release Notes', OG, solid('#faf8f4'), [
    // Crisp editorial outer frame
    shapeNode('rect', 28, 28, 1144, 574, solid('#ffffff'), {
      name: '画框',
      cornerRadius: 20,
      stroke: '#ddd8ce',
      strokeWidth: 2,
      shadow: { color: '#78716c', blur: 22, offsetX: 0, offsetY: 8 },
    }),
    // Version badge + shipped dot
    shapeNode('rect', 72, 70, 168, 44, solid('#111827'), { name: '角标底', cornerRadius: 22 }),
    textNode('v2.4.0', 72, 70, 168, 44, {
      name: '角标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 2,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#ffffff'),
    }),
    shapeNode('rect', 256, 70, 152, 44, solid('#e6f5ee'), { name: '状态底', cornerRadius: 22, stroke: '#b7e4cf', strokeWidth: 1 }),
    textNode('SHIPPED', 256, 70, 152, 44, {
      name: '状态字',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 2,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#0f764e'),
    }),
    // Headline + summary on left column
    textNode('Faster Renders &\n100 Templates', 72, 138, 520, 190, {
      name: '标题',
      fontSize: 48,
      fontFamily: ARCHIVO,
      lineHeight: 1.15,
      textFill: solid('#111318'),
    }),
    textNode('Warm browser reuse, bilingual previews, and six new developer card layouts.', 72, 344, 500, 114, {
      name: '副标题',
      fontSize: 24,
      lineHeight: 1.46,
      textFill: solid('#4b5563'),
    }),
    lineNode(72, 496, 480, '#e5e0d7', 2, { name: '底线' }),
    textNode('github.com/lottshin/DingCard', 72, 520, 480, 38, {
      name: '品牌',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 1,
      textFill: solid('#111318'),
    }),

    // Right column: structured changelog panel
    shapeNode('rect', 604, 68, 524, 494, solid('#f7f5f0'), {
      name: '更新卡',
      cornerRadius: 16,
      stroke: '#e5e0d7',
      strokeWidth: 2,
    }),
    textNode('HIGHLIGHTS', 640, 96, 452, 32, {
      name: '卡标题',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#4b5563'),
    }),
    lineNode(640, 136, 452, '#e5e0d7', 1, { name: '顶线' }),

    // Entry 1 (NEW)
    shapeNode('rect', 640, 160, 88, 36, solid('#0f764e'), { name: '标底一', cornerRadius: 8 }),
    textNode('NEW', 640, 160, 88, 36, {
      name: '标签一',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 1,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#ffffff'),
    }),
    textNode('Bento Grid, Release Notes, Pricing & Architecture templates', 744, 154, 352, 98, {
      name: '信息一',
      fontSize: 20,
      fontWeight: 'bold',
      lineHeight: 1.38,
      textFill: solid('#111318'),
    }),
    lineNode(640, 268, 452, '#e5e0d7', 1, { name: '隔线一', dash: 6 }),

    // Entry 2 (FAST)
    shapeNode('rect', 640, 294, 88, 36, solid('#1d4ed8'), { name: '标底二', cornerRadius: 8 }),
    textNode('FAST', 640, 294, 88, 36, {
      name: '标签二',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 1,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#ffffff'),
    }),
    textNode('3× faster multi-page exports via warm Chromium reuse', 744, 288, 352, 98, {
      name: '信息二',
      fontSize: 20,
      fontWeight: 'bold',
      lineHeight: 1.38,
      textFill: solid('#111318'),
    }),
    lineNode(640, 402, 452, '#e5e0d7', 1, { name: '隔线二', dash: 6 }),

    // Entry 3 (FIX)
    shapeNode('rect', 640, 428, 88, 36, solid('#b45309'), { name: '标底三', cornerRadius: 8 }),
    textNode('FIX', 640, 428, 88, 36, {
      name: '标签三',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 1,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#ffffff'),
    }),
    textNode('Native English previews across 24+ showcase templates', 744, 422, 352, 98, {
      name: '信息三',
      fontSize: 20,
      fontWeight: 'bold',
      lineHeight: 1.38,
      textFill: solid('#111318'),
    }),
  ])
  return buildDoc([slide])
}

/** 3. High-CTR Editorial Video Thumbnail (1920x1080 landscape — YouTube / Bilibili). */
export function createYoutubeThumbDocument(): FreeformDocument {
  const slide = makeSlide('Thumbnail', LANDSCAPE, stopsPaint([[0, '#111318'], [1, '#1a1f2b']], 135), [
    // Subtle decorative geometric rings in background
    pathNode(circlePath(160, 160, 140), 1480, -80, 360, 360, [320, 320], { type: 'transparent' }, {
      name: '背景环',
      stroke: '#facc15',
      strokeWidth: 4,
      opacity: 0.25,
    }),
    // High-contrast top red badge
    shapeNode('rect', 92, 92, 240, 58, solid('#dc2626'), { name: '角标底', cornerRadius: 12 }),
    textNode('FULL GUIDE', 92, 105, 240, 36, {
      name: '角标',
      fontSize: 26,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'center',
      textFill: solid('#ffffff'),
    }),
    // Massive bold headline (readable even at tiny feed size)
    textNode('STOP\nGENERATING\nFLAT PNGs', 92, 200, 960, 440, {
      name: '标题',
      fontSize: 120,
      fontFamily: ARCHIVO,
      lineHeight: 1.06,
      textFill: solid('#ffffff'),
      shadow: { color: '#000000', blur: 18, offsetX: 0, offsetY: 8 },
    }),
    // Electric yellow highlight strip for subtitle
    shapeNode('rect', 92, 690, 880, 100, solid('#facc15'), { name: '副标题底', cornerRadius: 14 }),
    textNode('AI AGENTS + EDITABLE CANVAS', 116, 690, 832, 100, {
      name: '副标题',
      fontSize: 38,
      fontFamily: ARCHIVO,
      verticalAlign: 'middle',
      textFill: solid('#111318'),
    }),
    // Crisp pointing arrow from headline to right showcase card
    lineNode(976, 520, 118, '#facc15', 10, { name: '引导箭头', lineKind: 'arrow' }),

    // Right elevated visual preview card (100% vector UI mockup)
    shapeNode('rect', 1134, 130, 694, 820, solid('#faf9f5'), {
      name: '展示卡',
      cornerRadius: 28,
      shadow: { color: '#000000', blur: 40, offsetX: 0, offsetY: 18 },
    }),
    // Card window chrome dots
    shapeNode('ellipse', 1184, 174, 18, 18, solid('#ef4444'), { name: '窗口点一' }),
    shapeNode('ellipse', 1216, 174, 18, 18, solid('#f59e0b'), { name: '窗口点二' }),
    shapeNode('ellipse', 1248, 174, 18, 18, solid('#10b981'), { name: '窗口点三' }),
    lineNode(1174, 218, 614, '#e5e7eb', 2, { name: '窗口线' }),

    // Mini visual bars inside card
    shapeNode('rect', 1184, 260, 594, 230, solid('#14161b'), { name: '画布框', cornerRadius: 18 }),
    shapeNode('rect', 1236, 380, 96, 80, solid('#facc15'), { name: '柱一', cornerRadius: 8 }),
    shapeNode('rect', 1364, 336, 96, 124, solid('#f97316'), { name: '柱二', cornerRadius: 8 }),
    shapeNode('rect', 1492, 294, 96, 166, solid('#ef4444'), { name: '柱三', cornerRadius: 8 }),
    shapeNode('rect', 1620, 316, 96, 144, solid('#38bdf8'), { name: '柱四', cornerRadius: 8 }),

    // Metric callout 1 inside card
    shapeNode('rect', 1184, 520, 594, 172, solid('#f3f4f6'), { name: '要点底一', cornerRadius: 18 }),
    textNode('3.4× FASTER', 1220, 540, 520, 56, {
      name: '标签一',
      fontSize: 42,
      fontFamily: ARCHIVO,
      textFill: solid('#111318'),
    }),
    textNode('Edit headlines directly instead of re-prompting', 1220, 602, 520, 78, {
      name: '信息一',
      fontSize: 24,
      fontWeight: 'bold',
      lineHeight: 1.35,
      textFill: solid('#374151'),
    }),

    // Metric callout 2 inside card
    shapeNode('rect', 1184, 712, 594, 180, solid('#fff7ed'), {
      name: '要点底二',
      cornerRadius: 18,
      stroke: '#fdba74',
      strokeWidth: 2,
    }),
    textNode('OPEN SOURCE', 1220, 742, 520, 48, {
      name: '标签二',
      fontSize: 34,
      fontFamily: ARCHIVO,
      textFill: solid('#c2410c'),
    }),
    textNode('Works in Claude Code, Codex & Trae via MCP', 1220, 802, 520, 72, {
      name: '信息二',
      fontSize: 26,
      fontWeight: 'bold',
      lineHeight: 1.35,
      textFill: solid('#1f2937'),
    }),

    // Bottom-left channel stamp
    textNode('EP. 14 · DINGCARD LAB', 92, 908, 720, 46, {
      name: '品牌',
      fontSize: 30,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#d1d5db'),
    }),
  ])
  return buildDoc([slide])
}

/** 4. Clean 3-Tier SaaS / Studio Pricing Card (1920x1080 landscape). */
export function createPricingCardDocument(): FreeformDocument {
  const softShadow: ShadowPaint = { color: '#78716c', blur: 24, offsetX: 0, offsetY: 10 }
  const slide = makeSlide('Pricing', LANDSCAPE, solid('#f6f5f1'), [
    // Centered header
    shapeNode('rect', 806, 58, 308, 46, solid('#e8e4db'), { name: '角标底', cornerRadius: 23 }),
    textNode('TRANSPARENT PLANS', 806, 58, 308, 46, {
      name: '角标',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 2.5,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#374151'),
    }),
    textNode('Simple Pricing For Every Team', 260, 120, 1400, 86, {
      name: '标题',
      fontSize: 66,
      fontFamily: ARCHIVO,
      align: 'center',
      textFill: solid('#14161b'),
    }),
    textNode('Start free in your browser. Upgrade only when you need team sync and cloud storage.', 360, 212, 1200, 48, {
      name: '副标题',
      fontSize: 26,
      align: 'center',
      textFill: solid('#4b5563'),
    }),

    // Tier 1 (Left — Starter)
    shapeNode('rect', 112, 304, 532, 650, solid('#ffffff'), {
      name: '方案卡一',
      cornerRadius: 24,
      stroke: '#e2ddd4',
      strokeWidth: 2,
      shadow: softShadow,
    }),
    textNode('STARTER', 156, 354, 444, 34, {
      name: '方案名一',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#6b7280'),
    }),
    textNode('$0 / mo', 156, 404, 444, 88, {
      name: '标签一',
      fontSize: 64,
      fontFamily: ARCHIVO,
      textFill: solid('#14161b'),
    }),
    lineNode(156, 514, 444, '#e5e7eb', 2, { name: '隔线一' }),
    textNode('• All 100 built-in templates\n• Local-first browser editing\n• Unlimited PNG & PDF exports\n• Full MCP & CLI automation', 156, 548, 444, 280, {
      name: '信息一',
      fontSize: 26,
      lineHeight: 1.75,
      textFill: solid('#374151'),
    }),

    // Tier 2 (Center — Elevated Obsidian Pro)
    shapeNode('rect', 694, 276, 532, 704, solid('#14161b'), {
      name: '方案卡二',
      cornerRadius: 28,
      shadow: { color: '#0f172a', blur: 36, offsetX: 0, offsetY: 16 },
    }),
    shapeNode('rect', 738, 320, 224, 42, solid('#f59e0b'), { name: '推荐底', cornerRadius: 21 }),
    textNode('MOST POPULAR', 738, 320, 224, 42, {
      name: '推荐字',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 2,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#14161b'),
    }),
    textNode('$19 / mo', 738, 386, 444, 92, {
      name: '标签二',
      fontSize: 68,
      fontFamily: ARCHIVO,
      textFill: solid('#ffffff'),
    }),
    lineNode(738, 500, 444, '#ffffff', 2, { name: '隔线二', opacity: 0.2 }),
    textNode('• Everything in Starter\n• Cross-device cloud sync\n• Custom brand fonts & kits\n• Public mobile share links', 738, 534, 444, 270, {
      name: '信息二',
      fontSize: 26,
      lineHeight: 1.75,
      textFill: solid('#f3f4f6'),
    }),
    shapeNode('rect', 738, 868, 444, 66, solid('#ffffff'), { name: '按钮底板', cornerRadius: 16 }),
    textNode('Start 14-Day Free Trial →', 738, 886, 444, 36, {
      name: '按钮文字',
      fontSize: 24,
      fontWeight: 'bold',
      align: 'center',
      textFill: solid('#14161b'),
    }),

    // Tier 3 (Right — Team / Self-Host)
    shapeNode('rect', 1276, 304, 532, 650, solid('#ffffff'), {
      name: '方案卡三',
      cornerRadius: 24,
      stroke: '#e2ddd4',
      strokeWidth: 2,
      shadow: softShadow,
    }),
    textNode('TEAM', 1320, 354, 444, 34, {
      name: '方案名三',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#6b7280'),
    }),
    textNode('$49 / mo', 1320, 404, 444, 88, {
      name: '标签三',
      fontSize: 64,
      fontFamily: ARCHIVO,
      textFill: solid('#14161b'),
    }),
    lineNode(1320, 514, 444, '#e5e7eb', 2, { name: '隔线三' }),
    textNode('• Single Fastify + SQLite image\n• Private team accounts & RBAC\n• Custom stock photo keys\n• Zero external telemetry', 1320, 548, 444, 280, {
      name: '信息三',
      fontSize: 26,
      lineHeight: 1.75,
      textFill: solid('#374151'),
    }),

    // Footer note
    textNode('MIT OPEN SOURCE · NO CREDIT CARD REQUIRED FOR STARTER', 360, 1010, 1200, 36, {
      name: '品牌',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'center',
      textFill: solid('#6b7280'),
    }),
  ])
  return buildDoc([slide])
}

/** 5. Technical System Architecture / Pipeline Diagram (1920x1080 landscape). */
export function createArchitectureCardDocument(): FreeformDocument {
  const cardShadow: ShadowPaint = { color: '#78716c', blur: 22, offsetX: 0, offsetY: 8 }
  const slide = makeSlide('Architecture', LANDSCAPE, solid('#f5f3ee'), [
    // Subtle horizontal drafting rules
    lineNode(72, 262, 1776, '#d6d1c6', 2, { name: '顶栏线' }),
    lineNode(72, 948, 1776, '#d6d1c6', 2, { name: '底栏线' }),

    // Top spec bar
    shapeNode('rect', 72, 66, 280, 44, solid('#1e3a8a'), { name: '角标底', cornerRadius: 8 }),
    textNode('SYSTEM PIPELINE', 72, 66, 280, 44, {
      name: '角标',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#ffffff'),
    }),
    textNode('From Prompt To Editable Layers', 72, 130, 1360, 74, {
      name: '标题',
      fontSize: 60,
      fontFamily: ARCHIVO,
      textFill: solid('#111827'),
    }),
    textNode('Every stage reads and writes the same v44 scene document—zero lossy raster handoffs.', 72, 210, 1420, 40, {
      name: '副标题',
      fontSize: 25,
      textFill: solid('#4b5563'),
    }),

    // Stage 01 card (Cobalt)
    shapeNode('rect', 72, 326, 512, 540, solid('#ffffff'), {
      name: '阶段卡一',
      cornerRadius: 20,
      stroke: '#dcd7cc',
      strokeWidth: 2,
      shadow: cardShadow,
    }),
    shapeNode('rect', 72, 326, 512, 14, solid('#2563eb'), { name: '阶段条一', cornerRadius: 6 }),
    textNode('STAGE 01', 112, 374, 240, 32, {
      name: '编号一',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#2563eb'),
    }),
    textNode('Compose', 112, 422, 432, 68, {
      name: '标签一',
      fontSize: 48,
      fontFamily: ARCHIVO,
      textFill: solid('#111827'),
    }),
    lineNode(112, 514, 432, '#e5e7eb', 2, { name: '段线一', dash: 6 }),
    textNode('MCP tools fill structured slots, charts, tables, or convert HTML/CSS into real canvas nodes.', 112, 546, 432, 260, {
      name: '信息一',
      fontSize: 27,
      lineHeight: 1.55,
      textFill: solid('#374151'),
    }),

    // Arrow 1 -> 2
    lineNode(604, 590, 96, '#1e3a8a', 5, { name: '连接箭头一', lineKind: 'arrow' }),

    // Stage 02 card (Teal)
    shapeNode('rect', 704, 326, 512, 540, solid('#ffffff'), {
      name: '阶段卡二',
      cornerRadius: 20,
      stroke: '#dcd7cc',
      strokeWidth: 2,
      shadow: cardShadow,
    }),
    shapeNode('rect', 704, 326, 512, 14, solid('#0d9488'), { name: '阶段条二', cornerRadius: 6 }),
    textNode('STAGE 02', 744, 374, 240, 32, {
      name: '编号二',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#0f766e'),
    }),
    textNode('Verify', 744, 422, 432, 68, {
      name: '标签二',
      fontSize: 48,
      fontFamily: ARCHIVO,
      textFill: solid('#111827'),
    }),
    lineNode(744, 514, 432, '#e5e7eb', 2, { name: '段线二', dash: 6 }),
    textNode('Headless Chrome measures real web fonts to catch overflow, overlap, and low contrast automatically.', 744, 546, 432, 260, {
      name: '信息二',
      fontSize: 27,
      lineHeight: 1.55,
      textFill: solid('#374151'),
    }),

    // Arrow 2 -> 3
    lineNode(1236, 590, 96, '#1e3a8a', 5, { name: '连接箭头二', lineKind: 'arrow' }),

    // Stage 03 card (Vermilion)
    shapeNode('rect', 1336, 326, 512, 540, solid('#ffffff'), {
      name: '阶段卡三',
      cornerRadius: 20,
      stroke: '#dcd7cc',
      strokeWidth: 2,
      shadow: cardShadow,
    }),
    shapeNode('rect', 1336, 326, 512, 14, solid('#ea580c'), { name: '阶段条三', cornerRadius: 6 }),
    textNode('STAGE 03', 1376, 374, 240, 32, {
      name: '编号三',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#c2410c'),
    }),
    textNode('Handoff', 1376, 422, 432, 68, {
      name: '标签三',
      fontSize: 48,
      fontFamily: ARCHIVO,
      textFill: solid('#111827'),
    }),
    lineNode(1376, 514, 432, '#e5e7eb', 2, { name: '段线三', dash: 6 }),
    textNode('Export crisp PNG, PDF, or 3×3 grids—or open live in the browser editor for final human polish.', 1376, 546, 432, 260, {
      name: '信息三',
      fontSize: 27,
      lineHeight: 1.55,
      textFill: solid('#374151'),
    }),

    // Telemetry / footer spec line
    textNode('SPEC · V44 SCENE GRAPH  ·  WARM CHROMIUM POOL  ·  ISOLATED BROWSER CONTEXTS', 72, 976, 1776, 38, {
      name: '品牌',
      fontSize: 19,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#4b5563'),
    }),
  ])
  return buildDoc([slide])
}

/** 6. App Store / Product Hunt Mobile Showcase Poster (1080x1350 4:5 portrait). */
export function createAppShowcaseDocument(): FreeformDocument {
  const slide = makeSlide(
    'App Showcase',
    PORTRAIT_4X5,
    stopsPaint([[0, '#f7f1e7'], [0.55, '#f2efe9'], [1, '#e4ecf5']], 165),
    [
      // Top pill badge
      shapeNode('rect', 382, 64, 316, 46, solid('#14161b'), { name: '角标底', cornerRadius: 23 }),
      textNode('PRODUCT LAUNCH', 382, 64, 316, 46, {
        name: '角标',
        fontSize: 18,
        fontWeight: 'bold',
        letterSpacing: 3,
        align: 'center',
        verticalAlign: 'middle',
        textFill: solid('#ffffff'),
      }),

      // Editorial headline & subhead
      textNode('Design Decks\nFrom One Outline', 90, 134, 900, 172, {
        name: '标题',
        fontSize: 76,
        fontFamily: PLAYFAIR,
        fontWeight: 'bold',
        lineHeight: 1.08,
        align: 'center',
        textFill: solid('#14161b'),
      }),
      textNode('Turn notes into print-sharp social cards in seconds.', 120, 320, 840, 48, {
        name: '副标题',
        fontSize: 28,
        align: 'center',
        textFill: solid('#4b5563'),
      }),

      // Centered precision-drawn device frame (zero raster dependencies)
      shapeNode('rect', 284, 404, 512, 664, solid('#181a20'), {
        name: '设备外框',
        cornerRadius: 48,
        shadow: { color: '#334155', blur: 40, offsetX: 0, offsetY: 18 },
      }),
      shapeNode('rect', 304, 424, 472, 624, solid('#ffffff'), {
        name: '设备屏幕',
        cornerRadius: 34,
      }),
      // Dynamic island / speaker pill
      shapeNode('rect', 476, 442, 128, 22, solid('#181a20'), { name: '听筒', cornerRadius: 11 }),

      // Clean minimalist UI card inside phone screen
      shapeNode('rect', 336, 492, 408, 212, solid('#1d4ed8'), { name: '屏内主卡', cornerRadius: 20 }),
      pathNode(circlePath(60, 60, 44), 606, 520, 108, 108, [120, 120], { type: 'transparent' }, {
        name: '屏内环',
        stroke: '#93c5fd',
        strokeWidth: 8,
      }),
      textNode('LIVE\nPREVIEW', 366, 528, 240, 104, {
        name: '屏内标题',
        fontSize: 38,
        fontFamily: ARCHIVO,
        lineHeight: 1.12,
        textFill: solid('#ffffff'),
      }),
      textNode('Ready to ship', 366, 646, 300, 34, {
        name: '屏内副标',
        fontSize: 21,
        fontWeight: 'bold',
        textFill: solid('#dbeafe'),
      }),

      // Three crisp UI rows inside screen (mapped to details 1–3!)
      shapeNode('rect', 336, 730, 408, 86, solid('#f3f4f6'), { name: '行底一', cornerRadius: 16 }),
      shapeNode('ellipse', 358, 762, 20, 20, solid('#0f764e'), { name: '行点一' }),
      textNode('Auto-fit overflow text', 394, 742, 336, 62, {
        name: '信息一',
        fontSize: 22,
        fontWeight: 'bold',
        verticalAlign: 'middle',
        textFill: solid('#111827'),
      }),

      shapeNode('rect', 336, 832, 408, 86, solid('#f3f4f6'), { name: '行底二', cornerRadius: 16 }),
      shapeNode('ellipse', 358, 864, 20, 20, solid('#2563eb'), { name: '行点二' }),
      textNode('Live editable charts', 394, 844, 336, 62, {
        name: '信息二',
        fontSize: 22,
        fontWeight: 'bold',
        verticalAlign: 'middle',
        textFill: solid('#111827'),
      }),

      shapeNode('rect', 336, 934, 408, 86, solid('#f3f4f6'), { name: '行底三', cornerRadius: 16 }),
      shapeNode('ellipse', 358, 966, 20, 20, solid('#ea580c'), { name: '行点三' }),
      textNode('1-click PNG & PDF export', 394, 946, 336, 62, {
        name: '信息三',
        fontSize: 22,
        fontWeight: 'bold',
        verticalAlign: 'middle',
        textFill: solid('#111827'),
      }),

      // Bottom CTA & brand footer
      lineNode(120, 1118, 840, '#d5d9e2', 2, { name: '底线' }),
      shapeNode('rect', 340, 1150, 400, 70, solid('#14161b'), { name: '按钮底板', cornerRadius: 35 }),
      textNode('Try Free In Browser →', 340, 1150, 400, 70, {
        name: '按钮文字',
        fontSize: 24,
        fontWeight: 'bold',
        align: 'center',
        verticalAlign: 'middle',
        textFill: solid('#ffffff'),
      }),
      textNode('DINGCARD.VERCEL.APP · MIT LICENSED', 120, 1252, 840, 36, {
        name: '品牌',
        fontSize: 18,
        fontWeight: 'bold',
        letterSpacing: 3,
        align: 'center',
        textFill: solid('#4b5563'),
      }),
    ],
  )
  return buildDoc([slide])
}
