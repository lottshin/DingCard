// Four cohesive 2D depth-layered commercial poster templates sharing one
// studio visual grammar across 3:4 (xhs), 16:9 (landscape), 1:1 (square),
// and 9:16 (story):
//   1. Full-bleed Clean Plate backdrop (`背景图`)
//   2. Oversized midground display headline (`标题`)
//   3. Grounded transparent cutout subject (`前景主体`) + dual contact shadows
//      layered ABOVE the display title for true magazine depth occlusion
//   4. Live editable `blendMode: 'multiply'` surface label text (`标贴主字` /
//      `标贴副字` / `标贴规格`) printed directly onto the subject's label
//   5. Restrained editorial framing (eyebrow, brand, subtitle, details, CTA)

import { createDefaultImageFraming } from '../freeform/imageFraming'
import { normalizeFreeformDocumentV44 } from '../freeform/sceneDocument'
import type {
  BlendMode,
  ColorPaint,
  FreeformDocument,
  FreeformImageElement,
  FreeformSceneNode,
  FreeformShapeElement,
  FreeformSlide,
  FreeformTextElement,
  SceneFilter,
  ShadowPaint,
  ShapeFill,
} from '../freeform/types'
import { randomId } from '../uid'

const BLEED = 16
const PLATE_SRC = '/templates/layered-studio-plate.svg'
const FLACON_SRC = '/templates/layered-flacon.svg'

const SANS = "'Noto Sans SC', sans-serif"
const SERIF = "'Noto Serif SC', serif"
const PLAYFAIR = "'Playfair Display', serif"

const INK = '#1c1917'
const MUTED = '#433e37'
const LABEL_INK = '#24201c'
const RULE = '#2b2622'
const PAPER = '#ece7df'
const IVORY = '#f5f1ea'

const solid = (color: string): ColorPaint => ({ type: 'solid', color })

function textNode(
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: Partial<Pick<
    FreeformTextElement,
    'fontSize' | 'fontFamily' | 'textFill' | 'align' | 'fontWeight' | 'name'
    | 'lineHeight' | 'letterSpacing' | 'opacity' | 'shadow' | 'blendMode' | 'verticalAlign'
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
    rotation: 0,
    scale: 1,
    text,
    fontSize: options.fontSize ?? 28,
    fontFamily: options.fontFamily ?? SANS,
    textFill: options.textFill ?? solid(INK),
    align: options.align ?? 'left',
    fontWeight: options.fontWeight ?? 'normal',
    ...(options.lineHeight !== undefined ? { lineHeight: options.lineHeight } : {}),
    ...(options.letterSpacing !== undefined ? { letterSpacing: options.letterSpacing } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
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
    cornerRadius?: number
    opacity?: number
    filter?: SceneFilter
    shadow?: ShadowPaint
    blendMode?: BlendMode
  } = {},
): FreeformShapeElement {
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
    rotation: 0,
    scale: 1,
    fill,
    stroke: INK,
    strokeWidth: 0,
    ...(options.cornerRadius !== undefined ? { cornerRadius: options.cornerRadius } : {}),
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
    ...(options.filter ? { filter: { ...options.filter } } : {}),
    ...(options.shadow ? { shadow: { ...options.shadow } } : {}),
    ...(options.blendMode ? { blendMode: options.blendMode } : {}),
  }
}

function lineNode(
  x: number,
  y: number,
  width: number,
  stroke: string,
  strokeWidth = 1,
  options: { name?: string; opacity?: number } = {},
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
    rotation: 0,
    scale: 1,
    stroke,
    strokeWidth,
    cap: 'butt',
    ...(options.opacity !== undefined ? { opacity: options.opacity } : {}),
  }
}

function cutoutImageNode(
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
): FreeformImageElement {
  return {
    id: randomId(),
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
    src: FLACON_SRC,
    alt: '前景产品主体',
    fit: 'contain',
    framing: createDefaultImageFraming(),
  }
}

function plateShape(width: number, height: number): FreeformShapeElement {
  return shapeNode(
    'rect',
    -BLEED,
    -BLEED,
    width + BLEED * 2,
    height + BLEED * 2,
    { type: 'image', src: PLATE_SRC, fit: 'cover', framing: createDefaultImageFraming() },
    { name: '背景图' },
  )
}

