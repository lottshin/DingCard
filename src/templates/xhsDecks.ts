// Four 3:4 carousel decks for RedNote: a how-to, a product roundup, a travel
// plan and a reading note. Each is three pages — a cover, a section page and
// an ending — plus the four layouts the editor picks by what a page holds
// (statement, list, data, closing), so a filled deck of any length still looks
// drawn for it.
//
// One builder draws all four; each style sets its own margin, type scale and
// rhythm, so no two decks share a page geometry.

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
import type { DeckLayoutId } from './types'
import { randomId } from '../uid'

const SANS = "'Noto Sans SC', sans-serif"
const SERIF = "'Noto Serif SC', serif"
const ARCHIVO = "'Archivo Black', sans-serif"

const XHS = { width: 1080, height: 1440 }
const BLEED = 16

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
    fontSize: options.fontSize ?? 40,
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

/** How one deck is drawn: its colours, type scale and the rhythm of its pages. */
interface DeckStyle {
  /** The page's side margin, in px. */
  margin: number
  /** Where the deck's own mark sits. */
  mark: string
  ink: string
  muted: string
  accent: string
  tint: string
  paper: ColorPaint
  /** A title size, and how far apart a page's points sit. */
  titleSize: number
  leadSize: number
  pitch: number
  serif?: boolean
  /** A band of colour across a page's head (a course cover, a route). */
  band?: boolean
  /** The accent bar down the page's left edge. */
  bar?: boolean
  /** Sample copy, written as a real piece of work rather than a placeholder. */
  copy: {
    cover: { mark: string; title: string; lead: string }
    section: { title: string; lead: string; points: ReadonlyArray<readonly [string, string]>; quote: string }
    ending: { title: string; body: string; list: string }
    statement: { title: string; lead: string }
    list: { title: string; lead: string; items: ReadonlyArray<readonly [string, string]> }
    data: { title: string; lead: string; rows: ReadonlyArray<readonly [string, string]> }
    closing: { title: string; body: string }
  }
}

const NUMBERED = ['一', '二', '三', '四'] as const

/** One deck's seven pages, built from its style. */
interface BuiltDeck {
  cover: () => FreeformSlide
  section: () => FreeformSlide
  ending: () => FreeformSlide
  layouts: Record<DeckLayoutId, () => FreeformSlide>
}

