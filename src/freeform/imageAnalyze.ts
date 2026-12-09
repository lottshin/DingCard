// Visual intelligence for photos & artwork: extracts dominant palette + WCAG
// light/dark themes, locates the primary subject bounding box & optical focal
// point, and ranks negative-space safe zones for headline placement.

import {
  detectUniformBackdrop,
  loadImageToPixels,
  removeSolidBackground,
  type PixelBuffer,
} from './imageCutout'
import {
  inferSaliencyAlpha,
  type CutoutModelId,
  type CutoutRuntimeConfig,
} from './imageCutoutAi'
import { extractPaletteFromPixels, type ExtractedImagePalette } from './imagePalette'

export type SubjectDetectionSource =
  | 'alpha'
  | 'solid-backdrop'
  | 'ai-saliency'
  | 'salience-heuristic'

export interface NormalizedBox {
  x: number
  y: number
  width: number
  height: number
}

export interface SafeTextZone {
  region: 'top' | 'bottom' | 'left' | 'right'
  box: NormalizedBox
  /** Fraction of pixels inside this zone belonging to the foreground subject (0–1). */
  subjectOverlap: number
  /** Mean WCAG relative luminance (0 = black, 1 = white). */
  meanLuminance: number
  /** Normalized luminance variance / texture busyness (0 = flat, 1 = very busy). */
  busyness: number
  /** High-contrast ink recommendation for headlines placed here. */
  recommendedInk: '#ffffff' | '#18181b'
  /** True when contrast is mid-tone or texture is busy (use a translucent gradient scrim). */
  needsScrim: boolean
  /** Composite 0–100 placement score (higher is cleaner and safer for text). */
  score: number
}

export interface ImageAnalysisResult {
  width: number
  height: number
  aspectRatio: number
  palette: ExtractedImagePalette
  subject: {
    source: SubjectDetectionSource
    box: NormalizedBox
    pixelBox: { x: number; y: number; width: number; height: number }
    coverage: number
    focalPoint: { focusX: number; focusY: number }
  }
  /** Ranked negative-space text bands, cleanest first. */
  safeZones: SafeTextZone[]
}

export interface AnalyzePixelsOptions {
  /** Single-channel 0..255 foreground mask matching width × height. */
  foregroundMask?: Uint8Array
  source?: SubjectDetectionSource
  /** Natural image dimensions when pixels were downscaled for speed. */
  originalWidth?: number
  originalHeight?: number
}

export interface RunImageAnalysisOptions {
  detectSubject?: boolean
  model?: CutoutModelId
  preferChinaMirror?: boolean
  config?: CutoutRuntimeConfig
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}

function pixelLuminance(r: number, g: number, b: number): number {
  const lin = (ch: number) => {
    const c = ch / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/**
 * Zero-dependency visual salience fallback: compares each pixel's color distance
 * to the border backdrop plus local luminance contrast, softly center-weighted.
 */
function heuristicForegroundMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const total = width * height
  const mask = new Uint8Array(total)
  if (total === 0) return mask

  const backdrop = detectUniformBackdrop(rgba, width, height)
  const [br, bg, bb] = backdrop.color
  const lum = new Float32Array(total)
  for (let i = 0; i < total; i += 1) {
    const off = i * 4
    lum[i] = (0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2]) / 255
  }

  const scores = new Float32Array(total)
  let sum = 0
  let maxScore = 0
  for (let y = 0; y < height; y += 1) {
    const ny = (y + 0.5) / height - 0.5
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      const off = idx * 4
      const alpha = rgba[off + 3] / 255
      if (alpha < 0.1) continue
      const nx = (x + 0.5) / width - 0.5
      const centerWeight = 0.6 + 0.4 * Math.exp(-(nx * nx + ny * ny) * 3.5)
      const dr = rgba[off] - br
      const dg = rgba[off + 1] - bg
      const db = rgba[off + 2] - bb
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db) / 442
      const gx = x > 0 && x + 1 < width ? Math.abs(lum[idx + 1] - lum[idx - 1]) : 0
      const gy = y > 0 && y + 1 < height ? Math.abs(lum[idx + width] - lum[idx - width]) : 0
      const edge = Math.min(1, (gx + gy) * 1.4)
      const score = (colorDist * 0.65 + edge * 0.35) * centerWeight * alpha
      scores[idx] = score
      sum += score
      if (score > maxScore) maxScore = score
    }
  }

  const mean = sum / Math.max(1, total)
  const threshold = Math.max(mean * 1.15, maxScore * 0.28)
  for (let i = 0; i < total; i += 1) {
    mask[i] = scores[i] >= threshold ? 255 : 0
  }
  return mask
}

