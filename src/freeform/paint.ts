import type { CSSProperties } from 'react'
import type {
  ColorPaint,
  GradientStop,
  PatternPaint,
  ShapeFill,
  SlideBackground,
  SlideTexture,
  SlideTextureKind,
} from './types'

export const DEFAULT_TEXT_PAINT: ColorPaint = { type: 'solid', color: '#18181b' }
export const DEFAULT_PAGE_PAINT: ColorPaint = { type: 'solid', color: '#ffffff' }
export const DEFAULT_SHAPE_PAINT: ColorPaint = { type: 'solid', color: '#fed7aa' }
export const DEFAULT_GRADIENT_TO = '#f97316'
export const DEFAULT_GRADIENT_ANGLE = 135

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value)
}

/** Combine a #RRGGBB hex color with an optional [0, 1] opacity into CSS color syntax. */
export function colorWithOpacity(hex: string, opacity?: number): string {
  if (opacity === undefined || opacity >= 1) return hex
  const clamped = Math.max(0, Math.min(1, Math.round(opacity * 100) / 100))
  if (!isHexColor(hex)) return hex
  const r = Number.parseInt(hex.slice(1, 3), 16)
  const g = Number.parseInt(hex.slice(3, 5), 16)
  const b = Number.parseInt(hex.slice(5, 7), 16)
  return `rgba(${r}, ${g}, ${b}, ${clamped})`
}

export function normalizeAngle(angle: unknown): number {
  if (typeof angle !== 'number' || !Number.isFinite(angle)) return DEFAULT_GRADIENT_ANGLE
  return ((Math.round(angle) % 360) + 360) % 360
}

export function normalizeColorPaint(value: unknown, fallback: ColorPaint): ColorPaint {
  if (!value || typeof value !== 'object') return fallback
  const record = value as Record<string, unknown>

  if (record.type === 'solid' && isHexColor(record.color)) {
    const opacity = typeof record.opacity === 'number' && Number.isFinite(record.opacity) && record.opacity >= 0 && record.opacity < 1
      ? Math.round(record.opacity * 100) / 100
      : undefined
    return opacity !== undefined
      ? { type: 'solid', color: record.color, opacity }
      : { type: 'solid', color: record.color }
  }

  if (
    record.type === 'linear-gradient' &&
    isHexColor(record.from) &&
    isHexColor(record.to) &&
    typeof record.angle === 'number' &&
    Number.isFinite(record.angle)
  ) {
    return {
      type: 'linear-gradient',
      from: record.from,
      to: record.to,
      angle: normalizeAngle(record.angle),
    }
  }

  return fallback
}

/** The v8 multi-stop gradient variant of `linear-gradient`. */
export function isStopsGradient(
  paint: ColorPaint,
): paint is { type: 'linear-gradient'; stops: GradientStop[]; angle: number } {
  return paint.type === 'linear-gradient' && 'stops' in paint
}

export function paintToCssBackground(paint: ColorPaint): string {
  if (paint.type === 'solid') return colorWithOpacity(paint.color, paint.opacity)
  const stops = (list: GradientStop[]) =>
    list.map((stop) => `${colorWithOpacity(stop.color, stop.opacity)} ${Math.round(stop.offset * 1000) / 10}%`).join(', ')
  if (paint.type === 'radial-gradient') {
    return `radial-gradient(circle farthest-corner at 50% 50%, ${stops(paint.stops)})`
  }
  const angle = normalizeAngle(paint.angle)
  if (isStopsGradient(paint)) {
    return `linear-gradient(${angle}deg, ${stops(paint.stops)})`
  }
  return `linear-gradient(${angle}deg, ${paint.from}, ${paint.to})`
}

/** An SVG gradient laid out in box pixels (userSpaceOnUse). */
export type SvgGradient =
  | { kind: 'linear'; x1: number; y1: number; x2: number; y2: number; stops: GradientStop[] }
  | { kind: 'radial'; cx: number; cy: number; r: number; stops: GradientStop[] }

/**
 * The SVG gradient that paints a width × height box exactly like
 * `paintToCssBackground` does: the CSS gradient line through the centre at
 * the paint's angle, long enough to reach the corners, or the centred circle
 * out to the farthest corner. Solid paints need no gradient.
 */
