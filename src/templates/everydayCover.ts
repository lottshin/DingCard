// Everyday single-page templates, drawn for the scenes a beginner meets first:
// a note cover, a three-point tip list, a question card, a step guide, a
// packing list, a poem, an outfit log, a mood note, a pour-over recipe and a
// class note. Everything is type, rules and shapes — no photograph is
// required, so the template looks finished the moment it is opened.
//
// Same conventions as the rest of the registry: v44 scene primitives, one or
// two built-in families a page, a 88px margin on the 3:4 pages, and sample
// copy that reads like a real piece of work.

import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import { createDecorationNode, decorationById } from '../freeform/decorations'
import { createDefaultImageFraming } from '../freeform/imageFraming'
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
const MA = "'Ma Shan Zheng', cursive"
const ARCHIVO = "'Archivo Black', sans-serif"

const XHS = { width: 1080, height: 1440 }

const solid = (color: string): ColorPaint => ({ type: 'solid', color })
const stopsPaint = (stops: Array<[number, string]>, angle: number): ColorPaint => ({
  type: 'linear-gradient',
  stops: stops.map(([offset, color]) => ({ offset, color })),
  angle,
})

const uuid = (): string => randomId()

function textNode(
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: Partial<Pick<FreeformTextElement,
    'fontSize' | 'fontFamily' | 'textFill' | 'align' | 'fontWeight' | 'rotation' | 'name'
    | 'lineHeight' | 'letterSpacing' | 'italic' | 'vertical' | 'opacity' | 'shadow' | 'filter' | 'blendMode'
    | 'stroke' | 'strokeWidth' | 'effect' | 'verticalAlign'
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
    opacityBlend?: never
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
    stroke: options.stroke ?? 'transparent',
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

/** An SVG path drawn 1:1 in its box (the viewBox is the box). */
function pathNode(
  d: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: { name?: string; stroke?: string; strokeWidth?: number; dash?: number; cap?: 'round' | 'butt' | 'square'; opacity?: number } = {},
): FreeformSceneNode {
  return {
    id: uuid(),
    name: options.name ?? '路径',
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
    fill: { type: 'transparent' },
    stroke: options.stroke ?? '#000000',
    strokeWidth: options.strokeWidth ?? 3,
    ...(options.dash !== undefined ? { dash: options.dash } : {}),
    ...(options.cap ? { cap: options.cap } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
  }
}

/** A shape filled with a picture (a slot the poster's own picture replaces). */
function pictureShape(
  name: string,
  src: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: { cornerRadius?: number; rotation?: number } = {},
): FreeformSceneNode {
  return shapeNode('rect', x, y, width, height, {
    type: 'image', src, fit: 'cover', framing: createDefaultImageFraming(),
  }, { name, cornerRadius: options.cornerRadius ?? 0, rotation: options.rotation })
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

function slide(
  name: string,
  background: SlideBackground,
  nodes: FreeformSceneNode[],
  size: { width: number; height: number } = XHS,
): FreeformSlide {
  return { id: uuid(), name, width: size.width, height: size.height, background, nodes }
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

// ---------------------------------------------------------------------------
// 1. 早安心语 — a date and one line, framed like a card that sits on a desk.
// ---------------------------------------------------------------------------

export function createMorningNoteDocument(): FreeformDocument {
  const ink = '#1f1b16'
  const muted = '#6b6152'
  const rust = '#8c5a2b'
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fdf8ef'], [1, '#efe3cd']], 120), [
      shapeNode('rect', 72, 72, 936, 1296, { type: 'transparent' }, {
        name: '外框', stroke: '#1f1b16', strokeWidth: 2, opacity: 0.32,
      }),
      lineNode(88, 208, 904, '#1f1b16', 2, { name: '顶线', opacity: 0.28 }),
      textNode('早安日签', 88, 132, 400, 44, {
        name: '角标', fontSize: 26, letterSpacing: 8, textFill: solid(muted),
      }),
      textNode('DINGCARD DAILY', 560, 132, 432, 44, {
        name: '品牌', fontSize: 22, letterSpacing: 6, textFill: solid(muted), align: 'right',
      }),
      textNode('08', 88, 300, 600, 380, {
        name: '日期数字', fontSize: 300, fontWeight: 'bold', fontFamily: ARCHIVO, textFill: solid(ink),
        letterSpacing: -6, lineHeight: 1, verticalAlign: 'middle',
      }),
      textNode('DECEMBER · 十二月', 88, 744, 700, 60, {
        name: '副标题', fontSize: 40, fontWeight: 'bold', fontFamily: SERIF,
        letterSpacing: 6, textFill: solid(rust), lineHeight: 1.3,
      }),
      textNode('把今天\n过成喜欢的样子', 88, 848, 904, 380, {
        name: '标题', fontSize: 128, fontWeight: 'bold', textFill: solid(ink),
        lineHeight: 1.26, letterSpacing: -2,
        effect: { type: 'marker', color: '#f0d6a4', amount: 55 },
      }),
      textNode('清晨六点半，窗外的光刚好落在桌面上。', 88, 1290, 904, 60, {
        name: '正文', fontSize: 36, lineHeight: 1.6, textFill: solid(muted),
      }),
      textNode('晴 12°C　·　宜 慢一点', 88, 1374, 700, 44, {
        name: '信息一', fontSize: 26, letterSpacing: 2, textFill: solid(muted),
      }),
      decorationNode('sparkles', 876, 1128, 104, { name: '闪光', color: rust }),
    ]),
  ])
}

