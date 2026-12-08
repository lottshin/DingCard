// Extract dominant colors from any photo and synthesize WCAG-safe light & dark
// palettes that plug directly into DingCard's document/restyle engine.

import { loadImageToPixels } from './imageCutout'
import type { Palette } from './restyle'

export interface ExtractedImagePalette {
  /** Up to 5 distinct dominant #RRGGBB swatches sorted by prominence. */
  swatches: string[]
  /** Soft paper-tinted light theme derived from the image's hue & accents. */
  light: Palette
  /** Rich dark theme derived from the image's hue & vibrant accents. */
  dark: Palette
}

interface Hsl {
  h: number
  s: number
  l: number
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function rgbToHex(r: number, g: number, b: number): string {
  const hex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0)
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return { h: (h * 60) % 360, s, l }
}

function hslToHex({ h, s, l }: Hsl): string {
  const hue = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0
  let g = 0
  let b = 0
  if (hue < 60) [r, g, b] = [c, x, 0]
  else if (hue < 120) [r, g, b] = [x, c, 0]
  else if (hue < 180) [r, g, b] = [0, c, x]
  else if (hue < 240) [r, g, b] = [0, x, c]
  else if (hue < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255)
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((ch) => {
    const c = ch / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA)
  const lb = relativeLuminance(hexB)
  const hi = Math.max(la, lb)
  const lo = Math.min(la, lb)
  return (hi + 0.05) / (lo + 0.05)
}

function distSq(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114
}

/** Deterministic k-means color quantization over opaque pixels (< 5 ms). */
function quantizeSwatches(rgba: Uint8ClampedArray, width: number, height: number, k = 5): string[] {
  const total = width * height
  if (total <= 0) return ['#1c1b19', '#d94836', '#2f5d50', '#e5e7eb', '#f6f3ea']

  const stride = Math.max(1, Math.floor(total / 2400))
  const samples: Array<[number, number, number]> = []
  for (let i = 0; i < total; i += stride) {
    const off = i * 4
    if (rgba[off + 3] < 128) continue
    samples.push([rgba[off], rgba[off + 1], rgba[off + 2]])
  }
  if (samples.length === 0) return ['#1c1b19', '#d94836', '#2f5d50', '#e5e7eb', '#f6f3ea']

  // Deterministic farthest-first seed initialization.
  const centroids: Array<[number, number, number]> = [samples[0]]
  while (centroids.length < k && centroids.length < samples.length) {
    let bestIdx = 0
    let bestDist = -1
    for (let i = 0; i < samples.length; i += 1) {
      let minDist = Infinity
      for (const c of centroids) {
        const d = distSq(samples[i], c)
        if (d < minDist) minDist = d
      }
      if (minDist > bestDist) {
        bestDist = minDist
        bestIdx = i
      }
    }
    if (bestDist <= 36) break
    centroids.push([...samples[bestIdx]])
  }

  const counts = new Int32Array(centroids.length)
  for (let iter = 0; iter < 8; iter += 1) {
    const sumR = new Float64Array(centroids.length)
    const sumG = new Float64Array(centroids.length)
    const sumB = new Float64Array(centroids.length)
    counts.fill(0)

    for (const s of samples) {
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < centroids.length; c += 1) {
        const d = distSq(s, centroids[c])
        if (d < bestD) {
          bestD = d
          best = c
        }
      }
      counts[best] += 1
      sumR[best] += s[0]
      sumG[best] += s[1]
      sumB[best] += s[2]
    }
    for (let c = 0; c < centroids.length; c += 1) {
      if (counts[c] > 0) {
        centroids[c] = [sumR[c] / counts[c], sumG[c] / counts[c], sumB[c] / counts[c]]
      }
    }
  }

  return centroids
    .map((rgb, i) => ({ rgb, count: counts[i] }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count)
    .map((entry) => rgbToHex(entry.rgb[0], entry.rgb[1], entry.rgb[2]))
}

function tuneAccentForBackground(hex: string, bg: string, isDarkBg: boolean): string {
  const [r, g, b] = hexToRgb(hex)
  const hsl = rgbToHsl(r, g, b)
  const sat = hsl.s < 0.12 ? hsl.s : clamp(hsl.s, 0.35, 0.85)
  let light = isDarkBg ? clamp(hsl.l, 0.56, 0.74) : clamp(hsl.l, 0.32, 0.52)
  let candidate = hslToHex({ h: hsl.h, s: sat, l: light })
  for (let step = 0; step < 6 && contrastRatio(candidate, bg) < 3.4; step += 1) {
    light = isDarkBg ? Math.min(0.86, light + 0.05) : Math.max(0.2, light - 0.05)
    candidate = hslToHex({ h: hsl.h, s: sat, l: light })
  }
  return candidate
}

/** Build 5 dominant swatches plus WCAG-safe light & dark palettes from raw pixels. */
export function extractPaletteFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): ExtractedImagePalette {
  const swatches = quantizeSwatches(rgba, width, height, 5)
  const rankedAccents = [...swatches]
    .map((hex) => {
      const [r, g, b] = hexToRgb(hex)
      const hsl = rgbToHsl(r, g, b)
      // Favor saturated mid-tones over near-black or near-white.
      const vibrancy = hsl.s * (1 - Math.abs(hsl.l - 0.5) * 1.4)
      return { hex, hsl, vibrancy }
    })
    .sort((a, b) => b.vibrancy - a.vibrancy)

  const primary = rankedAccents[0] ?? { hex: '#3b82f6', hsl: { h: 217, s: 0.7, l: 0.5 }, vibrancy: 0.5 }
  const secondary = rankedAccents.find(
    (entry) => entry.hex !== primary.hex && Math.abs(entry.hsl.h - primary.hsl.h) >= 28,
  ) ?? rankedAccents[1] ?? {
    hex: hslToHex({ h: (primary.hsl.h + 150) % 360, s: Math.max(0.35, primary.hsl.s * 0.8), l: 0.48 }),
    hsl: { h: (primary.hsl.h + 150) % 360, s: 0.45, l: 0.48 },
    vibrancy: 0.3,
  }

  const baseHue = primary.hsl.s > 0.08 ? primary.hsl.h : 35
  const lightBg = hslToHex({ h: baseHue, s: primary.hsl.s > 0.08 ? 0.22 : 0.04, l: 0.96 })
  const lightText = hslToHex({ h: baseHue, s: primary.hsl.s > 0.08 ? 0.28 : 0.05, l: 0.14 })
  const darkBg = hslToHex({ h: baseHue, s: primary.hsl.s > 0.08 ? 0.32 : 0.06, l: 0.12 })
  const darkText = hslToHex({ h: baseHue, s: primary.hsl.s > 0.08 ? 0.18 : 0.04, l: 0.94 })

  return {
    swatches,
    light: {
      id: 'image-light',
      name: '主图浅色',
      background: lightBg,
      text: lightText,
      accents: [
        tuneAccentForBackground(primary.hex, lightBg, false),
        tuneAccentForBackground(secondary.hex, lightBg, false),
      ],
    },
    dark: {
      id: 'image-dark',
      name: '主图深色',
      background: darkBg,
      text: darkText,
      accents: [
        tuneAccentForBackground(primary.hex, darkBg, true),
        tuneAccentForBackground(secondary.hex, darkBg, true),
      ],
    },
  }
}

export async function extractPaletteFromImage(src: string): Promise<ExtractedImagePalette> {
  const { rgba, width, height } = await loadImageToPixels(src, 160)
  return extractPaletteFromPixels(rgba, width, height)
}