export function svgGradientOf(paint: ColorPaint, width: number, height: number): SvgGradient | null {
  if (paint.type === 'solid') return null
  if (paint.type === 'radial-gradient') {
    return { kind: 'radial', cx: width / 2, cy: height / 2, r: Math.hypot(width, height) / 2, stops: paint.stops }
  }
  const angle = (normalizeAngle(paint.angle) * Math.PI) / 180
  const dx = Math.sin(angle)
  const dy = -Math.cos(angle)
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2
  const stops = isStopsGradient(paint)
    ? paint.stops
    : [{ offset: 0, color: paint.from }, { offset: 1, color: paint.to }]
  return {
    kind: 'linear',
    x1: width / 2 - dx * half,
    y1: height / 2 - dy * half,
    x2: width / 2 + dx * half,
    y2: height / 2 + dy * half,
    stops,
  }
}

/** The page's CSS background; a picture background is drawn by its own layer (FreeformPageBackground). */
export function slideBackgroundToCss(background: SlideBackground): string {
  if (background.type === 'transparent' || background.type === 'image') return 'transparent'
  if (background.type === 'pattern') return patternPaintToCssBackground(background)
  return paintToCssBackground(background)
}

export const CLASSIC_PAGE_PATTERNS = ['dots', 'grid', 'lines', 'checks'] as const
export const PAGE_PATTERNS = ['dots', 'grid', 'lines', 'checks', 'grain', 'paper', 'halftone'] as const
export type PagePattern = (typeof PAGE_PATTERNS)[number]
export const PAGE_PATTERN_LABELS: Record<PagePattern, string> = {
  dots: '圆点',
  grid: '网格',
  lines: '横线',
  checks: '方格',
  grain: '胶片颗粒',
  paper: '纸张肌理',
  halftone: '半调网点',
}
export const PAGE_PATTERN_SIZE_MIN = 8
export const PAGE_PATTERN_SIZE_MAX = 64
export const PAGE_PATTERN_SIZE_DEFAULT = 20

export function isValidPagePattern(value: unknown, extended = true): value is PagePattern {
  if (typeof value !== 'string') return false
  const list: readonly string[] = extended ? PAGE_PATTERNS : CLASSIC_PAGE_PATTERNS
  return list.includes(value)
}

export const SLIDE_TEXTURE_KINDS: readonly SlideTextureKind[] = ['grain', 'paper', 'halftone']
export const SLIDE_TEXTURE_LABELS: Record<SlideTextureKind, string> = {
  grain: '胶片颗粒',
  paper: '纸张肌理',
  halftone: '半调网点',
}
export const SLIDE_TEXTURE_DEFAULT_OPACITY = 0.35

export function isValidSlideTextureKind(value: unknown): value is SlideTextureKind {
  return value === 'grain' || value === 'paper' || value === 'halftone'
}

export function cloneSlideTexture(value: unknown): SlideTexture | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
  if (
    keys.length < 1
    || keys.length > 2
    || !('kind' in record)
    || !keys.every((key) => key === 'kind' || key === 'opacity')
  ) {
    return null
  }
  if (!isValidSlideTextureKind(record.kind)) return null
  if (record.opacity !== undefined) {
    if (
      typeof record.opacity !== 'number'
      || !Number.isFinite(record.opacity)
      || record.opacity <= 0
      || record.opacity > 1
    ) {
      return null
    }
    const rounded = Math.round(record.opacity * 100) / 100
    return rounded === SLIDE_TEXTURE_DEFAULT_OPACITY
      ? { kind: record.kind }
      : { kind: record.kind, opacity: rounded }
  }
  return { kind: record.kind }
}

export function slideTextureEquals(a: SlideTexture | undefined, b: SlideTexture | undefined): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.kind === b.kind && (a.opacity ?? SLIDE_TEXTURE_DEFAULT_OPACITY) === (b.opacity ?? SLIDE_TEXTURE_DEFAULT_OPACITY)
}

