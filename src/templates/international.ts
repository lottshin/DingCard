// Native English international templates (OG cards, LinkedIn/IG 4:5 carousels,
// X thread cards, product launch banners, and founder pitch decks).
//
// Drawn with the exact same v44 scene primitives and built-in fonts as the main
// registry so every template works identically in the browser editor, MCP tools,
// layout checks, and headless exports.

import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import type {
  ColorPaint,
  FreeformChartElement,
  FreeformDocument,
  FreeformSceneNode,
  FreeformShapeElement,
  FreeformSlide,
  FreeformTextElement,
  PathFill,
  SceneFilter,
  ShadowPaint,
  ShapeFill,
  SlideBackground,
} from '../freeform/types'
import { randomId } from '../uid'
import type { DeckLayoutId } from './types'

const SANS = "'Noto Sans SC', sans-serif"
const PLAYFAIR = "'Playfair Display', serif"
const ARCHIVO = "'Archivo Black', sans-serif"

const LANDSCAPE = { width: 1920, height: 1080 }
const PORTRAIT_4X5 = { width: 1080, height: 1350 }
const OG = { width: 1200, height: 630 }
const SQUARE = { width: 1080, height: 1080 }
const BLEED = 16
const NUMBERED = ['一', '二', '三', '四', '五'] as const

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
    filter?: SceneFilter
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
    ...(options.filter ? { filter: { ...options.filter } } : {}),
  }
}

function lineNode(
  x: number,
  y: number,
  width: number,
  stroke: string,
  strokeWidth = 2,
  options: { name?: string; dash?: number; opacity?: number } = {},
): FreeformSceneNode {
  const height = Math.max(8, strokeWidth * 2)
  return {
    id: randomId(),
    name: options.name ?? 'Line',
    locked: false,
    hidden: false,
    type: 'line',
    lineKind: 'line',
    x,
    y: y - height / 2,
    width,
    height,
    rotation: 0,
    scale: 1,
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
  options: { name?: string; fill?: PathFill; stroke?: string; strokeWidth?: number; opacity?: number } = {},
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
    viewBox: { x: 0, y: 0, width, height },
    fill: options.fill ?? { type: 'transparent' },
    stroke: options.stroke ?? '#18181b',
    strokeWidth: options.strokeWidth ?? 2,
    cap: 'round',
    join: 'round',
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
  }
}

function chartNode(
  chartKind: FreeformChartElement['chartKind'],
  labels: string[],
  series: FreeformChartElement['series'],
  x: number,
  y: number,
  width: number,
  height: number,
  options: { name?: string; ink?: string; showValues?: boolean } = {},
): FreeformChartElement {
  return {
    id: randomId(),
    name: options.name ?? 'Chart',
    locked: false,
    hidden: false,
    type: 'chart',
    chartKind,
    x,
    y,
    width,
    height,
    rotation: 0,
    scale: 1,
    labels,
    series,
    ...(options.ink ? { ink: options.ink } : {}),
    ...(options.showValues ? { showValues: true } : {}),
  }
}

function slide(
  name: string,
  background: SlideBackground,
  nodes: FreeformSceneNode[],
  size: { width: number; height: number },
): FreeformSlide {
  return { id: randomId(), name, width: size.width, height: size.height, background, nodes }
}

function documentFromSlides(slides: FreeformSlide[]): FreeformDocument {
  const normalized = normalizeFreeformDocumentV44({
    documentVersion: 44,
    activeSlideId: slides[0]?.id ?? randomId(),
    slides,
  })
  if (!normalized) throw new Error('International template factory produced an invalid v44 document')
  return normalized
}

// ---------------------------------------------------------------------------
// 1. Founder Pitch (16:9 deck, 1920x1080) — dark obsidian + electric indigo
// ---------------------------------------------------------------------------

const PITCH = {
  bg: '#0c101b',
  bgDeep: '#090d16',
  card: '#141a2b',
  border: '#252e46',
  ink: '#f5f7fb',
  muted: '#9aa5be',
  accent: '#6366f1',
  accentSoft: '#a5b4fc',
  cyan: '#38bdf8',
}

function pitchFoot(number = '02 / 03'): FreeformSceneNode[] {
  return [
    lineNode(120, 990, 1680, PITCH.border, 2, { name: '页脚线' }),
    textNode('FOUNDER PITCH', 120, 1008, 420, 40, { name: '页脚', fontSize: 22, fontFamily: SANS, textFill: solid(PITCH.muted), fontWeight: 'bold', letterSpacing: 6 }),
    textNode(number, 1520, 1004, 280, 44, { name: '页码', fontSize: 26, fontFamily: ARCHIVO, textFill: solid(PITCH.accentSoft), align: 'right', letterSpacing: 2 }),
  ]
}