function buildDeck(style: DeckStyle): BuiltDeck {
  const { margin, ink, muted, accent, tint } = style
  const width = XHS.width - margin * 2
  const family = style.serif ? SERIF : SANS
  const pageMark = (numbers: string, slot: string) => textNode(numbers, width + margin - 220, 1310, 220, 44, {
    name: slot, fontSize: 22, fontFamily: ARCHIVO, letterSpacing: 2, textFill: solid(muted), align: 'right',
  })
  const head = (mark: string) => [
    ...(style.bar ? [shapeNode('rect', -BLEED, 0, margin - 56 + BLEED, XHS.height, solid(tint), { name: '侧栏' })] : []),
    ...(style.band
      ? [shapeNode('rect', -BLEED, -BLEED, XHS.width + BLEED * 2, 380, solid(tint), { name: '页头带' })]
      : []),
    textNode(mark, margin, 104, 620, 44, {
      name: '角标', fontSize: 24, letterSpacing: 6, textFill: solid(accent),
    }),
    textNode(style.mark, width + margin - 300, 104, 300, 44, {
      name: '品牌', fontSize: 20, letterSpacing: 4, textFill: solid(muted), align: 'right',
    }),
  ]

  const cover = () => slide('封面', style.paper, [
    ...head('COVER'),
    ...(style.band ? [] : [lineNode(margin, 188, width, accent, 2, { name: '顶线' })]),
    textNode(style.copy.cover.title, margin, style.band ? 216 : 240, width, 460, {
      name: '标题', fontSize: style.titleSize, fontWeight: 'bold', fontFamily: family,
      textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
    }),
    textNode(style.copy.cover.lead, margin, 760, width, 140, {
      name: '副标题', fontSize: style.leadSize, lineHeight: 1.6, textFill: solid(muted),
    }),
    shapeNode('ellipse', margin, 960, 96, 96, solid(accent), { name: '圆点' }),
    iconNode('arrow-right', margin + 28, 988, 40, '#ffffff', { strokeWidth: 2.4 }),
    textNode(style.copy.cover.mark, margin + 128, 972, width - 128, 72, {
      name: '信息一', fontSize: 28, letterSpacing: 2, textFill: solid(muted), verticalAlign: 'middle',
    }),
    lineNode(margin, 1150, width, tint, 3, { name: '分割线' }),
    pageMark('01 / 03', '页码'),
    textNode('滑动看下一页', margin, 1310, 420, 44, {
      name: '信息二', fontSize: 22, letterSpacing: 4, textFill: solid(muted),
    }),
  ])

  const section = () => slide('内页', style.paper, [
    ...head('SECTION'),
    lineNode(margin, 188, width, accent, 2, { name: '顶线' }),
    textNode(style.copy.section.title, margin, 226, width, 260, {
      name: '标题', fontSize: Math.round(style.titleSize * 0.72), fontWeight: 'bold', fontFamily: family,
      textFill: solid(ink), lineHeight: 1.24, letterSpacing: -1,
    }),
    textNode(style.copy.section.lead, margin, 500, width, 130, {
      name: '导语', fontSize: style.leadSize - 4, lineHeight: 1.6, textFill: solid(muted),
    }),
    ...style.copy.section.points.flatMap(([point, note], index) => {
      const y = 660 + index * style.pitch
      const n = NUMBERED[index]
      return [
        shapeNode('ellipse', margin, y + 4, 56, 56, solid(index === 0 ? accent : tint), { name: `序号底${n}` }),
        textNode(String(index + 1), margin, y + 4, 56, 56, {
          name: `序号${n}`, fontSize: 26, fontWeight: 'bold', fontFamily: ARCHIVO,
          textFill: solid(index === 0 ? '#ffffff' : accent), align: 'center', verticalAlign: 'middle', lineHeight: 1.2,
        }),
        textNode(point, margin + 88, y, width - 88, 72, {
          name: `要点${n}`, fontSize: 34, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.4,
        }),
        textNode(note, margin + 88, y + 70, width - 88, 52, {
          name: `说明${n}`, fontSize: 24, lineHeight: 1.5, textFill: solid(muted),
        }),
      ]
    }),
    shapeNode('rect', margin, 1180, width, 96, solid(tint), { name: '引文底', cornerRadius: 20 }),
    textNode(style.copy.section.quote, margin + 28, 1180, width - 56, 96, {
      name: '引文', fontSize: 26, lineHeight: 1.5, textFill: solid(ink), verticalAlign: 'middle',
    }),
    pageMark('02 / 03', '页码'),
  ])

  const ending = () => slide('结尾', style.paper, [
    ...head('ENDING'),
    lineNode(margin, 188, width, accent, 2, { name: '顶线' }),
    textNode(style.copy.ending.title, margin, 240, width, 300, {
      name: '标题', fontSize: style.titleSize, fontWeight: 'bold', fontFamily: family,
      textFill: solid(ink), lineHeight: 1.24, letterSpacing: -2,
    }),
    textNode(style.copy.ending.body, margin, 600, width, 200, {
      name: '正文', fontSize: style.leadSize, lineHeight: 1.7, textFill: solid(muted),
    }),
    textNode(style.copy.ending.list, margin, 860, width, 240, {
      name: '结尾清单', fontSize: 30, lineHeight: 1.9, textFill: solid(ink),
    }),
    lineNode(margin, 1150, width, tint, 3, { name: '分割线' }),
    pageMark('03 / 03', '页码'),
    textNode('收藏起来，下次直接用', margin, 1310, 520, 44, {
      name: '信息一', fontSize: 22, letterSpacing: 4, textFill: solid(muted),
    }),
  ])

  const statement = () => slide('观点', style.paper, [
    ...head('POINT'),
    ...(style.bar ? [] : [lineNode(margin, 400, width, accent, 2, { name: '顶线' })]),
    textNode(style.copy.statement.title, margin, 470, width, 320, {
      name: '标题', fontSize: Math.round(style.titleSize * 1.05), fontWeight: 'bold', fontFamily: family,
      textFill: solid(ink), lineHeight: 1.26, letterSpacing: -3,
    }),
    textNode(style.copy.statement.lead, margin, 830, width, 130, {
      name: '导语', fontSize: style.leadSize, lineHeight: 1.7, textFill: solid(muted),
    }),
    pageMark('01 / 04', '页码'),
  ])

  const list = () => slide('清单', style.paper, [
    ...head('LIST'),
    lineNode(margin, 188, width, accent, 2, { name: '顶线' }),
    textNode(style.copy.list.title, margin, 226, width, 120, {
      name: '标题', fontSize: Math.round(style.titleSize * 0.66), fontWeight: 'bold', fontFamily: family,
      textFill: solid(ink), lineHeight: 1.24,
    }),
    textNode(style.copy.list.lead, margin, 360, width, 60, {
      name: '导语', fontSize: 26, lineHeight: 1.6, textFill: solid(muted),
    }),
    ...style.copy.list.items.flatMap(([point, note], index) => {
      const n = NUMBERED[index]
      const y = 470 + index * (style.pitch - 10)
      return [
        lineNode(margin, y + (style.pitch - 10) - 12, width, tint, 2, { name: `要点线${n}` }),
        textNode(String(index + 1).padStart(2, '0'), margin, y, 90, 52, {
          name: `编号${n}`, fontSize: 28, fontFamily: ARCHIVO, textFill: solid(accent), lineHeight: 1.3,
        }),
        textNode(point, margin + 100, y - 6, width - 100, 60, {
          name: `要点${n}`, fontSize: 32, fontWeight: 'bold', textFill: solid(ink), lineHeight: 1.4,
        }),
        textNode(note, margin + 100, y + 56, width - 100, 48, {
          name: `说明${n}`, fontSize: 24, lineHeight: 1.5, textFill: solid(muted),
        }),
      ]
    }),
    pageMark('02 / 04', '页码'),
  ])

  const data = () => slide('数据', style.paper, [
    ...head('DATA'),
    lineNode(margin, 188, width, accent, 2, { name: '顶线' }),
    textNode(style.copy.data.title, margin, 226, width, 120, {
      name: '标题', fontSize: Math.round(style.titleSize * 0.66), fontWeight: 'bold', fontFamily: family,
      textFill: solid(ink), lineHeight: 1.24,
    }),
    textNode(style.copy.data.lead, margin, 360, width, 60, {
      name: '导语', fontSize: 26, lineHeight: 1.6, textFill: solid(muted),
    }),
    ...style.copy.data.rows.flatMap(([value, label], index) => {
      const n = NUMBERED[index]
      const y = 490 + index * 250
      return [
        shapeNode('rect', margin, y, width, 210, solid(tint), { name: `数据底${n}`, cornerRadius: 24 }),
        textNode(value, margin + 36, y + 30, 420, 110, {
          name: `信息${n}`, fontSize: 88, fontFamily: ARCHIVO, textFill: solid(accent), lineHeight: 1.2,
        }),
        textNode(label, margin + 36, y + 140, width - 72, 52, {
          name: `标签${n}`, fontSize: 26, lineHeight: 1.5, textFill: solid(ink),
        }),
      ]
    }),
    pageMark('03 / 04', '页码'),
  ])

  const closing = () => slide('收尾', style.paper, [
    ...head('END'),
    textNode(style.copy.closing.title, margin, 560, width, 300, {
      name: '标题', fontSize: Math.round(style.titleSize * 0.9), fontWeight: 'bold', fontFamily: family,
      textFill: solid(ink), lineHeight: 1.3, letterSpacing: -2,
    }),
    textNode(style.copy.closing.body, margin, 900, width, 130, {
      name: '正文', fontSize: style.leadSize, lineHeight: 1.7, textFill: solid(muted),
    }),
    pageMark('04 / 04', '页码'),
  ])

  return { cover, section, ending, layouts: { statement, list, data, closing } }
}

