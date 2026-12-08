// Freehand pen & highlighter drawing engine: simplifies raw pointer trails via
// Ramer-Douglas-Peucker, converts them to smooth quadratic Bézier SVG paths,
// and emits standard v44 FreeformPathElement nodes with padded viewBoxes.

import type { FreeformPathElement } from './types'

export type BrushMode = 'pen' | 'highlighter'

export interface DrawPoint {
  x: number
  y: number
}

export interface FreehandBrushStyle {
  mode: BrushMode
  color: string
  strokeWidth: number
  opacity?: number
}

export const PEN_COLORS = [
  '#1c1b19',
  '#d94836',
  '#1570ef',
  '#129211',
  '#f97316',
  '#7c3aed',
  '#ffffff',
] as const

export const HIGHLIGHTER_COLORS = [
  '#fde047',
  '#fb923c',
  '#f472b6',
  '#4ade80',
  '#60a5fa',
  '#c084fc',
] as const

export const PEN_WIDTHS = [4, 8, 14, 22] as const
export const HIGHLIGHTER_WIDTHS = [20, 32, 48, 64] as const

function fmt(n: number): string {
  const rounded = Math.round(n * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function perpendicularDistance(point: DrawPoint, a: DrawPoint, b: DrawPoint): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(point.x - a.x, point.y - a.y)
  const num = Math.abs(dy * point.x - dx * point.y + b.x * a.y - b.y * a.x)
  return num / Math.sqrt(lenSq)
}

/** Ramer-Douglas-Peucker polyline simplification to keep SVG paths compact and smooth. */
export function simplifyPoints(points: readonly DrawPoint[], epsilon = 1.6): DrawPoint[] {
  if (points.length <= 2) return points.map((p) => ({ x: p.x, y: p.y }))
  let maxDist = 0
  let splitIndex = 0
  const first = points[0]
  const last = points[points.length - 1]
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = perpendicularDistance(points[i], first, last)
    if (d > maxDist) {
      maxDist = d
      splitIndex = i
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyPoints(points.slice(0, splitIndex + 1), epsilon)
    const right = simplifyPoints(points.slice(splitIndex), epsilon)
    return [...left.slice(0, -1), ...right]
  }
  return [{ x: first.x, y: first.y }, { x: last.x, y: last.y }]
}

/** Smooth midpoint quadratic Bézier SVG path `d` string from ordered points. */
export function pointsToSmoothSvgPath(points: readonly DrawPoint[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) {
    const p = points[0]
    return `M ${fmt(p.x)} ${fmt(p.y)} L ${fmt(p.x + 0.5)} ${fmt(p.y)}`
  }
  if (points.length === 2) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)} L ${fmt(points[1].x)} ${fmt(points[1].y)}`
  }
  const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`]
  for (let i = 1; i < points.length - 1; i += 1) {
    const curr = points[i]
    const next = points[i + 1]
    const midX = (curr.x + next.x) / 2
    const midY = (curr.y + next.y) / 2
    parts.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(midX)} ${fmt(midY)}`)
  }
  const tail = points[points.length - 1]
  parts.push(`L ${fmt(tail.x)} ${fmt(tail.y)}`)
  return parts.join(' ')
}

/**
 * Convert an artboard-coordinate pointer trail into a ready-to-insert v44
 * FreeformPathElement with stroke-padded bounds (never triggers path-overflow).
 */
export function buildFreehandPathNode(
  rawPoints: readonly DrawPoint[],
  style: FreehandBrushStyle,
  id: string,
  name: string,
): FreeformPathElement | null {
  if (rawPoints.length === 0) return null
  const strokeWidth = Math.max(1, Math.min(120, Math.round(style.strokeWidth)))
  const epsilon = Math.max(1.2, strokeWidth * 0.14)
  const simplified = simplifyPoints(rawPoints, epsilon)

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of simplified) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }

  const pad = Math.ceil(strokeWidth / 2) + 2
  const x = Math.round(minX - pad)
  const y = Math.round(minY - pad)
  const width = Math.max(pad * 2 + 2, Math.ceil(maxX - minX + pad * 2))
  const height = Math.max(pad * 2 + 2, Math.ceil(maxY - minY + pad * 2))

  const localPoints = simplified.map((p) => ({ x: p.x - x, y: p.y - y }))
  const d = pointsToSmoothSvgPath(localPoints)
  if (!d || d.length > 19_500) return null

  const isHighlighter = style.mode === 'highlighter'
  const opacity = style.opacity ?? (isHighlighter ? 0.48 : 1)

  return {
    id,
    name,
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
    stroke: style.color,
    strokeWidth,
    cap: 'round',
    join: 'round',
    ...(opacity < 1 ? { opacity } : {}),
    ...(isHighlighter ? { blendMode: 'multiply' as const } : {}),
  }
}
