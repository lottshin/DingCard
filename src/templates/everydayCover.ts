// Everyday 3:4 single-page templates contributed via PR #3:
// - `poem-vertical`: classical vertical Song-serif verse on warm xuan paper with a crimson seal.
// - `mood-note`: pastel sticky note with washi tape, handwritten WenKai mood text, and three chips.

import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import { createDecorationNode, decorationById } from '../freeform/decorations'
import type {
  ColorPaint,
  FreeformDocument,
  FreeformSceneNode,
  FreeformShapeElement,
  FreeformSlide,
  FreeformTextElement,
  SceneFilter,
  ShadowPaint,
  ShapeFill,
  SlideBackground,
} from '../freeform/types'
import { randomId } from '../uid'

const SANS = "'Noto Sans SC', sans-serif"
const SERIF = "'Noto Serif SC', serif"
const KAI = "'LXGW WenKai TC', cursive"

const XHS = { width: 1080, height: 1440 }

const solid = (color: string): ColorPaint => ({ type: 'solid', color })
const uuid = (): string => randomId()

function textNode(
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: Partial<Pick<FreeformTextElement,
    'fontSize' | 'fontFamily' | 'textFill' | 'align' | 'fontWeight' | 'rotation' | 'name'
    | 'lineHeight' | 'letterSpacing' | 'italic' | 'vertical' | 'opacity' | 'shadow' | 'filter'
    | 'blendMode' | 'stroke' | 'strokeWidth' | 'effect' | 'verticalAlign'
  >> = {},
): FreeformTextElement {
  return {
    id: uuid(),
    name: options.name ?? '文字',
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
    fontSize: options.fontSize ?? 42,
    fontFamily: options.fontFamily ?? SANS,
    textFill: options.textFill ?? solid('#18181b'),
    align: options.align ?? 'left',
    fontWeight: options.fontWeight ?? 'normal',
    ...(options.lineHeight !== undefined ? { lineHeight: options.lineHeight } : {}),
    ...(options.letterSpacing !== undefined ? { letterSpacing: options.letterSpacing } : {}),
    ...(options.italic ? { italic: true } : {}),
    ...(options.vertical ? { vertical: true } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.filter ? { filter: { ...options.filter } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
    ...(options.stroke !== undefined ? { stroke: options.stroke } : {}),
    ...(options.strokeWidth !== undefined ? { strokeWidth: options.strokeWidth } : {}),
    ...(options.effect ? { effect: { ...options.effect } } : {}),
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
    id: uuid(),
    name: options.name ?? '色块',
    locked: false,
    hidden: false,
    type: 'shape',
    x,
    y,
    width,
    height,
    rotation: options.rotation ?? 0,
    scale: 1,
    shape,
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
  color: string,
  strokeWidth = 4,
  options: { name?: string; rotation?: number; opacity?: number; dash?: number; cap?: 'round' | 'butt' | 'square' } = {},
): FreeformSceneNode {
  return {
    id: uuid(),
    name: options.name ?? '分隔线',
    locked: false,
    hidden: false,
    type: 'line',
    lineKind: 'line',
    x,
    y,
    width,
    height: 12,
    rotation: options.rotation ?? 0,
    scale: 1,
    stroke: color,
    strokeWidth,
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.dash !== undefined ? { dash: options.dash } : {}),
    ...(options.cap ? { cap: options.cap } : {}),
  }
}

/** A line standing upright from `top` to `bottom` at `x` (a horizontal line turned 90°). */
function verticalLineNode(
  x: number,
  top: number,
  bottom: number,
  color: string,
  strokeWidth: number,
  options: Parameters<typeof lineNode>[5] = {},
): FreeformSceneNode {
  const length = bottom - top
  return lineNode(x - length / 2, (top + bottom) / 2 - 6, length, color, strokeWidth, { ...options, rotation: 90 })
}

/** A piece of the decoration library (decorations.ts) at `x, y`, `width` across. */
function decorationNode(
  id: string,
  x: number,
  y: number,
  width: number,
  options: { name?: string; color?: string; rotation?: number } = {},
): FreeformSceneNode {
  const definition = decorationById(id)
  if (!definition) throw new Error(`no decoration ${id}`)
  const node = createDecorationNode(definition, { x, y, width, color: options.color }, uuid)
  return {
    ...node,
    ...(options.name ? { name: options.name } : {}),
    ...(options.rotation !== undefined ? { rotation: options.rotation } : {}),
  }
}

function slide(name: string, background: SlideBackground, nodes: FreeformSceneNode[]): FreeformSlide {
  return { id: uuid(), name, width: XHS.width, height: XHS.height, background, nodes }
}

function documentFromSlides(slides: FreeformSlide[]): FreeformDocument {
  const document: FreeformDocument = {
    documentVersion: 44,
    activeSlideId: slides[0].id,
    slides,
  }
  const normalized = normalizeFreeformDocumentV44(document)
  if (!normalized) throw new Error('内置模板生成了无效的自由画布文档')
  return normalized
}

/** 竖排诗句 — two columns of classical verse inside a hairline frame. */
export function createPoemVerticalDocument(): FreeformDocument {
  const paper = '#f4ede0'
  const ink = '#26221c'
  const red = '#b23a2b'
  const muted = '#6d6557'
  return documentFromSlides([
    slide('海报', solid(paper), [
      shapeNode('rect', 72, 72, 936, 1296, { type: 'transparent' }, {
        name: '外框', stroke: ink, strokeWidth: 2, opacity: 0.3,
      }),
      verticalLineNode(492, 176, 1180, '#c9bda6', 2, { name: '栏线' }),
      textNode('山有木兮木有枝', 700, 176, 148, 790, {
        name: '标题', fontSize: 96, fontFamily: SERIF, textFill: solid(ink),
        vertical: true, lineHeight: 1.06, letterSpacing: 6,
      }),
      textNode('心悦君兮君不知', 544, 236, 124, 730, {
        name: '正文', fontSize: 72, fontFamily: SERIF, textFill: solid(muted),
        vertical: true, lineHeight: 1.06, letterSpacing: 4,
      }),
      shapeNode('ellipse', 96, 600, 420, 420, solid(ink), {
        name: '淡墨', opacity: 0.06, filter: { blur: 36 },
      }),
      textNode('古 诗 一 首', 120, 148, 420, 44, {
        name: '角标', fontSize: 26, letterSpacing: 10, textFill: solid(muted),
      }),
      textNode('《越人歌》· 先秦', 120, 1148, 460, 60, {
        name: '副标题', fontSize: 40, fontWeight: 'bold', fontFamily: SERIF, letterSpacing: 2, textFill: solid(ink),
      }),
      shapeNode('rect', 700, 1148, 140, 140, { type: 'transparent' }, {
        name: '印章底', stroke: red, strokeWidth: 6, cornerRadius: 6,
      }),
      textNode('叮卡', 700, 1148, 140, 140, {
        name: '品牌', fontSize: 44, fontFamily: SERIF, textFill: solid(red),
        align: 'center', verticalAlign: 'middle', lineHeight: 1.4, letterSpacing: 4,
      }),
    ]),
  ])
}

/** 心情便签 — a sticky note taped to pastel pink, handwritten mood and three chips. */
export function createMoodNoteDocument(): FreeformDocument {
  const pink = '#fde8ec'
  const note = '#fff9c9'
  const ink = '#3a2a2e'
  const plum = '#7d5f66'
  const chips: Array<[number, string, string]> = [
    [88, '晴 12°C', '信息一'],
    [344, '松 一天', '信息二'],
    [600, '甜 面包', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', solid(pink), [
      textNode('MOOD NOTE', 88, 116, 600, 44, {
        name: '角标', fontSize: 24, letterSpacing: 8, textFill: solid(plum),
      }),
      shapeNode('rect', 120, 232, 840, 900, solid(note), {
        name: '便签', rotation: -2, cornerRadius: 8,
        shadow: { color: '#d9b7be', blur: 44, offsetX: 0, offsetY: 18 },
      }),
      decorationNode('tape', 420, 188, 240, { name: '胶带', color: '#f0a8bb', rotation: -6 }),
      textNode('今天\n心情很好', 200, 372, 680, 420, {
        name: '标题', fontSize: 140, fontFamily: KAI, textFill: solid(ink), lineHeight: 1.24, letterSpacing: 2,
      }),
      textNode('雨后放晴，买到了喜欢的面包。', 200, 852, 680, 120, {
        name: '正文', fontSize: 40, lineHeight: 1.5, textFill: solid(ink),
      }),
      textNode('08 / 12 · 周五', 200, 1000, 400, 48, {
        name: '副标题', fontSize: 28, letterSpacing: 4, textFill: solid(plum), lineHeight: 1.4,
      }),
      lineNode(200, 1078, 680, '#d9c98f', 2, { name: '分隔线', dash: 6 }),
      ...chips.flatMap(([x, text, slot], index) => [
        shapeNode('rect', x, 1224, 236, 72, solid('#ffffff'), { name: `标签底${['一', '二', '三'][index]}`, cornerRadius: 36 }),
        textNode(text, x, 1224, 236, 72, {
          name: slot, fontSize: 28, letterSpacing: 2, textFill: solid(ink),
          align: 'center', verticalAlign: 'middle', lineHeight: 1.2,
        }),
      ]),
      textNode('DINGCARD · 心情记录', 88, 1352, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 4, textFill: solid(plum),
      }),
    ]),
  ])
}