function buildDoc(slide: FreeformSlide): FreeformDocument {
  return normalizeFreeformDocumentV44({
    documentVersion: 44,
    activeSlideId: slide.id,
    slides: [slide],
  })!
}

/**
 * 1. Layered Commercial Hero — 3:4 (1080×1440, `layered-hero`).
 * Editorial masthead + oversized midground display headline occluded by a
 * grounded foreground cutout + multiply surface label + stone-plinth footer.
 */
export function createLayeredHeroDocument(): FreeformDocument {
  const width = 1080
  const height = 1440
  return buildDoc({
    id: randomId(),
    name: '主视觉 · 3:4',
    width,
    height,
    background: solid(PAPER),
    nodes: [
      plateShape(width, height),
      lineNode(64, 114, 952, RULE, 1, { name: '顶栏线', opacity: 0.28 }),
      textNode('AUTUMN EDITION · NO.04', 64, 62, 520, 38, {
        name: '角标',
        fontSize: 20,
        letterSpacing: 4,
        textFill: solid(MUTED),
      }),
      textNode('ATELIER KIRI', 620, 62, 396, 38, {
        name: '品牌',
        fontSize: 20,
        align: 'right',
        letterSpacing: 5,
        textFill: solid(MUTED),
      }),
      // Giant midground display title — partially occluded by foreground subject
      textNode('KIRI', 48, 126, 984, 276, {
        name: '标题',
        fontSize: 224,
        fontFamily: PLAYFAIR,
        align: 'center',
        letterSpacing: 28,
        lineHeight: 1.05,
        textFill: solid(INK),
        opacity: 0.9,
      }),
      // Dual grounding shadows beneath the cutout base
      shapeNode('ellipse', 320, 1094, 440, 64, solid(INK), {
        name: '主体软影',
        opacity: 0.16,
        filter: { blur: 24 },
      }),
      shapeNode('ellipse', 382, 1110, 316, 28, solid(INK), {
        name: '主体接触影',
        opacity: 0.28,
        filter: { blur: 7 },
      }),
      // Foreground transparent cutout subject layered ABOVE display title
      cutoutImageNode('前景主体', 270, 268, 540, 870),
      // Live editable multiply-blended label printed onto the subject's surface
      textNode('K I R I', 410, 694, 260, 52, {
        name: '标贴主字',
        fontSize: 32,
        fontFamily: PLAYFAIR,
        align: 'center',
        letterSpacing: 6,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.88,
      }),
      textNode('雾 杉', 410, 758, 260, 48, {
        name: '标贴副字',
        fontSize: 28,
        fontFamily: SERIF,
        align: 'center',
        letterSpacing: 10,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.78,
      }),
      textNode('EDP · 50 ML', 402, 856, 276, 34, {
        name: '标贴规格',
        fontSize: 18,
        fontFamily: SANS,
        align: 'center',
        letterSpacing: 2,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.68,
      }),
      // Editorial stone-plinth footer
      lineNode(64, 1188, 952, RULE, 1, { name: '底栏线', opacity: 0.3 }),
      textNode('雪松冷雾与湿润苔藓的木质清香', 64, 1214, 640, 52, {
        name: '副标题',
        fontSize: 32,
        fontFamily: SERIF,
        letterSpacing: 2,
        textFill: solid(INK),
      }),
      textNode('前调 青柠叶 · 中调 日本冷杉 · 后调 白雪松', 64, 1278, 640, 40, {
        name: '信息一',
        fontSize: 22,
        letterSpacing: 1,
        textFill: solid(MUTED),
      }),
      textNode('50 ML · ¥ 680', 720, 1218, 296, 44, {
        name: '信息二',
        fontSize: 26,
        fontFamily: PLAYFAIR,
        align: 'right',
        fontWeight: 'bold',
        letterSpacing: 2,
        textFill: solid(INK),
      }),
      shapeNode('rect', 796, 1278, 220, 52, solid(INK), {
        name: '按钮底板',
        cornerRadius: 26,
      }),
      textNode('探索香氛', 796, 1282, 220, 44, {
        name: '按钮文字',
        fontSize: 22,
        align: 'center',
        verticalAlign: 'middle',
        letterSpacing: 3,
        textFill: solid(IVORY),
      }),
    ],
  })
}