export function createFounderPitchDocument(): FreeformDocument {
  const point = (index: number, title: string, note: string): FreeformSceneNode[] => {
    const y = 210 + index * 240
    const n = NUMBERED[index]
    return [
      shapeNode('rect', 980, y, 820, 206, solid(PITCH.card), { name: `卡片${n}`, stroke: PITCH.border, strokeWidth: 2, cornerRadius: 20 }),
      shapeNode('rect', 1016, y + 34, 10, 44, solid(PITCH.accent), { name: `标记${n}`, cornerRadius: 5 }),
      textNode(title, 1046, y + 28, 720, 56, { name: `要点${n}`, fontSize: 40, fontFamily: SANS, textFill: solid(PITCH.ink), fontWeight: 'bold', lineHeight: 1.25 }),
      textNode(note, 1046, y + 92, 720, 98, { name: `说明${n}`, fontSize: 28, fontFamily: SANS, textFill: solid(PITCH.muted), lineHeight: 1.5 }),
    ]
  }
  const action = (index: number, label: string): FreeformSceneNode[] => {
    const y = 260 + index * 176
    const n = NUMBERED[index]
    return [
      shapeNode('rect', 1060, y, 740, 136, solid(PITCH.card), { name: `行动卡${n}`, stroke: PITCH.border, strokeWidth: 2, cornerRadius: 20 }),
      pathNode(circlePath(30, 30, 30), 1096, y + 38, 60, 60, { name: `编号底${n}`, fill: solid(PITCH.accent), strokeWidth: 0 }),
      textNode(String(index + 1), 1096, y + 46, 60, 44, { name: `编号${n}`, fontSize: 28, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), align: 'center' }),
      textNode(label, 1184, y + 20, 584, 96, { name: `行动${n}`, fontSize: 32, fontFamily: SANS, textFill: solid(PITCH.ink), fontWeight: 'bold', lineHeight: 1.32, verticalAlign: 'middle' }),
    ]
  }
  return documentFromSlides([
    slide('Cover', stopsPaint([[0, '#090d16'], [0.55, '#0f162a'], [1, '#1a1f40']], 135), [
      shapeNode('ellipse', 1180, -140, 920, 920, solid(PITCH.accent), { name: '光晕', opacity: 0.24, filter: { blur: 90 } }),
      pathNode(circlePath(340, 340, 340), 1240, 170, 680, 680, { name: '轨道外', stroke: PITCH.accentSoft, strokeWidth: 1.5, opacity: 0.35 }),
      pathNode(circlePath(230, 230, 230), 1350, 280, 460, 460, { name: '轨道内', stroke: PITCH.cyan, strokeWidth: 1.5, opacity: 0.35 }),
      shapeNode('rect', 120, 116, 320, 52, solid(PITCH.card), { name: '刊头底', stroke: PITCH.accent, strokeWidth: 2, cornerRadius: 26 }),
      textNode('SERIES A DECK', 120, 126, 320, 36, { name: '刊头', fontSize: 22, fontFamily: SANS, textFill: solid(PITCH.accentSoft), fontWeight: 'bold', align: 'center', letterSpacing: 4 }),
      textNode('Ship Design\nAt Agent Speed', 120, 240, 1180, 350, { name: '主标题', fontSize: 124, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), lineHeight: 1.12, letterSpacing: -2 }),
      textNode('One shared canvas for AI agents and human polish.', 120, 630, 1020, 110, { name: '导语', fontSize: 40, fontFamily: SANS, textFill: solid(PITCH.muted), lineHeight: 1.45 }),
      lineNode(120, 888, 1680, PITCH.border, 2, { name: '封面线' }),
      textNode('ACME LABS · SAN FRANCISCO', 120, 926, 720, 44, { name: '署名', fontSize: 26, fontFamily: SANS, textFill: solid(PITCH.ink), fontWeight: 'bold', letterSpacing: 4 }),
      textNode('Q4 2026', 1420, 926, 380, 44, { name: '日期', fontSize: 26, fontFamily: SANS, textFill: solid(PITCH.muted), align: 'right', letterSpacing: 4 }),
    ], LANDSCAPE),
    slide('Section', solid(PITCH.bg), [
      textNode('02', 120, 96, 180, 84, { name: '大页码', fontSize: 64, fontFamily: ARCHIVO, textFill: solid(PITCH.accentSoft), letterSpacing: -2 }),
      textNode('Why Existing\nWorkflows Stall', 120, 224, 780, 240, { name: '标题', fontSize: 80, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), lineHeight: 1.16, letterSpacing: -2 }),
      textNode('Teams generate drafts in seconds, then spend hours rebuilding static PNGs by hand.', 120, 500, 760, 190, { name: '导语', fontSize: 34, fontFamily: SANS, textFill: solid(PITCH.muted), lineHeight: 1.55 }),
      shapeNode('rect', 120, 748, 8, 134, solid(PITCH.cyan), { name: '引文竖线', cornerRadius: 4 }),
      textNode('“Editable output beats one-shot pixels.”', 152, 754, 748, 126, { name: '引文', fontSize: 36, fontFamily: PLAYFAIR, textFill: solid(PITCH.ink), italic: true, lineHeight: 1.38 }),
      ...point(0, 'Zero Lock-In', 'Open JSON schema shared across CLI, MCP, and browser editor.'),
      ...point(1, 'Verified Layout', 'Real browser checks catch clipping and contrast issues early.'),
      ...point(2, 'Instant Handoff', 'Open any AI-generated deck locally to fine-tune every layer.'),
      ...pitchFoot('02 / 03'),
    ], LANDSCAPE),
    slide('Closing', stopsPaint([[0, '#0c101b'], [1, '#181e3b']], 145), [
      shapeNode('ellipse', -180, 620, 760, 760, solid(PITCH.accent), { name: '左下光晕', opacity: 0.22, filter: { blur: 90 } }),
      textNode("Let's Build\nWhat's Next", 120, 220, 860, 340, { name: '主标题', fontSize: 120, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), lineHeight: 1.14, letterSpacing: -2 }),
      textNode('Raising $4M seed to expand the open design engine and enterprise cloud.', 120, 610, 820, 160, { name: '收束句', fontSize: 36, fontFamily: SANS, textFill: solid(PITCH.muted), lineHeight: 1.55 }),
      ...action(0, 'Try the live editor at dingcard.vercel.app'),
      ...action(1, 'Run npx -y dingcard-mcp in 10 seconds'),
      ...action(2, 'Book a technical walkthrough with the founders'),
      ...pitchFoot('03 / 03'),
    ], LANDSCAPE),
  ])
}

