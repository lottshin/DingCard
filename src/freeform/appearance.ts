// Appearance property algorithms — pure validators shared by the document
// validator, the action reducer, and the runtime mutation checks.
//
// v6 adds optional appearance fields to scene leaves: `opacity` and `shadow`
// on every leaf, `lineHeight` / `letterSpacing` / `italic` on text, and
// `cornerRadius` on shapes. v7 adds a `filter` stack and `blendMode` on every
// leaf, `dash` / `cap` on lines, and the star/hexagon shapes. v8 adds
// multi-stop gradient paints (`stops`) and the text outline (`stroke` /
// `strokeWidth` on text). v15 path nodes add `join` and `fillRule` and carry
// their own `viewBox`. All fields are strictly bounded; absent means the
// respective default (opaque, no shadow, browser line-height, no tracking,
// upright text, the stylesheet's 16px rect radius, unfiltered, normal
// blending, solid round-cap strokes, round joins, nonzero fills, no text
// outline). v20 text adds `verticalAlign`, `paragraphSpacing` and `list`.

import { isHexColor } from './paint'
import type {
  BlendMode,
  GradientStop,
  LinePoint,
  PathViewBox,
  SceneFilter,
  ShadowPaint,
  TextList,
  TextVerticalAlign,
} from './types'

const SHADOW_REQUIRED_KEYS = ['color', 'blur', 'offsetX', 'offsetY'] as const
const SHADOW_BASE_KEYS = new Set<string>(SHADOW_REQUIRED_KEYS)
const SHADOW_EXTENDED_KEYS = new Set<string>([...SHADOW_REQUIRED_KEYS, 'opacity', 'spread', 'inset'])
const FILTER_KEYS = new Set(['brightness', 'contrast', 'saturation', 'blur'])
/** v18 filter keys; rejected on documents from before that version. */
const EXTENDED_FILTER_KEYS = new Set(['hue', 'grayscale', 'sepia'])

export const BLEND_MODES: readonly BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
]

const BLEND_MODE_SET = new Set<string>(BLEND_MODES)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

export function isValidOpacity(value: unknown): value is number {
  return isFiniteIn(value, 0, 1)
}

export function isValidLineHeight(value: unknown): value is number {
  return isFiniteIn(value, 0.5, 4)
}

export function isValidLetterSpacing(value: unknown): value is number {
  return isFiniteIn(value, -50, 200)
}

/** Circular arc text curvature (-100..100, non-zero); 0/absent means straight text. */
export function isValidTextCurve(value: unknown): value is number {
  return isFiniteIn(value, -100, 100) && value !== 0
}

export function isValidCornerRadius(value: unknown): value is number {
  return isFiniteIn(value, 0, 2000)
}

export const BACKDROP_BLUR_MAX = 80

/** Shape backdrop blur radius in px (glassmorphism); stored only when positive. */
export function isValidBackdropBlur(value: unknown): value is number {
  return isFiniteIn(value, 0, BACKDROP_BLUR_MAX) && value > 0
}

/** Space between paragraphs (v20), in px: stored only when there is some. */
export function isValidParagraphSpacing(value: unknown): value is number {
  return isFiniteIn(value, 0, 1000) && value > 0
}

export function isTextVerticalAlign(value: unknown): value is TextVerticalAlign {
  return value === 'middle' || value === 'bottom'
}

export function isTextList(value: unknown): value is TextList {
  return value === 'bullet' || value === 'number'
}

export function cloneShadowPaint(value: unknown, extended = true): ShadowPaint | null {
  if (!isRecord(value)) return null
  const keys = Object.keys(value)
  const allowed = extended ? SHADOW_EXTENDED_KEYS : SHADOW_BASE_KEYS
  if (
    keys.length < SHADOW_REQUIRED_KEYS.length
    || !keys.every((key) => allowed.has(key))
    || !SHADOW_REQUIRED_KEYS.every((key) => key in value)
  ) {
    return null
  }
  if (
    !isHexColor(value.color) ||
    !isFiniteIn(value.blur, 0, 400) ||
    !isFiniteIn(value.offsetX, -1000, 1000) ||
    !isFiniteIn(value.offsetY, -1000, 1000)
  ) {
    return null
  }
  const out: ShadowPaint = {
    color: value.color,
    blur: value.blur,
    offsetX: value.offsetX,
    offsetY: value.offsetY,
  }
  if (value.opacity !== undefined) {
    if (!isFiniteIn(value.opacity, 0, 1)) return null
    if (value.opacity < 1) out.opacity = Math.round(value.opacity * 100) / 100
  }
  if (value.spread !== undefined) {
    if (!isFiniteIn(value.spread, -100, 200)) return null
    if (value.spread !== 0) out.spread = value.spread
  }
  if (value.inset !== undefined) {
    if (typeof value.inset !== 'boolean') return null
    if (value.inset) out.inset = true
  }
  return out
}

