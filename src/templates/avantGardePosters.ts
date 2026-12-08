// Six vector posters with distinct material and typography directions.
// Every layer stays editable in the freeform canvas.

import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import type {
  BlendMode,
  ColorPaint,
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

const SANS = "'Noto Sans SC', sans-serif"
const SERIF = "'Noto Serif SC', serif"
const DISPLAY = "'Archivo Black', sans-serif"
const PLAYFAIR = "'Playfair Display', serif"
const BRUSH = "'Ma Shan Zheng', cursive"

const solid = (color: string): ColorPaint => ({ type: 'solid', color })
const linear = (stops: Array<[number, string]>, angle: number): ColorPaint => ({
  type: 'linear-gradient',
  stops: stops.map(([offset, color]) => ({ offset, color })),
  angle,
})
const radial = (stops: Array<[number, string]>): ColorPaint => ({
  type: 'radial-gradient',
  stops: stops.map(([offset, color]) => ({ offset, color })),
})

function textNode(
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: Partial<Pick<FreeformTextElement,
    'fontSize' | 'fontFamily' | 'textFill' | 'align' | 'fontWeight' | 'rotation' | 'name'
    | 'lineHeight' | 'letterSpacing' | 'italic' | 'vertical' | 'opacity' | 'shadow'
    | 'blendMode' | 'effect' | 'verticalAlign' | 'stroke' | 'strokeWidth' | 'filter'
  >> = {},
): FreeformTextElement {
  return {
    id: randomId(),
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
    fontSize: options.fontSize ?? 36,
    fontFamily: options.fontFamily ?? SANS,
    textFill: options.textFill ?? solid('#14161b'),
    align: options.align ?? 'left',
    fontWeight: options.fontWeight ?? 'normal',
    ...(options.lineHeight !== undefined ? { lineHeight: options.lineHeight } : {}),
    ...(options.letterSpacing !== undefined ? { letterSpacing: options.letterSpacing } : {}),
    ...(options.italic ? { italic: true } : {}),
    ...(options.vertical ? { vertical: true } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
    ...(options.effect ? { effect: { ...options.effect } } : {}),
    ...(options.verticalAlign ? { verticalAlign: options.verticalAlign } : {}),
    ...(options.stroke !== undefined ? { stroke: options.stroke } : {}),
    ...(options.strokeWidth !== undefined ? { strokeWidth: options.strokeWidth } : {}),
    ...(options.filter ? { filter: { ...options.filter } } : {}),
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
    strokeDash?: number
    cornerRadius?: number
    opacity?: number
    shadow?: ShadowPaint
    filter?: SceneFilter
    blendMode?: BlendMode
    flipX?: boolean
    flipY?: boolean
  } = {},
): FreeformSceneNode {
  return {
    id: randomId(),
    name: options.name ?? '色块',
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
    ...(options.strokeDash !== undefined ? { strokeDash: options.strokeDash } : {}),
    ...(options.cornerRadius !== undefined ? { cornerRadius: options.cornerRadius } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.filter ? { filter: { ...options.filter } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
    ...(options.flipX ? { flipX: true } : {}),
    ...(options.flipY ? { flipY: true } : {}),
  }
}

function lineNode(
  x: number,
  y: number,
  width: number,
  stroke: string,
  strokeWidth = 2,
  options: { name?: string; rotation?: number; dash?: number; opacity?: number; cap?: 'butt' | 'round' | 'square' } = {},
): FreeformSceneNode {
  const height = Math.max(8, strokeWidth * 2)
  return {
    id: randomId(),
    name: options.name ?? '分割线',
    locked: false,
    hidden: false,
    type: 'line',
    lineKind: 'line',
    x,
    y: y - height / 2,
    width,
    height,
    rotation: options.rotation ?? 0,
    scale: 1,
    stroke,
    strokeWidth,
    cap: options.cap ?? 'butt',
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
  options: {
    name?: string
    stroke?: string
    strokeWidth?: number
    opacity?: number
    filter?: SceneFilter
    blendMode?: BlendMode
    rotation?: number
    shadow?: ShadowPaint
    fillRule?: 'nonzero' | 'evenodd'
    cap?: 'round' | 'butt' | 'square'
    join?: 'round' | 'miter' | 'bevel'
    flipX?: boolean
    flipY?: boolean
  } = {},
): FreeformSceneNode {
  return {
    id: randomId(),
    name: options.name ?? '矢量图形',
    locked: false,
    hidden: false,
    type: 'path',
    x,
    y,
    width,
    height,
    rotation: options.rotation ?? 0,
    scale: 1,
    d,
    viewBox: { x: 0, y: 0, width: viewBox[0], height: viewBox[1] },
    fill,
    stroke: options.stroke ?? '#18181b',
    strokeWidth: options.strokeWidth ?? 0,
    cap: options.cap ?? 'round',
    join: options.join ?? 'round',
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.filter ? { filter: { ...options.filter } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.fillRule ? { fillRule: options.fillRule } : {}),
    ...(options.flipX ? { flipX: true } : {}),
    ...(options.flipY ? { flipY: true } : {}),
  }
}

function makeSlide(
  name: string,
  width: number,
  height: number,
  background: SlideBackground,
  nodes: FreeformSceneNode[],
): FreeformSlide {
  return { id: randomId(), name, width, height, background, nodes }
}

function buildDoc(slide: FreeformSlide): FreeformDocument {
  return normalizeFreeformDocumentV44({
    documentVersion: 44,
    activeSlideId: slide.id,
    slides: [slide],
  })!
}

function archPath(width: number, height: number): string {
  const radius = width / 2
  return `M 0 ${height} L 0 ${radius} A ${radius} ${radius} 0 0 1 ${width} ${radius} L ${width} ${height} Z`
}

function labelValueRows(
  rows: ReadonlyArray<readonly [string, string, string]>,
  x: number,
  y: number,
  width: number,
  rowHeight: number,
  ink: string,
  accent: string,
  ruleOffset = 62,
): FreeformSceneNode[] {
  const labelWidth = 150
  return rows.flatMap(([label, value, name], index) => {
    const top = y + index * rowHeight
    return [
      textNode(label, x, top, labelWidth, 42, {
        name: `标签${name}`,
        fontSize: 24,
        fontWeight: 'bold',
        letterSpacing: 3,
        textFill: solid(accent),
      }),
      textNode(value, x + labelWidth + 24, top - 4, width - labelWidth - 24, 52, {
        name: `信息${name}`,
        fontSize: 30,
        fontWeight: 'bold',
        textFill: solid(ink),
      }),
      ...(index < rows.length - 1
        ? [lineNode(x, top + ruleOffset, width, ink, 1, { name: `信息线${name}`, opacity: 0.24 })]
        : []),
    ]
  })
}

/**
 * 1. Acid Bloom — a synthetic flower built from iridescent vector petals.
 * 1080 × 1080. The flower is the artwork; the typography sits under it like a
 * specimen caption instead of fighting for the centre.
 */
export function createAcidBloomDocument(): FreeformDocument {
  const chrome = linear([[0, '#f8fbff'], [0.2, '#9ca3ff'], [0.43, '#f9d5ff'], [0.62, '#77f7d4'], [0.82, '#8b5cf6'], [1, '#e9fbff']], 120)
  const chromeAlt = linear([[0, '#d8ff5f'], [0.26, '#f7f2ff'], [0.52, '#ff7ae5'], [0.76, '#6ee7ff'], [1, '#8b5cf6']], 35)
  const centerX = 540
  const centerY = 438
  const petals = Array.from({ length: 10 }, (_, index) => {
    const angle = index * 36
    const radians = (angle * Math.PI) / 180
    const distance = 126
    const petalX = centerX + Math.cos(radians) * distance - 92
    const petalY = centerY + Math.sin(radians) * distance - 184
    return shapeNode('ellipse', petalX, petalY, 184, 368, index % 2 === 0 ? chrome : chromeAlt, {
      name: `液态花瓣${index + 1}`,
      rotation: angle + 90,
      opacity: 0.93,
      blendMode: 'screen',
      shadow: { color: index % 2 === 0 ? '#7c3aed' : '#22d3ee', blur: 28, offsetX: 0, offsetY: 0 },
    })
  })
  const innerPetals = Array.from({ length: 6 }, (_, index) => {
    const angle = index * 60 + 30
    const radians = (angle * Math.PI) / 180
    return shapeNode('ellipse', centerX + Math.cos(radians) * 54 - 48, centerY + Math.sin(radians) * 54 - 96, 96, 192, chromeAlt, {
      name: `内层花瓣${index + 1}`,
      rotation: angle + 90,
      opacity: 0.9,
      blendMode: 'screen',
    })
  })

  const slide = makeSlide('海报', 1080, 1080, linear([[0, '#07060c'], [0.52, '#160a25'], [1, '#05070b']], 160), [
    shapeNode('ellipse', 230, 110, 620, 620, radial([[0, '#7c3aed'], [0.42, '#4c1d95'], [1, '#07060c']]), {
      name: '紫色光晕',
      filter: { blur: 60 },
      opacity: 0.72,
      blendMode: 'screen',
    }),
    shapeNode('ellipse', 70, 250, 440, 440, radial([[0, '#06b6d4'], [0.5, '#0e7490'], [1, '#07060c']]), {
      name: '青色光晕',
      filter: { blur: 54 },
      opacity: 0.48,
      blendMode: 'screen',
    }),
    shapeNode('ellipse', 590, 230, 430, 430, radial([[0, '#ec4899'], [0.5, '#9d174d'], [1, '#07060c']]), {
      name: '品红光晕',
      filter: { blur: 58 },
      opacity: 0.5,
      blendMode: 'screen',
    }),
    textNode('SYNTHETIC BOTANY', 64, 54, 520, 34, {
      name: '英文眉标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#d8ff5f'),
    }),
    textNode('NO. 07', 736, 54, 280, 34, {
      name: '标本编号',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#f5f3ff'),
    }),
    lineNode(64, 102, 952, '#f5f3ff', 1, { name: '顶线', opacity: 0.35 }),
    ...petals,
    ...innerPetals,
    shapeNode('ellipse', centerX - 78, centerY - 78, 156, 156, radial([[0, '#ffffff'], [0.22, '#e8fbff'], [0.52, '#a78bfa'], [1, '#312e81']]), {
      name: '花心',
      shadow: { color: '#c4b5fd', blur: 34, offsetX: 0, offsetY: 0 },
    }),
    shapeNode('ellipse', centerX - 26, centerY - 30, 52, 52, solid('#0b0714'), {
      name: '花瞳',
    }),
    pathNode('M 540 116 L 540 176 M 540 700 L 540 756 M 218 438 L 278 438 M 802 438 L 862 438', 0, 0, 1080, 1080, [1080, 1080], { type: 'transparent' }, {
      name: '标本准星',
      stroke: '#e9fbff',
      strokeWidth: 1.5,
      opacity: 0.42,
    }),
    textNode('ACID', 64, 736, 360, 70, {
      name: '英文标题一',
      fontSize: 68,
      fontFamily: DISPLAY,
      letterSpacing: -2,
      textFill: solid('#f8fafc'),
    }),
    textNode('BLOOM', 58, 810, 964, 158, {
      name: '英文标题二',
      fontSize: 154,
      fontFamily: DISPLAY,
      letterSpacing: -7,
      textFill: solid('#f4f0ff'),
    }),
    textNode('酸性绽放', 64, 978, 500, 54, {
      name: '标题',
      fontSize: 42,
      fontFamily: SERIF,
      fontWeight: 'bold',
      letterSpacing: 8,
      textFill: solid('#f8fafc'),
    }),
    textNode('合成植物展 · 11.08—12.14', 590, 978, 426, 54, {
      name: '副标题',
      fontSize: 23,
      align: 'right',
      verticalAlign: 'middle',
      textFill: solid('#d8ff5f'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 2. Cyanotype Flora — a sun-print herbarium on Prussian blue.
 * 1080 × 1920. Botanical silhouettes and veins are paths, not an image.
 */
export function createCyanotypeFloraDocument(): FreeformDocument {
  const leaf = 'M 540 806 C 454 724 408 616 430 500 C 450 398 520 312 604 250 C 690 326 746 420 728 520 C 712 624 642 728 540 806 Z'
  const leafVeins = [
    'M 540 806 C 548 650 574 472 604 250',
    'M 548 686 C 490 650 464 594 452 538',
    'M 558 622 C 624 590 662 540 680 486',
    'M 570 550 C 522 516 500 466 494 420',
    'M 582 482 C 636 454 668 412 682 366',
    'M 592 414 C 556 386 540 350 536 314',
  ].join(' ')
  // Organic curved botanical fern frond drawn in the same 1:1 840×840 specimen space
  const fernStem = 'M 218 712 C 254 570 318 424 446 248'
  const fernPinnae: string[] = []
  for (let index = 0; index < 9; index += 1) {
    const t = (index + 0.6) / 9.8
    // Cubic Bézier point + tangent along fernStem: P0(218,712), P1(254,570), P2(318,424), P3(446,248)
    const u = 1 - t
    const sx = u * u * u * 218 + 3 * u * u * t * 254 + 3 * u * t * t * 318 + t * t * t * 446
    const sy = u * u * u * 712 + 3 * u * u * t * 570 + 3 * u * t * t * 424 + t * t * t * 248
    const tx = 3 * u * u * (254 - 218) + 6 * u * t * (318 - 254) + 3 * t * t * (446 - 318)
    const ty = 3 * u * u * (570 - 712) + 6 * u * t * (424 - 570) + 3 * t * t * (248 - 424)
    const tLen = Math.hypot(tx, ty)
    const ux = tx / tLen
    const uy = ty / tLen
    // Left and right normals along the arching frond
    const nx = -uy
    const ny = ux
    const envelope = Math.sin(t * Math.PI * 0.88 + 0.18)
    const len = 112 * envelope + 24
    const w = 13 * envelope + 4.5
    for (const side of [-1, 1] as const) {
      const dx = (nx * side * 0.88 + ux * 0.48)
      const dy = (ny * side * 0.88 + uy * 0.48)
      const dLen = Math.hypot(dx, dy)
      const bx = dx / dLen
      const by = dy / dLen
      const px = -by * side
      const py = bx * side
      const tipX = sx + bx * len
      const tipY = sy + by * len
      const c1x = sx + bx * (len * 0.35) + px * w
      const c1y = sy + by * (len * 0.35) + py * w
      const c2x = sx + bx * (len * 0.72) + px * (w * 0.55)
      const c2y = sy + by * (len * 0.72) + py * (w * 0.55)
      const c3x = sx + bx * (len * 0.68) - px * (w * 0.45)
      const c3y = sy + by * (len * 0.68) - py * (w * 0.45)
      const c4x = sx + bx * (len * 0.28) - px * (w * 0.65)
      const c4y = sy + by * (len * 0.28) - py * (w * 0.65)
      fernPinnae.push(
        `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} C ${c3x.toFixed(1)} ${c3y.toFixed(1)} ${c4x.toFixed(1)} ${c4y.toFixed(1)} ${sx.toFixed(1)} ${sy.toFixed(1)} Z`,
      )
    }
  }
  const orbit = 'M 190 610 A 350 350 0 1 1 890 610 A 350 350 0 1 1 190 610 Z'
  const tickMarks = Array.from({ length: 48 }, (_, index) => {
    const angle = (index * Math.PI * 2) / 48
    const inner = index % 4 === 0 ? 322 : 334
    const x1 = 540 + Math.cos(angle) * inner
    const y1 = 610 + Math.sin(angle) * inner
    const x2 = 540 + Math.cos(angle) * 346
    const y2 = 610 + Math.sin(angle) * 346
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`
  }).join(' ')

  const slide = makeSlide('海报', 1080, 1920, { type: 'pattern', color: '#082f49', patternColor: '#0d3d5c', pattern: 'dots', size: 16 }, [
    shapeNode('ellipse', 150, 220, 780, 780, radial([[0, '#1e6f8e'], [0.68, '#0b4563'], [1, '#082f49']]), {
      name: '蓝晒圆形底',
      stroke: '#bfe8ef',
      strokeWidth: 3,
    }),
    pathNode(orbit, 0, 0, 1080, 1220, [1080, 1220], { type: 'transparent' }, {
      name: '标本外环',
      stroke: '#bfe8ef',
      strokeWidth: 2,
      opacity: 0.72,
    }),
    pathNode(tickMarks, 0, 0, 1080, 1220, [1080, 1220], { type: 'transparent' }, {
      name: '标本刻度',
      stroke: '#bfe8ef',
      strokeWidth: 1.5,
      opacity: 0.66,
    }),
    pathNode(leaf, 120, 190, 840, 840, [840, 840], linear([[0, '#d9f7f4'], [0.55, '#8ed7df'], [1, '#3aa6bd']], 145), {
      name: '主叶负形',
      blendMode: 'screen',
      opacity: 0.9,
      filter: { contrast: 1.08 },
    }),
    pathNode(leafVeins, 120, 190, 840, 840, [840, 840], { type: 'transparent' }, {
      name: '主叶叶脉',
      stroke: '#082f49',
      strokeWidth: 5,
      opacity: 0.9,
    }),
    pathNode(fernStem, 120, 190, 840, 840, [840, 840], { type: 'transparent' }, {
      name: '蕨叶主茎',
      stroke: '#e6ffff',
      strokeWidth: 4.5,
      opacity: 0.94,
    }),
    pathNode(fernPinnae.join(' '), 120, 190, 840, 840, [840, 840], linear([[0, '#f0ffff'], [0.6, '#b8f0f4'], [1, '#6ecad8']], 135), {
      name: '蕨叶侧脉',
      blendMode: 'screen',
      opacity: 0.92,
    }),
    shapeNode('ellipse', 710, 760, 150, 150, radial([[0, '#e8ffff'], [0.7, '#8ed7df'], [1, '#1e6f8e']]), {
      name: '显影光斑',
      blendMode: 'screen',
      opacity: 0.72,
      filter: { blur: 10 },
    }),
    textNode('CYANOPUS / 07', 64, 66, 520, 36, {
      name: '英文眉标',
      fontSize: 21,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#d9f7f4'),
    }),
    textNode('EXPOSURE 04:32', 680, 66, 336, 36, {
      name: '曝光时间',
      fontSize: 21,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#d9f7f4'),
    }),
    lineNode(64, 118, 952, '#d9f7f4', 1.5, { name: '顶线', opacity: 0.6 }),
    textNode('HERBARIUM', 72, 1042, 700, 34, {
      name: '标本签',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 6,
      textFill: solid('#8ed7df'),
    }),
    textNode('No. 118', 792, 1042, 216, 34, {
      name: '标本号',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#8ed7df'),
    }),
    lineNode(72, 1092, 936, '#d9f7f4', 1.5, { name: '标本线', opacity: 0.5 }),
    textNode('蓝晒\n植物志', 72, 1136, 720, 264, {
      name: '标题',
      fontSize: 118,
      fontFamily: SERIF,
      fontWeight: 'bold',
      lineHeight: 1.08,
      letterSpacing: 8,
      textFill: solid('#e9ffff'),
    }),
    textNode('WILD\n118', 838, 1160, 128, 100, {
      name: '标本注记',
      fontSize: 20,
      fontWeight: 'bold',
      lineHeight: 1.4,
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#8ed7df'),
    }),
    textNode('47 种城市野生植物的蓝晒记录', 72, 1432, 936, 52, {
      name: '副标题',
      fontSize: 31,
      fontFamily: SERIF,
      textFill: solid('#bfe8ef'),
    }),
    textNode('植物标本、晒印过程与现场工作坊。', 72, 1504, 936, 104, {
      name: '正文',
      fontSize: 29,
      lineHeight: 1.55,
      textFill: solid('#8ed7df'),
    }),
    lineNode(72, 1630, 936, '#d9f7f4', 1.5, { name: '信息顶线', opacity: 0.5 }),
    ...labelValueRows([
      ['展期', '11.08 — 12.14', '一'],
      ['场馆', '西岸艺术中心 · N2', '二'],
      ['入场', '预约免费', '三'],
    ], 72, 1660, 936, 70, '#e9ffff', '#8ed7df'),
    textNode('CYANOTYPE SOCIETY', 72, 1860, 936, 28, {
      name: '品牌',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#8ed7df'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 3. Paper Theatre — nested cut-paper arches, a tiny performer and hard light.
 * 1080 × 1920. Every layer has its own shadow so the page feels physical.
 */
export function createPaperTheatreDocument(): FreeformDocument {
  // Poetic cloaked stage silhouette standing cleanly on the spotlighted stage floor
  const figure = 'M 72 64 C 54 64 42 82 38 118 L 20 220 C 48 228 96 228 124 220 L 108 122 C 118 106 126 92 132 76 C 122 72 112 80 100 94 C 94 74 84 64 72 64 Z'
  // Curtain hugs the inner arch curve (radius 286 centered at 286,286) so zero square corners stick out!
  const curtainLeft = 'M 0 636 L 0 286 A 286 286 0 0 1 212 9.8 C 174 176 176 376 112 560 L 0 636 Z'
  const spotlightCone = 'M 210 176 L 362 176 L 516 636 L 56 636 Z'
  const arches = [
    { x: 70, y: 190, w: 940, h: 920, fill: '#d95d43', shadow: '#7c2d20' },
    { x: 128, y: 248, w: 824, h: 862, fill: '#ef8a63', shadow: '#9b3f2d' },
    { x: 190, y: 310, w: 700, h: 800, fill: '#7d2130', shadow: '#4a1420' },
    { x: 254, y: 374, w: 572, h: 736, fill: '#2a1820', shadow: '#160d12' },
  ]

  const slide = makeSlide('海报', 1080, 1920, { type: 'pattern', color: '#f1e6d3', patternColor: '#e5d7c1', pattern: 'dots', size: 18 }, [
    textNode('A PLAY IN FIVE CUTS', 64, 58, 620, 34, {
      name: '英文眉标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#7d2130'),
    }),
    textNode('PAPER / 26', 792, 58, 224, 34, {
      name: '年份',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#7d2130'),
    }),
    lineNode(64, 108, 952, '#7d2130', 2, { name: '顶线' }),
    ...arches.map((arch, index) => pathNode(archPath(arch.w, arch.h), arch.x, arch.y, arch.w, arch.h, [arch.w, arch.h], solid(arch.fill), {
      name: `纸雕拱门${index + 1}`,
      shadow: { color: arch.shadow, blur: index === 0 ? 26 : 18, offsetX: 10, offsetY: 14 },
    })),
    pathNode(spotlightCone, 254, 374, 572, 736, [572, 736], linear([[0, '#ffe7a3'], [1, '#2a1820']], 180), {
      name: '舞台追光',
      blendMode: 'screen',
      opacity: 0.22,
    }),
    shapeNode('ellipse', 438, 492, 204, 204, radial([[0, '#ffe9a8'], [0.72, '#e9b44c'], [1, '#c77b2e']]), {
      name: '纸月亮',
      shadow: { color: '#f6c453', blur: 34, offsetX: 0, offsetY: 0 },
    }),
    pathNode(curtainLeft, 254, 374, 286, 736, [286, 736], solid('#a52f3d'), {
      name: '左幕',
      shadow: { color: '#160d12', blur: 16, offsetX: 8, offsetY: 4 },
    }),
    pathNode(curtainLeft, 540, 374, 286, 736, [286, 736], solid('#a52f3d'), {
      name: '右幕',
      flipX: true,
      shadow: { color: '#160d12', blur: 16, offsetX: -8, offsetY: 4 },
    }),
    shapeNode('rect', 254, 1010, 572, 100, linear([[0, '#b66a3c'], [1, '#7a3b28']], 180), {
      name: '舞台地板',
    }),
    lineNode(254, 1010, 572, '#f1e6d3', 2, { name: '舞台前沿', opacity: 0.5 }),
    shapeNode('ellipse', 514, 804, 52, 52, solid('#f1e6d3'), {
      name: '人偶头',
      shadow: { color: '#160d12', blur: 14, offsetX: 4, offsetY: 6 },
    }),
    pathNode(figure, 468, 796, 144, 224, [144, 224], solid('#f1e6d3'), {
      name: '人偶身体',
      shadow: { color: '#160d12', blur: 14, offsetX: 4, offsetY: 6 },
    }),
    textNode('I', 92, 1124, 56, 48, {
      name: '幕次一',
      fontSize: 38,
      fontFamily: PLAYFAIR,
      italic: true,
      textFill: solid('#d95d43'),
    }),
    textNode('II', 932, 1124, 56, 48, {
      name: '幕次二',
      fontSize: 38,
      fontFamily: PLAYFAIR,
      italic: true,
      align: 'right',
      textFill: solid('#d95d43'),
    }),
    textNode('纸上\n剧场', 64, 1196, 952, 264, {
      name: '标题',
      fontSize: 118,
      fontFamily: SERIF,
      fontWeight: 'bold',
      lineHeight: 1.08,
      letterSpacing: 8,
      textFill: solid('#24161b'),
    }),
    textNode('五幕纸雕戏剧 · 每场 60 分钟', 68, 1488, 944, 48, {
      name: '副标题',
      fontSize: 31,
      fontFamily: SERIF,
      textFill: solid('#7d2130'),
    }),
    textNode('旧棉纺厂三号仓库，周五至周日演出。', 68, 1556, 944, 76, {
      name: '正文',
      fontSize: 28,
      lineHeight: 1.55,
      textFill: solid('#5e4a42'),
    }),
    lineNode(68, 1660, 944, '#7d2130', 2, { name: '信息顶线', opacity: 0.65 }),
    ...labelValueRows([
      ['演出', '每周五至周日 · 19:30', '一'],
      ['地点', '旧棉纺厂 · 三号仓库', '二'],
      ['票价', '早鸟 ¥120', '三'],
    ], 68, 1692, 944, 62, '#24161b', '#a52f3d', 54),
    textNode('PAPER THEATRE CO.', 68, 1880, 944, 26, {
      name: '品牌',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#7d2130'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 4. Type Riot — fluorescent typography with sliced bars and print debris.
 * 1080 × 1920. The page behaves like a punk show flyer, not a slide template.
 */
export function createTypeRiotDocument(): FreeformDocument {
  const barcode = Array.from({ length: 42 }, (_, index) => {
    const width = index % 7 === 0 ? 8 : index % 3 === 0 ? 4 : 2
    return `M ${index * 10} 0 L ${index * 10} 90 L ${index * 10 + width} 90 L ${index * 10 + width} 0 Z`
  }).join(' ')
  const halftone = Array.from({ length: 4 }, (_, row) => Array.from({ length: 10 }, (_, column) => {
    const radius = 2 + ((row + column) % 4)
    return `M ${column * 22 + 11 - radius} ${row * 22 + 11} a ${radius} ${radius} 0 1 0 ${radius * 2} 0 a ${radius} ${radius} 0 1 0 ${-radius * 2} 0 Z`
  }).join(' ')).join(' ')

  const slide = makeSlide('海报', 1080, 1920, solid('#d7ff00'), [
    textNode('TYPE RIOT / 2026', 54, 52, 660, 34, {
      name: '英文眉标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#0a0a0a'),
    }),
    textNode('NO RULES', 792, 52, 234, 34, {
      name: '英文角标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#0a0a0a'),
    }),
    lineNode(54, 102, 972, '#0a0a0a', 4, { name: '顶粗线' }),
    textNode('MAKE', 0, 128, 1080, 228, {
      name: '英文大字一',
      fontSize: 226,
      fontFamily: DISPLAY,
      letterSpacing: -12,
      textFill: solid('#0a0a0a'),
    }),
    shapeNode('rect', -20, 336, 1120, 78, solid('#ff3b1f'), {
      name: '红色切片一',
      rotation: -3,
      shadow: { color: '#0a0a0a', blur: 0, offsetX: 10, offsetY: 12 },
    }),
    textNode('BREAK THE GRID →', 72, 356, 800, 46, {
      name: '切片文字一',
      fontSize: 31,
      fontFamily: DISPLAY,
      letterSpacing: 2,
      rotation: -3,
      verticalAlign: 'middle',
      textFill: solid('#0a0a0a'),
    }),
    textNode('SOME', 0, 438, 1080, 228, {
      name: '英文大字二',
      fontSize: 226,
      fontFamily: DISPLAY,
      letterSpacing: -12,
      textFill: solid('#0a0a0a'),
    }),
    textNode('NOISE', 0, 748, 1080, 220, {
      name: '英文大字三',
      fontSize: 210,
      fontFamily: DISPLAY,
      letterSpacing: -11,
      textFill: solid('#0a0a0a'),
    }),
    pathNode(halftone, 54, 988, 220, 88, [220, 88], solid('#0a0a0a'), {
      name: '网点垃圾',
      opacity: 0.92,
    }),
    textNode('ORDER IS OVERRATED', 304, 1010, 720, 42, {
      name: '英文宣言',
      fontSize: 26,
      fontFamily: DISPLAY,
      letterSpacing: 2,
      align: 'right',
      textFill: solid('#0a0a0a'),
    }),
    lineNode(304, 1074, 720, '#0a0a0a', 3, { name: '宣言线' }),
    textNode('字体暴动', 54, 1130, 972, 130, {
      name: '标题',
      fontSize: 110,
      fontFamily: SANS,
      fontWeight: 'bold',
      letterSpacing: 6,
      textFill: solid('#0a0a0a'),
    }),
    textNode('实验字体与动态图形联展', 58, 1280, 964, 48, {
      name: '副标题',
      fontSize: 32,
      fontWeight: 'bold',
      textFill: solid('#0a0a0a'),
    }),
    textNode('42 位设计师，86 件作品，现场丝网印刷。', 58, 1350, 964, 72, {
      name: '正文',
      fontSize: 28,
      lineHeight: 1.5,
      textFill: solid('#1f2937'),
    }),
    lineNode(58, 1450, 964, '#0a0a0a', 4, { name: '信息顶线' }),
    ...labelValueRows([
      ['展期', '11.21 — 12.05', '一'],
      ['地点', '505 艺术中心 · B1', '二'],
      ['门票', '单人 ¥60', '三'],
    ], 58, 1482, 964, 70, '#0a0a0a', '#c0261f'),
    pathNode(barcode, 58, 1740, 420, 90, [420, 90], solid('#0a0a0a'), {
      name: '条码',
    }),
    textNode('DINGCARD TYPE CLUB', 520, 1762, 502, 30, {
      name: '品牌',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#0a0a0a'),
    }),
    textNode('009 · 026 · 118', 520, 1804, 502, 26, {
      name: '编号',
      fontSize: 17,
      letterSpacing: 4,
      align: 'right',
      textFill: solid('#1f2937'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 5. Hanzi Rift — one monumental character split by a cinnabar light beam.
 * 1080 × 1920. Contemporary Chinese typography with cartographic linework.
 */
export function createHanziRiftDocument(): FreeformDocument {
  const contours = Array.from({ length: 12 }, (_, index) => {
    const inset = index * 24
    const x = 40 + inset
    const y = 190 + inset * 0.62
    const width = 1000 - inset * 2
    const height = 930 - inset * 1.15
    return `M ${x} ${y + height * 0.58} C ${x - 30} ${y + height * 0.18} ${x + width * 0.22} ${y - 40} ${x + width * 0.48} ${y + height * 0.12} C ${x + width * 0.72} ${y + height * 0.55} ${x + width + 28} ${y + height * 0.18} ${x + width} ${y + height * 0.62} C ${x + width * 0.72} ${y + height * 1.04} ${x + width * 0.28} ${y + height * 0.82} ${x} ${y + height * 0.58} Z`
  }).join(' ')
  const rift = 'M 710 130 L 830 130 L 330 1110 L 188 1110 Z'

  const slide = makeSlide('海报', 1080, 1920, linear([[0, '#f3ecdf'], [0.58, '#ede4d4'], [1, '#e3d8c5']], 165), [
    pathNode(contours, 0, 0, 1080, 1320, [1080, 1320], { type: 'transparent' }, {
      name: '地形等高线',
      stroke: '#9b8f7c',
      strokeWidth: 1.6,
      opacity: 0.38,
    }),
    shapeNode('ellipse', 716, 178, 238, 238, radial([[0, '#e85a3c'], [0.72, '#c73c27'], [1, '#8f2318']]), {
      name: '朱红落日',
      shadow: { color: '#c73c27', blur: 42, offsetX: 0, offsetY: 0 },
      opacity: 0.94,
    }),
    textNode('裂', 54, 150, 972, 930, {
      name: '巨型汉字',
      fontSize: 820,
      fontFamily: BRUSH,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#171512'),
    }),
    textNode('\u200B', 54, 150, 972, 930, {
      name: '标题',
      fontSize: 160,
      fontFamily: BRUSH,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#171512'),
    }),
    pathNode(rift, 0, 0, 1080, 1240, [1080, 1240], linear([[0, '#f6c85f'], [0.46, '#ef6a3a'], [1, '#b6231b']], 18), {
      name: '朱红裂隙',
      blendMode: 'multiply',
      opacity: 0.92,
      shadow: { color: '#7c1d14', blur: 20, offsetX: 12, offsetY: 18 },
    }),
    pathNode('M 788 166 L 804 166 L 304 1110 L 286 1110 Z', 0, 0, 1080, 1240, [1080, 1240], solid('#f8e7b0'), {
      name: '裂隙高光',
      blendMode: 'screen',
      opacity: 0.8,
    }),
    textNode('THE ART OF FRACTURE', 66, 66, 620, 34, {
      name: '英文眉标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#7c2d20'),
    }),
    textNode('汉字实验室 · 01', 716, 66, 298, 34, {
      name: '英文角标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 2,
      align: 'right',
      textFill: solid('#7c2d20'),
    }),
    lineNode(66, 112, 948, '#7c2d20', 2, { name: '顶线' }),
    textNode('汉字结构与书写实验展', 68, 1158, 944, 84, {
      name: '副标题',
      fontSize: 56,
      fontFamily: SERIF,
      fontWeight: 'bold',
      lineHeight: 1.2,
      letterSpacing: 6,
      textFill: solid('#171512'),
    }),
    textNode('甲骨、碑刻与屏幕像素的 42 件作品。', 72, 1272, 936, 96, {
      name: '正文',
      fontSize: 30,
      fontFamily: SERIF,
      lineHeight: 1.6,
      textFill: solid('#5d5145'),
    }),
    lineNode(72, 1418, 936, '#7c2d20', 2, { name: '信息顶线', opacity: 0.65 }),
    ...labelValueRows([
      ['展期', '12.12 — 01.08', '一'],
      ['场馆', '字里行间 · 二层展厅', '二'],
      ['入场', '凭预约免费', '三'],
    ], 72, 1462, 936, 86, '#171512', '#a62f22', 68),
    textNode('HANZI LAB', 72, 1822, 620, 30, {
      name: '品牌',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#7c2d20'),
    }),
    textNode('FRACTURE / 01', 812, 1822, 196, 30, {
      name: '落款编号',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 2,
      align: 'right',
      textFill: solid('#a62f22'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 6. Out of Orbit — a split-field editorial cover with a black orbital diagram.
 * 1920 × 1080. The right panel is a miniature universe; the left stays quiet.
 */
export function createOutOfOrbitDocument(): FreeformDocument {
  const orbitPaths = [
    'M 1370 130 C 1700 70 1910 330 1880 620 C 1830 910 1600 1040 1370 880',
    'M 1430 210 C 1690 170 1870 370 1830 610 C 1790 850 1600 950 1430 830',
    'M 1490 290 C 1650 260 1790 410 1760 600 C 1730 790 1600 860 1490 780',
    'M 1550 370 C 1620 350 1700 450 1680 590 C 1660 730 1590 770 1550 730',
  ].join(' ')
  const stars = Array.from({ length: 26 }, (_, index) => {
    const x = 1080 + ((index * 173) % 800)
    const y = 90 + ((index * 257) % 900)
    // Keep crisp open sky behind the coordinate readout, planet caption, and issue number.
    const inCoords = x >= 1060 && x <= 1460 && y >= 895 && y <= 1030
    const inCaption = x >= 1100 && x <= 1430 && y >= 515 && y <= 610
    const inIssue = x >= 1610 && x <= 1880 && y >= 840 && y <= 1050
    if (inCoords || inCaption || inIssue) return ''
    const radius = index % 5 === 0 ? 4 : 2
    return `M ${x - radius} ${y} L ${x + radius} ${y} M ${x} ${y - radius} L ${x} ${y + radius}`
  }).filter(Boolean).join(' ')

  const slide = makeSlide('封面', 1920, 1080, solid('#f1eee6'), [
    pathNode('M 1040 0 L 1920 0 L 1920 1080 L 920 1080 Z', 0, 0, 1920, 1080, [1920, 1080], solid('#0b0c10'), {
      name: '黑色宇宙面板',
    }),
    pathNode(stars, 0, 0, 1920, 1080, [1920, 1080], { type: 'transparent' }, {
      name: '星点',
      stroke: '#f1eee6',
      strokeWidth: 1.5,
      opacity: 0.72,
    }),
    pathNode(orbitPaths, 0, 0, 1920, 1080, [1920, 1080], { type: 'transparent' }, {
      name: '轨道线',
      stroke: '#f1eee6',
      strokeWidth: 2,
      opacity: 0.66,
    }),
    shapeNode('ellipse', 1510, 330, 360, 360, radial([[0, '#ffb36b'], [0.34, '#f97316'], [0.76, '#c2410c'], [1, '#431407']]), {
      name: '橙色行星',
      shadow: { color: '#fb7185', blur: 52, offsetX: 0, offsetY: 0 },
    }),
    shapeNode('ellipse', 1390, 242, 110, 110, radial([[0, '#ffffff'], [0.6, '#dbeafe'], [1, '#64748b']]), {
      name: '白色卫星',
      shadow: { color: '#93c5fd', blur: 26, offsetX: 0, offsetY: 0 },
    }),
    shapeNode('ellipse', 1830, 760, 54, 54, solid('#f1eee6'), {
      name: '远端卫星',
    }),
    lineNode(1124, 540, 260, '#f97316', 3.5, { name: '行星标注线', opacity: 0.9 }),
    textNode('KEPLER — 186F', 1124, 558, 280, 32, {
      name: '行星编号',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#fb923c'),
    }),
    textNode('DEEP SPACE / ISSUE 07', 1090, 58, 770, 34, {
      name: '宇宙眉标',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 4,
      align: 'right',
      textFill: solid('#f1eee6'),
    }),
    textNode('31° 14′ N\n121° 28′ E', 1090, 920, 400, 86, {
      name: '坐标',
      fontSize: 22,
      lineHeight: 1.5,
      letterSpacing: 3,
      textFill: solid('#94a3b8'),
    }),
    textNode('07', 1620, 846, 240, 186, {
      name: '期数大字',
      fontSize: 128,
      fontFamily: PLAYFAIR,
      italic: true,
      lineHeight: 1.15,
      align: 'right',
      textFill: solid('#f1eee6'),
    }),
    textNode('ORBIT', 70, 74, 840, 128, {
      name: '英文刊名',
      fontSize: 118,
      fontFamily: DISPLAY,
      letterSpacing: -5,
      textFill: solid('#111114'),
    }),
    textNode('EDITORIAL', 76, 206, 840, 44, {
      name: '英文副刊',
      fontSize: 30,
      fontFamily: DISPLAY,
      letterSpacing: 12,
      textFill: solid('#9a3412'),
    }),
    lineNode(76, 278, 840, '#111114', 3, { name: '刊头线' }),
    textNode('轨道\n之外', 68, 336, 880, 330, {
      name: '标题',
      fontSize: 150,
      fontFamily: SERIF,
      fontWeight: 'bold',
      lineHeight: 1.06,
      letterSpacing: 8,
      textFill: solid('#111114'),
    }),
    textNode('第 07 期 · 12 位创作者，36 件作品', 76, 710, 840, 52, {
      name: '副标题',
      fontSize: 30,
      fontFamily: SERIF,
      textFill: solid('#9a3412'),
    }),
    textNode('天文馆天象厅，12 月 20 日 20:00。', 76, 790, 840, 100, {
      name: '正文',
      fontSize: 29,
      lineHeight: 1.55,
      textFill: solid('#4b5563'),
    }),
    lineNode(76, 934, 840, '#111114', 2, { name: '信息顶线', opacity: 0.7 }),
    textNode('日期', 76, 962, 120, 36, { name: '标签一', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#9a3412') }),
    textNode('12.20 · 20:00', 208, 958, 250, 42, { name: '信息一', fontSize: 26, fontWeight: 'bold', textFill: solid('#111114') }),
    textNode('地点', 500, 962, 120, 36, { name: '标签二', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#9a3412') }),
    textNode('天文馆 · 天象厅', 632, 958, 284, 42, { name: '信息二', fontSize: 26, fontWeight: 'bold', textFill: solid('#111114') }),
    textNode('ORBIT EDITORIAL', 76, 1022, 840, 28, {
      name: '品牌',
      fontSize: 18,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#4b5563'),
    }),
  ])
  return buildDoc(slide)
}