export const FOUNDER_PITCH_LAYOUTS: Record<DeckLayoutId, () => FreeformSlide> = {
  statement: () => slide('Statement', stopsPaint([[0, '#312e81'], [0.55, '#4338ca'], [1, '#4f46e5']], 135), [
    pathNode(circlePath(320, 320, 320), 1240, 210, 640, 640, { name: '圆环', stroke: '#ffffff', strokeWidth: 2, opacity: 0.25 }),
    textNode('02', 120, 100, 360, 140, { name: '大页码', fontSize: 120, fontFamily: ARCHIVO, textFill: solid('#e0e7ff'), letterSpacing: -3 }),
    textNode('Every slide should land\none clear decision.', 120, 310, 1560, 340, { name: '主标题', fontSize: 92, fontFamily: ARCHIVO, textFill: solid('#ffffff'), lineHeight: 1.18, letterSpacing: -2 }),
    textNode('Save the supporting metrics for the next frame.', 120, 690, 1180, 120, { name: '导语', fontSize: 40, fontFamily: SANS, textFill: solid('#ffffff'), lineHeight: 1.5 }),
    lineNode(120, 990, 1680, '#a5b4fc', 2, { name: '页脚线', opacity: 0.45 }),
    textNode('FOUNDER PITCH', 120, 1008, 420, 40, { name: '页脚', fontSize: 22, fontFamily: SANS, textFill: solid('#ffffff'), fontWeight: 'bold', letterSpacing: 6 }),
    textNode('02 / 06', 1520, 1004, 280, 44, { name: '页码', fontSize: 26, fontFamily: ARCHIVO, textFill: solid('#ffffff'), align: 'right', letterSpacing: 2 }),
  ], LANDSCAPE),
  list: () => {
    const row = (index: number, title: string, note: string): FreeformSceneNode[] => {
      const y = 148 + index * 162
      const n = NUMBERED[index]
      return [
        pathNode(circlePath(26, 26, 26), 920, y + 8, 52, 52, { name: `编号底${n}`, fill: solid(PITCH.accent), strokeWidth: 0 }),
        textNode(String(index + 1), 920, y + 14, 52, 40, { name: `编号${n}`, fontSize: 26, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), align: 'center' }),
        textNode(title, 1000, y + 2, 800, 50, { name: `要点${n}`, fontSize: 38, fontFamily: SANS, textFill: solid(PITCH.ink), fontWeight: 'bold', lineHeight: 1.25 }),
        textNode(note, 1000, y + 54, 800, 74, { name: `说明${n}`, fontSize: 25, fontFamily: SANS, textFill: solid(PITCH.muted), lineHeight: 1.42 }),
        lineNode(920, y + 136, 880, PITCH.border, 2, { name: `要点线${n}` }),
      ]
    }
    return slide('List', solid(PITCH.bg), [
      textNode('02', 120, 96, 180, 84, { name: '大页码', fontSize: 64, fontFamily: ARCHIVO, textFill: solid(PITCH.accentSoft), letterSpacing: -2 }),
      textNode('Five Pillars Of\nThe Roadmap', 120, 240, 720, 230, { name: '标题', fontSize: 72, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), lineHeight: 1.16, letterSpacing: -2 }),
      textNode('Focused milestones for the next two quarters.', 120, 510, 720, 150, { name: '导语', fontSize: 34, fontFamily: SANS, textFill: solid(PITCH.muted), lineHeight: 1.55 }),
      ...row(0, 'Browser Reuse', 'Cut repeated headless render latency by 3–5x.'),
      ...row(1, 'English MCP', 'Global-ready tool schemas, guides, and prompts.'),
      ...row(2, 'CLI & Skill', 'Zero-friction automation for CI and shell agents.'),
      ...row(3, 'Brand Kits', 'Save custom palettes, logos, and reusable templates.'),
      ...row(4, 'PPTX Export', 'Hand off editable slide decks to enterprise teams.'),
      ...pitchFoot('02 / 06'),
    ], LANDSCAPE)
  },
  data: () => slide('Data', solid(PITCH.bg), [
    textNode('02', 120, 96, 180, 84, { name: '大页码', fontSize: 64, fontFamily: ARCHIVO, textFill: solid(PITCH.accentSoft), letterSpacing: -2 }),
    chartNode('bar', ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], [{ name: 'Active Decks', values: [120, 190, 280, 410, 590, 820], color: PITCH.accent }], 900, 150, 900, 750, { name: '示例图表', ink: '#cbd5e1', showValues: true }),
    textNode('Organic Growth\nBy Quarter', 120, 240, 720, 260, { name: '标题', fontSize: 68, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), lineHeight: 1.18, letterSpacing: -2 }),
    textNode('Monthly rendered decks grew 6.8x in six months with zero paid spend.', 120, 520, 720, 200, { name: '导语', fontSize: 34, fontFamily: SANS, textFill: solid(PITCH.muted), lineHeight: 1.6 }),
    ...pitchFoot('02 / 06'),
  ], LANDSCAPE),
  closing: () => slide('Closing', stopsPaint([[0, '#0c101b'], [1, '#1e1b4b']], 145), [
    pathNode('M 0 280 A 280 280 0 0 1 560 280 Z', 1260, 710, 560, 280, { name: '落日', fill: solid(PITCH.accent), strokeWidth: 0, opacity: 0.7 }),
    textNode('Thank You.\nQuestions?', 120, 210, 1280, 330, { name: '主标题', fontSize: 124, fontFamily: ARCHIVO, textFill: solid(PITCH.ink), lineHeight: 1.15, letterSpacing: -2 }),
    textNode('founders@acme.dev · github.com/lottshin/DingCard', 120, 590, 1100, 110, { name: '收束句', fontSize: 38, fontFamily: SANS, textFill: solid(PITCH.accentSoft), lineHeight: 1.5 }),
    ...pitchFoot('06 / 06'),
  ], LANDSCAPE),
}

