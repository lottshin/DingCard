// Modern single-page templates, in the language a product page speaks: rounded
// cards, soft gradients, a line icon in a disc and one big number. Ten scenes
// that come up every week — a WeChat topic image, a blog share card, a podcast
// episode, a newsletter masthead, a shop hero, a review verdict, a lesson
// cover, an event recap, an X post card and a webinar invite.
//
// Same conventions as the rest of the registry: v44 scene primitives, at most
// two families a page, sample copy that reads like a real piece of work, and
// every word inside its page.

import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import { ICONS } from '../freeform/iconLibrary'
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
const ARCHIVO = "'Archivo Black', sans-serif"

const XHS = { width: 1080, height: 1440 }
const SQUARE = { width: 1080, height: 1080 }
const STORY = { width: 1080, height: 1920 }
const LANDSCAPE = { width: 1920, height: 1080 }
const WECHAT = { width: 1800, height: 766 }
const OG = { width: 1200, height: 630 }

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
  strokeWidth = 2,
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

/** A line icon (iconLibrary.ts) drawn in a square box, outlined at the library's weight. */
function iconNode(
  id: string,
  x: number,
  y: number,
  size: number,
  color: string,
  options: { name?: string; opacity?: number; strokeWidth?: number } = {},
): FreeformSceneNode {
  const icon = ICONS.find((entry) => entry.id === id)
  if (!icon) throw new Error(`no icon ${id}`)
  return {
    id: uuid(),
    name: options.name ?? `图标 ${id}`,
    locked: false,
    hidden: false,
    type: 'path',
    x,
    y,
    width: size,
    height: size,
    rotation: 0,
    scale: 1,
    d: icon.d,
    viewBox: { x: 0, y: 0, width: 24, height: 24 },
    fill: { type: 'transparent' },
    stroke: color,
    strokeWidth: options.strokeWidth ?? 2,
    cap: 'round',
    join: 'round',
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

/** A picture with a see-through background (an illustration), contained in its box. */
function illustrationNode(
  name: string,
  src: string,
  alt: string,
  x: number,
  y: number,
  width: number,
  height: number,
): FreeformSceneNode {
  return {
    id: uuid(),
    name,
    locked: false,
    hidden: false,
    type: 'image',
    x,
    y,
    width,
    height,
    rotation: 0,
    scale: 1,
    src,
    alt,
    fit: 'contain',
    framing: createDefaultImageFraming(),
  }
}

function slide(
  name: string,
  background: SlideBackground,
  nodes: FreeformSceneNode[],
  size: { width: number; height: number },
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

/** A disc with a line icon in it: a card's badge. */
function iconBadge(
  icon: string,
  x: number,
  y: number,
  size: number,
  options: { fill: string; color: string; name?: string },
): FreeformSceneNode[] {
  const inset = Math.round(size * 0.28)
  return [
    shapeNode('ellipse', x, y, size, size, solid(options.fill), { name: options.name ?? '图标底' }),
    iconNode(icon, x + inset, y + inset, size - inset * 2, options.color),
  ]
}

// ---------------------------------------------------------------------------
// 11. 公众号话题图 — a dark gradient card with a topic and three checklist rows.
// ---------------------------------------------------------------------------

export function createWechatTopicDocument(): FreeformDocument {
  const soft = '#93a4c0'
  const sky = '#7dd3fc'
  const lime = '#a3e635'
  const panel = '#16233f'
  const rows: Array<[string, string]> = [
    ['选题：AI 写周报', '信息一'],
    ['工具：模板 + 提示词', '信息二'],
    ['产出：一页图文', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#101a33'], [1, '#1d2a4d']], 135), [
      shapeNode('rect', 96, 120, 320, 62, solid('#1c3a5e'), { name: '角标底', cornerRadius: 31 }),
      iconNode('sparkles', 120, 134, 34, sky),
      textNode('本周话题', 168, 120, 220, 62, {
        name: '角标', fontSize: 28, textFill: solid('#e2e8f0'), verticalAlign: 'middle',
      }),
      textNode('把 AI 用成\n你的第二双手', 96, 246, 1010, 300, {
        name: '标题', fontSize: 100, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('第 42 期 · 五个今天就能用上的用法', 96, 582, 900, 50, {
        name: '副标题', fontSize: 30, lineHeight: 1.5, textFill: solid(soft),
      }),
      textNode('@叮卡', 96, 664, 400, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(soft),
      }),
      shapeNode('rect', 1280, 120, 424, 526, solid(panel), {
        name: '要点卡', cornerRadius: 32, stroke: '#2b3d63', strokeWidth: 2,
      }),
      iconNode('zap', 1332, 176, 88, lime),
      ...rows.flatMap(([label, slot], index) => {
        const y = 320 + index * 96
        const n = ['一', '二', '三'][index]
        return [
          iconNode('check', 1332, y + 6, 32, sky),
          textNode(label, 1388, y, 300, 78, {
            name: slot, fontSize: 26, lineHeight: 1.5, textFill: solid('#e2e8f0'),
          }),
          ...(index < 2 ? [lineNode(1332, y + 84, 324, '#26365a', 2, { name: `要点线${n}` })] : []),
        ]
      }),
    ], WECHAT),
  ])
}

// ---------------------------------------------------------------------------
// 12. 博客分享卡 — a light card, a gradient tile and the headline beside it.
// ---------------------------------------------------------------------------

export function createBlogOgDocument(): FreeformDocument {
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#ffffff'], [1, '#eef2f7']], 160), [
      shapeNode('rect', 72, 88, 260, 56, solid('#111827'), { name: '角标底', cornerRadius: 28 }),
      iconNode('lightbulb', 92, 100, 32, '#ffffff'),
      textNode('BLOG · 长文', 132, 88, 184, 56, {
        name: '角标', fontSize: 22, textFill: solid('#ffffff'), verticalAlign: 'middle', letterSpacing: 1,
      }),
      textNode('为什么我把\n写作流程砍成三步', 72, 196, 780, 270, {
        name: '标题', fontSize: 76, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('一篇 2000 字的复盘，附模板', 72, 486, 700, 48, {
        name: '副标题', fontSize: 28, lineHeight: 1.5, textFill: solid('#475569'),
      }),
      lineNode(72, 548, 780, '#cbd5e1', 2, { name: '分隔线' }),
      textNode('dingcard.dev', 72, 566, 500, 40, {
        name: '品牌', fontSize: 22, letterSpacing: 2, textFill: solid('#64748b'),
      }),
      shapeNode('rect', 900, 120, 228, 228, stopsPaint([[0, '#6366f1'], [1, '#22d3ee']], 135), {
        name: '色块', cornerRadius: 56,
        shadow: { color: '#6366f1', blur: 40, offsetX: 0, offsetY: 18 },
      }),
      iconNode('sparkles', 960, 180, 108, '#ffffff'),
      textNode('3 STEPS', 900, 388, 228, 44, {
        name: '信息一', fontSize: 20, letterSpacing: 8, textFill: solid('#64748b'), align: 'center',
      }),
    ], OG),
  ])
}