/** Pure RGBA pixel analysis: palette, subject bbox/focal point, and ranked safe text zones. */
export function analyzeImagePixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: AnalyzePixelsOptions = {},
): ImageAnalysisResult {
  const safeW = Math.max(1, Math.round(width))
  const safeH = Math.max(1, Math.round(height))
  const origW = Math.max(1, Math.round(options.originalWidth ?? safeW))
  const origH = Math.max(1, Math.round(options.originalHeight ?? safeH))

  const palette = extractPaletteFromPixels(rgba, safeW, safeH)
  const mask = options.foregroundMask ?? heuristicForegroundMask(rgba, safeW, safeH)
  const source: SubjectDetectionSource = options.source ?? 'salience-heuristic'

  let minX = safeW
  let minY = safeH
  let maxX = -1
  let maxY = -1
  let fgCount = 0
  let sumX = 0
  let sumY = 0
  let weightSum = 0

  for (let y = 0; y < safeH; y += 1) {
    const row = y * safeW
    for (let x = 0; x < safeW; x += 1) {
      const m = mask[row + x] ?? 0
      if (m < 110) continue
      fgCount += 1
      const w = m / 255
      sumX += (x + 0.5) * w
      sumY += (y + 0.5) * w
      weightSum += w
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }

  const hasSubject = fgCount > safeW * safeH * 0.005 && maxX >= minX && maxY >= minY
  const normBox: NormalizedBox = hasSubject
    ? {
        x: round3(minX / safeW),
        y: round3(minY / safeH),
        width: round3((maxX - minX + 1) / safeW),
        height: round3((maxY - minY + 1) / safeH),
      }
    : { x: 0.15, y: 0.15, width: 0.7, height: 0.7 }

  const rawFocusX = hasSubject && weightSum > 0 ? sumX / weightSum / safeW : 0.5
  let rawFocusY = hasSubject && weightSum > 0 ? sumY / weightSum / safeH : 0.5
  // Gently lift focal point on tall subjects so faces/tops aren't clipped in cover framing.
  if (hasSubject && normBox.height > 0.45 && normBox.height > normBox.width * 1.1) {
    rawFocusY = Math.max(normBox.y + normBox.height * 0.25, rawFocusY - normBox.height * 0.08)
  }

  const pixelBox = {
    x: Math.round(normBox.x * origW),
    y: Math.round(normBox.y * origH),
    width: Math.max(1, Math.round(normBox.width * origW)),
    height: Math.max(1, Math.round(normBox.height * origH)),
  }

  const topSpan = clamp(normBox.y, 0.2, 0.44)
  const bottomSpan = clamp(1 - (normBox.y + normBox.height), 0.2, 0.44)
  const leftSpan = clamp(normBox.x, 0.22, 0.46)
  const rightSpan = clamp(1 - (normBox.x + normBox.width), 0.22, 0.46)

  const candidates: Array<{ region: SafeTextZone['region']; box: NormalizedBox; span: number }> = [
    { region: 'top', box: { x: 0, y: 0, width: 1, height: round3(topSpan) }, span: topSpan },
    { region: 'bottom', box: { x: 0, y: round3(1 - bottomSpan), width: 1, height: round3(bottomSpan) }, span: bottomSpan },
    { region: 'left', box: { x: 0, y: 0, width: round3(leftSpan), height: 1 }, span: leftSpan },
    { region: 'right', box: { x: round3(1 - rightSpan), y: 0, width: round3(rightSpan), height: 1 }, span: rightSpan },
  ]

  const safeZones: SafeTextZone[] = candidates.map(({ region, box, span }) => {
    const x0 = Math.max(0, Math.floor(box.x * safeW))
    const y0 = Math.max(0, Math.floor(box.y * safeH))
    const x1 = Math.min(safeW, Math.max(x0 + 1, Math.ceil((box.x + box.width) * safeW)))
    const y1 = Math.min(safeH, Math.max(y0 + 1, Math.ceil((box.y + box.height) * safeH)))

    let samples = 0
    let overlap = 0
    let lumSum = 0
    let lumSqSum = 0
    const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 2400)))
    for (let y = y0; y < y1; y += step) {
      const row = y * safeW
      for (let x = x0; x < x1; x += step) {
        const idx = row + x
        const off = idx * 4
        samples += 1
        if ((mask[idx] ?? 0) >= 110) overlap += 1
        const l = pixelLuminance(rgba[off], rgba[off + 1], rgba[off + 2])
        lumSum += l
        lumSqSum += l * l
      }
    }
    const count = Math.max(1, samples)
    const subjectOverlap = overlap / count
    const meanLuminance = lumSum / count
    const variance = Math.max(0, lumSqSum / count - meanLuminance * meanLuminance)
    const busyness = clamp(Math.sqrt(variance) * 2.4, 0, 1)
    const recommendedInk: '#ffffff' | '#18181b' = meanLuminance < 0.46 ? '#ffffff' : '#18181b'
    const needsScrim = busyness > 0.22 || (meanLuminance >= 0.3 && meanLuminance <= 0.62)
    // Top and bottom bands get a slight natural editorial preference for horizontal copy.
    const orientationBonus = region === 'top' || region === 'bottom' ? 4 : 0
    const rawScore = 88 - subjectOverlap * 115 - busyness * 34 + Math.min(0.42, span) * 28 + orientationBonus

    return {
      region,
      box,
      subjectOverlap: round3(subjectOverlap),
      meanLuminance: round2(meanLuminance),
      busyness: round2(busyness),
      recommendedInk,
      needsScrim,
      score: Math.round(clamp(rawScore, 0, 100)),
    }
  })

  safeZones.sort((a, b) => b.score - a.score)

  return {
    width: origW,
    height: origH,
    aspectRatio: round3(origW / origH),
    palette,
    subject: {
      source,
      box: normBox,
      pixelBox,
      coverage: round3(fgCount / Math.max(1, safeW * safeH)),
      focalPoint: {
        focusX: round3(clamp(rawFocusX, 0.05, 0.95)),
        focusY: round3(clamp(rawFocusY, 0.05, 0.95)),
      },
    },
    safeZones,
  }
}

