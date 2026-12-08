// Shop and print templates: the sheets a small business prints or posts every
// week — a coupon, a flash sale, a membership card, an anniversary, a drinks
// list, an afternoon-tea set, a booking card, a referral, a franchise pitch and
// a quote sheet. Rounded cards, one bold number and a line icon carry them, so
// they read as designed with nothing but type and shapes.

import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import { ICONS } from '../freeform/iconLibrary'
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
const ARCHIVO = "'Archivo Black', sans-serif"

const SQUARE = { width: 1080, height: 1080 }
const STORY = { width: 1080, height: 1920 }
const A4 = { width: 1240, height: 1754 }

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

/** A line at an angle, `length` long, from its middle. */
function slantedLine(x: number, y: number, length: number, degrees: number, color: string, strokeWidth = 2, name = '分隔线'): FreeformSceneNode {
  return lineNode(x - length / 2, y - 6, length, color, strokeWidth, { name, rotation: degrees })
}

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

// ---------------------------------------------------------------------------
// 21. 优惠券 — a ticket with a perforated stub and one big number off.
// ---------------------------------------------------------------------------

export function createCouponDocument(): FreeformDocument {
  const ink = '#7c2d12'
  const body = '#9a3412'
  const paper = '#fff7ed'
  const stub = '#fde68a'
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fff7ed'], [1, '#ffedd5']], 150), [
      shapeNode('rect', 88, 236, 904, 608, solid('#ffffff'), {
        name: '券面', cornerRadius: 36,
        shadow: { color: '#d6a273', blur: 44, offsetX: 0, offsetY: 16 },
      }),
      shapeNode('rect', 690, 236, 302, 608, solid(stub), { name: '存根' }),
      shapeNode('ellipse', 646, 176, 88, 88, solid(paper), { name: '上缺口' }),
      shapeNode('ellipse', 646, 816, 88, 88, solid(paper), { name: '下缺口' }),
      slantedLine(690, 340, 160, 90, '#d97706', 3, '撕线'),
      shapeNode('rect', 128, 296, 208, 60, solid('#ea580c'), { name: '角标底', cornerRadius: 30 }),
      textNode('限时券', 128, 296, 208, 60, {
        name: '角标', fontSize: 28, textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('立减\n50 元', 128, 392, 520, 300, {
        name: '标题', fontSize: 120, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.2, letterSpacing: -3,
      }),
      textNode('全场通用，满 199 元可用', 128, 700, 520, 56, {
        name: '正文', fontSize: 30, lineHeight: 1.5, textFill: solid(body),
      }),
      textNode('有效期至 12 月 31 日', 128, 764, 520, 48, {
        name: '副标题', fontSize: 26, lineHeight: 1.5, textFill: solid('#c2410c'),
      }),
      textNode('DINGCARD VOUCHER 2025', 712, 296, 258, 120, {
        name: '品牌', fontSize: 22, fontFamily: ARCHIVO, textFill: solid(ink),
        vertical: true, lineHeight: 1.1, letterSpacing: 4,
      }),
      textNode('¥50', 712, 660, 258, 88, {
        name: '信息一', fontSize: 56, fontFamily: ARCHIVO, textFill: solid(ink), align: 'center',
      }),
      textNode('撕下即用', 712, 760, 258, 40, {
        name: '信息二', fontSize: 22, textFill: solid(body), align: 'center', letterSpacing: 2,
      }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 22. 限时秒杀 — a red-black 9:16 with the countdown set huge.
// ---------------------------------------------------------------------------

export function createFlashSaleDocument(): FreeformDocument {
  const gold = '#fbbf24'
  const rows: Array<[string, string, string]> = [
    ['clock', '今晚 20:00 整点开抢', '信息一'],
    ['percent', '全场 5 折起，叠加优惠券', '信息二'],
    ['shopping-bag', '前 100 单再减 20 元', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#111827'], [1, '#7f1d1d']], 155), [
      shapeNode('rect', 88, 120, 300, 72, solid('#ef4444'), { name: '角标底', cornerRadius: 36 }),
      textNode('限时秒杀', 88, 120, 300, 72, {
        name: '角标', fontSize: 30, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('今晚 8 点\n全场 5 折', 88, 240, 904, 340, {
        name: '标题', fontSize: 112, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.24, letterSpacing: -3,
      }),
      textNode('05 : 00 : 00', 88, 640, 904, 170, {
        name: '副标题', fontSize: 120, fontFamily: ARCHIVO, textFill: solid(gold), letterSpacing: 2, lineHeight: 1.2,
      }),
      textNode('距离开抢还剩', 88, 560, 500, 56, {
        name: '正文', fontSize: 28, letterSpacing: 4, textFill: solid('#fecaca'),
      }),
      ...rows.flatMap(([icon, label, slot], index) => {
        const y = 880 + index * 104
        return [
          iconNode(icon, 88, y + 8, 40, gold),
          textNode(label, 152, y, 830, 60, {
            name: slot, fontSize: 32, lineHeight: 1.5, textFill: solid('#fee2e2'),
          }),
        ]
      }),
      textNode('开抢前 10 分钟，公众号会再提醒一次', 88, 1290, 904, 56, {
        name: '信息四', fontSize: 26, letterSpacing: 2, textFill: solid('#fecaca'),
      }),
      shapeNode('rect', 88, 1620, 904, 124, solid(gold), { name: '按钮底板', cornerRadius: 62 }),
      textNode('先领券再抢', 88, 1620, 904, 124, {
        name: '按钮文字', fontSize: 44, fontWeight: 'bold', textFill: solid('#7c2d12'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('DINGCARD SALE', 88, 1790, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 6, textFill: solid('#fecaca'),
      }),
    ], STORY),
  ])
}

// ---------------------------------------------------------------------------
// 23. 会员卡 — a dark membership card and the benefits under it.
// ---------------------------------------------------------------------------

export function createMemberCardDocument(): FreeformDocument {
  const gold = '#fbbf24'
  const benefits: Array<[string, string, string]> = [
    ['percent', '每月一次 8 折', '信息一'],
    ['gift', '生日月赠限定甜点', '信息二'],
    ['star', '新品尝鲜优先试', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#0f0f10'], [1, '#2b2b2e']], 160), [
      shapeNode('rect', 88, 200, 904, 620, stopsPaint([[0, '#1f2937'], [1, '#111827']], 140), {
        name: '卡面', cornerRadius: 36, stroke: '#374151', strokeWidth: 2,
        shadow: { color: '#000000', blur: 48, offsetX: 0, offsetY: 20 },
      }),
      textNode('MEMBER', 132, 252, 300, 44, {
        name: '角标', fontSize: 24, fontFamily: ARCHIVO, letterSpacing: 8, textFill: solid(gold),
      }),
      textNode('叮卡会员\n金卡', 132, 316, 700, 220, {
        name: '标题', fontSize: 84, fontWeight: 'bold', textFill: solid('#f8fafc'), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('8842 0193 7765 0021', 132, 588, 700, 56, {
        name: '副标题', fontSize: 34, fontFamily: ARCHIVO, letterSpacing: 4, textFill: solid('#cbd5e1'),
      }),
      textNode('DINGCARD · 有效期至 2026.12', 132, 700, 700, 44, {
        name: '品牌', fontSize: 22, letterSpacing: 4, textFill: solid('#94a3b8'),
      }),
      shapeNode('ellipse', 800, 620, 140, 140, stopsPaint([[0, '#fbbf24'], [1, '#f59e0b']], 140), {
        name: '卡徽', opacity: 0.9,
      }),
      ...benefits.flatMap(([icon, label, slot], index) => {
        const y = 848 + index * 58
        return [
          iconNode(icon, 88, y, 34, gold),
          textNode(label, 148, y - 8, 800, 50, {
            name: slot, fontSize: 28, lineHeight: 1.5, textFill: solid('#e2e8f0'),
          }),
        ]
      }),
      textNode('DINGCARD CARD', 88, 1028, 520, 34, {
        name: '信息四', fontSize: 20, letterSpacing: 6, textFill: solid('#94a3b8'),
      }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 24. 周年庆 — a big outlined number behind the offer and three milestones.
// ---------------------------------------------------------------------------

export function createAnniversarySaleDocument(): FreeformDocument {
  const rose = '#be123c'
  const deep = '#881337'
  const milestones: Array<[string, string]> = [
    ['2023 · 第一家店开在城南', '信息一'],
    ['2024 · 第二家店，开始做外卖', '信息二'],
    ['2025 · 第三家店，会员破万', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fff1f2'], [1, '#fecdd3']], 155), [
      textNode('3', 560, 380, 480, 560, {
        name: '背景数字', fontSize: 460, fontFamily: ARCHIVO, textFill: solid('#fda4af'), opacity: 0.45, lineHeight: 1,
      }),
      shapeNode('rect', 88, 140, 280, 72, solid(rose), { name: '角标底', cornerRadius: 36 }),
      textNode('3 周年', 88, 140, 280, 72, {
        name: '角标', fontSize: 30, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 2,
      }),
      textNode('三年了\n全场 6 折', 88, 264, 904, 320, {
        name: '标题', fontSize: 112, fontWeight: 'bold', textFill: solid(deep), lineHeight: 1.24, letterSpacing: -3,
      }),
      textNode('谢谢每一个来过的人', 88, 620, 904, 56, {
        name: '副标题', fontSize: 32, lineHeight: 1.5, textFill: solid('#9f1239'),
      }),
      ...milestones.flatMap(([label, slot], index) => {
        const y = 780 + index * 150
        const n = ['一', '二', '三'][index]
        return [
          shapeNode('ellipse', 88, y + 6, 26, 26, solid(rose), { name: `节点${n}` }),
          slantedLine(101, y + 100, 130, 90, '#f9a8b4', 3, `连接线${n}`),
          textNode(label, 140, y, 852, 56, {
            name: slot, fontSize: 30, lineHeight: 1.5, textFill: solid(deep),
          }),
        ]
      }),
      textNode('到店出示这张图，直接打折', 88, 1300, 904, 52, {
        name: '正文', fontSize: 26, lineHeight: 1.5, textFill: solid('#9f1239'),
      }),
      shapeNode('rect', 88, 1620, 904, 124, solid(rose), { name: '按钮底板', cornerRadius: 62 }),
      textNode('进店领券', 88, 1620, 904, 124, {
        name: '按钮文字', fontSize: 44, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('DINGCARD STORE', 88, 1790, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 6, textFill: solid('#9f1239'),
      }),
    ], STORY),
  ])
}

// ---------------------------------------------------------------------------
// 25. 酒水单 — an A4 drinks list: two groups, dotted leaders, prices on the right.
// ---------------------------------------------------------------------------

export function createDrinksMenuDocument(): FreeformDocument {
  const ink = '#1c1917'
  const muted = '#78716c'
  const amber = '#b45309'
  const groups: Array<[string, Array<[string, string]>, string]> = [
    ['清酒', [['獭祭 纯米大吟酿', '¥ 128'], ['久保田 千寿', '¥ 98'], ['月桂冠 山田锦', '¥ 76']], '标签一'],
    ['果酒与调酒', [['梅子酒 苏打', '¥ 58'], ['柚子 高球', '¥ 52'], ['自家 热红酒', '¥ 62']], '标签四'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fbfaf7'], [1, '#f3efe6']], 160), [
      lineNode(96, 216, 1048, amber, 3, { name: '顶线' }),
      shapeNode('rect', 96, 112, 320, 52, solid('#f5e9d6'), { name: '角标底', cornerRadius: 26 }),
      textNode('酒水单 / DRINKS', 96, 120, 700, 48, {
        name: '角标', fontSize: 24, letterSpacing: 6, textFill: solid('#78350f'),
      }),
      textNode('今夜喝点什么', 96, 250, 1048, 130, {
        name: '标题', fontSize: 88, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('全部单杯价，可点半份', 96, 400, 800, 50, {
        name: '副标题', fontSize: 26, lineHeight: 1.5, textFill: solid(muted),
      }),
      ...groups.flatMap(([heading, items, headingSlot], groupIndex) => {
        const top = 520 + groupIndex * 460
        const groupName = ['一', '二'][groupIndex]
        return [
          textNode(heading, 96, top, 500, 56, {
            name: headingSlot, fontSize: 32, fontWeight: 'bold', textFill: solid(amber), lineHeight: 1.4,
          }),
          lineNode(96, top + 60, 1048, '#d6cbb8', 2, { name: `组线${groupName}` }),
          ...items.flatMap(([name, price], index) => {
            const y = top + 100 + index * 108
            const n = ['一', '二', '三', '四', '五', '六'][groupIndex * 3 + index]
            return [
              textNode(name, 96, y, 700, 52, {
                name: `信息${n}`, fontSize: 30, lineHeight: 1.4, textFill: solid(ink),
              }),
              textNode(price, 880, y, 264, 52, {
                name: `价格${n}`, fontSize: 30, lineHeight: 1.4, textFill: solid(ink), align: 'right',
              }),
              lineNode(96, y + 76, 1048, '#e7ddcc', 2, { name: `点线${n}`, dash: 4 }),
            ]
          }),
        ]
      }),
      textNode('含酒精 8%–15%，请适量饮用；未成年人请勿购买。', 96, 1480, 1048, 50, {
        name: '正文', fontSize: 22, lineHeight: 1.5, textFill: solid(muted),
      }),
      lineNode(96, 1576, 1048, '#d6cbb8', 2, { name: '底线' }),
      textNode('@叮卡小酒馆', 96, 1600, 700, 48, {
        name: '品牌', fontSize: 28, fontWeight: 'bold', textFill: solid(ink),
      }),
      textNode('预约 021-6000 0000', 96, 1656, 700, 44, {
        name: '信息七', fontSize: 24, letterSpacing: 2, textFill: solid(muted),
      }),
    ], A4),
  ])
}

// ---------------------------------------------------------------------------
// 26. 下午茶套餐 — three stacked tiers of an afternoon-tea set on A4.
// ---------------------------------------------------------------------------

export function createTeatimeSetDocument(): FreeformDocument {
  const ink = '#3f3a32'
  const muted = '#6f6a5f'
  const green = '#3f6b52'
  const tiers: Array<[string, string, number]> = [
    ['咸点：迷你三明治 · 咸派', '信息一', 300],
    ['司康：原味与蔓越莓各一枚', '信息二', 360],
    ['甜点：当季水果挞 · 马卡龙', '信息三', 420],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fdfbf6'], [1, '#efe9dc']], 160), [
      textNode('AFTERNOON TEA', 96, 120, 700, 44, {
        name: '角标', fontSize: 22, fontFamily: ARCHIVO, letterSpacing: 6, textFill: solid(green),
      }),
      textNode('三层\n下午茶', 96, 190, 900, 260, {
        name: '标题', fontSize: 96, fontWeight: 'bold', fontFamily: SERIF, textFill: solid(ink), lineHeight: 1.24, letterSpacing: 2,
      }),
      textNode('双人份，含两杯饮品', 96, 470, 800, 50, {
        name: '副标题', fontSize: 28, lineHeight: 1.5, textFill: solid(muted),
      }),
      lineNode(96, 546, 1048, '#d8cbb4', 2, { name: '分隔线' }),
      ...tiers.flatMap(([label, slot], index) => {
        const y = 620 + index * 168
        const width = 300 + index * 60
        const n = ['一', '二', '三'][index]
        return [
          shapeNode('rect', 96 + (420 - width) / 2, y, width, 96, solid(['#d9c9ab', '#c9ac86', '#b1885f'][index]), {
            name: `托盘${n}`, cornerRadius: 18,
          }),
          textNode(label, 96, y + 108, 420, 44, {
            name: slot, fontSize: 24, lineHeight: 1.5, textFill: solid(muted),
          }),
        ]
      }),
      shapeNode('rect', 620, 620, 524, 360, solid('#ffffff'), {
        name: '价格卡', cornerRadius: 24, stroke: '#e2d6bf', strokeWidth: 2,
      }),
      textNode('双人 ¥ 168\n单人 ¥ 98', 660, 662, 444, 140, {
        name: '正文', fontSize: 38, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.5, align: 'right',
      }),
      textNode('每日 14:00–17:00\n需提前一天预约', 660, 830, 444, 120, {
        name: '信息四', fontSize: 24, textFill: solid(muted), align: 'right', lineHeight: 1.6,
      }),
      lineNode(96, 1180, 1048, '#d8cbb4', 2, { name: '按钮线' }),
      shapeNode('rect', 96, 1260, 1048, 120, solid(green), { name: '按钮底板', cornerRadius: 60 }),
      textNode('预约这一份', 96, 1260, 1048, 120, {
        name: '按钮文字', fontSize: 36, fontWeight: 'bold', textFill: solid('#fdfbf6'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('@叮卡茶室 · 城南创意园 B 座', 96, 1450, 800, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(muted),
      }),
    ], A4),
  ])
}

// ---------------------------------------------------------------------------
// 27. 预约卡 — how many slots are left this week, and the times that are open.
// ---------------------------------------------------------------------------

export function createBookingSlipDocument(): FreeformDocument {
  const ink = '#064e3b'
  const muted = '#4b5563'
  const green = '#059669'
  const slots: Array<[string, string, string]> = [
    ['周二 10:00', '剩 2 位', '信息一'],
    ['周四 14:00', '剩 1 位', '信息二'],
    ['周六 16:00', '剩 3 位', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#ecfdf5'], [1, '#ffffff']], 160), [
      shapeNode('rect', 88, 120, 904, 720, solid('#ffffff'), {
        name: '预约卡', cornerRadius: 36, stroke: '#d1fae5', strokeWidth: 2,
        shadow: { color: '#a7f3d0', blur: 40, offsetX: 0, offsetY: 16 },
      }),
      shapeNode('rect', 128, 168, 188, 60, solid(green), { name: '角标底', cornerRadius: 30 }),
      textNode('预约', 128, 168, 188, 60, {
        name: '角标', fontSize: 26, textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('本周还有\n3 个空位', 128, 252, 824, 240, {
        name: '标题', fontSize: 88, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
      }),
      textNode('每场 45 分钟，一对一咨询', 128, 508, 824, 52, {
        name: '副标题', fontSize: 28, lineHeight: 1.5, textFill: solid(muted),
      }),
      ...slots.flatMap(([time, left, slot], index) => {
        const y = 584 + index * 78
        const n = ['一', '二', '三'][index]
        return [
          shapeNode('rect', 128, y, 824, 68, solid('#f0fdf4'), { name: `时段底${n}`, cornerRadius: 20 }),
          textNode(time, 156, y, 500, 68, {
            name: slot, fontSize: 28, lineHeight: 1.4, textFill: solid(ink), verticalAlign: 'middle',
          }),
          textNode(left, 700, y, 224, 68, {
            name: `标签${n}`, fontSize: 24, lineHeight: 1.4, textFill: solid(green), align: 'right', verticalAlign: 'middle',
          }),
        ]
      }),
      iconNode('phone', 128, 856, 36, green),
      textNode('或电话预约 021-6000 0000', 180, 852, 700, 48, {
        name: '正文', fontSize: 26, lineHeight: 1.5, textFill: solid(muted),
      }),
      shapeNode('rect', 128, 928, 824, 100, solid(ink), { name: '按钮底板', cornerRadius: 50 }),
      textNode('立即预约', 128, 928, 824, 100, {
        name: '按钮文字', fontSize: 36, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('DINGCARD STUDIO', 128, 1030, 704, 30, {
        name: '品牌', fontSize: 20, letterSpacing: 6, textFill: solid(muted),
      }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 28. 老带新 — one code, one reward, three steps.
// ---------------------------------------------------------------------------

export function createReferralDocument(): FreeformDocument {
  const sky = '#7dd3fc'
  const steps: Array<[string, string, string]> = [
    ['share-2', '把邀请码发给朋友', '信息二'],
    ['gift', '朋友首单立减 50', '信息三'],
    ['check', '你也拿到 50 元券', '信息四'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#1e3a8a'], [1, '#0ea5e9']], 150), [
      shapeNode('rect', 88, 100, 240, 64, solid('#0f172a'), { name: '角标底', cornerRadius: 32 }),
      textNode('老带新', 88, 100, 240, 64, {
        name: '角标', fontSize: 26, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('带一个朋友\n各得 50 元', 88, 200, 904, 320, {
        name: '标题', fontSize: 104, fontWeight: 'bold', textFill: solid('#ffffff'), lineHeight: 1.24, letterSpacing: -3,
      }),
      shapeNode('rect', 88, 560, 904, 168, solid('#ffffff'), { name: '邀请码底', cornerRadius: 28 }),
      textNode('CODE 8842', 88, 560, 904, 168, {
        name: '信息一', fontSize: 64, fontFamily: ARCHIVO, textFill: solid('#0f172a'), align: 'center', verticalAlign: 'middle', letterSpacing: 8,
      }),
      ...steps.flatMap(([icon, label, slot], index) => {
        const y = 762 + index * 70
        return [
          iconNode(icon, 88, y + 2, 40, sky),
          textNode(label, 152, y, 830, 56, {
            name: slot, fontSize: 30, lineHeight: 1.5, textFill: solid('#e0f2fe'),
          }),
        ]
      }),
      textNode('奖励在朋友确认收货后发放', 88, 956, 904, 44, {
        name: '正文', fontSize: 22, lineHeight: 1.5, textFill: solid('#bae6fd'),
      }),
      textNode('@叮卡好物', 88, 1016, 704, 40, {
        name: '品牌', fontSize: 22, letterSpacing: 4, textFill: solid('#bae6fd'),
      }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 29. 招商加盟 — the numbers a franchise pitch has to show.
// ---------------------------------------------------------------------------

export function createFranchiseDocument(): FreeformDocument {
  const ink = '#0f172a'
  const blue = '#1d4ed8'
  const muted = '#475569'
  const figures: Array<[string, string, string]> = [
    ['12 万起', '社区店投资', '信息一'],
    ['8 个月', '平均回本', '信息二'],
    ['68 家', '全国在营门店', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#ffffff'], [1, '#eff6ff']], 160), [
      textNode('招商加盟', 88, 120, 500, 48, {
        name: '角标', fontSize: 26, letterSpacing: 6, textFill: solid(blue),
      }),
      textNode('开一家\n社区小店', 88, 190, 904, 300, {
        name: '标题', fontSize: 104, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.24, letterSpacing: -3,
      }),
      textNode('从选址到开业，总部全程陪跑', 88, 510, 904, 56, {
        name: '副标题', fontSize: 30, lineHeight: 1.5, textFill: solid(muted),
      }),
      lineNode(88, 588, 904, '#dbeafe', 2, { name: '分隔线' }),
      ...figures.flatMap(([number, label, slot], index) => {
        const y = 620 + index * 150
        const n = ['一', '二', '三'][index]
        return [
          shapeNode('rect', 88, y, 904, 124, solid('#ffffff'), {
            name: `数据卡${n}`, cornerRadius: 24, stroke: '#dbeafe', strokeWidth: 2,
          }),
          textNode(number, 128, y + 26, 400, 72, {
            name: slot, fontSize: 46, fontWeight: 'bold', textFill: solid(blue), lineHeight: 1.3,
          }),
          textNode(label, 560, y + 34, 392, 56, {
            name: `标签${n}`, fontSize: 26, textFill: solid(muted), align: 'right', lineHeight: 1.4,
          }),
        ]
      }),
      textNode('四步开店：选址 · 培训 · 装修 · 开业', 88, 1110, 904, 56, {
        name: '正文', fontSize: 28, lineHeight: 1.5, textFill: solid(ink),
      }),
      shapeNode('rect', 88, 1460, 904, 124, solid(blue), { name: '按钮底板', cornerRadius: 62 }),
      textNode('领取加盟手册', 88, 1460, 904, 124, {
        name: '按钮文字', fontSize: 40, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('DINGCARD FRANCHISE', 88, 1620, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 6, textFill: solid(muted),
      }),
    ], STORY),
  ])
}

// ---------------------------------------------------------------------------
// 30. 报价单 — an A4 quote: items down the page, one figure to pay.
// ---------------------------------------------------------------------------

export function createQuoteSheetDocument(): FreeformDocument {
  const ink = '#0f172a'
  const muted = '#64748b'
  const blue = '#1d4ed8'
  const items: Array<[string, string]> = [
    ['品牌视觉：标志与基础规范', '¥ 4,800'],
    ['封面模板 6 张', '¥ 3,600'],
    ['详情页 2 屏', '¥ 2,800'],
    ['交付后 30 天修改', '¥ 1,600'],
  ]
  return documentFromSlides([
    slide('海报', solid('#ffffff'), [
      shapeNode('rect', -16, -16, 1272, 200, solid('#eff6ff'), { name: '抬头' }),
      textNode('报价单 / QUOTATION', 96, 96, 700, 44, {
        name: '角标', fontSize: 22, letterSpacing: 6, textFill: solid(blue),
      }),
      textNode('一页报价，2025 秋季版', 96, 250, 1048, 100, {
        name: '标题', fontSize: 64, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.3, letterSpacing: -2,
      }),
      textNode('客户：城南咖啡', 96, 392, 520, 44, {
        name: '信息一', fontSize: 26, lineHeight: 1.4, textFill: solid(muted),
      }),
      textNode('日期：2025 年 12 月 08 日', 96, 444, 520, 44, {
        name: '信息二', fontSize: 26, lineHeight: 1.4, textFill: solid(muted),
      }),
      textNode('合计 ¥ 12,800', 700, 392, 444, 96, {
        name: '副标题', fontSize: 44, fontWeight: 'bold', textFill: solid(blue), align: 'right', lineHeight: 1.3,
      }),
      lineNode(96, 528, 1048, ink, 3, { name: '表头线' }),
      textNode('项目', 96, 548, 700, 40, {
        name: '信息三', fontSize: 22, letterSpacing: 2, textFill: solid(muted),
      }),
      textNode('金额', 880, 548, 264, 40, {
        name: '信息四', fontSize: 22, letterSpacing: 2, textFill: solid(muted), align: 'right',
      }),
      ...items.flatMap(([label, price], index) => {
        const y = 620 + index * 108
        const n = ['五', '六', '七', '八'][index]
        const extra = ['价格一', '价格二', '价格三', '价格四'][index]
        return [
          textNode(label, 96, y, 700, 60, {
            name: `信息${n}`, fontSize: 28, lineHeight: 1.4, textFill: solid(ink),
          }),
          textNode(price, 880, y, 264, 60, {
            name: extra, fontSize: 28, lineHeight: 1.4, textFill: solid(ink), align: 'right',
          }),
          lineNode(96, y + 78, 1048, '#e2e8f0', 2, { name: `行线${['一', '二', '三', '四'][index]}` }),
        ]
      }),
      lineNode(96, 1080, 1048, ink, 3, { name: '合计线' }),
      textNode('含税，首付 50%，交付后结清尾款。', 96, 1110, 1048, 48, {
        name: '正文', fontSize: 24, lineHeight: 1.5, textFill: solid(muted),
      }),
      textNode('报价有效期 30 天；超出范围的工作另行报价。', 96, 1170, 1048, 48, {
        name: '信息九', fontSize: 24, lineHeight: 1.5, textFill: solid(muted),
      }),
      shapeNode('rect', 96, 1470, 400, 100, solid('#1d4ed8'), { name: '按钮底板', cornerRadius: 50 }),
      textNode('确认报价', 96, 1470, 400, 100, {
        name: '按钮文字', fontSize: 30, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 2,
      }),
      textNode('DINGCARD STUDIO · 上海', 96, 1620, 800, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(muted),
      }),
    ], A4),
  ])
}