export function shadowPaintEquals(a: ShadowPaint | undefined, b: ShadowPaint | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.color === b.color
    && a.blur === b.blur
    && a.offsetX === b.offsetX
    && a.offsetY === b.offsetY
    && (a.opacity ?? 1) === (b.opacity ?? 1)
    && (a.spread ?? 0) === (b.spread ?? 0)
    && Boolean(a.inset) === Boolean(b.inset)
}

/** Combine a #RRGGBB hex color with an optional 0..1 opacity into CSS color syntax. */
export function shadowColorCss(color: string, opacity?: number): string {
  if (opacity === undefined || opacity >= 1) return color
  const clamped = Math.max(0, Math.min(1, Math.round(opacity * 100) / 100))
  if (isHexColor(color)) {
    const r = parseInt(color.slice(1, 3), 16)
    const g = parseInt(color.slice(3, 5), 16)
    const b = parseInt(color.slice(5, 7), 16)
    return `rgba(${r}, ${g}, ${b}, ${clamped})`
  }
  return color
}

/** CSS shadow string for text-shadow and filter: drop-shadow() (no spread/inset). */
export function shadowCss(shadow: ShadowPaint): string {
  const color = shadowColorCss(shadow.color, shadow.opacity)
  return `${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px ${color}`
}

/** CSS box-shadow string supporting spread and inset in addition to opacity. */
export function boxShadowCss(shadow: ShadowPaint): string {
  const color = shadowColorCss(shadow.color, shadow.opacity)
  const prefix = shadow.inset ? 'inset ' : ''
  const spread = shadow.spread !== undefined && shadow.spread !== 0 ? ` ${shadow.spread}px` : ''
  return `${prefix}${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px${spread} ${color}`
}

export interface ShadowPreset {
  id: 'soft' | 'elevated' | 'hard' | 'glow' | 'inset'
  label: string
  shadow: ShadowPaint
  /** Scaled CSS box-shadow for the compact inspector thumbnail card. */
  previewShadow: string
}

export const SHADOW_PRESETS: readonly ShadowPreset[] = [
  {
    id: 'soft',
    label: '柔和',
    shadow: { color: '#0f172a', offsetX: 0, offsetY: 12, blur: 32, opacity: 0.18 },
    previewShadow: '0 4px 10px rgba(15, 23, 42, 0.20)',
  },
  {
    id: 'elevated',
    label: '悬浮',
    shadow: { color: '#0f172a', offsetX: 0, offsetY: 22, blur: 48, spread: -6, opacity: 0.28 },
    previewShadow: '0 7px 14px -2px rgba(15, 23, 42, 0.32)',
  },
  {
    id: 'hard',
    label: '硬边',
    shadow: { color: '#18181b', offsetX: 8, offsetY: 8, blur: 0, opacity: 0.9 },
    previewShadow: '3px 3px 0 rgba(24, 24, 27, 0.88)',
  },
  {
    id: 'glow',
    label: '光晕',
    shadow: { color: '#f97316', offsetX: 0, offsetY: 0, blur: 32, spread: 2, opacity: 0.5 },
    previewShadow: '0 0 11px 1px rgba(249, 115, 22, 0.58)',
  },
  {
    id: 'inset',
    label: '内阴影',
    shadow: { color: '#0f172a', offsetX: 0, offsetY: 4, blur: 16, opacity: 0.26, inset: true },
    previewShadow: 'inset 0 2px 6px rgba(15, 23, 42, 0.32)',
  },
]

export function isValidBlendMode(value: unknown): value is BlendMode {
  return typeof value === 'string' && BLEND_MODE_SET.has(value)
}

/** Validate + clone a filter stack; null rejects. At least one key required.
 * `extended` also accepts the v18 keys (hue/grayscale/sepia); live documents
 * always pass true, strict validation gates it on the input version. */