// ---------------------------------------------------------------------------
// The four decks.
// ---------------------------------------------------------------------------

export const XHS_HOWTO = buildDeck({
  margin: 88,
  mark: 'DINGCARD · 教程',
  ink: '#0f172a',
  muted: '#475569',
  accent: '#1d4ed8',
  tint: '#eff6ff',
  paper: solid('#ffffff'),
  titleSize: 108,
  leadSize: 34,
  pitch: 150,
  bar: true,
  copy: {
    cover: {
      mark: '三分钟读完，照着做就行',
      title: '三个步骤\n做好一页封面',
      lead: '不用设计基础，也不用装软件。\n一部手机，十分钟。',
    },
    section: {
      title: '第二步：把字号拉开',
      lead: '一页里只用三档字号：标题、要点、注释。',
      points: [
        ['标题占到画面的三分之一', '在 1080 宽的封面上，标题大约 120px'],
        ['要点比标题小一半', '三条要点用 34px，行距 1.6 刚好透气'],
        ['注释再小一半，读不清就删', '注释只留必要的信息，比如价格和日期'],
      ],
      quote: '记不住也没关系，回头看一眼这一页。',
    },
    ending: {
      title: '照着做\n就能出图',
      body: '先做一张，再改第二张。改到第三张的时候，你会发现自己已经有手感了。',
      list: '① 定一个主角\n② 拉开三档字号\n③ 留够四边的空',
    },
    statement: {
      title: '一页只解决\n一个问题',
      lead: '读者点进来只想知道一件事，把这件事说清楚就够了。',
    },
    list: {
      title: '四个新手最常犯的错',
      lead: '每一条都配一句改法，照着改就行。',
      items: [
        ['字号全挤在中间', '标题 120、要点 34、注释 24，拉开三档'],
        ['四边贴得太满', '每边留 88px，画面立刻就松快'],
        ['一页塞三件事', '拆成三页，一页说一件'],
        ['配色超过四种', '一底色、一文字色、两个强调色就够'],
      ],
    },
    data: {
      title: '三个数字看封面',
      lead: '把数字并排放在一起，比写成一段话好读。',
      rows: [
        ['3:4', '小红书封面的标准比例'],
        ['88px', '四边最少留出的边距'],
        ['2 档', '字号之间最少的差距'],
      ],
    },
    closing: {
      title: '先做完，\n再做漂亮',
      body: '第一张一定不完美。发出去，看数据，再改第二张。',
    },
  },
})

