// Life-event templates: the cards a family or a class sends round — a baby's
// first month, a new flat, a graduation, a lantern-festival fair, Mother's Day
// and a pet looking for a home. Warm paper tones, one big display line and a
// line icon or two; nothing photographic is required.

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

const XHS = { width: 1080, height: 1440 }
const SQUARE = { width: 1080, height: 1080 }
const STORY = { width: 1080, height: 1920 }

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

function pathNode(
  d: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: { name?: string; stroke?: string; strokeWidth?: number; opacity?: number; cap?: 'round' | 'butt' | 'square' } = {},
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
    ...(options.cap ? { cap: options.cap } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
  }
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
// 31. 满月喜宴 — a first-month card: the name, the date, where to come.
// ---------------------------------------------------------------------------

export function createBabyMonthDocument(): FreeformDocument {
  const ink = '#831843'
  const rose = '#be185d'
  const soft = '#9d174d'
  const rows: Array<[string, string, string]> = [
    ['map-pin', '城南酒楼 3 楼百合厅', '信息一'],
    ['clock', '11:30 入席，12:00 开席', '信息二'],
    ['gift', '到场即为祝福，不用带礼', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fff1f5'], [1, '#ffe4ec']], 150), [
      shapeNode('ellipse', 700, 160, 300, 300, { type: 'transparent' }, { name: '圆框', stroke: '#f9a8c4', strokeWidth: 3 }),
      iconNode('heart', 812, 268, 76, rose, { strokeWidth: 1.6 }),
      shapeNode('rect', 88, 96, 240, 64, solid(rose), { name: '角标底', cornerRadius: 32 }),
      textNode('满月宴', 88, 96, 240, 64, {
        name: '角标', fontSize: 28, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('小满\n满月了', 88, 200, 620, 300, {
        name: '标题', fontSize: 120, fontWeight: 'bold', fontFamily: SERIF, textFill: solid(ink), lineHeight: 1.2, letterSpacing: 2,
      }),
      textNode('2025.12.20 · 星期六', 88, 530, 904, 56, {
        name: '副标题', fontSize: 34, letterSpacing: 4, textFill: solid(soft), lineHeight: 1.4,
      }),
      lineNode(88, 620, 904, '#f9a8c4', 2, { name: '分隔线' }),
      ...rows.flatMap(([icon, label, slot], index) => {
        const y = 660 + index * 80
        return [
          iconNode(icon, 88, y + 6, 32, soft),
          textNode(label, 140, y, 852, 56, {
            name: slot, fontSize: 28, lineHeight: 1.5, textFill: solid(ink),
          }),
        ]
      }),
      textNode('@叮卡一家', 88, 950, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(soft),
      }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 32. 乔迁之喜 — a vertical title, the new address, a seal.
// ---------------------------------------------------------------------------

export function createHousewarmingDocument(): FreeformDocument {
  const ink = '#7c2d12'
  const red = '#b91c1c'
  const rows: Array<[string, string, string]> = [
    ['calendar', '12 月 20 日 · 周六下午', '信息一'],
    ['house', '城南路 88 号 3 单元 502', '信息二'],
    ['phone', '131-0000-0000', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fdf6ee'], [1, '#f7e9d5']], 160), [
      shapeNode('rect', 88, 120, 180, 60, solid(red), { name: '角标底', cornerRadius: 30 }),
      textNode('乔迁', 88, 120, 180, 60, {
        name: '角标', fontSize: 26, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 6,
      }),
      lineNode(88, 244, 904, '#d9bd9a', 2, { name: '顶线' }),
      textNode('乔迁之喜', 720, 280, 160, 720, {
        name: '标题', fontSize: 104, fontFamily: SERIF, textFill: solid(red),
        vertical: true, lineHeight: 1.06, letterSpacing: 10,
      }),
      textNode('择日不如撞日，\n来新家坐坐，喝杯茶。', 88, 320, 560, 220, {
        name: '副标题', fontSize: 32, lineHeight: 1.7, textFill: solid(ink),
      }),
      ...rows.flatMap(([icon, label, slot], index) => {
        const y = 640 + index * 120
        return [
          iconNode(icon, 88, y + 8, 36, '#9a3412'),
          textNode(label, 148, y, 520, 60, {
            name: slot, fontSize: 28, lineHeight: 1.5, textFill: solid(ink),
          }),
          ...(index < 2 ? [lineNode(88, y + 86, 560, '#e7d6bf', 2, { name: `线${['一', '二'][index]}`, dash: 5 })] : []),
        ]
      }),
      textNode('新家不大，坐得下你。', 88, 1060, 560, 56, {
        name: '正文', fontSize: 28, lineHeight: 1.5, textFill: solid('#9a3412'),
      }),
      shapeNode('rect', 700, 1108, 144, 144, { type: 'transparent' }, {
        name: '印章底', stroke: red, strokeWidth: 6, cornerRadius: 6,
      }),
      textNode('叮卡', 700, 1108, 144, 144, {
        name: '品牌', fontSize: 44, fontFamily: SERIF, textFill: solid(red),
        align: 'center', verticalAlign: 'middle', lineHeight: 1.4, letterSpacing: 6,
      }),
    ], XHS),
  ])
}

// ---------------------------------------------------------------------------
// 33. 毕业季 — the cap drawn in line, the class and the time under it.
// ---------------------------------------------------------------------------

export function createGraduationDocument(): FreeformDocument {
  const ink = '#1e3a8a'
  const blue = '#1d4ed8'
  const rows: Array<[string, string, string]> = [
    ['calendar', '6 月 28 日 · 上午 9:00', '信息一'],
    ['map-pin', '学校礼堂 · 二楼', '信息二'],
    ['user', '穿学士服，提前 30 分钟到', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#eff6ff'], [1, '#dbeafe']], 150), [
      shapeNode('rect', 88, 108, 240, 60, solid(blue), { name: '角标底', cornerRadius: 30 }),
      textNode('2025 届', 88, 108, 240, 60, {
        name: '角标', fontSize: 26, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      pathNode('M 20 60 L 160 16 L 300 60 L 160 104 Z M 60 78 V 138 Q 160 180 260 138 V 78', 660, 150, 320, 190, {
        name: '学士帽', stroke: ink, strokeWidth: 6, cap: 'round',
      }),
      textNode('我们\n毕业了', 88, 240, 620, 300, {
        name: '标题', fontSize: 124, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.2, letterSpacing: -3,
      }),
      textNode('城南中学 · 高三 2 班', 88, 570, 904, 56, {
        name: '副标题', fontSize: 32, letterSpacing: 2, textFill: solid('#1e40af'), lineHeight: 1.4,
      }),
      lineNode(88, 660, 904, '#bfdbfe', 2, { name: '分隔线' }),
      ...rows.flatMap(([icon, label, slot], index) => {
        const y = 700 + index * 84
        return [
          iconNode(icon, 88, y + 6, 32, blue),
          textNode(label, 140, y, 852, 56, {
            name: slot, fontSize: 28, lineHeight: 1.5, textFill: solid(ink),
          }),
        ]
      }),
      textNode('来和张老师合张影吧。', 88, 1010, 904, 56, {
        name: '正文', fontSize: 30, lineHeight: 1.5, textFill: solid('#1e40af'),
      }),
      textNode('@叮卡同学', 88, 1260, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid('#3b82f6'),
      }),
    ], XHS),
  ])
}

// ---------------------------------------------------------------------------
// 34. 元宵灯会 — three lanterns, the date, and one riddle to bring people in.
// ---------------------------------------------------------------------------

export function createLanternFestivalDocument(): FreeformDocument {
  const gold = '#fbbf24'
  const ink = '#fef3c7'
  const lanterns: Array<[number, number]> = [
    [140, 300],
    [420, 220],
    [700, 320],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#7f1d1d'], [1, '#3f0a0a']], 165), [
      ...lanterns.flatMap(([x, y], index) => [
        lineNode(x + 50, y - 36, 60, gold, 2, { rotation: 90, name: `灯线${['一', '二', '三'][index]}` }),
        shapeNode('ellipse', x, y, 160, 190, solid(['#dc2626', '#b91c1c', '#ef4444'][index]), {
          name: `灯笼${['一', '二', '三'][index]}`, opacity: 0.92,
        }),
        lineNode(x + 50, y + 214, 60, gold, 2, { rotation: 90, name: `灯坠${['一', '二', '三'][index]}` }),
      ]),
      shapeNode('rect', 88, 620, 280, 72, solid(gold), { name: '角标底', cornerRadius: 36 }),
      textNode('元宵灯会', 88, 620, 280, 72, {
        name: '角标', fontSize: 30, fontWeight: 'bold', textFill: solid('#7f1d1d'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('正月十五\n来看灯', 88, 740, 904, 320, {
        name: '标题', fontSize: 120, fontWeight: 'bold', fontFamily: SERIF, textFill: solid(ink), lineHeight: 1.24, letterSpacing: 4,
      }),
      textNode('城南公园 · 18:00 开始 · 免费入场', 88, 1100, 904, 56, {
        name: '副标题', fontSize: 30, letterSpacing: 2, textFill: solid(gold), lineHeight: 1.4,
      }),
      shapeNode('rect', 88, 1200, 904, 300, solid('#4c1010'), {
        name: '谜面卡', cornerRadius: 28, stroke: '#9a3412', strokeWidth: 2,
      }),
      textNode('猜中一条，送一盏小灯', 128, 1244, 824, 48, {
        name: '正文', fontSize: 26, letterSpacing: 2, textFill: solid(gold),
      }),
      textNode('白天一起走，晚上一起亮\n（打一物）', 128, 1310, 824, 160, {
        name: '信息一', fontSize: 34, lineHeight: 1.6, textFill: solid(ink),
      }),
      shapeNode('rect', 88, 1580, 904, 124, solid(gold), { name: '按钮底板', cornerRadius: 62 }),
      textNode('报名来看灯', 88, 1580, 904, 124, {
        name: '按钮文字', fontSize: 40, fontWeight: 'bold', textFill: solid('#7f1d1d'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('@叮卡灯会', 88, 1750, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 4, textFill: solid(gold),
      }),
    ], STORY),
  ])
}

// ---------------------------------------------------------------------------
// 35. 母亲节 — a drawn flower, one line to her.
// ---------------------------------------------------------------------------

export function createMothersDayDocument(): FreeformDocument {
  const ink = '#9d174d'
  const soft = '#db2777'
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#fff7f9'], [1, '#ffe9f0']], 150), [
      iconNode('flower-2', 700, 120, 220, '#f9a8c4', { strokeWidth: 1.4, opacity: 0.95 }),
      shapeNode('rect', 88, 108, 240, 60, solid(soft), { name: '角标底', cornerRadius: 30 }),
      textNode('母亲节', 88, 108, 240, 60, {
        name: '角标', fontSize: 26, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 4,
      }),
      textNode('妈妈，\n节日快乐', 88, 210, 780, 320, {
        name: '标题', fontSize: 124, fontFamily: SERIF, textFill: solid(ink), lineHeight: 1.2, letterSpacing: 2,
      }),
      lineNode(88, 570, 904, '#f9a8c4', 2, { name: '分隔线' }),
      textNode('谢谢你把我养大，也谢谢你做自己。', 88, 612, 904, 120, {
        name: '正文', fontSize: 34, lineHeight: 1.7, textFill: solid(ink),
      }),
      iconNode('heart', 88, 830, 56, soft, { strokeWidth: 1.8 }),
      textNode('@叮卡 · 写给妈妈', 160, 838, 704, 48, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(soft),
      }),
      textNode('今天的花，我买给你', 88, 940, 904, 56, {
        name: '信息一', fontSize: 26, lineHeight: 1.5, textFill: solid('#be185d'),
      }),
    ], SQUARE),
  ])
}

