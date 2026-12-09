// Curved / circular-arc text geometry for FreeformTextElement (`curve`: -100..100).
// Positive values arch upward (convex, like a top badge arc); negative values
// bowl downward (concave, reading left-to-right along the bottom of a circle).

import type { TextAlign } from './types'

export const TEXT_CURVE_MIN = -100
export const TEXT_CURVE_MAX = 100

export interface CurvedTextArc {
  /** SVG path `d` string in node-local [0..width] × [0..height] coordinates. */
  d: string
  /** Circle radius in px. */
  radius: number
  /** Arc sweep angle in radians. */
  sweepRadians: number
  /** SVG `textPath` startOffset ("0%" | "50%" | "100%"). */
  startOffset: '0%' | '50%' | '100%'
  /** SVG `text-anchor` matching `align`. */
  textAnchor: 'start' | 'middle' | 'end'
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Compute a smooth circular SVG arc centered inside `width × height` with
 * breathing room for glyph ascenders/descenders and stroke width.
 */
export function curvedTextArc(
  width: number,
  height: number,
  curve: number,
  fontSize: number,
  align: TextAlign,
): CurvedTextArc {
  const clamped = Math.max(TEXT_CURVE_MIN, Math.min(TEXT_CURVE_MAX, curve))
  const magnitude = Math.max(1, Math.abs(clamped))
  // Sweep from ~3.3° at ±1 up to ~333° (nearly a full stamp circle) at ±100.
  const theta = (magnitude / 100) * Math.PI * 1.85
  const pad = Math.min(Math.min(width, height) * 0.28, Math.max(10, fontSize * 0.68))
  const uw = Math.max(24, width - pad * 2)
  const uh = Math.max(24, height - pad * 2)
  const cx = width / 2
  const positive = clamped > 0

  let radius: number
  let cy: number
  let largeArc: 0 | 1

  if (theta <= Math.PI) {
    largeArc = 0
    const half = theta / 2
    const sinHalf = Math.max(0.001, Math.sin(half))
    const sagFactor = Math.max(0.0005, 1 - Math.cos(half))
    const rFromWidth = uw / (2 * sinHalf)
    const rFromHeight = uh / sagFactor
    radius = Math.min(rFromWidth, rFromHeight)
    const sagitta = radius * sagFactor
    cy = positive
      ? (height - sagitta) / 2 + radius
      : (height + sagitta) / 2 - radius
  } else {
    largeArc = 1
    radius = Math.min(uw, uh) / 2
    cy = height / 2
  }

  // Positive curve: top arc reading clockwise (left -> apex -> right).
  // Negative curve: bottom arc reading counter-clockwise (left -> nadir -> right)
  // so characters stay upright instead of upside-down.
  const half = theta / 2
  const startAngle = positive ? -Math.PI / 2 - half : Math.PI / 2 + half
  const endAngle = positive ? -Math.PI / 2 + half : Math.PI / 2 - half
  const sweepFlag: 0 | 1 = positive ? 1 : 0

  const x1 = round(cx + radius * Math.cos(startAngle))
  const y1 = round(cy + radius * Math.sin(startAngle))
  const x2 = round(cx + radius * Math.cos(endAngle))
  const y2 = round(cy + radius * Math.sin(endAngle))
  const r = round(radius)

  const startOffset = align === 'left' ? '0%' : align === 'right' ? '100%' : '50%'
  const textAnchor = align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle'

  return {
    d: `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${x2} ${y2}`,
    radius,
    sweepRadians: theta,
    startOffset,
    textAnchor,
  }
}

/** Flatten line breaks to spaces for single-arc SVG textPath rendering. */
export function curvedTextDisplay(text: string): string {
  return text.replace(/\r?\n+/g, ' ')
}