/** Deterministic SVG micro-grain speckle tile (no feTurbulence browser drift). */
function grainTileDataUrl(color: string): string {
  let seed = 0x5f3759df
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
  const dots: string[] = []
  for (let i = 0; i < 84; i += 1) {
    const x = (next() * 64).toFixed(1)
    const y = (next() * 64).toFixed(1)
    const r = (0.45 + next() * 0.75).toFixed(2)
    const a = (0.14 + next() * 0.34).toFixed(2)
    dots.push(`<circle cx='${x}' cy='${y}' r='${r}' fill='${color}' fill-opacity='${a}'/>`)
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'>${dots.join('')}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** Deterministic SVG cold-press paper fiber & fine linen texture tile. */
function paperTileDataUrl(color: string): string {
  const strokes = [
    `<path d='M0 12 Q20 10 40 13 T80 11 M0 34 Q22 36 44 33 T80 35 M0 56 Q18 54 38 57 T80 55 M0 74 Q26 76 52 73 T80 75' fill='none' stroke='${color}' stroke-opacity='0.14' stroke-width='0.7'/>`,
    `<path d='M14 0 Q12 22 15 44 T13 80 M39 0 Q41 20 38 42 T40 80 M63 0 Q61 24 64 48 T62 80' fill='none' stroke='${color}' stroke-opacity='0.11' stroke-width='0.65'/>`,
    `<path d='M8 22 l5 -2 M52 18 l6 2 M24 47 l-5 3 M66 61 l6 -3 M18 68 l4 2 M46 72 l-5 -2' fill='none' stroke='${color}' stroke-opacity='0.18' stroke-width='0.8' stroke-linecap='round'/>`,
    `<circle cx='28' cy='16' r='0.9' fill='${color}' fill-opacity='0.14'/><circle cx='70' cy='38' r='0.8' fill='${color}' fill-opacity='0.16'/><circle cx='12' cy='58' r='0.9' fill='${color}' fill-opacity='0.13'/><circle cx='54' cy='68' r='0.8' fill='${color}' fill-opacity='0.15'/>`,
  ].join('')
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'>${strokes}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** CSS overlay style for a slide-level texture rendered above any slide background. */
export function slideTextureOverlayStyle(texture: SlideTexture, darkBase = false): CSSProperties {
  const opacity = texture.opacity ?? SLIDE_TEXTURE_DEFAULT_OPACITY
  const ink = darkBase ? '#ffffff' : '#18181b'
  if (texture.kind === 'grain') {
    return {
      backgroundImage: grainTileDataUrl(ink),
      backgroundSize: '128px 128px',
      opacity,
    }
  }
  if (texture.kind === 'paper') {
    return {
      backgroundImage: paperTileDataUrl(ink),
      backgroundSize: '160px 160px',
      opacity,
    }
  }
  const dot = colorWithOpacity(ink, 0.24)
  return {
    backgroundImage: `radial-gradient(circle, ${dot} 1.6px, transparent 1.9px), radial-gradient(circle, ${dot} 1.6px, transparent 1.9px)`,
    backgroundPosition: '0 0, 8px 8px',
    backgroundSize: '16px 16px',
    opacity,
  }
}

export function isValidPagePatternSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
    && value >= PAGE_PATTERN_SIZE_MIN && value <= PAGE_PATTERN_SIZE_MAX
}

/** One repeat of the motif in px: the three densities the inspector offers. */
export const PAGE_PATTERN_SIZES = [12, 20, 32] as const
export const PAGE_PATTERN_SIZE_LABELS = { 12: '小', 20: '中', 32: '大' } as const

/**
 * The patterned page as one CSS `background` shorthand: the motif's tile over
 * the flat base colour, so the canvas, thumbnails, and exports all draw it
 * from the same string.
 */
export function patternPaintToCssBackground(paint: PatternPaint): string {
  const size = Math.round(paint.size)
  const motif = paint.patternColor
  const tile = `${size}px ${size}px`
  const layers: string[] = []
  if (paint.pattern === 'dots') {
    layers.push(`radial-gradient(circle, ${motif} 26%, transparent 27%) 0 0 / ${tile}`)
  } else if (paint.pattern === 'grid') {
    layers.push(`linear-gradient(${motif} 1px, transparent 1px) 0 0 / ${tile}`)
    layers.push(`linear-gradient(90deg, ${motif} 1px, transparent 1px) 0 0 / ${tile}`)
  } else if (paint.pattern === 'lines') {
    layers.push(`linear-gradient(${motif} 1px, transparent 1px) 0 0 / 100% ${size}px`)
  } else if (paint.pattern === 'grain') {
    const tileSize = Math.max(48, Math.round(size * 5))
    layers.push(`${grainTileDataUrl(motif)} 0 0 / ${tileSize}px ${tileSize}px`)
  } else if (paint.pattern === 'paper') {
    const tileSize = Math.max(64, Math.round(size * 6))
    layers.push(`${paperTileDataUrl(motif)} 0 0 / ${tileSize}px ${tileSize}px`)
  } else if (paint.pattern === 'halftone') {
    const half = Math.round(size / 2)
    layers.push(`radial-gradient(circle, ${motif} 22%, transparent 25%) 0 0 / ${tile}`)
    layers.push(`radial-gradient(circle, ${motif} 22%, transparent 25%) ${half}px ${half}px / ${tile}`)
  } else {
    const step = Math.max(4, Math.round(size / 4))
    layers.push(`repeating-linear-gradient(45deg, ${motif}, ${motif} 1px, transparent 1px, transparent ${step}px)`)
    layers.push(`repeating-linear-gradient(-45deg, ${motif}, ${motif} 1px, transparent 1px, transparent ${step}px)`)
  }
  return `${layers.join(', ')}, ${paint.color}`
}

/** A WCAG-style lightness read of a #RRGGBB colour, 0–1. */
function isLightColor(hex: string): boolean {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2] > 0.4
}

/**
 * The patterned page an existing background turns into (v32): its own base
 * colour under ink dots by default, white dots when the base is dark.
 */
export function pagePatternFor(background: SlideBackground, pattern: PagePattern): PatternPaint {
  const color = background.type === 'transparent' || background.type === 'image'
    ? '#fdf6ec'
    : background.type === 'pattern'
      ? background.color
      : paintFallbackColor(background)
  const patternColor = background.type === 'pattern'
    ? background.patternColor
    : isLightColor(color) ? '#18181b' : '#ffffff'
  const size = background.type === 'pattern' ? background.size : PAGE_PATTERN_SIZE_DEFAULT
  return { type: 'pattern', color, patternColor, pattern, size }
}

export function shapeFillToStyle(fill: ShapeFill): CSSProperties {
  if (fill.type === 'image') return {}
  if (fill.type === 'transparent') return { background: 'none' }

  return { background: paintToCssBackground(fill) }
}

export function paintFallbackColor(fill: ColorPaint): string {
  if (fill.type === 'solid') return fill.color
  return isStopsGradient(fill) || fill.type === 'radial-gradient' ? fill.stops[0].color : fill.from
}

/** Whether a slide background reads dark (used to pick light vs dark texture ink). */
export function isDarkSlideBackground(background: SlideBackground): boolean {
  if (background.type === 'transparent' || background.type === 'image') return false
  const hex = background.type === 'pattern' ? background.color : paintFallbackColor(background)
  return isHexColor(hex) && !isLightColor(hex)
}

export function textFillToStyle(fill: ColorPaint): CSSProperties {
  if (fill.type === 'solid') return { color: colorWithOpacity(fill.color, fill.opacity) }

  return {
    backgroundImage: paintToCssBackground(fill),
    backgroundClip: 'text',
    WebkitBackgroundClip: 'text',
    color: 'transparent',
    WebkitTextFillColor: 'transparent',
    caretColor: paintFallbackColor(fill),
  }
}

export function toGradientPaint(fill: ColorPaint): ColorPaint {
  if (fill.type === 'linear-gradient') return fill
  if (fill.type === 'radial-gradient') {
    return { type: 'linear-gradient', stops: fill.stops.map((stop) => ({ ...stop })), angle: DEFAULT_GRADIENT_ANGLE }
  }
  if (fill.opacity !== undefined && fill.opacity < 1) {
    return {
      type: 'linear-gradient',
      stops: [
        { offset: 0, color: fill.color, opacity: fill.opacity },
        { offset: 1, color: DEFAULT_GRADIENT_TO },
      ],
      angle: DEFAULT_GRADIENT_ANGLE,
    }
  }
  return {
    type: 'linear-gradient',
    from: fill.color,
    to: DEFAULT_GRADIENT_TO,
    angle: DEFAULT_GRADIENT_ANGLE,
  }
}

/** Enter the v12 radial form: keep any existing stops, fall back to a two-stop ramp. */
export function toRadialPaint(fill: ColorPaint): ColorPaint {
  if (fill.type === 'radial-gradient') return fill
  if (fill.type === 'linear-gradient' && 'stops' in fill) {
    return { type: 'radial-gradient', stops: fill.stops.map((stop) => ({ ...stop })) }
  }
  const from = fill.type === 'solid' ? fill.color : fill.from
  const to = fill.type === 'solid' ? DEFAULT_GRADIENT_TO : fill.to
  const fromOpacity = fill.type === 'solid' && fill.opacity !== undefined && fill.opacity < 1 ? fill.opacity : undefined
  return {
    type: 'radial-gradient',
    stops: [
      fromOpacity !== undefined ? { offset: 0, color: from, opacity: fromOpacity } : { offset: 0, color: from },
      { offset: 1, color: to },
    ],
  }
}

export function toSolidPaint(fill: ColorPaint): ColorPaint {
  if (fill.type === 'solid') return fill
  const firstOpacity = (isStopsGradient(fill) || fill.type === 'radial-gradient') && fill.stops[0]?.opacity !== undefined
    ? fill.stops[0].opacity
    : undefined
  return firstOpacity !== undefined && firstOpacity < 1
    ? { type: 'solid', color: paintFallbackColor(fill), opacity: firstOpacity }
    : { type: 'solid', color: paintFallbackColor(fill) }
}