/**
 * 2. Layered Commercial Banner — 16:9 (1920×1080, `layered-banner`).
 * Widescreen asymmetric staging: editorial column on the left, grounded
 * foreground cutout + multiply surface label on the right.
 */
export function createLayeredBannerDocument(): FreeformDocument {
  const width = 1920
  const height = 1080
  return buildDoc({
    id: randomId(),
    name: '横幅 · 16:9',
    width,
    height,
    background: solid(PAPER),
    nodes: [
      plateShape(width, height),
      textNode('AUTUMN EDITION · NO.04', 96, 84, 580, 38, {
        name: '角标',
        fontSize: 20,
        letterSpacing: 4,
        textFill: solid(MUTED),
      }),
      lineNode(96, 138, 900, RULE, 1, { name: '顶栏线', opacity: 0.28 }),
      // Giant architectural title positioned behind the foreground subject layer
      textNode('KIRI', 96, 184, 1080, 236, {
        name: '标题',
        fontSize: 188,
        fontFamily: PLAYFAIR,
        letterSpacing: 20,
        lineHeight: 1.05,
        textFill: solid(INK),
        opacity: 0.92,
      }),
      textNode('雪松冷雾与湿润苔藓的木质清香', 96, 448, 880, 62, {
        name: '副标题',
        fontSize: 38,
        fontFamily: SERIF,
        letterSpacing: 2,
        textFill: solid(INK),
      }),
      textNode('萃取京都北山冷杉与初雨青苔，在冷冽木质与温润琥珀之间留下一道克制的呼吸感。', 96, 532, 820, 120, {
        name: '正文',
        fontSize: 24,
        lineHeight: 1.7,
        letterSpacing: 1,
        textFill: solid(MUTED),
      }),
      lineNode(96, 738, 900, RULE, 1, { name: '底栏线', opacity: 0.3 }),
      textNode('前调 青柠叶 · 中调 日本冷杉 · 后调 白雪松', 96, 770, 560, 40, {
        name: '信息一',
        fontSize: 22,
        letterSpacing: 1,
        textFill: solid(MUTED),
      }),
      textNode('50 ML · ¥ 680', 676, 770, 320, 42, {
        name: '信息二',
        fontSize: 26,
        fontFamily: PLAYFAIR,
        align: 'right',
        fontWeight: 'bold',
        letterSpacing: 2,
        textFill: solid(INK),
      }),
      shapeNode('rect', 96, 858, 240, 58, solid(INK), {
        name: '按钮底板',
        cornerRadius: 29,
      }),
      textNode('探索香氛', 96, 864, 240, 46, {
        name: '按钮文字',
        fontSize: 22,
        align: 'center',
        verticalAlign: 'middle',
        letterSpacing: 3,
        textFill: solid(IVORY),
      }),
      textNode('ATELIER KIRI', 376, 868, 620, 38, {
        name: '品牌',
        fontSize: 20,
        align: 'right',
        letterSpacing: 5,
        textFill: solid(MUTED),
      }),
      // Right-staged grounded subject + multiply surface label
      shapeNode('ellipse', 1208, 912, 424, 60, solid(INK), {
        name: '主体软影',
        opacity: 0.16,
        filter: { blur: 24 },
      }),
      shapeNode('ellipse', 1268, 928, 304, 26, solid(INK), {
        name: '主体接触影',
        opacity: 0.28,
        filter: { blur: 7 },
      }),
      cutoutImageNode('前景主体', 1160, 116, 520, 840),
      textNode('K I R I', 1294, 528, 252, 50, {
        name: '标贴主字',
        fontSize: 30,
        fontFamily: PLAYFAIR,
        align: 'center',
        letterSpacing: 6,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.88,
      }),
      textNode('雾 杉', 1294, 590, 252, 46, {
        name: '标贴副字',
        fontSize: 26,
        fontFamily: SERIF,
        align: 'center',
        letterSpacing: 10,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.78,
      }),
      textNode('EDP · 50 ML', 1286, 682, 268, 34, {
        name: '标贴规格',
        fontSize: 18,
        fontFamily: SANS,
        align: 'center',
        letterSpacing: 2,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.68,
      }),
    ],
  })
}