export function cloneSceneFilter(value: unknown, extended: boolean): SceneFilter | null {
  if (!isRecord(value)) return null
  const keys = Object.keys(value)
  if (
    keys.length === 0 ||
    !keys.every((key) => FILTER_KEYS.has(key) || (extended && EXTENDED_FILTER_KEYS.has(key)))
  ) {
    return null
  }
  const out: SceneFilter = {}
  for (const key of keys) {
    const max = key === 'blur' ? 100 : key === 'hue' ? 360 : key === 'grayscale' || key === 'sepia' ? 1 : 3
    if (!isFiniteIn(value[key], 0, max)) return null
    out[key as keyof SceneFilter] = value[key] as number
  }
  return out
}

export function sceneFilterEquals(a: SceneFilter | undefined, b: SceneFilter | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    if (a[key as keyof SceneFilter] !== b[key as keyof SceneFilter]) return false
  }
  return true
}

export function sceneFilterCss(filter: SceneFilter): string {
  const parts: string[] = []
  if (filter.brightness !== undefined) parts.push(`brightness(${filter.brightness})`)
  if (filter.contrast !== undefined) parts.push(`contrast(${filter.contrast})`)
  if (filter.saturation !== undefined) parts.push(`saturate(${filter.saturation})`)
  if (filter.grayscale !== undefined) parts.push(`grayscale(${filter.grayscale})`)
  if (filter.sepia !== undefined) parts.push(`sepia(${filter.sepia})`)
  if (filter.hue !== undefined) parts.push(`hue-rotate(${filter.hue}deg)`)
  if (filter.blur !== undefined) parts.push(`blur(${filter.blur}px)`)
  return parts.join(' ')
}

export function isValidDash(value: unknown): value is number {
  return isFiniteIn(value, 1, 500)
}

export function isValidLineCap(value: unknown): value is 'round' | 'butt' | 'square' {
  return value === 'round' || value === 'butt' || value === 'square'
}

export function isValidLineEndpointCap(value: unknown): value is 'none' | 'arrow' | 'dot' {
  return value === 'none' || value === 'arrow' || value === 'dot'
}

export const LINE_POINTS_MIN = 2
export const LINE_POINTS_MAX = 64
const LINE_POINT_KEYS = new Set(['x', 'y'])

/**
 * Clone a polyline vertex list: 2–64 points, each exactly `{x, y}` with
 * finite coordinates inside the node box (0 ≤ x ≤ width, 0 ≤ y ≤ height).
 */
export function cloneLinePoints(
  value: unknown,
  width: number,
  height: number,
): LinePoint[] | null {
  if (
    !Array.isArray(value)
    || value.length < LINE_POINTS_MIN
    || value.length > LINE_POINTS_MAX
  ) {
    return null
  }
  const points: LinePoint[] = []
  for (const entry of value) {
    if (!isRecord(entry)) return null
    const keys = Object.keys(entry)
    if (keys.length !== LINE_POINT_KEYS.size || !keys.every((key) => LINE_POINT_KEYS.has(key))) {
      return null
    }
    const { x, y } = entry
    if (
      typeof x !== 'number' || !Number.isFinite(x)
      || typeof y !== 'number' || !Number.isFinite(y)
      || x < 0 || x > width
      || y < 0 || y > height
    ) {
      return null
    }
    points.push({ x, y })
  }
  return points
}

export function isValidLineJoin(value: unknown): value is 'round' | 'miter' | 'bevel' {
  return value === 'round' || value === 'miter' || value === 'bevel'
}

export function isValidFillRule(value: unknown): value is 'nonzero' | 'evenodd' {
  return value === 'nonzero' || value === 'evenodd'
}

/** Path stroke width in viewBox units; 0 draws no stroke. */
export function isValidPathStrokeWidth(value: unknown): value is number {
  return isFiniteIn(value, 0, 10_000)
}

/** Path dash length in viewBox units: small viewBoxes need dashes under 1. */
export function isValidPathDash(value: unknown): value is number {
  return isFiniteIn(value, 0, 10_000) && value > 0
}

const VIEW_BOX_KEYS = new Set(['x', 'y', 'width', 'height'])

/** Clone a path viewBox: exactly `{x, y, width, height}`, finite, with a positive size. */
export function clonePathViewBox(value: unknown): PathViewBox | null {
  if (!isRecord(value)) return null
  const keys = Object.keys(value)
  if (keys.length !== VIEW_BOX_KEYS.size || !keys.every((key) => VIEW_BOX_KEYS.has(key))) return null
  const { x, y, width, height } = value
  if (
    typeof x !== 'number' || !Number.isFinite(x)
    || typeof y !== 'number' || !Number.isFinite(y)
    || typeof width !== 'number' || !Number.isFinite(width) || width <= 0
    || typeof height !== 'number' || !Number.isFinite(height) || height <= 0
  ) {
    return null
  }
  return { x, y, width, height }
}