export const XHS_ROUNDUP = buildDeck({
  margin: 96,
  mark: 'DINGCARD · 清单',
  ink: '#1d1b16',
  muted: '#6b645a',
  accent: '#b23a2b',
  tint: '#f3ebdc',
  paper: solid('#fbf7ef'),
  titleSize: 104,
  leadSize: 32,
  pitch: 160,
  band: true,
  copy: {
    cover: {
      mark: '六件用了一年的东西',
      title: '今年的\n好物清单',
      lead: '都是自己花钱买的，\n不带任何广告。',
    },
    section: {
      title: '第二件：用了就回不去',
      lead: '这一件是今年最想推荐给朋友的。',
      points: [
        ['先说价格，再说理由', '129 元，用了十四个月还没坏'],
        ['缺点也写出来，才可信', '噪音比想象中大，夜里不太适合'],
        ['给出替代方案，别硬推', '预算紧的话，上一代也够用'],
      ],
      quote: '只写自己用过的，就不会写错。',
    },
    ending: {
      title: '清单写完了',
      body: '这些东西都在用，也都还在买。清单会每年更新一次。',
      list: '① 先看价格\n② 再看缺点\n③ 最后看要不要',
    },
    statement: {
      title: '便宜的东西\n要买贵的',
      lead: '每天用的东西，摊到每一天，差价几乎没有。',
    },
    list: {
      title: '挑东西的四个标准',
      lead: '按这个顺序看，基本不会买错。',
      items: [
        ['每天都会用吗', '一周用不到一次的，先别买'],
        ['坏了能不能修', '能修的，多花一半也值得'],
        ['有没有更小的', '小一号通常就够用，也更好收'],
        ['二手值不值钱', '保值的东西，试错成本更低'],
      ],
    },
    data: {
      title: '一年的账单',
      lead: '把花在「每天都用」上的钱算清楚。',
      rows: [
        ['¥ 1,240', '今年买的三件日用品'],
        ['320 天', '它们被真正用到的天数'],
        ['¥ 3.9', '摊到每天不到四块钱'],
      ],
    },
    closing: {
      title: '少买一点，\n买好一点',
      body: '清单不是为了让你多买，是为了让你少买错。',
    },
  },
})