// ---------------------------------------------------------------------------
// 13. 播客单集 — a purple gradient, a waveform and the play badge.
// ---------------------------------------------------------------------------

export function createPodcastEpisodeDocument(): FreeformDocument {
  const light = '#c4b5fd'
  const bars = [54, 92, 130, 74, 158, 108, 66, 122, 88, 146, 96, 58, 132, 84, 112, 70, 150, 100, 62, 126, 80, 140, 104, 68]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#1b1035'], [1, '#3b1d5e']], 160), [
      textNode('EP. 042', 88, 96, 520, 60, {
        name: '角标', fontSize: 34, fontFamily: ARCHIVO, letterSpacing: 2, textFill: solid(light), lineHeight: 1.3,
      }),
      textNode('一个人做播客\n三年，我学到什么', 88, 200, 904, 300, {
        name: '标题', fontSize: 84, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.24, letterSpacing: -1,
      }),
      ...bars.flatMap((height, index) => [
        shapeNode('rect', 88 + index * 38, 580 - height / 2, 28, height, solid('#a78bfa'), {
          name: `波形${index + 1}`, cornerRadius: 10, opacity: 0.85,
        }),
      ]),
      shapeNode('ellipse', 88, 748, 140, 140, solid('#f472b6'), {
        name: '播放按钮', shadow: { color: '#f472b6', blur: 32, offsetX: 0, offsetY: 12 },
      }),
      iconNode('play', 124, 784, 68, '#3b1d5e', { strokeWidth: 3 }),
      textNode('时长 38:12 · 谈话类', 260, 786, 500, 50, {
        name: '副标题', fontSize: 30, textFill: solid('#e9d5ff'), verticalAlign: 'middle',
      }),
      textNode('本期聊设备、选题，还有怎么不放弃。', 88, 700, 904, 48, {
        name: '正文', fontSize: 26, lineHeight: 1.5, textFill: solid('#d8b4fe'),
      }),
      textNode('@叮卡电台', 88, 940, 500, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(light),
      }),
      lineNode(600, 916, 392, '#6d28d9', 2, { name: '分隔线', dash: 6 }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 14. 通讯刊头 — a big issue headline and three rounded contents cards.
// ---------------------------------------------------------------------------

export function createNewsletterHeadDocument(): FreeformDocument {
  const entries: Array<[string, string]> = [
    ['把长文拆成三张图', '标签一'],
    ['一个人也能做播客', '标签二'],
    ['模板不是偷懒', '标签三'],
  ]
  const icons = ['book-open', 'headphones', 'clipboard-list']
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#ffffff'], [1, '#eef1f6']], 150), [
      textNode('WEEKLY NOTE', 120, 104, 600, 50, {
        name: '角标', fontSize: 26, letterSpacing: 8, textFill: solid('#4f46e5'),
      }),
      textNode('这周值得\n读的三件事', 120, 186, 900, 300, {
        name: '标题', fontSize: 120, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.22, letterSpacing: -3,
      }),
      textNode('第 18 期 · 每周一早上发', 120, 516, 800, 50, {
        name: '副标题', fontSize: 30, lineHeight: 1.5, textFill: solid('#475569'),
      }),
      lineNode(120, 588, 780, '#cbd5e1', 2, { name: '分隔线' }),
      textNode('dingcard.substack', 120, 940, 600, 40, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid('#475569'),
      }),
      ...entries.flatMap(([value, slot], index) => {
        const y = 120 + index * 280
        const n = ['一', '二', '三'][index]
        const icon = icons[index]
        return [
          shapeNode('rect', 1180, y, 620, 240, solid('#ffffff'), {
            name: `条目卡${n}`, cornerRadius: 28, stroke: '#e2e8f0', strokeWidth: 2,
            shadow: { color: '#94a3b8', blur: 28, offsetX: 0, offsetY: 10 },
          }),
          ...iconBadge(icon, 1220, y + 44, 76, {
            fill: '#eef2ff', color: '#4f46e5', name: `图标底${n}`,
          }),
          textNode(String(index + 1).padStart(2, '0'), 1700, y + 40, 60, 48, {
            name: `编号${n}`, fontSize: 22, fontFamily: ARCHIVO, textFill: solid('#cbd5e1'), align: 'right',
          }),
          textNode(value, 1324, y + 52, 380, 60, {
            name: `信息${n}`, fontSize: 32, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.3,
          }),
          textNode('点开看这一周的笔记', 1324, y + 130, 380, 48, {
            name: slot, fontSize: 24, lineHeight: 1.5, textFill: solid('#64748b'),
          }),
        ]
      }),
    ], LANDSCAPE),
  ])
}