export function pathViewBoxEquals(a: PathViewBox, b: PathViewBox): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

export type FreeformShapeKind =
  | 'rect'
  | 'ellipse'
  | 'triangle'
  | 'star'
  | 'hexagon'
  | 'diamond'
  | 'pentagon'
  | 'heart'
  | 'bubble'

export function isValidShape(value: unknown): value is FreeformShapeKind {
  return value === 'rect'
    || value === 'ellipse'
    || value === 'triangle'
    || value === 'star'
    || value === 'hexagon'
    || isV21Shape(value)
}

/** Shapes introduced in v7; older input versions must reject them. */
export function isV7Shape(value: unknown): boolean {
  return value === 'star' || value === 'hexagon'
}

/** Shapes introduced in v21; older input versions must reject them. */
export function isV21Shape(value: unknown): boolean {
  return value === 'diamond' || value === 'pentagon' || value === 'heart' || value === 'bubble'
}

export const STAR_INNER_RATIO_MIN = 0.15
export const STAR_INNER_RATIO_MAX = 0.85
export const BUBBLE_TAIL_X_MIN = 0.05
export const BUBBLE_TAIL_X_MAX = 0.95

/** Star inner-vertex radius as a ratio of the outer one (v21). */
export function isValidStarInnerRatio(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isFinite(value)
    && value >= STAR_INNER_RATIO_MIN
    && value <= STAR_INNER_RATIO_MAX
}

/** Speech-bubble tail position along the bottom edge (v21). */
export function isValidBubbleTailX(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isFinite(value)
    && value >= BUBBLE_TAIL_X_MIN
    && value <= BUBBLE_TAIL_X_MAX
}

const GRADIENT_STOP_BASE_KEYS = new Set(['offset', 'color'])
const GRADIENT_STOP_EXTENDED_KEYS = new Set(['offset', 'color', 'opacity'])
export const GRADIENT_STOPS_MIN = 2
export const GRADIENT_STOPS_MAX = 8

/**
 * Clone a multi-stop gradient stop list: 2–8 stops, each `{offset, color, opacity?}`
 * with a hex color, an ascending offset in [0, 1], and an optional [0, 1] opacity
 * (when `extended` is true; omitted when 1 for canonical JSON).
 */
export function cloneGradientStops(value: unknown, extended = true): GradientStop[] | null {
  if (!Array.isArray(value) || value.length < GRADIENT_STOPS_MIN || value.length > GRADIENT_STOPS_MAX) {
    return null
  }
  const allowed = extended ? GRADIENT_STOP_EXTENDED_KEYS : GRADIENT_STOP_BASE_KEYS
  const stops: GradientStop[] = []
  let previous = -1
  for (const entry of value) {
    if (!isRecord(entry)) return null
    const keys = Object.keys(entry)
    if (
      keys.length < 2
      || !('offset' in entry)
      || !('color' in entry)
      || !keys.every((key) => allowed.has(key))
    ) {
      return null
    }
    if (!isHexColor(entry.color)) return null
    const offset = entry.offset
    if (
      typeof offset !== 'number' || !Number.isFinite(offset)
      || offset < 0 || offset > 1 || offset <= previous
    ) {
      return null
    }
    const stop: GradientStop = { offset, color: entry.color }
    if (entry.opacity !== undefined) {
      if (!isValidOpacity(entry.opacity)) return null
      if (entry.opacity < 1) stop.opacity = Math.round(entry.opacity * 100) / 100
    }
    previous = offset
    stops.push(stop)
  }
  return stops
}

export function gradientStopsEquals(
  a: GradientStop[] | undefined,
  b: GradientStop[] | undefined,
): boolean {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  return a.every(
    (stop, index) =>
      stop.offset === b[index].offset
      && stop.color === b[index].color
      && (stop.opacity ?? 1) === (b[index].opacity ?? 1),
  )
}

/** Text outline width in px; 0 would be invisible, so it stays strictly positive. */
export function isValidTextStrokeWidth(value: unknown): value is number {
  return isFiniteIn(value, 0.5, 100)
}