/**
 * 3. Layered Commercial Square — 1:1 (1080×1080, `layered-square`).
 * Compact square composition for social feeds & storefront hero tiles.
 */
export function createLayeredSquareDocument(): FreeformDocument {
  const width = 1080
  const height = 1080
  return buildDoc({
    id: randomId(),
    name: '方图 · 1:1',
    width,
    height,
    background: solid(PAPER),
    nodes: [
      plateShape(width, height),
      lineNode(56, 98, 968, RULE, 1, { name: '顶栏线', opacity: 0.28 }),
      textNode('AUTUMN EDITION · NO.04', 56, 48, 520, 36, {
        name: '角标',
        fontSize: 19,
        letterSpacing: 4,
        textFill: solid(MUTED),
      }),
      textNode('ATELIER KIRI', 600, 48, 424, 36, {
        name: '品牌',
        fontSize: 19,
        align: 'right',
        letterSpacing: 5,
        textFill: solid(MUTED),
      }),
      textNode('KIRI', 48, 112, 984, 230, {
        name: '标题',
        fontSize: 184,
        fontFamily: PLAYFAIR,
        align: 'center',
        letterSpacing: 24,
        lineHeight: 1.05,
        textFill: solid(INK),
        opacity: 0.9,
      }),
      shapeNode('ellipse', 356, 816, 368, 52, solid(INK), {
        name: '主体软影',
        opacity: 0.16,
        filter: { blur: 20 },
      }),
      shapeNode('ellipse', 406, 830, 268, 24, solid(INK), {
        name: '主体接触影',
        opacity: 0.28,
        filter: { blur: 6 },
      }),
      cutoutImageNode('前景主体', 320, 214, 440, 640),
      textNode('K I R I', 436, 526, 208, 40, {
        name: '标贴主字',
        fontSize: 24,
        fontFamily: PLAYFAIR,
        align: 'center',
        letterSpacing: 4,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.88,
      }),
      textNode('雾 杉', 436, 576, 208, 38, {
        name: '标贴副字',
        fontSize: 22,
        fontFamily: SERIF,
        align: 'center',
        letterSpacing: 8,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.78,
      }),
      textNode('EDP · 50 ML', 428, 644, 224, 32, {
        name: '标贴规格',
        fontSize: 18,
        fontFamily: SANS,
        align: 'center',
        letterSpacing: 1,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.68,
      }),
      lineNode(56, 896, 968, RULE, 1, { name: '底栏线', opacity: 0.3 }),
      textNode('雪松冷雾与湿润苔藓的木质清香', 56, 922, 648, 48, {
        name: '副标题',
        fontSize: 30,
        fontFamily: SERIF,
        letterSpacing: 2,
        textFill: solid(INK),
      }),
      textNode('前调 青柠叶 · 中调 日本冷杉 · 后调 白雪松', 56, 980, 648, 38, {
        name: '信息一',
        fontSize: 21,
        letterSpacing: 1,
        textFill: solid(MUTED),
      }),
      textNode('50 ML · ¥ 680', 720, 924, 304, 42, {
        name: '信息二',
        fontSize: 25,
        fontFamily: PLAYFAIR,
        align: 'right',
        fontWeight: 'bold',
        letterSpacing: 2,
        textFill: solid(INK),
      }),
      shapeNode('rect', 804, 976, 220, 48, solid(INK), {
        name: '按钮底板',
        cornerRadius: 24,
      }),
      textNode('探索香氛', 804, 980, 220, 40, {
        name: '按钮文字',
        fontSize: 20,
        align: 'center',
        verticalAlign: 'middle',
        letterSpacing: 3,
        textFill: solid(IVORY),
      }),
    ],
  })
}

/**
 * 4. Layered Commercial Story — 9:16 (1080×1920, `layered-story`).
 * Tall mobile vertical campaign poster with sculptural upper depth title,
 * grounded foreground cutout, multiply surface label, and generous lower copy.
 */