export const XHS_TRAVEL = buildDeck({
  margin: 88,
  mark: 'DINGCARD · 攻略',
  ink: '#0c4a6e',
  muted: '#475569',
  accent: '#0369a1',
  tint: '#e0f2fe',
  paper: stopsPaint([[0, '#eff6ff'], [1, '#dbeafe']], 160),
  titleSize: 112,
  leadSize: 34,
  pitch: 148,
  band: true,
  bar: true,
  copy: {
    cover: {
      mark: '三天两夜，人均 800',
      title: '去山里\n住两个晚上',
      lead: '从城里出发两小时，\n有一间看得见雾的房间。',
    },
    section: {
      title: '第二天：走到水边',
      lead: '上午走路，下午泡茶，晚上看星星。',
      points: [
        ['路线：从民宿出发 4 公里', '全程有路牌，跟着溪水走就不会错'],
        ['台阶多，穿防滑的鞋', '石头上有青苔，雨天更滑'],
        ['水边风大，带一件外套', '太阳一落，温度掉得比城里快'],
      ],
      quote: '走不动就回头，风景不会跑。',
    },
    ending: {
      title: '下次\n还想去',
      body: '这趟花的钱不多，睡得很好。回程的路上就把下一次订好了。',
      list: '① 订房要早\n② 走路要慢\n③ 留半天什么都不做',
    },
    statement: {
      title: '住得远一点，\n才看得见山',
      lead: '离景区四公里的民宿，便宜一半，安静十倍。',
    },
    list: {
      title: '出发前要定的四件事',
      lead: '这四件定完，剩下的现场再说。',
      items: [
        ['住两晚，别住一晚', '路上两小时，来一次不容易'],
        ['把晚饭订上', '山里馆子关门早，八点就没了'],
        ['带现金一百', '有一家小店不收手机支付'],
        ['留半天什么都不做', '这半天通常是最好的半天'],
      ],
    },
    data: {
      title: '这趟花了多少',
      lead: '两个人三天两夜，全部算进去。',
      rows: [
        ['¥ 800', '人均全部花费'],
        ['6 小时', '真正在路上的时间'],
        ['2 晚', '同一间看得见雾的房间'],
      ],
    },
    closing: {
      title: '山还在那里，\n不用急着一次走完',
      body: '留一点没去的地方，下次才有理由再来。',
    },
  },
})

export const XHS_READING = buildDeck({
  margin: 92,
  mark: 'DINGCARD · 读书',
  ink: '#26221c',
  muted: '#6d6557',
  accent: '#8c5a2b',
  tint: '#efe7d8',
  paper: solid('#faf6ee'),
  titleSize: 100,
  leadSize: 32,
  pitch: 156,
  serif: true,
  band: true,
  copy: {
    cover: {
      mark: '这一本读了三个晚上',
      title: '一本书\n和它的三句话',
      lead: '读完之后，\n我在扉页上写下这三句。',
    },
    section: {
      title: '第一个观点：慢一点',
      lead: '作者用了整整一章讲这件事，我只留一句。',
      points: [
        ['慢不是拖延，是留出判断的时间', '他写自己如何在会议室里沉默三分钟'],
        ['把决定推到明天，多半是更对的', '很多急事，过一夜就不急了'],
        ['快是一种能力，慢是一种选择', '能快而选择慢，才叫从容'],
      ],
      quote: '“把时间还给自己，事情才开始属于你。”',
    },
    ending: {
      title: '合上\n这本书',
      body: '书不厚，读起来不快。合上的时候，房间里刚好暗下来。',
      list: '① 一天读二十页\n② 读完立刻写下三句\n③ 过一周再翻一次',
    },
    statement: {
      title: '读到一半，\n先合上',
      lead: '合上书想一想，刚才那一段到底在说什么。想不起来就回头再读。',
    },
    list: {
      title: '四个做笔记的习惯',
      lead: '抄下来不算懂，写自己的话才算。',
      items: [
        ['只抄一句原文', '整段照抄，等于没读'],
        ['用自己的话写一遍', '写不出来，就是没懂'],
        ['写下当时在想什么', '过一年再翻，最有意思的是这一句'],
        ['一周后回头看', '还想得起来的，才是真的留下来'],
      ],
    },
    data: {
      title: '这三个晚上',
      lead: '把读书的时间也算成数字。',
      rows: [
        ['3 晚', '读完这本书用的时间'],
        ['20 页', '每晚会读的页数'],
        ['12 句', '最后留下的笔记'],
      ],
    },
    closing: {
      title: '书是读完的，\n不是翻完的',
      body: '慢慢读，把读过的留在身上，比读完多少本重要。',
    },
  },
})

export function createXhsHowtoDocument(): FreeformDocument {
  const deck = XHS_HOWTO
  return documentFromSlides([deck.cover(), deck.section(), deck.ending()])
}

export function createXhsRoundupDocument(): FreeformDocument {
  const deck = XHS_ROUNDUP
  return documentFromSlides([deck.cover(), deck.section(), deck.ending()])
}

export function createXhsTravelDocument(): FreeformDocument {
  const deck = XHS_TRAVEL
  return documentFromSlides([deck.cover(), deck.section(), deck.ending()])
}

export function createXhsReadingDocument(): FreeformDocument {
  const deck = XHS_READING
  return documentFromSlides([deck.cover(), deck.section(), deck.ending()])
}