// ---------------------------------------------------------------------------
// 2. LinkedIn Carousel (4:5 deck, 1080x1350) — warm paper + cobalt blue
// ---------------------------------------------------------------------------

const CAROUSEL = {
  paper: '#faf8f4',
  white: '#ffffff',
  ink: '#14171f',
  blue: '#2563eb',
  blueDark: '#1d4ed8',
  coral: '#ea580c',
  muted: '#5b6475',
  rule: '#dedad2',
  pale: '#dbeafe',
}

function carouselFoot(color = CAROUSEL.muted, rule = CAROUSEL.rule, number = '02 / 03'): FreeformSceneNode[] {
  return [
    lineNode(84, 1244, 912, rule, 2, { name: '页脚线' }),
    textNode('LINKEDIN CAROUSEL', 84, 1264, 500, 40, { name: '页脚', fontSize: 22, fontFamily: SANS, textFill: solid(color), fontWeight: 'bold', letterSpacing: 5 }),
    textNode(number, 760, 1260, 236, 44, { name: '页码', fontSize: 26, fontFamily: ARCHIVO, textFill: solid(color), align: 'right', letterSpacing: 1 }),
  ]
}

export function createLinkedinCarouselDocument(): FreeformDocument {
  const item = (index: number, title: string, note: string): FreeformSceneNode[] => {
    const y = 446 + index * 198
    const n = NUMBERED[index]
    return [
      shapeNode('rect', 84, y, 912, 174, solid(CAROUSEL.white), { name: `卡片${n}`, stroke: CAROUSEL.rule, strokeWidth: 2, cornerRadius: 20, shadow: { color: '#14171f', blur: 18, offsetX: 0, offsetY: 6 } }),
      pathNode(circlePath(16, 16, 16), 118, y + 36, 32, 32, { name: `标记${n}`, fill: solid(CAROUSEL.blue), strokeWidth: 0 }),
      textNode(title, 168, y + 24, 796, 52, { name: `要点${n}`, fontSize: 36, fontFamily: SANS, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', lineHeight: 1.25 }),
      textNode(note, 168, y + 82, 796, 78, { name: `说明${n}`, fontSize: 25, fontFamily: SANS, textFill: solid(CAROUSEL.muted), lineHeight: 1.44 }),
    ]
  }
  const action = (index: number, label: string): FreeformSceneNode[] => {
    const y = 620 + index * 160
    const n = NUMBERED[index]
    return [
      shapeNode('rect', 84, y, 912, 130, solid('#ffffff'), { name: `行动卡${n}`, cornerRadius: 20 }),
      pathNode(circlePath(24, 24, 24), 118, y + 41, 48, 48, { name: `编号底${n}`, fill: solid(CAROUSEL.coral), strokeWidth: 0 }),
      textNode(String(index + 1), 118, y + 48, 48, 36, { name: `编号${n}`, fontSize: 24, fontFamily: ARCHIVO, textFill: solid('#ffffff'), align: 'center' }),
      textNode(label, 190, y + 22, 772, 86, { name: `行动${n}`, fontSize: 31, fontFamily: SANS, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', lineHeight: 1.32, verticalAlign: 'middle' }),
    ]
  }
  return documentFromSlides([
    slide('Cover', solid(CAROUSEL.paper), [
      shapeNode('rect', -BLEED, -BLEED, 1080 + BLEED * 2, 24 + BLEED, solid(CAROUSEL.blue), { name: '顶条' }),
      shapeNode('rect', 84, 92, 280, 48, solid(CAROUSEL.pale), { name: '刊头底', cornerRadius: 24 }),
      textNode('PLAYBOOK · 01', 84, 100, 280, 34, { name: '刊头', fontSize: 22, fontFamily: SANS, textFill: solid(CAROUSEL.blueDark), fontWeight: 'bold', align: 'center', letterSpacing: 4 }),
      textNode('5 Habits Behind\nHigh-Trust\nProduct Teams', 84, 200, 912, 420, { name: '主标题', fontSize: 96, fontFamily: PLAYFAIR, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', lineHeight: 1.15, letterSpacing: -1 }),
      textNode('Field notes from shipping weekly without burning out your engineers or designers.', 84, 650, 912, 160, { name: '导语', fontSize: 38, fontFamily: SANS, textFill: solid(CAROUSEL.muted), lineHeight: 1.55 }),
      lineNode(84, 900, 912, CAROUSEL.rule, 2, { name: '封面线' }),
      shapeNode('rect', 84, 980, 420, 86, solid(CAROUSEL.blue), { name: '滑动底', cornerRadius: 43 }),
      textNode('SWIPE TO READ  →', 84, 1000, 420, 48, { name: '滑动提示', fontSize: 28, fontFamily: SANS, textFill: solid('#ffffff'), fontWeight: 'bold', align: 'center', letterSpacing: 3 }),
      textNode('@dingcard_studio', 84, 1160, 520, 44, { name: '署名', fontSize: 28, fontFamily: SANS, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', letterSpacing: 1 }),
    ], PORTRAIT_4X5),
    slide('Slide', solid(CAROUSEL.paper), [
      shapeNode('rect', -BLEED, -BLEED, 1080 + BLEED * 2, 18 + BLEED, solid(CAROUSEL.blue), { name: '顶条' }),
      shapeNode('rect', 84, 74, 104, 62, solid(CAROUSEL.blue), { name: '页码底', cornerRadius: 14 }),
      textNode('02', 84, 82, 104, 48, { name: '大页码', fontSize: 36, fontFamily: ARCHIVO, textFill: solid('#ffffff'), align: 'center' }),
      textNode('Write Decisions Down\nIn One Short Page', 84, 168, 912, 170, { name: '标题', fontSize: 64, fontFamily: PLAYFAIR, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', lineHeight: 1.18 }),
      textNode('Clarity compounds faster than meetings. Share context before asking for sign-off.', 84, 344, 912, 92, { name: '导语', fontSize: 30, fontFamily: SANS, textFill: solid(CAROUSEL.muted), lineHeight: 1.45 }),
      ...item(0, 'State the tradeoff', 'Name what you are saying no to right next to the goal.'),
      ...item(1, 'Keep a single owner', 'Consensus slows down; clear ownership builds trust.'),
      ...item(2, 'Review outcomes', 'Revisit assumptions 30 days after launch.'),
      shapeNode('rect', 84, 1068, 8, 120, solid(CAROUSEL.coral), { name: '引文竖线', cornerRadius: 4 }),
      textNode('“Good writing is clear thinking made visible.”', 114, 1076, 882, 106, { name: '引文', fontSize: 34, fontFamily: PLAYFAIR, textFill: solid(CAROUSEL.ink), italic: true, lineHeight: 1.4 }),
      ...carouselFoot(CAROUSEL.muted, CAROUSEL.rule, '02 / 03'),
    ], PORTRAIT_4X5),
    slide('Closing', stopsPaint([[0, '#1e3a8a'], [1, '#1d4ed8']], 150), [
      pathNode(circlePath(220, 220, 220), 740, -100, 440, 440, { name: '装饰圆', stroke: '#ffffff', strokeWidth: 2, opacity: 0.2 }),
      textNode('Save This For\nYour Next Sprint', 84, 160, 912, 260, { name: '主标题', fontSize: 92, fontFamily: PLAYFAIR, textFill: solid('#ffffff'), fontWeight: 'bold', lineHeight: 1.15 }),
      textNode('Share with a teammate who cares about craft and clarity.', 84, 446, 912, 120, { name: '收束句', fontSize: 34, fontFamily: SANS, textFill: solid('#ffffff'), lineHeight: 1.5 }),
      ...action(0, 'Bookmark this carousel for sprint retro'),
      ...action(1, 'Send one slide to your design partner'),
      ...action(2, 'Follow for weekly product playbooks'),
      ...carouselFoot('#ffffff', '#60a5fa', '03 / 03'),
    ], PORTRAIT_4X5),
  ])
}

export const LINKEDIN_CAROUSEL_LAYOUTS: Record<DeckLayoutId, () => FreeformSlide> = {
  statement: () => slide('Statement', stopsPaint([[0, '#1e3a8a'], [1, '#1d4ed8']], 140), [
    pathNode(circlePath(280, 280, 280), 640, 620, 560, 560, { name: '圆环', stroke: '#ffffff', strokeWidth: 2, opacity: 0.22 }),
    textNode('02', 84, 120, 260, 130, { name: '大页码', fontSize: 112, fontFamily: ARCHIVO, textFill: solid('#dbeafe'), letterSpacing: -3 }),
    textNode('Small teams win\nby removing friction,\nnot adding process.', 84, 320, 912, 480, { name: '主标题', fontSize: 80, fontFamily: PLAYFAIR, textFill: solid('#ffffff'), fontWeight: 'bold', lineHeight: 1.2 }),
    textNode('Protect deep work like your roadmap depends on it.', 84, 860, 912, 140, { name: '导语', fontSize: 38, fontFamily: SANS, textFill: solid('#ffffff'), lineHeight: 1.5 }),
    ...carouselFoot('#ffffff', '#60a5fa', '02 / 06'),
  ], PORTRAIT_4X5),
  list: () => {
    const row = (index: number, title: string, note: string): FreeformSceneNode[] => {
      const y = 412 + index * 156
      const n = NUMBERED[index]
      return [
        pathNode(circlePath(24, 24, 24), 84, y + 10, 48, 48, { name: `编号底${n}`, fill: solid(CAROUSEL.blue), strokeWidth: 0 }),
        textNode(String(index + 1), 84, y + 17, 48, 36, { name: `编号${n}`, fontSize: 24, fontFamily: ARCHIVO, textFill: solid('#ffffff'), align: 'center' }),
        textNode(title, 156, y + 4, 840, 48, { name: `要点${n}`, fontSize: 34, fontFamily: SANS, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', lineHeight: 1.25 }),
        textNode(note, 156, y + 54, 840, 70, { name: `说明${n}`, fontSize: 25, fontFamily: SANS, textFill: solid(CAROUSEL.muted), lineHeight: 1.4 }),
        lineNode(84, y + 134, 912, CAROUSEL.rule, 2, { name: `要点线${n}` }),
      ]
    }
    return slide('List', solid(CAROUSEL.paper), [
      shapeNode('rect', -BLEED, -BLEED, 1080 + BLEED * 2, 18 + BLEED, solid(CAROUSEL.blue), { name: '顶条' }),
      shapeNode('rect', 84, 74, 104, 62, solid(CAROUSEL.blue), { name: '页码底', cornerRadius: 14 }),
      textNode('02', 84, 82, 104, 48, { name: '大页码', fontSize: 36, fontFamily: ARCHIVO, textFill: solid('#ffffff'), align: 'center' }),
      textNode('5-Point Launch Checklist', 84, 168, 912, 104, { name: '标题', fontSize: 64, fontFamily: PLAYFAIR, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', lineHeight: 1.18 }),
      textNode('Run through these before posting your announcement.', 84, 286, 912, 86, { name: '导语', fontSize: 30, fontFamily: SANS, textFill: solid(CAROUSEL.muted), lineHeight: 1.45 }),
      ...row(0, 'Lead with the hook', 'One crisp takeaway on slide 1.'),
      ...row(1, 'Use generous margins', 'Leave room so mobile readers can scan.'),
      ...row(2, 'Show real numbers', 'One concrete chart beats three adjectives.'),
      ...row(3, 'Check contrast', 'Keep text crisp in bright sunlight.'),
      ...row(4, 'End with one ask', 'Invite a save, reply, or bookmark.'),
      ...carouselFoot(CAROUSEL.muted, CAROUSEL.rule, '02 / 06'),
    ], PORTRAIT_4X5)
  },
  data: () => slide('Data', solid(CAROUSEL.paper), [
    shapeNode('rect', -BLEED, -BLEED, 1080 + BLEED * 2, 18 + BLEED, solid(CAROUSEL.blue), { name: '顶条' }),
    shapeNode('rect', 84, 74, 104, 62, solid(CAROUSEL.blue), { name: '页码底', cornerRadius: 14 }),
    textNode('02', 84, 82, 104, 48, { name: '大页码', fontSize: 36, fontFamily: ARCHIVO, textFill: solid('#ffffff'), align: 'center' }),
    textNode('Saves Outperform Likes\nBy Nearly 4x', 84, 168, 912, 164, { name: '标题', fontSize: 62, fontFamily: PLAYFAIR, textFill: solid(CAROUSEL.ink), fontWeight: 'bold', lineHeight: 1.2 }),
    textNode('Carousels with structured takeaways drive higher bookmark rates.', 84, 344, 912, 92, { name: '导语', fontSize: 30, fontFamily: SANS, textFill: solid(CAROUSEL.muted), lineHeight: 1.45 }),
    chartNode('bar', ['Text', 'Photo', 'Link', 'Carousel'], [{ name: 'Save Rate %', values: [1.4, 2.1, 0.9, 5.6], color: CAROUSEL.blue }], 84, 470, 912, 700, { name: '示例图表', showValues: true }),
    ...carouselFoot(CAROUSEL.muted, CAROUSEL.rule, '02 / 06'),
  ], PORTRAIT_4X5),
  closing: () => slide('Closing', stopsPaint([[0, '#1e3a8a'], [1, '#1d4ed8']], 150), [
    pathNode(circlePath(260, 260, 260), 660, 640, 520, 520, { name: '装饰圆', stroke: '#ffffff', strokeWidth: 2, opacity: 0.2 }),
    textNode('Thanks For\nReading.', 84, 230, 912, 290, { name: '主标题', fontSize: 108, fontFamily: PLAYFAIR, textFill: solid('#ffffff'), fontWeight: 'bold', lineHeight: 1.15 }),
    textNode('Follow @dingcard_studio for weekly design systems & AI workflows.', 84, 570, 912, 150, { name: '收束句', fontSize: 38, fontFamily: SANS, textFill: solid('#ffffff'), lineHeight: 1.55 }),
    ...carouselFoot('#ffffff', '#60a5fa', '06 / 06'),
  ], PORTRAIT_4X5),
}

// ---------------------------------------------------------------------------
// 3. Open Graph Card (1200x630) — GitHub repo / blog / docs social preview
// ---------------------------------------------------------------------------

export function createOgCardDocument(): FreeformDocument {
  const accent = '#38bdf8'
  const indigo = '#6366f1'
  const ink = '#f8fafc'
  const muted = '#94a3b8'
  const border = '#24324d'
  return documentFromSlides([
    slide('OG Card', stopsPaint([[0, '#090e1a'], [0.6, '#0f172a'], [1, '#172554']], 130), [
      shapeNode('ellipse', 790, -110, 520, 520, solid(indigo), { name: '光斑', opacity: 0.28, filter: { blur: 70 } }),
      pathNode(circlePath(200, 200, 200), 820, 110, 400, 400, { name: '外环', stroke: accent, strokeWidth: 1.5, opacity: 0.35 }),
      pathNode(circlePath(130, 130, 130), 890, 180, 260, 260, { name: '内环', stroke: '#ffffff', strokeWidth: 1.5, opacity: 0.22 }),
      shapeNode('rect', 72, 62, 368, 46, solid('#16233d'), { name: '角标底', stroke: accent, strokeWidth: 1.5, cornerRadius: 23 }),
      textNode('OPEN SOURCE · MCP', 72, 69, 368, 34, { name: '角标', fontSize: 19, fontFamily: SANS, textFill: solid(accent), fontWeight: 'bold', align: 'center', letterSpacing: 2.5 }),
      textNode('DingCard:\nDesign Engine\nFor AI Agents', 72, 134, 860, 258, { name: '标题', fontSize: 70, fontFamily: ARCHIVO, textFill: solid(ink), lineHeight: 1.14, letterSpacing: -1 }),
      textNode('Generate cards, posters, and slide decks through MCP — then polish every layer in the browser.', 72, 408, 860, 96, { name: '副标题', fontSize: 28, fontFamily: SANS, textFill: solid(muted), lineHeight: 1.48 }),
      lineNode(72, 534, 1056, border, 2, { name: '底线' }),
      textNode('github.com/lottshin/DingCard', 72, 554, 450, 40, { name: '品牌', fontSize: 24, fontFamily: SANS, textFill: solid(ink), fontWeight: 'bold', letterSpacing: 1 }),
      textNode('MIT License', 540, 554, 248, 40, { name: '信息一', fontSize: 22, fontFamily: SANS, textFill: solid(muted), align: 'right' }),
      textNode('npx dingcard-mcp', 808, 554, 320, 40, { name: '信息二', fontSize: 22, fontFamily: SANS, textFill: solid(accent), fontWeight: 'bold', align: 'right' }),
    ], OG),
  ])
}

// ---------------------------------------------------------------------------
// 4. Product Launch Banner (1200x630) — Product Hunt / release notes card
// ---------------------------------------------------------------------------

export function createProductLaunchDocument(): FreeformDocument {
  const paper = '#faf6ef'
  const ink = '#18181b'
  const muted = '#57534e'
  const coral = '#c73e1d'
  const row = (index: number, text: string): FreeformSceneNode[] => {
    const y = 136 + index * 124
    const n = NUMBERED[index]
    return [
      pathNode(circlePath(14, 14, 14), 732, y + 12, 28, 28, { name: `圆点${n}`, fill: solid(coral), strokeWidth: 0 }),
      textNode(text, 778, y + 4, 326, 86, { name: `信息${n}`, fontSize: 25, fontFamily: SANS, textFill: solid(ink), fontWeight: 'bold', lineHeight: 1.38 }),
      ...(index < 2 ? [lineNode(732, y + 104, 372, '#e7e2d9', 1.5, { name: `隔线${n}` })] : []),
    ]
  }
  return documentFromSlides([
    slide('Launch Card', solid(paper), [
      shapeNode('rect', 760, -BLEED, 440 + BLEED, 630 + BLEED * 2, stopsPaint([[0, '#f3e5d0'], [1, '#e9d5bc']], 160), { name: '右色场' }),
      shapeNode('rect', 64, 56, 264, 46, solid(coral), { name: '角标底', cornerRadius: 23 }),
      textNode('RELEASE v1.0', 64, 64, 264, 32, { name: '角标', fontSize: 20, fontFamily: SANS, textFill: solid('#ffffff'), fontWeight: 'bold', align: 'center', letterSpacing: 3 }),
      textNode('Meet DingCard\nFor Global Teams', 64, 130, 590, 194, { name: '标题', fontSize: 66, fontFamily: PLAYFAIR, textFill: solid(ink), fontWeight: 'bold', lineHeight: 1.16 }),
      textNode('English MCP tools, CLI automation, and international card templates — open source under MIT.', 64, 336, 590, 114, { name: '副标题', fontSize: 26, fontFamily: SANS, textFill: solid(muted), lineHeight: 1.5 }),
      shapeNode('rect', 64, 480, 260, 66, solid(ink), { name: '按钮底板', cornerRadius: 33 }),
      textNode('Try Live Demo →', 64, 496, 260, 38, { name: '按钮文字', fontSize: 24, fontFamily: SANS, textFill: solid('#ffffff'), fontWeight: 'bold', align: 'center' }),
      textNode('DINGCARD.PAGES.DEV', 350, 498, 304, 34, { name: '品牌', fontSize: 20, fontFamily: SANS, textFill: solid(muted), fontWeight: 'bold', letterSpacing: 3 }),
      shapeNode('rect', 694, 64, 442, 502, solid('#ffffff'), { name: '亮点卡', stroke: '#e7e2d9', strokeWidth: 2, cornerRadius: 24, shadow: { color: '#785a3a', blur: 28, offsetX: 0, offsetY: 12 } }),
      textNode("WHAT'S NEW", 732, 90, 372, 32, { name: '卡标题', fontSize: 20, fontFamily: SANS, textFill: solid(coral), fontWeight: 'bold', letterSpacing: 4 }),
      ...row(0, 'Faster headless renders with warm browser reuse'),
      ...row(1, 'Built-in MCP prompts, CLI, and official SKILL.md'),
      ...row(2, 'OG, 4:5 carousel, and founder pitch templates'),
    ], OG),
  ])
}

// ---------------------------------------------------------------------------
// 5. X Thread Card (1080x1080) — crisp square editorial lead card for X/Twitter
// ---------------------------------------------------------------------------

export function createXThreadDocument(): FreeformDocument {
  const bg = '#f8fafc'
  const ink = '#0f172a'
  const muted = '#475569'
  const blue = '#2563eb'
  const row = (index: number, text: string): FreeformSceneNode[] => {
    const y = 594 + index * 100
    const n = NUMBERED[index]
    return [
      shapeNode('rect', 92, y + 6, 44, 44, solid(ink), { name: `序号底${n}`, cornerRadius: 10 }),
      textNode(String(index + 1), 92, y + 12, 44, 34, { name: `序号${n}`, fontSize: 22, fontFamily: ARCHIVO, textFill: solid('#ffffff'), align: 'center' }),
      textNode(text, 156, y + 6, 832, 76, { name: `信息${n}`, fontSize: 30, fontFamily: SANS, textFill: solid(ink), fontWeight: 'bold', lineHeight: 1.35 }),
    ]
  }
  return documentFromSlides([
    slide('X Thread', solid(bg), [
      shapeNode('rect', 44, 44, 992, 992, { type: 'transparent' }, { name: '外框', stroke: '#cbd5e1', strokeWidth: 2, cornerRadius: 24 }),
      shapeNode('rect', 92, 92, 272, 48, solid(ink), { name: '角标底', cornerRadius: 24 }),
      textNode('THREAD · 1/7', 92, 100, 272, 34, { name: '角标', fontSize: 22, fontFamily: SANS, textFill: solid('#ffffff'), fontWeight: 'bold', align: 'center', letterSpacing: 4 }),
      textNode('“', 860, 54, 128, 124, { name: '大引号', fontSize: 108, fontFamily: PLAYFAIR, textFill: solid(blue), opacity: 0.24, align: 'right', lineHeight: 1.1 }),
      textNode('Why AI Designs Need\nAn Editable Canvas', 92, 188, 896, 210, { name: '标题', fontSize: 74, fontFamily: ARCHIVO, textFill: solid(ink), lineHeight: 1.15, letterSpacing: -1 }),
      textNode('Static images look great until you need to fix one typo or shift a headline by 12 pixels.', 92, 420, 896, 110, { name: '副标题', fontSize: 32, fontFamily: SANS, textFill: solid(muted), lineHeight: 1.48 }),
      lineNode(92, 560, 896, '#94a3b8', 2, { name: '虚线', dash: 8 }),
      ...row(0, 'Generate structured layouts in seconds via MCP'),
      ...row(1, 'Catch clipped text and low contrast automatically'),
      ...row(2, 'Hand off to humans for the final 10% of craft'),
      lineNode(92, 916, 896, ink, 3, { name: '底线' }),
      textNode('@dingcard_dev · Bookmark for later', 92, 944, 896, 44, { name: '品牌', fontSize: 26, fontFamily: SANS, textFill: solid(ink), fontWeight: 'bold', letterSpacing: 1 }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 6. Creator Card (1080x1350, 4:5) — Instagram / LinkedIn single-page note
// ---------------------------------------------------------------------------

export function createCreatorCardDocument(): FreeformDocument {
  const forest = '#0f2a22'
  const paper = '#f7f3ea'
  const ink = '#14221d'
  const muted = '#4d5f57'
  const gold = '#f2ca68'
  const goldInk = '#8a6116'
  const row = (index: number, text: string): FreeformSceneNode[] => {
    const y = 788 + index * 114
    const n = NUMBERED[index]
    return [
      pathNode(circlePath(14, 14, 14), 124, y + 14, 28, 28, { name: `圆点${n}`, fill: solid(forest), strokeWidth: 0 }),
      textNode(text, 174, y + 4, 782, 84, { name: `信息${n}`, fontSize: 31, fontFamily: SANS, textFill: solid(ink), fontWeight: 'bold', lineHeight: 1.38 }),
      ...(index < 2 ? [lineNode(124, y + 98, 832, '#dcd5c6', 1.5, { name: `行线${n}` })] : []),
    ]
  }
  return documentFromSlides([
    slide('Creator Card', solid(forest), [
      shapeNode('rect', 56, 56, 968, 1238, solid(paper), { name: '纸卡', cornerRadius: 28, shadow: { color: '#06130f', blur: 36, offsetX: 0, offsetY: 16 } }),
      shapeNode('rect', 124, 118, 264, 44, solid(forest), { name: '角标底', cornerRadius: 22 }),
      textNode('CRAFT NOTES', 124, 125, 264, 32, { name: '角标', fontSize: 20, fontFamily: SANS, textFill: solid(gold), fontWeight: 'bold', align: 'center', letterSpacing: 4 }),
      textNode('The Quiet Craft\nOf Readable\nDesign', 124, 192, 832, 300, { name: '标题', fontSize: 84, fontFamily: PLAYFAIR, textFill: solid(ink), fontWeight: 'bold', lineHeight: 1.14 }),
      textNode('Three small typography checks before you hit publish.', 124, 506, 832, 104, { name: '副标题', fontSize: 32, fontFamily: SANS, textFill: solid(goldInk), fontWeight: 'bold', lineHeight: 1.42 }),
      textNode('Readers decide whether to stay in two seconds. Give your headline air, keep body copy steady, and let margins frame the message.', 124, 622, 832, 126, { name: '正文', fontSize: 27, fontFamily: SANS, textFill: solid(muted), lineHeight: 1.52 }),
      lineNode(124, 764, 832, goldInk, 2, { name: '中线' }),
      ...row(0, 'One clear focal point per frame'),
      ...row(1, 'Contrast ratio above 4.5:1 for all body copy'),
      ...row(2, 'Generous breathing room around every edge'),
      lineNode(124, 1148, 832, '#dcd5c6', 2, { name: '底线' }),
      textNode('CURATED BY DINGCARD', 124, 1180, 832, 42, { name: '品牌', fontSize: 24, fontFamily: SANS, textFill: solid(forest), fontWeight: 'bold', letterSpacing: 5 }),
    ], PORTRAIT_4X5),
  ])
}
