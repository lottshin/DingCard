import { describe, expect, it } from 'vitest'
import { analyzeImagePixels } from '../imageAnalyze'

/** Synthesize an RGBA image with a flat dark sky top half and a bright subject block at bottom-center. */
function makePosterPhoto(width: number, height: number): { rgba: Uint8ClampedArray; mask: Uint8Array } {
  const rgba = new Uint8ClampedArray(width * height * 4)
  const mask = new Uint8Array(width * height)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = y * width + x
      const off = idx * 4
      const inSubject = x >= width * 0.25 && x <= width * 0.75 && y >= height * 0.45 && y <= height * 0.95
      if (inSubject) {
        rgba[off] = 235
        rgba[off + 1] = 120
        rgba[off + 2] = 45
        rgba[off + 3] = 255
        mask[idx] = 255
      } else {
        rgba[off] = 20
        rgba[off + 1] = 30
        rgba[off + 2] = 48
        rgba[off + 3] = 255
      }
    }
  }
  return { rgba, mask }
}

describe('analyzeImagePixels (AI visual intelligence)', () => {
  it('extracts palette, subject bounding box, focal point, and ranks cleanest safe text zone first', () => {
    const { rgba, mask } = makePosterPhoto(120, 160)
    const result = analyzeImagePixels(rgba, 120, 160, {
      foregroundMask: mask,
      source: 'ai-saliency',
      originalWidth: 1200,
      originalHeight: 1600,
    })

    expect(result.width).toBe(1200)
    expect(result.height).toBe(1600)
    expect(result.aspectRatio).toBe(0.75)
    expect(result.palette.swatches.length).toBeGreaterThanOrEqual(2)
    expect(result.palette.light.background).toMatch(/^#[0-9a-f]{6}$/)
    expect(result.palette.dark.background).toMatch(/^#[0-9a-f]{6}$/)

    expect(result.subject.source).toBe('ai-saliency')
    expect(result.subject.box.y).toBeCloseTo(0.45, 1)
    expect(result.subject.pixelBox.x).toBeGreaterThan(250)
    expect(result.subject.pixelBox.x).toBeLessThan(350)
    expect(result.subject.focalPoint.focusX).toBeCloseTo(0.5, 1)

    // Top negative-space band has 0 subject overlap and smooth dark sky -> #1 ranked, white ink, no scrim needed!
    expect(result.safeZones[0].region).toBe('top')
    expect(result.safeZones[0].subjectOverlap).toBe(0)
    expect(result.safeZones[0].recommendedInk).toBe('#ffffff')
    expect(result.safeZones[0].needsScrim).toBe(false)
    expect(result.safeZones[0].score).toBeGreaterThan(80)
  })

  it('falls back cleanly to border/edge salience heuristic when no mask is supplied', () => {
    const { rgba } = makePosterPhoto(100, 100)
    const result = analyzeImagePixels(rgba, 100, 100)
    expect(result.subject.source).toBe('salience-heuristic')
    expect(result.safeZones).toHaveLength(4)
    expect(result.safeZones[0].region).toBe('top')
  })

  it('recommends dark ink on clean bright paper backdrops and flags scrims on mid-tone busy textures', () => {
    const w = 100
    const h = 100
    const rgba = new Uint8ClampedArray(w * h * 4)
    const mask = new Uint8Array(w * h)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = y * w + x
        const off = idx * 4
        if (y < 45) {
          // Clean bright off-white top zone above the subject.
          rgba[off] = 248
          rgba[off + 1] = 246
          rgba[off + 2] = 240
          rgba[off + 3] = 255
        } else {
          // High-contrast checkerboard busy bottom zone.
          const dark = (x + y) % 2 === 0
          rgba[off] = dark ? 40 : 210
          rgba[off + 1] = dark ? 40 : 210
          rgba[off + 2] = dark ? 40 : 210
          rgba[off + 3] = 255
          if (y >= 45 && y <= 80 && x >= 30 && x <= 70) mask[idx] = 255
        }
      }
    }
    const result = analyzeImagePixels(rgba, w, h, { foregroundMask: mask, source: 'solid-backdrop' })
    const top = result.safeZones.find((z) => z.region === 'top')!
    const bottom = result.safeZones.find((z) => z.region === 'bottom')!
    expect(top.recommendedInk).toBe('#18181b')
    expect(top.needsScrim).toBe(false)
    expect(bottom.needsScrim).toBe(true)
    expect(top.score).toBeGreaterThan(bottom.score)
  })
})