export function createLayeredStoryDocument(): FreeformDocument {
  const width = 1080
  const height = 1920
  return buildDoc({
    id: randomId(),
    name: '竖屏 · 9:16',
    width,
    height,
    background: solid(PAPER),
    nodes: [
      plateShape(width, height),
      lineNode(64, 144, 952, RULE, 1, { name: '顶栏线', opacity: 0.28 }),
      textNode('AUTUMN EDITION · NO.04', 64, 84, 520, 40, {
        name: '角标',
        fontSize: 21,
        letterSpacing: 4,
        textFill: solid(MUTED),
      }),
      textNode('ATELIER KIRI', 620, 84, 396, 40, {
        name: '品牌',
        fontSize: 21,
        align: 'right',
        letterSpacing: 5,
        textFill: solid(MUTED),
      }),
      textNode('KIRI', 48, 184, 984, 296, {
        name: '标题',
        fontSize: 240,
        fontFamily: PLAYFAIR,
        align: 'center',
        letterSpacing: 30,
        lineHeight: 1.05,
        textFill: solid(INK),
        opacity: 0.9,
      }),
      shapeNode('ellipse', 290, 1326, 500, 72, solid(INK), {
        name: '主体软影',
        opacity: 0.16,
        filter: { blur: 26 },
      }),
      shapeNode('ellipse', 360, 1344, 360, 32, solid(INK), {
        name: '主体接触影',
        opacity: 0.28,
        filter: { blur: 8 },
      }),
      cutoutImageNode('前景主体', 240, 366, 600, 1010),
      textNode('K I R I', 388, 866, 304, 58, {
        name: '标贴主字',
        fontSize: 36,
        fontFamily: PLAYFAIR,
        align: 'center',
        letterSpacing: 7,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.88,
      }),
      textNode('雾 杉', 388, 938, 304, 52, {
        name: '标贴副字',
        fontSize: 32,
        fontFamily: SERIF,
        align: 'center',
        letterSpacing: 12,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.78,
      }),
      textNode('EDP · 50 ML', 380, 1054, 320, 36, {
        name: '标贴规格',
        fontSize: 19,
        fontFamily: SANS,
        align: 'center',
        letterSpacing: 2,
        textFill: solid(LABEL_INK),
        blendMode: 'multiply',
        opacity: 0.68,
      }),
      lineNode(64, 1456, 952, RULE, 1, { name: '底栏线', opacity: 0.3 }),
      textNode('雪松冷雾与湿润苔藓的木质清香', 64, 1492, 952, 60, {
        name: '副标题',
        fontSize: 38,
        fontFamily: SERIF,
        align: 'center',
        letterSpacing: 3,
        textFill: solid(INK),
      }),
      textNode('萃取京都北山冷杉与初雨青苔，在冷冽木质与温润琥珀之间留下一道克制的呼吸感。', 100, 1568, 880, 96, {
        name: '正文',
        fontSize: 24,
        align: 'center',
        lineHeight: 1.65,
        letterSpacing: 1,
        textFill: solid(MUTED),
      }),
      textNode('前调 青柠叶 · 中调 日本冷杉 · 后调 白雪松', 64, 1702, 540, 42, {
        name: '信息一',
        fontSize: 22,
        letterSpacing: 1,
        textFill: solid(MUTED),
      }),
      textNode('50 ML · ¥ 680', 620, 1702, 396, 42, {
        name: '信息二',
        fontSize: 26,
        fontFamily: PLAYFAIR,
        align: 'right',
        fontWeight: 'bold',
        letterSpacing: 2,
        textFill: solid(INK),
      }),
      shapeNode('rect', 340, 1784, 400, 64, solid(INK), {
        name: '按钮底板',
        cornerRadius: 32,
      }),
      textNode('探索香氛', 340, 1790, 400, 52, {
        name: '按钮文字',
        fontSize: 24,
        align: 'center',
        verticalAlign: 'middle',
        letterSpacing: 4,
        textFill: solid(IVORY),
      }),
    ],
  })
}