// ---------------------------------------------------------------------------
// 36. 宠物领养 — who it is, how it lives, and how to take it home.
// ---------------------------------------------------------------------------

export function createPetAdoptionDocument(): FreeformDocument {
  const ink = '#14532d'
  const green = '#15803d'
  const muted = '#4b5563'
  const rows: Array<[string, string, string]> = [
    ['heart', '性格：亲人，不怕生', '信息一'],
    ['leaf', '习惯：会用猫砂，不拆家', '信息二'],
    ['phone', '领养联系：131-0000-0000', '信息三'],
  ]
  return documentFromSlides([
    slide('海报', stopsPaint([[0, '#f0fdf4'], [1, '#ffffff']], 160), [
      shapeNode('ellipse', 680, 140, 300, 300, solid('#dcfce7'), { name: '头像底' }),
      shapeNode('ellipse', 786, 282, 88, 76, solid('#16a34a'), { name: '脚掌' }),
      shapeNode('ellipse', 738, 206, 46, 54, solid('#16a34a'), { name: '指一' }),
      shapeNode('ellipse', 792, 190, 46, 54, solid('#16a34a'), { name: '指二' }),
      shapeNode('ellipse', 846, 206, 46, 54, solid('#16a34a'), { name: '指三' }),
      shapeNode('rect', 88, 108, 190, 60, solid(green), { name: '角标底', cornerRadius: 30 }),
      textNode('领养', 88, 108, 190, 60, {
        name: '角标', fontSize: 26, fontWeight: 'bold', textFill: solid('#ffffff'), align: 'center', verticalAlign: 'middle', letterSpacing: 6,
      }),
      textNode('它叫\n豆包', 88, 210, 600, 300, {
        name: '标题', fontSize: 124, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.2, letterSpacing: -2,
      }),
      textNode('两岁 · 已绝育 · 疫苗齐全', 88, 540, 904, 56, {
        name: '副标题', fontSize: 30, letterSpacing: 2, textFill: solid(muted), lineHeight: 1.4,
      }),
      lineNode(88, 630, 904, '#bbf7d0', 2, { name: '分隔线' }),
      ...rows.flatMap(([icon, label, slot], index) => {
        const y = 670 + index * 84
        return [
          iconNode(icon, 88, y + 6, 32, green),
          textNode(label, 140, y, 852, 56, {
            name: slot, fontSize: 28, lineHeight: 1.5, textFill: solid(ink),
          }),
        ]
      }),
      textNode('它会在门口等你，也会在你难过的时候\n趴在脚边，什么都不问。', 88, 960, 904, 160, {
        name: '正文', fontSize: 32, lineHeight: 1.7, textFill: solid(muted),
      }),
      textNode('@叮卡之家 · 免费领养', 88, 1240, 704, 44, {
        name: '品牌', fontSize: 24, letterSpacing: 2, textFill: solid(green),
      }),
    ], XHS),
  ])
}