// ---------------------------------------------------------------------------
// 15. 电商主图 — a white shop card with the product, the price and three reasons.
// ---------------------------------------------------------------------------

export function createProductHeroDocument(): FreeformDocument {
  const reasons: Array<[string, string, string]> = [
    ['leaf', '冷萃植物精油，不掺水', '信息一'],
    ['check', '避光玻璃瓶，随身带走', '信息二'],
    ['trophy', '2025 香氛大赏金奖', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', solid('#ffffff'), [
      shapeNode('ellipse', 540, 60, 620, 620, stopsPaint([[0, '#f1f5f9'], [1, '#ffffff']], 140), {
        name: '底光',
      }),
      illustrationNode('产品', '/templates/poster-bottle.svg', '一瓶植物精油', 320, 96, 460, 620),
      shapeNode('rect', 72, 72, 240, 64, solid('#111827'), { name: '角标底', cornerRadius: 32 }),
      textNode('新品上市', 72, 72, 240, 64, {
        name: '角标', fontSize: 28, textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 2,
      }),
      textNode('¥ 168 · 50ml', 700, 80, 308, 64, {
        name: '副标题', fontSize: 34, fontWeight: 'bold', textFill: solid('#b91c1c'), align: 'right', verticalAlign: 'middle',
      }),
      textNode('一瓶\n植物精油', 72, 588, 620, 230, {
        name: '标题', fontSize: 92, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.18, letterSpacing: -2,
      }),
      ...reasons.flatMap(([icon, label, slot], index) => {
        const y = 852 + index * 56
        const n = ['一', '二', '三'][index]
        return [
          iconNode(icon, 72, y, 34, '#16a34a'),
          textNode(label, 128, y - 4, 560, 48, {
            name: slot, fontSize: 26, lineHeight: 1.4, textFill: solid('#334155'),
          }),
          ...(n === '三' ? [] : []),
        ]
      }),
      shapeNode('rect', 700, 900, 308, 88, solid('#111827'), { name: '按钮底板', cornerRadius: 44 }),
      textNode('立即购买', 700, 900, 308, 88, {
        name: '按钮文字', fontSize: 32, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 2,
      }),
      textNode('DINGCARD SHOP', 72, 1020, 520, 40, {
        name: '品牌', fontSize: 20, letterSpacing: 6, textFill: solid('#64748b'),
      }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 16. 测评结论 — a score and two verdict cards, good against bad.
// ---------------------------------------------------------------------------

export function createReviewVerdictDocument(): FreeformDocument {
  const pros: Array<[string, string]> = [
    ['开着很轻，日常不累', '信息一'],
    ['续航撑得住一整天', '信息二'],
  ]
  const cons: Array<[string, string]> = [
    ['按键偏硬，需要适应', '信息三'],
    ['价格比同类高一档', '信息四'],
  ]
  const list = (items: Array<[string, string]>, x: number, fill: string, heading: string, headingSlot: string, icon: string, color: string) => {
    const n = headingSlot.slice(-1)
    return [
      shapeNode('rect', x, 700, 436, 400, solid(fill), { name: `结论卡${n}`, cornerRadius: 28 }),
      iconNode(icon, x + 36, 736, 40, color),
      textNode(heading, x + 96, 730, 320, 56, {
        name: headingSlot, fontSize: 34, fontWeight: 'bold', textFill: solid(color), verticalAlign: 'middle',
      }),
      ...items.flatMap(([label, slot], index) => [
        textNode(label, x + 36, 812 + index * 140, 364, 112, {
          name: slot, fontSize: 30, lineHeight: 1.55, textFill: solid('#0f172a'),
        }),
      ]),
    ]
  }
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#ffffff'], [1, '#f1f5f9']], 160), [
      shapeNode('rect', 88, 110, 156, 60, solid('#0f172a'), { name: '角标底', cornerRadius: 30 }),
      textNode('测评', 88, 110, 156, 60, {
        name: '角标', fontSize: 26, textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('用了两周，\n它值不值这个价', 88, 196, 904, 300, {
        name: '标题', fontSize: 104, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('8.5', 88, 520, 300, 150, {
        name: '信息五', fontSize: 140, fontFamily: ARCHIVO, textFill: solid('#0f172a'), lineHeight: 1.05,
      }),
      textNode('/10 · 值得买，但等等折扣', 404, 566, 588, 60, {
        name: '副标题', fontSize: 28, lineHeight: 1.5, textFill: solid('#475569'),
      }),
      ...list(pros, 88, '#f0fdf4', '优点', '标签一', 'check', '#166534'),
      ...list(cons, 556, '#fef2f2', '缺点', '标签三', 'circle-x', '#991b1b'),
      textNode('结论：日常通勤最合适，重度使用再等等。', 88, 1160, 904, 80, {
        name: '正文', fontSize: 34, lineHeight: 1.5, textFill: solid('#0f172a'),
      }),
      lineNode(88, 1290, 904, '#cbd5e1', 2, { name: '分隔线' }),
      textNode('DINGCARD · 好物测评', 88, 1310, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid('#64748b'),
      }),
    ], XHS),
  ])
}

// ---------------------------------------------------------------------------
// 17. 单节课封面 — a gradient header, the lesson number and three takeaways.
// ---------------------------------------------------------------------------

export function createLessonCoverDocument(): FreeformDocument {
  const points: Array<[string, string, string, string]> = [
    ['pencil', '先把信息排成一条线', '从标题到注释，都在左边那条线上', '信息一'],
    ['target', '一页只留一个主角', '其余的都往后退一档', '信息二'],
    ['check', '最后检查边距', '左右差 8px，眼睛就能感觉到', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', solid('#ffffff'), [
      shapeNode('rect', -16, -16, 1112, 560, stopsPaint([[0, '#4f46e5'], [1, '#0ea5e9']], 130), { name: '页头' }),
      textNode('第 03 课', 88, 88, 300, 56, {
        name: '角标', fontSize: 30, letterSpacing: 2, textFill: solid('#e0e7ff'), verticalAlign: 'middle',
      }),
      iconNode('list-checks', 880, 88, 96, '#ffffff', { opacity: 0.9, strokeWidth: 1.6 }),
      textNode('把一页信息\n排成一条线', 88, 180, 780, 260, {
        name: '标题', fontSize: 96, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('12 分钟 · 含可套用模板', 88, 468, 700, 50, {
        name: '副标题', fontSize: 28, lineHeight: 1.5, textFill: solid('#e0e7ff'),
      }),
      ...points.flatMap(([icon, value, label, slot], index) => {
        const y = 640 + index * 180
        const n = ['一', '二', '三'][index]
        return [
          ...iconBadge(icon, 88, y, 80, { fill: '#eef2ff', color: '#4f46e5', name: `图标底${n}` }),
          textNode(value, 200, y + 2, 760, 56, {
            name: slot, fontSize: 38, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.3,
          }),
          textNode(label, 200, y + 58, 760, 46, {
            name: `标签${['一', '二', '三'][index]}`, fontSize: 26, lineHeight: 1.5, textFill: solid('#64748b'),
          }),
        ]
      }),
      lineNode(88, 1226, 904, '#e2e8f0', 2, { name: '分隔线' }),
      textNode('学完就能用在自己这一周的封面上。', 88, 1250, 904, 60, {
        name: '正文', fontSize: 30, lineHeight: 1.5, textFill: solid('#475569'),
      }),
      textNode('@叮卡课堂', 88, 1344, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid('#64748b'),
      }),
    ], XHS),
  ])
}

// ---------------------------------------------------------------------------
// 18. 活动回顾 — a full-bleed photo and a dark panel of numbers.
// ---------------------------------------------------------------------------

export function createEventRecapDocument(): FreeformDocument {
  const stats: Array<[string, string, string]> = [
    ['users', '300+ 人到场', '标签一'],
    ['calendar', '2025 年 11 月 22 日', '标签二'],
    ['trophy', '12 位分享嘉宾', '标签三'],
  ]
  return documentFromSlides([
    slide('海报', solid('#0b0f14'), [
      pictureShape('主图', '/templates/editorial-building.webp', -16, -16, 1000, 1112),
      shapeNode('rect', 944, -16, 992, 1112, solid('#0b0f14'), { name: '文字板' }),
      textNode('活动回顾', 1032, 116, 500, 50, {
        name: '角标', fontSize: 28, letterSpacing: 6, textFill: solid('#93c5fd'),
      }),
      textNode('一场 300 人的\n产品分享会', 1032, 186, 820, 300, {
        name: '标题', fontSize: 96, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.2, letterSpacing: -2,
      }),
      ...stats.flatMap(([icon, label, slot], index) => {
        const y = 540 + index * 92
        return [
          iconNode(icon, 1032, y + 6, 36, '#38bdf8'),
          textNode(label, 1092, y, 760, 52, {
            name: slot.replace('标签', '信息'), fontSize: 30, lineHeight: 1.4, textFill: solid('#cbd5e1'),
          }),
          ...(index < 2 ? [lineNode(1092, y + 70, 700, '#1e293b', 2, { name: `信息线${['一', '二'][index]}` })] : []),
        ]
      }),
      textNode('从筹备到收尾，我们把踩过的坑写成了这份复盘。', 1032, 852, 820, 60, {
        name: '正文', fontSize: 26, lineHeight: 1.5, textFill: solid('#94a3b8'),
      }),
      textNode('@叮卡活动', 1032, 964, 600, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid('#94a3b8'),
      }),
    ], LANDSCAPE),
  ])
}

// ---------------------------------------------------------------------------
// 19. 观点卡 — a quote, an avatar disc and the handle, sized for a link preview.
// ---------------------------------------------------------------------------

export function createXPostDocument(): FreeformDocument {
  return documentFromSlides([
    slide('海报', solid('#ffffff'), [
      textNode('“把模板当成起点，\n不是终点。”', 96, 116, 1008, 240, {
        name: '标题', fontSize: 60, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.45, letterSpacing: -1,
      }),
      shapeNode('ellipse', 96, 400, 96, 96, stopsPaint([[0, '#4f46e5'], [1, '#22d3ee']], 140), { name: '头像' }),
      iconNode('users', 122, 426, 44, '#ffffff'),
      textNode('林一 · 独立设计师', 216, 410, 600, 48, {
        name: '副标题', fontSize: 30, fontWeight: 'bold', textFill: solid('#0f172a'), lineHeight: 1.4,
      }),
      iconNode('check', 470, 420, 26, '#1d9bf0'),
      textNode('@linyi_design · 2.4k 赞', 216, 462, 600, 40, {
        name: '信息一', fontSize: 24, lineHeight: 1.4, textFill: solid('#64748b'),
      }),
      lineNode(96, 528, 1008, '#e2e8f0', 2, { name: '分隔线' }),
      textNode('X / 观点卡', 96, 546, 460, 40, {
        name: '品牌', fontSize: 22, letterSpacing: 4, textFill: solid('#64748b'),
      }),
      shapeNode('rect', 900, 96, 204, 60, solid('#eef2ff'), { name: '角标底', cornerRadius: 30 }),
      textNode('观点', 900, 96, 204, 60, {
        name: '角标', fontSize: 24, textFill: solid('#4f46e5'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
    ], OG),
  ])
}

// ---------------------------------------------------------------------------
// 20. 线上课预告 — a 9:16 invite: when, who, and one button.
// ---------------------------------------------------------------------------

export function createWebinarInviteDocument(): FreeformDocument {
  const chips: Array<[string, string]> = [
    ['2 天', 'DAYS'],
    ['6 小时', 'HOURS'],
    ['30 分', 'MIN'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#0b1220'], [1, '#132a4a']], 165), [
      shapeNode('rect', 88, 120, 440, 72, solid('#ef4444'), { name: '角标底', cornerRadius: 36 }),
      shapeNode('ellipse', 118, 146, 20, 20, solid('#ffffff'), { name: '直播点' }),
      textNode('LIVE · 线上分享', 156, 120, 348, 72, {
        name: '角标', fontSize: 28, textFill: solid('#ffffff'), verticalAlign: 'middle', letterSpacing: 2,
      }),
      textNode('从 0 到 1\n做一张能发的封面', 88, 240, 904, 340, {
        name: '标题', fontSize: 104, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('周三 20:00 · 60 分钟 · 免费', 88, 620, 904, 56, {
        name: '副标题', fontSize: 32, lineHeight: 1.5, textFill: solid('#93c5fd'),
      }),
      ...chips.flatMap(([value, unit], index) => {
        const x = 88 + index * 256
        const n = ['一', '二', '三'][index]
        return [
          shapeNode('rect', x, 720, 240, 150, solid('#16233c'), { name: `倒计时底${n}`, cornerRadius: 28, stroke: '#243a5e', strokeWidth: 2 }),
          textNode(value, x, 744, 240, 70, {
            name: `信息${n}`, fontSize: 48, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', lineHeight: 1.2,
          }),
          textNode(unit, x, 818, 240, 32, {
            name: `单位${n}`, fontSize: 20, textFill: solid('#93c5fd'), align: 'center', letterSpacing: 4,
          }),
        ]
      }),
      shapeNode('rect', 88, 940, 904, 360, solid('#16233c'), { name: '讲师卡', cornerRadius: 32, stroke: '#243a5e', strokeWidth: 2 }),
      shapeNode('ellipse', 128, 1000, 132, 132, stopsPaint([[0, '#4f46e5'], [1, '#22d3ee']], 140), { name: '讲师头像' }),
      iconNode('headphones', 162, 1034, 64, '#ffffff'),
      textNode('主讲：林一', 292, 1016, 660, 56, {
        name: '正文', fontSize: 32, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.4,
      }),
      textNode('做过 200+ 张封面，讲怎么从零开始', 292, 1078, 660, 52, {
        name: '信息四', fontSize: 26, lineHeight: 1.5, textFill: solid('#93c5fd'),
      }),
      lineNode(128, 1200, 824, '#243a5e', 2, { name: '分隔线' }),
      textNode('报名后进群，课后给模板包', 128, 1230, 824, 48, {
        name: '信息五', fontSize: 26, lineHeight: 1.5, textFill: solid('#cbd5e1'),
      }),
      shapeNode('rect', 88, 1580, 904, 112, solid('#22d3ee'), { name: '按钮底板', cornerRadius: 56 }),
      textNode('免费报名', 88, 1580, 904, 112, {
        name: '按钮文字', fontSize: 40, fontWeight: 'bold', textFill: solid('#082f49'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('@叮卡课堂 · 直播间见', 88, 1740, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid('#93c5fd'),
      }),
    ], STORY),
  ])
}