// ---------------------------------------------------------------------------
// 2. 三条干货 — a numbered list under a two-line headline.
// ---------------------------------------------------------------------------

export function createTipListDocument(): FreeformDocument {
  const ink = '#101828'
  const gray = '#475467'
  const blue = '#1f4fd8'
  const tint = '#eef2ff'
  const rule = '#e4e7ec'
  // number, the line under the point, the point itself
  const points: Array<[string, string, string]> = [
    ['01', '四边留够 88px，画面立刻就松快', '留白比你想的更重要'],
    ['02', '标题只留一个主角，其余都往后退', '一页只说一件事'],
    ['03', '标题 120，正文 36，别都挤在中间', '字号至少拉开两档'],
  ]
  return documentFromSlides([
    slide('海报', solid('#ffffff'), [
      shapeNode('rect', -16, 296, 32, 848, solid(blue), { name: '侧边色条' }),
      shapeNode('rect', 88, 120, 268, 68, solid(tint), { name: '角标底', cornerRadius: 34 }),
      textNode('干货 · TIPS', 88, 120, 268, 68, {
        name: '角标', fontSize: 26, letterSpacing: 4, textFill: solid(blue),
        align: 'center', verticalAlign: 'middle',
      }),
      textNode('DINGCARD', 640, 132, 352, 44, {
        name: '品牌', fontSize: 22, letterSpacing: 6, textFill: solid(gray), align: 'right',
      }),
      textNode('三条排版\n口诀，记住就够', 88, 248, 904, 320, {
        name: '标题', fontSize: 120, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('新手做图最容易忽略的，就这三件事。', 88, 596, 904, 60, {
        name: '副标题', fontSize: 36, lineHeight: 1.6, textFill: solid(gray),
      }),
      ...points.flatMap(([number, label, value], index) => {
        const y = 736 + index * 220
        const n = ['一', '二', '三'][index]
        return [
          lineNode(88, y + 178, 904, rule, 2, {
            name: `要点线${n}`, ...(index === 2 ? { dash: 6 } : {}),
          }),
          textNode(number, 88, y, 120, 84, {
            name: `编号${n}`, fontSize: 64, fontWeight: 'bold', fontFamily: ARCHIVO,
            textFill: solid(blue), lineHeight: 1.1,
          }),
          textNode(value, 240, y - 4, 752, 80, {
            name: `信息${n}`, fontSize: 52, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.2,
          }),
          textNode(label, 240, y + 84, 752, 54, {
            name: `标签${n}`, fontSize: 32, lineHeight: 1.5, textFill: solid(gray),
          }),
        ]
      }),
      textNode('收藏起来，做图前对照一遍', 88, 1374, 704, 44, {
        name: '正文', fontSize: 26, letterSpacing: 2, textFill: solid(gray),
      }),
    ]),
  ])
}

// ---------------------------------------------------------------------------
// 3. 问答封面 — a black page with one big yellow 问 and the question it asks.
// ---------------------------------------------------------------------------

export function createQaCardDocument(): FreeformDocument {
  const night = '#141414'
  const yellow = '#ffe14d'
  const paper = '#fffdf5'
  const soft = '#bdbdbd'
  const dim = '#8a8a8a'
  return documentFromSlides([
    slide('海报', solid(night), [
      textNode('问', 88, 104, 420, 420, {
        name: '问题的问', fontSize: 360, fontFamily: MA, textFill: solid(yellow),
        lineHeight: 1, verticalAlign: 'middle',
      }),
      textNode('每周一问 · 09', 560, 148, 432, 44, {
        name: '角标', fontSize: 26, letterSpacing: 4, textFill: solid(dim), align: 'right',
      }),
      lineNode(88, 592, 904, '#3a3a3a', 2, { name: '分隔线' }),
      textNode('为什么你的封面\n总是没人点？', 88, 648, 904, 320, {
        name: '标题', fontSize: 120, fontWeight: 'bold', textFill: solid(paper), lineHeight: 1.26, letterSpacing: -2,
      }),
      textNode('点进来的人，其实只想知道一件事：值不值得。', 88, 1006, 904, 60, {
        name: '副标题', fontSize: 36, lineHeight: 1.6, textFill: solid(soft),
      }),
      shapeNode('rect', 88, 1120, 904, 180, solid(yellow), {
        name: '回答底板', cornerRadius: 28,
        shadow: { color: '#000000', blur: 28, offsetX: 0, offsetY: 12 },
      }),
      textNode('答：先让人一眼看见你的结论。', 124, 1120, 832, 180, {
        name: '正文', fontSize: 44, fontWeight: 'bold', textFill: solid(night),
        lineHeight: 1.4, verticalAlign: 'middle',
      }),
      textNode('DINGCARD · 设计问答', 88, 1336, 704, 44, {
        name: '品牌', fontSize: 26, letterSpacing: 2, textFill: solid(dim),
      }),
    ]),
  ])
}

// ---------------------------------------------------------------------------
// 4. 三步教程 — three tinted cards, each with its number in a disc.
// ---------------------------------------------------------------------------

export function createStepGuideDocument(): FreeformDocument {
  const ink = '#10221b'
  const green = '#1f7a4d'
  const tint = '#e8f5ee'
  const muted = '#5b6b63'
  const steps: Array<[string, string]> = [
    ['先定一页只说一件事', '把要讲的话写成一句，剩下的都当证据'],
    ['再拉开字号的层次', '标题、要点、注释各一档，中间不要有第四档'],
    ['最后对齐左右边距', '所有文字左对齐到同一条线，画面就稳了'],
  ]
  return documentFromSlides([
    slide('海报', solid('#ffffff'), [
      textNode('HOW TO · 三步', 88, 110, 500, 44, {
        name: '角标', fontSize: 28, letterSpacing: 6, textFill: solid(green),
      }),
      textNode('DINGCARD', 640, 112, 352, 44, {
        name: '品牌', fontSize: 22, letterSpacing: 6, textFill: solid(muted), align: 'right',
      }),
      textNode('第一次做封面\n照着这三步走', 88, 186, 904, 300, {
        name: '标题', fontSize: 116, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('不用设计基础，手机上就能做完。', 88, 516, 904, 56, {
        name: '副标题', fontSize: 36, lineHeight: 1.5, textFill: solid(muted),
      }),
      lineNode(88, 580, 904, '#cfe4d8', 2, { name: '分隔线' }),
      ...steps.flatMap(([title, note], index) => {
        const y = 612 + index * 268
        const n = ['一', '二', '三'][index]
        return [
          shapeNode('rect', 88, y, 904, 236, solid(tint), { name: `步骤卡${n}`, cornerRadius: 28 }),
          shapeNode('ellipse', 128, y + 58, 120, 120, solid(green), { name: `步骤圆${n}` }),
          textNode(String(index + 1), 128, y + 58, 120, 120, {
            name: `编号${n}`, fontSize: 60, fontWeight: 'bold', fontFamily: ARCHIVO,
            textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', lineHeight: 1,
          }),
          textNode(title, 296, y + 48, 656, 78, {
            name: `信息${n}`, fontSize: 56, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.2,
          }),
          textNode(note, 296, y + 136, 656, 60, {
            name: `标签${n}`, fontSize: 32, lineHeight: 1.6, textFill: solid(muted),
          }),
        ]
      }),
    ]),
  ])
}

// ---------------------------------------------------------------------------
// 5. 打勾清单 — five ticked-off lines on paper, with a red edge down the page.
// ---------------------------------------------------------------------------

export function createChecklistSheetDocument(): FreeformDocument {
  const paper = '#fbf7ef'
  const ink = '#1d1b16'
  const red = '#b23a2b'
  const muted = '#6b645a'
  const rule = '#e4dbcb'
  const rows: Array<[string, string]> = [
    ['身份证与车票', '放在随身的小包里'],
    ['充电宝和线', '出门前先充过半'],
    ['一把折叠伞', '山里说下雨就下雨'],
    ['一点现金零钱', '有的小店只收现金'],
    ['不赶时间的心', '把行程留出三分之一空档'],
  ]
  return documentFromSlides([
    slide('海报', solid(paper), [
      shapeNode('rect', 1064, 240, 32, 968, solid(red), { name: '右侧色条' }),
      textNode('出门清单', 88, 120, 400, 44, {
        name: '角标', fontSize: 26, letterSpacing: 8, textFill: solid(muted),
      }),
      textNode('DINGCARD · CHECKLIST', 520, 122, 472, 44, {
        name: '品牌', fontSize: 20, letterSpacing: 4, textFill: solid(muted), align: 'right',
      }),
      lineNode(88, 188, 904, ink, 2, { name: '顶线', opacity: 0.3 }),
      textNode('出发前\n别忘这五样', 88, 236, 904, 344, {
        name: '标题', fontSize: 132, fontFamily: KAI, textFill: solid(ink), lineHeight: 1.24, letterSpacing: 2,
      }),
      textNode('扫一眼清单，回来不后悔。', 88, 604, 904, 56, {
        name: '副标题', fontSize: 36, lineHeight: 1.5, textFill: solid(muted),
      }),
      ...rows.flatMap(([label, value], index) => {
        const y = 700 + index * 130
        const n = ['一', '二', '三', '四', '五'][index]
        return [
          shapeNode('rect', 88, y, 56, 56, { type: 'transparent' }, {
            name: `框${n}`, stroke: ink, strokeWidth: 4, cornerRadius: 10,
          }),
          textNode(label, 184, y - 6, 700, 64, {
            name: `信息${n}`, fontSize: 46, textFill: solid(ink), lineHeight: 1.4,
          }),
          textNode(value, 184, y + 56, 700, 44, {
            name: `标签${n}`, fontSize: 26, lineHeight: 1.4, textFill: solid(muted),
          }),
          lineNode(88, y + 108, 904, rule, 2, { name: `线${n}`, ...(index === 4 ? { dash: 5 } : {}) }),
        ]
      }),
      textNode('五样都带上，路上就安心。', 88, 1352, 704, 44, {
        name: '正文', fontSize: 26, letterSpacing: 2, textFill: solid(muted),
      }),
    ]),
  ])
}

// ---------------------------------------------------------------------------
// 6. 竖排诗句 — two columns of classical verse inside a hairline frame.
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// 7. 穿搭记录 — one look, four pieces, each with its colour chip and price.
// ---------------------------------------------------------------------------

export function createOutfitLogDocument(): FreeformDocument {
  const paper = '#faf6f0'
  const ink = '#1c1a17'
  const muted = '#6f675c'
  const pieces: Array<[string, string, string, string]> = [
    ['#e8dccb', '¥ 899', '米色风衣', '通勤与周末都能穿'],
    ['#b4885a', '¥ 329', '棕色乐福鞋', '走一天脚也不累'],
    ['#1c1a17', '¥ 259', '黑色小挎包', '装得下相机和伞'],
    ['#7a6a4f', '¥ 169', '卡其围巾', '风大的时候刚好'],
  ]
  return documentFromSlides([
    slide('海报', solid(paper), [
      textNode('OOTD', 88, 104, 380, 84, {
        name: '角标', fontSize: 56, fontFamily: ARCHIVO, letterSpacing: 6, textFill: solid(ink), lineHeight: 1.2,
      }),
      textNode('LOOK 012', 600, 122, 392, 44, {
        name: '品牌', fontSize: 22, letterSpacing: 6, textFill: solid(muted), align: 'right',
      }),
      lineNode(88, 212, 904, ink, 2, { name: '顶线', opacity: 0.25 }),
      textNode('今天穿\n米色与棕', 88, 256, 904, 300, {
        name: '标题', fontSize: 120, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
      }),
      ...pieces.flatMap(([chip, price, name, note], index) => {
        const y = 640 + index * 176
        const n = ['一', '二', '三', '四'][index]
        return [
          shapeNode('rect', 88, y, 120, 120, solid(chip), {
            name: `色块${n}`, cornerRadius: 12,
            ...(index === 0 ? { stroke: '#d8cbb6', strokeWidth: 2 } : {}),
          }),
          textNode(name, 240, y + 4, 500, 68, {
            name: `信息${n}`, fontSize: 48, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.3,
          }),
          textNode(note, 240, y + 74, 500, 40, {
            name: `标签${n}`, fontSize: 26, lineHeight: 1.4, textFill: solid(muted),
          }),
          textNode(price, 792, y + 20, 200, 60, {
            name: `价格${n}`, fontSize: 40, fontWeight: 'bold', textFill: solid(ink), align: 'right',
          }),
        ]
      }),
      lineNode(88, 1344, 904, ink, 2, { name: '底线', opacity: 0.25 }),
      textNode('四件单品，一个色系。', 88, 1370, 704, 48, {
        name: '正文', fontSize: 30, letterSpacing: 2, textFill: solid(muted),
      }),
    ]),
  ])
}

// ---------------------------------------------------------------------------
// 8. 心情记录 — a sticky note on a pink page, with three small chips under it.
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// 9. 手冲咖啡 — one picture, the ratio, and three steps that fit on a phone.
// ---------------------------------------------------------------------------

const POUR_OVER = {
  ink: '#1f1a14',
  green: '#2f7d52',
  muted: '#6b6455',
  accent: '#c0522c',
}

function pourOverSteps(base: number, pitch: number) {
  const steps: Array<[string, string]> = [
    ['① 闷蒸 30 秒，让咖啡粉先排气', '注水到 30ml，等粉层鼓起'],
    ['② 分两段注水，每段 100ml', '从中心画圈，别高过粉层'],
    ['③ 总时长控制在 2 分 10 秒', '滴完就离杯，别让苦味下来'],
  ]
  return steps.flatMap(([value, label], index) => {
    const y = base + index * pitch
    const n = ['一', '二', '三'][index]
    return [
      textNode(value, 88, y, 560, 56, {
        name: `信息${n}`, fontSize: 32, fontWeight: 'bold', textFill: solid(POUR_OVER.ink), lineHeight: 1.5,
      }),
      textNode(label, 672, y, 320, 56, {
        name: `标签${n}`, fontSize: 24, textFill: solid(POUR_OVER.muted), lineHeight: 1.5, align: 'right',
      }),
    ]
  })
}

export function createRecipeStepsDocument(): FreeformDocument {
  return documentFromSlides([
    slide('海报', solid('#ffffff'), [
      shapeNode('rect', 88, 120, 904, 470, solid('#f4f1ea'), { name: '主图底', cornerRadius: 24 }),
      pictureShape('主图', '/templates/poster-coffee.svg', 88, 120, 904, 470, { cornerRadius: 24 }),
      textNode('手冲教程', 88, 622, 400, 44, {
        name: '角标', fontSize: 26, letterSpacing: 6, textFill: solid(POUR_OVER.green),
      }),
      textNode('@叮卡厨房', 640, 624, 352, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(POUR_OVER.muted), align: 'right',
      }),
      textNode('一杯\n手冲咖啡', 88, 690, 620, 300, {
        name: '标题', fontSize: 112, fontWeight: 'bold', textFill: solid(POUR_OVER.ink), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('水温 92℃，粉水比 1:15，两个人刚好一人一杯。', 88, 1010, 904, 56, {
        name: '副标题', fontSize: 32, lineHeight: 1.5, textFill: solid(POUR_OVER.muted),
      }),
      textNode('材料：咖啡豆 15g　·　热水 225ml', 88, 1088, 904, 48, {
        name: '正文', fontSize: 28, letterSpacing: 2, textFill: solid(POUR_OVER.accent), lineHeight: 1.4,
      }),
      lineNode(88, 1160, 904, '#e6e0d4', 2, { name: '分隔线' }),
      ...pourOverSteps(1188, 72),
    ]),
  ])
}

/** The recipe without its picture: the title takes the top, the steps spread down the page. */
export function recipeStepsTextOnly(): FreeformSlide {
  return slide('海报', solid('#ffffff'), [
    textNode('手冲教程', 88, 120, 400, 44, {
      name: '角标', fontSize: 26, letterSpacing: 6, textFill: solid(POUR_OVER.green),
    }),
    textNode('一杯\n手冲咖啡', 88, 196, 904, 420, {
      name: '标题', fontSize: 150, fontWeight: 'bold', textFill: solid(POUR_OVER.ink), lineHeight: 1.24, letterSpacing: -2,
    }),
    textNode('水温 92℃，粉水比 1:15，两个人刚好一人一杯。', 88, 656, 904, 56, {
      name: '副标题', fontSize: 34, lineHeight: 1.5, textFill: solid(POUR_OVER.muted),
    }),
    textNode('材料：咖啡豆 15g　·　热水 225ml', 88, 742, 904, 48, {
      name: '正文', fontSize: 30, letterSpacing: 2, textFill: solid(POUR_OVER.accent), lineHeight: 1.4,
    }),
    lineNode(88, 826, 904, '#e6e0d4', 2, { name: '分隔线' }),
    ...pourOverSteps(896, 112),
    textNode('@叮卡厨房 · 手冲入门', 88, 1352, 704, 44, {
      name: '品牌', fontSize: 24, letterSpacing: 4, textFill: solid(POUR_OVER.muted),
    }),
  ])
}

// ---------------------------------------------------------------------------
// 10. 课堂笔记 — ruled paper, a subject tag and three highlighted lines.
// ---------------------------------------------------------------------------

export function createStudyNotesDocument(): FreeformDocument {
  const paper = '#fffdf6'
  const ink = '#23201a'
  const dark = '#141414'
  const highlight = '#ffe9a8'
  const muted = '#6f6a5f'
  const rules = Array.from({ length: 13 }, (_, index) => `M0 ${index * 80}H904`).join(' ')
  const points: Array<[string, string]> = [
    ['先找这一页的主角', '读者第一眼落在哪儿，设计就成了一半'],
    ['数一数用了几档字号', '超过三档就没有层次，只有热闹'],
    ['看边距是不是一样宽', '左右差 8px，眼睛就能感觉到不稳'],
  ]
  return documentFromSlides([
    slide('海报', solid(paper), [
      pathNode(rules, 88, 300, 904, 1040, { name: '横格线', stroke: '#ece0c4', strokeWidth: 2, cap: 'butt' }),
      verticalLineNode(150, 300, 1340, '#e0a6a0', 3, { name: '页边线' }),
      shapeNode('rect', 88, 110, 340, 76, solid(dark), { name: '角标底', cornerRadius: 4 }),
      textNode('第三课 · 版式', 88, 110, 340, 76, {
        name: '角标', fontSize: 28, letterSpacing: 2, textFill: solid('#ffffff'),
        align: 'center', verticalAlign: 'middle',
      }),
      textNode('笔记：\n怎么读一页版式', 88, 226, 904, 280, {
        name: '标题', fontSize: 108, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
      }),
      ...points.flatMap(([value, label], index) => {
        const y = 552 + index * 148
        const n = ['一', '二', '三'][index]
        return [
          shapeNode('rect', 196, y + 2, 796, 84, solid(highlight), { name: `荧光${n}`, opacity: 0.8, cornerRadius: 4 }),
          textNode(value, 216, y - 2, 760, 68, {
            name: `信息${n}`, fontSize: 46, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.4,
          }),
          textNode(label, 216, y + 66, 760, 48, {
            name: `标签${n}`, fontSize: 28, lineHeight: 1.5, textFill: solid(muted),
          }),
        ]
      }),
      textNode('重点先看结论，再找支撑的证据。', 216, 1052, 760, 60, {
        name: '正文', fontSize: 34, lineHeight: 1.6, textFill: solid(muted),
      }),
      textNode('PAGE 03 · DINGCARD NOTES', 216, 1188, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 6, textFill: solid(muted),
      }),
    ]),
  ])
}