/** Browser-side full image analysis: decodes image, computes saliency mask, runs `analyzeImagePixels`. */
export async function runImageAnalysis(
  src: string,
  options: RunImageAnalysisOptions = {},
): Promise<ImageAnalysisResult> {
  // Probe natural dimensions first, then work on a fast 512px buffer.
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    if (!src.startsWith('data:') && !src.startsWith('blob:')) el.crossOrigin = 'anonymous'
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('无法读取源图片进行视觉分析'))
    el.src = src
  })
  const origW = img.naturalWidth || img.width || 1
  const origH = img.naturalHeight || img.height || 1
  const pixels: PixelBuffer = await loadImageToPixels(src, 512)
  const backdrop = detectUniformBackdrop(pixels.rgba, pixels.width, pixels.height)

  let foregroundMask: Uint8Array | undefined
  let source: SubjectDetectionSource = 'salience-heuristic'

  if (backdrop.alreadyTransparent) {
    foregroundMask = new Uint8Array(pixels.width * pixels.height)
    for (let i = 0; i < foregroundMask.length; i += 1) {
      foregroundMask[i] = pixels.rgba[i * 4 + 3]
    }
    source = 'alpha'
  } else if (backdrop.isUniform) {
    const solid = removeSolidBackground(pixels.rgba, pixels.width, pixels.height, {
      backgroundColor: backdrop.color,
    })
    foregroundMask = new Uint8Array(pixels.width * pixels.height)
    for (let i = 0; i < foregroundMask.length; i += 1) {
      foregroundMask[i] = solid.rgba[i * 4 + 3]
    }
    source = 'solid-backdrop'
  } else if (options.detectSubject !== false) {
    try {
      foregroundMask = await inferSaliencyAlpha(pixels, options.model ?? 'general', {
        preferChinaMirror: options.preferChinaMirror,
        config: options.config,
      })
      source = 'ai-saliency'
    } catch {
      // Offline or model unavailable: fall back gracefully to heuristic salience.
      foregroundMask = undefined
      source = 'salience-heuristic'
    }
  }

  return analyzeImagePixels(pixels.rgba, pixels.width, pixels.height, {
    foregroundMask,
    source,
    originalWidth: origW,
    originalHeight: origH,
  })
}
