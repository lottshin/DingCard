// Six gallery-grade showstopper ("镇场子") 9:16 posters built purely from
// DingCard v44 vector layers (custom cubic-Bézier SVG paths, Risograph
// multiply overprints, radial-gradient eclipses, Op-Art kinetic waves,
// architectural colonnades, Song-Dynasty ink ridges, and chromatic screen
// refraction). Zero raster images; every layer stays live in the editor.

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

const STORY = { width: 1080, height: 1920 }
const BLEED = 16

const SANS = "'Noto Sans SC', sans-serif"
const SERIF = "'Noto Serif SC', serif"
const PLAYFAIR = "'Playfair Display', serif"
const ARCHIVO = "'Archivo Black', sans-serif"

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
    | 'blendMode' | 'effect' | 'verticalAlign'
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
    blendMode?: BlendMode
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
    ...(options.cornerRadius !== undefined ? { cornerRadius: options.cornerRadius } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.filter ? { filter: { ...options.filter } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
  }
}

function lineNode(
  x: number,
  y: number,
  width: number,
  stroke: string,
  strokeWidth = 2,
  options: { name?: string; rotation?: number; dash?: number; opacity?: number; lineKind?: 'line' | 'arrow' } = {},
): FreeformSceneNode {
  const height = Math.max(8, strokeWidth * 2)
  return {
    id: randomId(),
    name: options.name ?? '分割线',
    locked: false,
    hidden: false,
    type: 'line',
    lineKind: options.lineKind ?? 'line',
    x,
    y: y - height / 2,
    width,
    height,
    rotation: options.rotation ?? 0,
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
    cap: 'round',
    join: 'round',
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.filter ? { filter: { ...options.filter } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
  }
}

function makeSlide(name: string, background: SlideBackground, nodes: FreeformSceneNode[]): FreeformSlide {
  return { id: randomId(), name, width: STORY.width, height: STORY.height, background, nodes }
}

function buildDoc(slide: FreeformSlide): FreeformDocument {
  return normalizeFreeformDocumentV44({
    documentVersion: 44,
    activeSlideId: slide.id,
    slides: [slide],
  })!
}

/**
 * 1. Blue Note / Tokyo Risograph Overprint Jazz Poster (`jazz-night`).
 * Cobalt, vermilion, and ochre geometric brass & crescent arcs overprint with
 * `blendMode: 'multiply'` on cotton newsprint paper.
 */
export function createJazzNightDocument(): FreeformDocument {
  // Sculpted brass horn silhouette + acoustic crescent paths
  const hornBell = 'M 60 540 C 180 500 320 420 430 220 C 485 118 525 60 590 48 L 620 420 C 460 440 280 515 95 620 Z'
  const crescent = 'M 370 80 A 220 220 0 1 0 370 440 A 185 185 0 1 1 370 80 Z'
  const waveRibbons = [0, 1, 2, 3, 4].map((i) => {
    const oy = 60 + i * 74
    return `M 0 ${oy} C 180 ${oy - 55} 340 ${oy + 65} 540 ${oy + 10} C 720 ${oy - 45} 860 ${oy + 55} 1020 ${oy}`
  }).join(' ')

  const slide = makeSlide('海报', { type: 'pattern', color: '#f3ede0', patternColor: '#e6decc', pattern: 'dots', size: 18 }, [
    // Top editorial eyebrow strip
    textNode('BLUE NOTE SESSION · VOL. 09', 72, 62, 560, 38, {
      name: '角标',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#1b2a6b'),
    }),
    textNode('SHANGHAI', 748, 62, 260, 38, {
      name: '城市标',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 4,
      align: 'right',
      textFill: solid('#b8341c'),
    }),
    lineNode(72, 114, 936, '#14161b', 3, { name: '顶栏线' }),

    // Risograph Multiply Overprint Composition (pure vector silkscreen!)
    // Layer 1: Golden ochre full sun disc
    shapeNode('ellipse', 88, 176, 520, 520, solid('#f0b429'), {
      name: '赭黄圆盘',
      blendMode: 'multiply',
    }),
    // Layer 2: International cobalt intersecting quarter-frame + horn
    shapeNode('rect', 420, 196, 588, 560, solid('#1d4ed8'), {
      name: '钴蓝方块',
      cornerRadius: 280,
      blendMode: 'multiply',
    }),
    // Layer 3: Vermilion acoustic horn sweep overprinting both cobalt & ochre
    pathNode(hornBell, 140, 320, 680, 660, [660, 660], solid('#e33b24'), {
      name: '朱红号角',
      blendMode: 'multiply',
    }),
    // Layer 4: Deep indigo crescent moon cutting across lower right
    pathNode(crescent, 646, 564, 336, 416, [420, 520], solid('#1b2a6b'), {
      name: '靛蓝弦月',
      blendMode: 'multiply',
      opacity: 0.92,
      rotation: -18,
    }),
    // Layer 5: Crisp acoustic wave hairlines across the print
    pathNode(waveRibbons, 56, 670, 968, 420, [1020, 440], { type: 'transparent' }, {
      name: '声波线组',
      stroke: '#14161b',
      strokeWidth: 4,
      opacity: 0.85,
    }),

    // Monumental Display Typography
    lineNode(72, 1142, 936, '#14161b', 4, { name: '主标题顶线' }),
    textNode('午夜蓝调\n爵士现场', 72, 1170, 936, 268, {
      name: '标题',
      fontSize: 118,
      fontFamily: SERIF,
      fontWeight: 'bold',
      lineHeight: 1.12,
      letterSpacing: 4,
      textFill: solid('#14161b'),
    }),
    textNode('萨克斯四重奏 · 黑胶即兴之夜 · 仅限百席', 72, 1456, 936, 54, {
      name: '副标题',
      fontSize: 32,
      fontWeight: 'bold',
      letterSpacing: 2,
      textFill: solid('#b8341c'),
    }),

    // Bottom Swiss jazz club billing table
    lineNode(72, 1538, 936, '#14161b', 2, { name: '信息顶线' }),
    textNode('时间', 72, 1564, 150, 40, { name: '标签一', fontSize: 24, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#1b2a6b') }),
    textNode('11 月 28 日 周六 · 20:30 开演', 238, 1560, 770, 46, { name: '信息一', fontSize: 32, fontWeight: 'bold', textFill: solid('#14161b') }),
    lineNode(72, 1626, 936, '#14161b', 1, { name: '细线一', opacity: 0.3 }),

    textNode('阵容', 72, 1648, 150, 40, { name: '标签二', fontSize: 24, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#1b2a6b') }),
    textNode('林渡四重奏 · 特邀小号 陆野', 238, 1644, 770, 46, { name: '信息二', fontSize: 32, fontWeight: 'bold', textFill: solid('#14161b') }),
    lineNode(72, 1710, 936, '#14161b', 1, { name: '细线二', opacity: 0.3 }),

    textNode('场地', 72, 1732, 150, 40, { name: '标签三', fontSize: 24, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#1b2a6b') }),
    textNode('外滩老码头 · 红砖爵士厅 B1', 238, 1728, 770, 46, { name: '信息三', fontSize: 32, fontWeight: 'bold', textFill: solid('#14161b') }),

    lineNode(72, 1806, 936, '#14161b', 3, { name: '底栏线' }),
    textNode('BLUE ROOM LIVE HOUSE · RISOGRAPH EDITION', 72, 1830, 936, 40, {
      name: '品牌',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#14161b'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 2. Venice / Tadao Ando Architecture Biennale Poster (`arch-biennale`).
 * Monumental perspective concrete arches & dramatic diagonal sunlight shadow
 * carved with crisp Swiss architectural typography.
 */
export function createArchBiennaleDocument(): FreeformDocument {
  // Architectural nested archway cutout paths
  const outerArch = 'M 0 920 L 0 420 A 420 420 0 0 1 840 420 L 840 920 L 700 920 L 700 420 A 280 280 0 0 0 140 420 L 140 920 Z'
  const midArch = 'M 140 920 L 140 430 A 280 280 0 0 1 700 430 L 700 920 L 580 920 L 580 430 A 160 160 0 0 0 260 430 L 260 920 Z'
  const innerPortal = 'M 260 920 L 260 440 A 160 160 0 0 1 580 440 L 580 920 Z'
  const sunBeam = 'M 0 0 L 390 0 L 840 760 L 840 920 L 360 920 Z'

  const slide = makeSlide('海报', linear([[0, '#eae6de'], [1, '#dcd7cd']], 180), [
    // Subtle architectural hairline framing grid
    lineNode(72, 130, 936, '#14161b', 2, { name: '顶线' }),
    textNode('INTERNATIONAL ARCHITECTURE BIENNALE', 72, 68, 720, 40, {
      name: '角标',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 4,
      textFill: solid('#14161b'),
    }),
    textNode('NO. 18', 820, 68, 188, 40, {
      name: '编号',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#9a3216'),
    }),

    // Sculptural Concrete Colonnade Art Block (x:72..912, y:170..1090)
    shapeNode('rect', 72, 170, 840, 920, linear([[0, '#c8c3b8'], [1, '#a9a397']], 165), {
      name: '建筑底墙',
    }),
    // Outer brutalist concrete arch
    pathNode(outerArch, 72, 170, 840, 920, [840, 920], linear([[0, '#2c2f36'], [1, '#14161b']], 180), {
      name: '外拱廊',
    }),
    // Middle recessed concrete arch
    pathNode(midArch, 72, 170, 840, 920, [840, 920], linear([[0, '#595d64'], [1, '#31343a']], 160), {
      name: '中拱廊',
    }),
    // Deep shadow void portal
    pathNode(innerPortal, 72, 170, 840, 920, [840, 920], linear([[0, '#0f1115'], [0.7, '#1d222b'], [1, '#c85a32']], 180), {
      name: '深邃门洞',
    }),
    // Dramatic golden diagonal shaft of gallery sunlight
    pathNode(sunBeam, 72, 170, 840, 920, [840, 920], linear([[0, '#f5d08a'], [1, '#f3efe6']], 135), {
      name: '斜射光柱',
      blendMode: 'soft-light',
      opacity: 0.72,
    }),
    // Crisp terracotta horizon marker line inside portal
    lineNode(332, 920, 320, '#e36034', 4, { name: '光影地平线' }),

    // Right vertical architectural margin caption
    textNode('CONCRETE · LIGHT · VOID · 2026', 944, 180, 56, 880, {
      name: '侧边竖标',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 6,
      vertical: true,
      textFill: solid('#454952'),
    }),

    // Monumental Editorial Title Zone
    textNode('光与混凝土', 72, 1138, 936, 146, {
      name: '标题',
      fontSize: 112,
      fontFamily: SERIF,
      fontWeight: 'bold',
      letterSpacing: 6,
      textFill: solid('#14161b'),
    }),
    textNode('当代空间与公共建筑双年展 · 四十二件装置与大模型原作', 72, 1298, 936, 52, {
      name: '副标题',
      fontSize: 30,
      textFill: solid('#3f434c'),
    }),

    // Oversized editorial year & 3-column Swiss museum metadata
    lineNode(72, 1384, 936, '#14161b', 3, { name: '中隔线' }),
    textNode('2026', 72, 1410, 420, 150, {
      name: '年份大字',
      fontSize: 132,
      fontFamily: PLAYFAIR,
      fontWeight: 'bold',
      italic: true,
      lineHeight: 1.0,
      textFill: solid('#9a3216'),
    }),
    textNode('从威尼斯到上海，重新测量\n自然光如何雕刻沉默的体块。', 512, 1438, 496, 124, {
      name: '正文',
      fontSize: 28,
      lineHeight: 1.55,
      textFill: solid('#272a30'),
    }),

    lineNode(72, 1602, 936, '#14161b', 1, { name: '底上细线', opacity: 0.4 }),
    textNode('展期', 72, 1628, 280, 34, { name: '标签一', fontSize: 22, fontWeight: 'bold', letterSpacing: 3, textFill: solid('#9a3216') }),
    textNode('10.15 — 12.30\n10:00 — 18:00', 72, 1672, 280, 94, { name: '信息一', fontSize: 28, fontWeight: 'bold', lineHeight: 1.45, textFill: solid('#14161b') }),

    textNode('展馆', 396, 1628, 300, 34, { name: '标签二', fontSize: 22, fontWeight: 'bold', letterSpacing: 3, textFill: solid('#9a3216') }),
    textNode('当代艺术博物馆\n1F 穹顶主厅', 396, 1672, 300, 94, { name: '信息二', fontSize: 28, fontWeight: 'bold', lineHeight: 1.45, textFill: solid('#14161b') }),

    textNode('入场', 736, 1628, 272, 34, { name: '标签三', fontSize: 22, fontWeight: 'bold', letterSpacing: 3, textFill: solid('#9a3216') }),
    textNode('预约入场\n周二闭馆', 736, 1672, 272, 94, { name: '信息三', fontSize: 28, fontWeight: 'bold', lineHeight: 1.45, textFill: solid('#14161b') }),

    lineNode(72, 1806, 936, '#14161b', 2, { name: '底线' }),
    textNode('POWER STATION OF ARCHITECTURE · CURATED EDITION', 72, 1830, 936, 38, {
      name: '品牌',
      fontSize: 21,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#3f434c'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 3. A24 / Criterion 35mm Film Festival Eclipse Poster (`cinema-night`).
 * Obsidian velvet darkroom with a blurred crimson-amber & ice-blue eclipse
 * corona, fine 35mm film-gate reticle marks, and hushed serif billing.
 */
export function createCinemaNightDocument(): FreeformDocument {
  const outerRing = 'M 540 80 A 340 340 0 1 0 540 760 A 340 340 0 1 0 540 80 Z'
  const innerRing = 'M 540 160 A 260 260 0 1 0 540 680 A 260 260 0 1 0 540 160 Z'
  const filmTicks = [
    'M 64 116 L 64 64 L 116 64',
    'M 964 64 L 1016 64 L 1016 116',
    'M 64 1804 L 64 1856 L 116 1856',
    'M 964 1856 L 1016 1856 L 1016 1804',
  ].join(' ')

  const slide = makeSlide('海报', linear([[0, '#07080d'], [0.55, '#0e1018'], [1, '#08090e']], 180), [
    // Luminous atmospheric eclipse glow (blurred radial light fields)
    shapeNode('ellipse', 140, 220, 800, 800, radial([[0, '#ff6b3d'], [0.45, '#b91c1c'], [1, '#090b10']]), {
      name: '赤金日冕光晕',
      filter: { blur: 68 },
      opacity: 0.92,
    }),
    shapeNode('ellipse', 320, 380, 620, 620, radial([[0, '#38bdf8'], [0.55, '#1e3a8a'], [1, '#090b10']]), {
      name: '冰蓝冷晕',
      blendMode: 'screen',
      filter: { blur: 78 },
      opacity: 0.45,
    }),
    // Crisp dark eclipse moon occluding the glowing corona
    shapeNode('ellipse', 300, 380, 480, 480, radial([[0, '#0a0c12'], [0.82, '#090b10'], [1, '#1f2330']]), {
      name: '暗月本体',
      shadow: { color: '#ff8a4c', blur: 64, offsetX: 0, offsetY: 0 },
    }),
    // Razor-thin celestial orbital hairlines
    pathNode(outerRing, 0, 200, 1080, 840, [1080, 840], { type: 'transparent' }, {
      name: '外轨环',
      stroke: '#f5d0a9',
      strokeWidth: 1.5,
      opacity: 0.45,
    }),
    pathNode(innerRing, 0, 200, 1080, 840, [1080, 840], { type: 'transparent' }, {
      name: '内轨环',
      stroke: '#ffffff',
      strokeWidth: 1,
      opacity: 0.3,
    }),
    // 35mm cinema gate corner framing reticles
    pathNode(filmTicks, 0, 0, 1080, 1920, [1080, 1920], { type: 'transparent' }, {
      name: '胶片角标',
      stroke: '#e7d7c1',
      strokeWidth: 2.5,
      opacity: 0.55,
    }),

    // Top festival selection header
    textNode('OFFICIAL SELECTION · 35MM PRINT', 120, 104, 840, 42, {
      name: '角标',
      fontSize: 23,
      fontWeight: 'bold',
      letterSpacing: 6,
      align: 'center',
      textFill: solid('#f5d0a9'),
    }),
    lineNode(360, 162, 360, '#f5d0a9', 1.5, { name: '顶细线', opacity: 0.55 }),

    // Centered hushed editorial title below eclipse
    textNode('暗房与长夜', 80, 1054, 920, 146, {
      name: '标题',
      fontSize: 108,
      fontFamily: SERIF,
      fontWeight: 'bold',
      letterSpacing: 14,
      align: 'center',
      textFill: solid('#faf6ef'),
    }),
    textNode('A FILM BY CHEN MO  ·  2026', 120, 1216, 840, 46, {
      name: '副标题',
      fontSize: 26,
      fontFamily: PLAYFAIR,
      italic: true,
      letterSpacing: 5,
      align: 'center',
      textFill: solid('#f5d0a9'),
    }),

    // Pull-quote / synopsis line
    lineNode(220, 1300, 640, '#f5d0a9', 1, { name: '引言顶线', opacity: 0.4 }),
    textNode('“当放映机的光束穿过黑暗，\n所有遗失的时间都会重新显影。”', 120, 1334, 840, 118, {
      name: '正文',
      fontSize: 32,
      fontFamily: SERIF,
      lineHeight: 1.6,
      align: 'center',
      textFill: solid('#e5dfd5'),
    }),

    // Structured screening schedule block
    lineNode(72, 1500, 936, '#f5d0a9', 1, { name: '放映顶线', opacity: 0.35 }),
    textNode('首映场次', 72, 1534, 296, 36, { name: '标签一', fontSize: 22, fontWeight: 'bold', letterSpacing: 3, align: 'center', textFill: solid('#f5d0a9') }),
    textNode('12.06  19:30', 72, 1580, 296, 52, { name: '信息一', fontSize: 30, fontWeight: 'bold', align: 'center', textFill: solid('#faf6ef') }),

    textNode('映后对谈', 392, 1534, 296, 36, { name: '标签二', fontSize: 22, fontWeight: 'bold', letterSpacing: 3, align: 'center', textFill: solid('#f5d0a9') }),
    textNode('导演 · 摄影指导', 392, 1580, 296, 52, { name: '信息二', fontSize: 30, fontWeight: 'bold', align: 'center', textFill: solid('#faf6ef') }),

    textNode('放映影厅', 712, 1534, 296, 36, { name: '标签三', fontSize: 22, fontWeight: 'bold', letterSpacing: 3, align: 'center', textFill: solid('#f5d0a9') }),
    textNode('百美汇 1 号厅', 712, 1580, 296, 52, { name: '信息三', fontSize: 30, fontWeight: 'bold', align: 'center', textFill: solid('#faf6ef') }),

    lineNode(72, 1674, 936, '#f5d0a9', 1, { name: '底线', opacity: 0.35 }),
    textNode('INDEPENDENT CINEMA ARCHIVE · 35MM PRINT · 118 MIN', 72, 1732, 936, 44, {
      name: '品牌',
      fontSize: 19,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'center',
      textFill: solid('#d6cfc4'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 4. Tokyo TDC / Kinetic Swiss Op-Art Typography Poster (`kinetic-type`).
 * Sculptural 3D-illusion hyperbolic wave ribbons in ink & International Klein
 * Blue sliced by a bold vermilion disc, locked to a razor-sharp Swiss grid.
 */
export function createKineticTypeDocument(): FreeformDocument {
  // Generate 16 mathematically warped Op-Art cubic-Bézier wave ribbons
  const darkRibbons: string[] = []
  const kleinRibbons: string[] = []
  for (let i = 0; i < 16; i += 1) {
    const t = i / 15
    const y0 = 60 + i * 54
    const pinch = Math.sin(t * Math.PI) * 185
    const wave = Math.cos(t * Math.PI * 1.4) * 84
    const d = `M -20 ${y0} C 240 ${y0 - pinch} 480 ${y0 + pinch + wave} 740 ${y0 - pinch * 0.45} S 980 ${y0 + pinch * 0.4} 1100 ${y0}`
    if (i % 2 === 0) darkRibbons.push(d)
    else kleinRibbons.push(d)
  }

  const slide = makeSlide('海报', solid('#f7f6f2'), [
    // Top Swiss museum masthead bar
    textNode('TOKYO / SHANGHAI GRAPHIC BIENNIAL', 68, 56, 680, 38, {
      name: '角标',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#111216'),
    }),
    textNode('2026', 840, 56, 172, 38, {
      name: '年份',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'right',
      textFill: solid('#002fa7'),
    }),
    lineNode(68, 108, 944, '#111216', 4, { name: '顶粗线' }),

    // Full-width Op-Art sculptural kinetic ribbon field (y:132..1060)
    pathNode(kleinRibbons.join(' '), 0, 140, 1080, 920, [1080, 920], { type: 'transparent' }, {
      name: '克莱因蓝波纹',
      stroke: '#002fa7',
      strokeWidth: 18,
    }),
    pathNode(darkRibbons.join(' '), 0, 140, 1080, 920, [1080, 920], { type: 'transparent' }, {
      name: '墨黑波纹',
      stroke: '#111216',
      strokeWidth: 20,
    }),
    // Bold vermilion optical focus disc cutting cleanly through the wave field
    shapeNode('ellipse', 610, 440, 340, 340, solid('#d62b14'), {
      name: '朱红焦点圆',
      shadow: { color: '#111216', blur: 32, offsetX: 0, offsetY: 14 },
    }),
    textNode('TDC\n26', 610, 440, 340, 340, {
      name: '圆内印记',
      fontSize: 82,
      fontFamily: ARCHIVO,
      lineHeight: 0.96,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#ffffff'),
    }),

    // Stark Swiss Typographic Lower Half
    lineNode(68, 1110, 944, '#111216', 5, { name: '标题顶线' }),
    textNode('动态字体与\n平面设计展', 68, 1138, 944, 260, {
      name: '标题',
      fontSize: 112,
      fontFamily: SANS,
      fontWeight: 'bold',
      lineHeight: 1.12,
      textFill: solid('#111216'),
    }),
    textNode('当网格开始弯曲——全球百位平面设计师的实验海报原作展', 68, 1418, 944, 54, {
      name: '副标题',
      fontSize: 30,
      fontWeight: 'bold',
      textFill: solid('#002fa7'),
    }),

    // Asymmetric 3-column Swiss info grid
    lineNode(68, 1510, 944, '#111216', 2, { name: '网格线' }),
    textNode('01 / 展期', 68, 1542, 290, 36, { name: '标签一', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#b82512') }),
    textNode('11.20 — 01.18\n周二至周日', 68, 1590, 290, 96, { name: '信息一', fontSize: 28, fontWeight: 'bold', lineHeight: 1.45, textFill: solid('#111216') }),

    textNode('02 / 地点', 394, 1542, 290, 36, { name: '标签二', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#b82512') }),
    textNode('西岸穹顶艺术馆\nA2 视觉展厅', 394, 1590, 290, 96, { name: '信息二', fontSize: 28, fontWeight: 'bold', lineHeight: 1.45, textFill: solid('#111216') }),

    textNode('03 / 论坛', 720, 1542, 292, 36, { name: '标签三', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#b82512') }),
    textNode('开幕对谈与工作坊\n早鸟票 ¥60', 720, 1590, 292, 96, { name: '信息三', fontSize: 28, fontWeight: 'bold', lineHeight: 1.45, textFill: solid('#111216') }),

    lineNode(68, 1764, 944, '#111216', 3, { name: '底粗线' }),
    textNode('INTERNATIONAL TYPOGRAPHIC EXHIBITION · DINGCARD PRESS', 68, 1794, 944, 40, {
      name: '品牌',
      fontSize: 21,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#111216'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 5. Song-Dynasty Contemporary Ink Mountains & Tea Salon Poster (`ink-salon`).
 * Multi-layered flowing cubic-Bézier sumi-ink mountain ridges (NO triangles!)
 * with feathered atmospheric mist, a luminous cinnabar sun disc, vertical Song
 * serif title, and crimson seal stamp.
 */
export function createInkSalonDocument(): FreeformDocument {
  // Smooth organic Song-Dynasty sumi-ink mountain silhouettes (overscan bleed edges!)
  const farPeak = 'M -20 680 C 120 490 250 320 410 380 C 560 436 690 210 860 280 C 970 326 1040 420 1120 460 L 1120 820 L -20 820 Z'
  const midPeak = 'M -20 720 C 110 560 230 390 360 460 C 510 540 620 350 790 430 C 920 490 1010 520 1120 560 L 1120 840 L -20 840 Z'
  const nearPeak = 'M -20 760 C 170 610 310 540 490 620 C 660 695 810 510 990 590 C 1050 618 1090 640 1120 655 L 1120 880 L -20 880 Z'
  const mistRibbon = 'M 0 64 C 240 24 440 104 680 54 C 860 18 980 78 1080 48'

  const slide = makeSlide('海报', linear([[0, '#f5f0e6'], [0.65, '#eee7d9'], [1, '#e6ddcd']], 180), [
    // Outer gallery framing line
    shapeNode('rect', 44, 44, 992, 1832, { type: 'transparent' }, {
      name: '宣纸细框',
      stroke: '#8a8275',
      strokeWidth: 1.5,
      opacity: 0.45,
    }),

    // Luminous cinnabar sun / gold moon orb in upper-left sky
    shapeNode('ellipse', 152, 200, 224, 224, radial([[0, '#d94832'], [0.7, '#b53121'], [1, '#8c2218']]), {
      name: '朱砂红日',
      shadow: { color: '#d94832', blur: 48, offsetX: 0, offsetY: 0 },
    }),

    // Flowing cubic-Bézier ink mountain layers (far misty -> mid celadon -> near deep ink)
    pathNode(farPeak, -BLEED, 540, 1080 + BLEED * 2, 760, [1100, 820], linear([[0, '#9ba6a0'], [0.6, '#c8cec7'], [1, '#eee7d9']], 180), {
      name: '远山淡墨',
      filter: { blur: 4 },
      opacity: 0.82,
    }),
    pathNode(midPeak, -BLEED, 620, 1080 + BLEED * 2, 740, [1100, 840], linear([[0, '#49535c'], [0.75, '#7c868a'], [1, '#e6ddcd']], 180), {
      name: '中景青黛',
      opacity: 0.9,
    }),
    pathNode(nearPeak, -BLEED, 710, 1080 + BLEED * 2, 680, [1100, 880], linear([[0, '#181c22'], [0.65, '#2b323b'], [1, '#4b525a']], 180), {
      name: '近山浓墨',
    }),
    // Delicate mist strokes floating between peaks
    pathNode(mistRibbon, 0, 1056, 1080, 120, [1080, 120], { type: 'transparent' }, {
      name: '山岚云线',
      stroke: '#f5f0e6',
      strokeWidth: 4,
      opacity: 0.65,
    }),

    // Monumental vertical Chinese Song serif title on the right sky
    textNode('秋山茶事', 776, 152, 160, 620, {
      name: '标题',
      fontSize: 120,
      fontFamily: SERIF,
      fontWeight: 'bold',
      vertical: true,
      letterSpacing: 16,
      textFill: solid('#181c22'),
    }),
    textNode('松风煮茗 · 古琴雅集', 688, 224, 62, 520, {
      name: '副标题',
      fontSize: 32,
      fontFamily: SERIF,
      vertical: true,
      letterSpacing: 8,
      textFill: solid('#5a5347'),
    }),
    // Crimson artisan seal stamp beside title
    shapeNode('rect', 674, 766, 78, 78, solid('#b53121'), { name: '朱文印底', cornerRadius: 8 }),
    textNode('雅集', 674, 766, 78, 78, {
      name: '角标',
      fontSize: 28,
      fontFamily: SERIF,
      fontWeight: 'bold',
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#f5f0e6'),
    }),

    // Lower serene editorial panel over dark ink base (soft warm paper sheet)
    shapeNode('rect', 72, 1344, 936, 488, solid('#f5f0e6'), {
      name: '落款纸卡',
      stroke: '#c9bfae',
      strokeWidth: 2,
      shadow: { color: '#181c22', blur: 32, offsetX: 0, offsetY: 12 },
    }),
    textNode('一盏清茶，半日浮生。\n邀十位好友围炉听琴，试今秋头采岩茶。', 124, 1396, 832, 114, {
      name: '正文',
      fontSize: 32,
      fontFamily: SERIF,
      lineHeight: 1.65,
      textFill: solid('#272420'),
    }),
    lineNode(124, 1538, 832, '#b8ae9c', 1.5, { name: '卡内细线' }),

    textNode('时辰', 124, 1572, 120, 40, { name: '标签一', fontSize: 24, fontFamily: SERIF, fontWeight: 'bold', textFill: solid('#b53121') }),
    textNode('十一月初八 · 午后二时至五时', 256, 1568, 700, 46, { name: '信息一', fontSize: 30, fontFamily: SERIF, fontWeight: 'bold', textFill: solid('#181c22') }),

    textNode('雅室', 124, 1638, 120, 40, { name: '标签二', fontSize: 24, fontFamily: SERIF, fontWeight: 'bold', textFill: solid('#b53121') }),
    textNode('西湖茅家埠 · 听松草堂', 256, 1634, 700, 46, { name: '信息二', fontSize: 30, fontFamily: SERIF, fontWeight: 'bold', textFill: solid('#181c22') }),

    textNode('席位', 124, 1704, 120, 40, { name: '标签三', fontSize: 24, fontFamily: SERIF, fontWeight: 'bold', textFill: solid('#b53121') }),
    textNode('茶席十位 · 需提前预约', 256, 1700, 700, 46, { name: '信息三', fontSize: 30, fontFamily: SERIF, fontWeight: 'bold', textFill: solid('#181c22') }),

    textNode('SONG STUDIO · AUTUMN TEA SALON 2026', 124, 1772, 832, 34, {
      name: '品牌',
      fontSize: 20,
      fontWeight: 'bold',
      letterSpacing: 3,
      textFill: solid('#6b6254'),
    }),
  ])
  return buildDoc(slide)
}

/**
 * 6. Sónar / Mutek Prismatic Sound-Art Electronic Festival Poster (`sonic-art`).
 * Pitch matte black canvas with chromatic screen-blended acid-lime, electric-cyan,
 * and hot-magenta blurred lens waves + stacked hollow & solid kinetic type.
 */
export function createSonicArtDocument(): FreeformDocument {
  // Concentric curved acoustic lens arcs
  const arc1 = 'M 140 520 A 400 400 0 0 1 940 520'
  const arc2 = 'M 210 520 A 330 330 0 0 1 870 520'
  const arc3 = 'M 280 520 A 260 260 0 0 1 800 520'
  const arc4 = 'M 140 560 A 400 400 0 0 0 940 560'
  const arc5 = 'M 210 560 A 330 330 0 0 0 870 560'
  const freqWave = 'M 0 120 L 90 120 L 130 40 L 175 200 L 220 20 L 265 220 L 315 60 L 360 175 L 410 10 L 460 230 L 515 70 L 560 165 L 610 30 L 660 210 L 710 80 L 760 155 L 810 45 L 860 190 L 910 120 L 960 120'

  const slide = makeSlide('海报', solid('#07080c'), [
    // Chromatic screen-blended prismatic light blooms (acid lime, cyan, magenta)
    shapeNode('ellipse', 80, 260, 560, 560, radial([[0, '#00e5ff'], [0.5, '#0284c7'], [1, '#07080c']]), {
      name: '电光青光斑',
      blendMode: 'screen',
      filter: { blur: 64 },
      opacity: 0.85,
    }),
    shapeNode('ellipse', 440, 290, 560, 560, radial([[0, '#ff2a85'], [0.5, '#be185d'], [1, '#07080c']]), {
      name: '品红折射斑',
      blendMode: 'screen',
      filter: { blur: 64 },
      opacity: 0.85,
    }),
    shapeNode('ellipse', 280, 520, 520, 520, radial([[0, '#c8ff00'], [0.45, '#4d7c0f'], [1, '#07080c']]), {
      name: '酸性绿光核',
      blendMode: 'screen',
      filter: { blur: 58 },
      opacity: 0.78,
    }),

    // Crisp geometric wireframe acoustic lens rings (true circular 1:1 viewBox proportion)
    pathNode([arc1, arc2, arc3, arc4, arc5].join(' '), 90, 128, 900, 900, [1080, 1080], { type: 'transparent' }, {
      name: '声学透镜环',
      stroke: '#ffffff',
      strokeWidth: 2.5,
      opacity: 0.75,
    }),
    // Sharp audio frequency oscilloscope wave slicing horizontally across the lens split
    pathNode(freqWave, 60, 478, 960, 200, [960, 240], { type: 'transparent' }, {
      name: '频谱折线',
      stroke: '#c8ff00',
      strokeWidth: 4,
    }),

    // Top technical festival header
    shapeNode('rect', 68, 64, 240, 44, solid('#c8ff00'), { name: '角标底', cornerRadius: 4 }),
    textNode('SONIC LAB 26', 68, 64, 240, 44, {
      name: '角标',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 3,
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#07080c'),
    }),
    textNode('AUDIOVISUAL FESTIVAL', 480, 72, 532, 36, {
      name: '副标眉',
      fontSize: 22,
      fontWeight: 'bold',
      letterSpacing: 4,
      align: 'right',
      textFill: solid('#e5e7eb'),
    }),
    lineNode(68, 128, 944, '#ffffff', 1.5, { name: '顶线', opacity: 0.35 }),

    // Hollow kinetic echo title layered cleanly above solid display title
    textNode('SYNTHESIS', 68, 990, 944, 144, {
      name: '空心大字',
      fontSize: 130,
      fontFamily: ARCHIVO,
      letterSpacing: 4,
      textFill: solid('#c8ff00'),
      effect: { type: 'hollow', amount: 26 },
    }),
    textNode('声景共振节', 68, 1154, 944, 138, {
      name: '标题',
      fontSize: 112,
      fontFamily: SANS,
      fontWeight: 'bold',
      letterSpacing: 8,
      textFill: solid('#ffffff'),
    }),
    textNode('合成器现场 · 空间音频装置 · 实时视觉投影', 68, 1308, 944, 52, {
      name: '副标题',
      fontSize: 32,
      fontWeight: 'bold',
      letterSpacing: 2,
      textFill: solid('#c8ff00'),
    }),

    // Technical grid lineup & stage table
    lineNode(68, 1396, 944, '#ffffff', 2, { name: '演出顶线', opacity: 0.4 }),
    textNode('LIVE A/V', 68, 1430, 200, 36, { name: '标签一', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#c8ff00') }),
    textNode('KAIRO · NORA V · 电子荒原 · MONO LAB', 284, 1426, 728, 46, { name: '信息一', fontSize: 30, fontWeight: 'bold', textFill: solid('#ffffff') }),
    lineNode(68, 1498, 944, '#ffffff', 1, { name: '细线一', opacity: 0.2 }),

    textNode('DATE', 68, 1528, 200, 36, { name: '标签二', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#c8ff00') }),
    textNode('12 月 12 — 13 日 · 19:00 — 02:00', 284, 1524, 728, 46, { name: '信息二', fontSize: 30, fontWeight: 'bold', textFill: solid('#ffffff') }),
    lineNode(68, 1596, 944, '#ffffff', 1, { name: '细线二', opacity: 0.2 }),

    textNode('STAGE', 68, 1626, 200, 36, { name: '标签三', fontSize: 22, fontWeight: 'bold', letterSpacing: 2, textFill: solid('#c8ff00') }),
    textNode('油罐艺术中心 · 5 号罐体主舞台', 284, 1622, 728, 46, { name: '信息三', fontSize: 30, fontWeight: 'bold', textFill: solid('#ffffff') }),

    // High-contrast acid lime CTA bar
    shapeNode('rect', 68, 1712, 420, 74, solid('#c8ff00'), { name: '按钮底板', cornerRadius: 8 }),
    textNode('早鸟双日票 · 立即预约 →', 68, 1712, 420, 74, {
      name: '按钮文字',
      fontSize: 28,
      fontWeight: 'bold',
      align: 'center',
      verticalAlign: 'middle',
      textFill: solid('#07080c'),
    }),
    textNode('48KHZ · 128 BPM\nNO PHOTOGRAPHY', 540, 1714, 472, 70, {
      name: '品牌',
      fontSize: 21,
      fontWeight: 'bold',
      letterSpacing: 3,
      lineHeight: 1.5,
      align: 'right',
      textFill: solid('#d1d5db'),
    }),
  ])
  return buildDoc(slide)
}
