import { describe, expect, it } from 'vitest'
import {
  addStickerOutline,
  applyAlphaMask,
  detectUniformBackdrop,
  floodEraseAtPoint,
  hasPaintedTransparency,
  paintAlphaBrushStroke,
  perceptualColorDistance,
  removeSolidBackground,
  trimTransparentBounds,
} from '../imageCutout'
import { normalizeMatteOutput, preprocessRgbaToNchw } from '../imageCutoutAi'

function makeCanvas(
  width: number,
  height: number,
  fill: [number, number, number, number],
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i += 1) {
    const off = i * 4
    rgba[off] = fill[0]
    rgba[off + 1] = fill[1]
    rgba[off + 2] = fill[2]
    rgba[off + 3] = fill[3]
  }
  return rgba
}

function paintRect(
  rgba: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  color: [number, number, number, number],
) {
  for (let y = y0; y < y0 + h; y += 1) {
    for (let x = x0; x < x0 + w; x += 1) {
      const off = (y * width + x) * 4
      rgba[off] = color[0]
      rgba[off + 1] = color[1]
      rgba[off + 2] = color[2]
      rgba[off + 3] = color[3]
    }
  }
}

function alphaAt(rgba: Uint8ClampedArray, width: number, x: number, y: number): number {
  return rgba[(y * width + x) * 4 + 3]
}

describe('imageCutout', () => {
  it('detects uniform solid backdrops, already-transparent PNGs, and complex scenes', () => {
    const whiteBg = makeCanvas(24, 24, [250, 250, 250, 255])
    paintRect(whiteBg, 24, 6, 6, 12, 12, [20, 40, 200, 255])
    const solid = detectUniformBackdrop(whiteBg, 24, 24)
    expect(solid.isUniform).toBe(true)
    expect(solid.alreadyTransparent).toBe(false)
    expect(solid.color).toEqual([250, 250, 250])

    const cutout = makeCanvas(24, 24, [0, 0, 0, 0])
    paintRect(cutout, 24, 6, 6, 12, 12, [220, 60, 40, 255])
    const already = detectUniformBackdrop(cutout, 24, 24)
    expect(already.alreadyTransparent).toBe(true)
    expect(already.isUniform).toBe(false)

    // Varied photographic border: rainbow gradient along all borders.
    const photo = new Uint8ClampedArray(24 * 24 * 4)
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        const off = (y * 24 + x) * 4
        photo[off] = (x * 11) % 256
        photo[off + 1] = (y * 11) % 256
        photo[off + 2] = ((x + y) * 13) % 256
        photo[off + 3] = 255
      }
    }
    const varied = detectUniformBackdrop(photo, 24, 24)
    expect(varied.isUniform).toBe(false)
    expect(varied.alreadyTransparent).toBe(false)
  })

  it('removes outer white backdrop via flood-fill while keeping interior white intact', () => {
    const rgba = makeCanvas(20, 20, [255, 255, 255, 255])
    // Dark bottle silhouette in the center...
    paintRect(rgba, 20, 4, 4, 12, 12, [30, 45, 70, 255])
    // ...with a pure white paper label strictly inside the bottle!
    paintRect(rgba, 20, 7, 7, 6, 6, [255, 255, 255, 255])

    const result = removeSolidBackground(rgba, 20, 20, { tolerance: 30, feather: 12 })
    expect(alphaAt(result.rgba, 20, 0, 0)).toBe(0)
    expect(alphaAt(result.rgba, 20, 19, 19)).toBe(0)
    expect(alphaAt(result.rgba, 20, 5, 5)).toBe(255)
    // Interior white label must stay completely opaque.
    expect(alphaAt(result.rgba, 20, 10, 10)).toBe(255)
    expect(hasPaintedTransparency(result.rgba)).toBe(true)
  })

  it('upsamples an AI alpha mask onto full-resolution pixels with clean thresholds', () => {
    const rgba = makeCanvas(8, 8, [220, 80, 40, 255])
    const mask = new Float32Array([
      0.01, 0.02,
      0.98, 0.99,
    ])
    const masked = applyAlphaMask(rgba, 8, 8, mask, 2, 2)
    expect(alphaAt(masked.rgba, 8, 1, 0)).toBe(0)
    expect(alphaAt(masked.rgba, 8, 6, 7)).toBe(255)
    expect(hasPaintedTransparency(masked.rgba)).toBe(true)
  })

  it('adds a smooth circular sticker outline without clipping canvas edges', () => {
    const rgba = makeCanvas(10, 10, [0, 0, 0, 0])
    paintRect(rgba, 10, 3, 3, 4, 4, [20, 120, 220, 255])

    const outlined = addStickerOutline(rgba, 10, 10, { width: 4, color: '#ffffff' })
    expect(outlined.width).toBe(10 + (4 + 2) * 2)
    expect(outlined.height).toBe(10 + (4 + 2) * 2)
    const pad = 6
    // Center stays original subject blue.
    const centerOff = ((pad + 4) * outlined.width + (pad + 4)) * 4
    expect(outlined.rgba[centerOff]).toBe(20)
    expect(outlined.rgba[centerOff + 2]).toBe(220)
    expect(outlined.rgba[centerOff + 3]).toBe(255)
    // 2px outside subject becomes opaque white border.
    const borderOff = ((pad + 4) * outlined.width + (pad + 1)) * 4
    expect(outlined.rgba[borderOff]).toBe(255)
    expect(outlined.rgba[borderOff + 1]).toBe(255)
    expect(outlined.rgba[borderOff + 2]).toBe(255)
    expect(outlined.rgba[borderOff + 3]).toBe(255)
    // Far outer corner remains transparent.
    expect(alphaAt(outlined.rgba, outlined.width, 0, 0)).toBe(0)
  })

  it('trims empty transparent margins tightly around the subject', () => {
    const rgba = makeCanvas(20, 20, [0, 0, 0, 0])
    paintRect(rgba, 20, 7, 5, 6, 8, [10, 200, 90, 255])

    const trimmed = trimTransparentBounds(rgba, 20, 20, 1)
    expect(trimmed.trimmed).toBe(true)
    expect(trimmed.bounds).toEqual({ x: 6, y: 4, width: 8, height: 10 })
    expect(trimmed.width).toBe(8)
    expect(trimmed.height).toBe(10)
    expect(alphaAt(trimmed.rgba, trimmed.width, 1, 1)).toBe(255)
  })

  it('preprocesses NCHW tensors and normalizes raw matte outputs accurately', () => {
    const px = new Uint8ClampedArray([255, 0, 128, 255])
    const modnet = preprocessRgbaToNchw(px, 1, 1, 'minus-one-to-one')
    expect(modnet[0]).toBeCloseTo(1, 3)
    expect(modnet[1]).toBeCloseTo(-1, 3)
    expect(modnet[2]).toBeCloseTo((128 / 255 - 0.5) / 0.5, 3)

    const u2net = preprocessRgbaToNchw(px, 1, 1, 'imagenet')
    expect(u2net[0]).toBeCloseTo((1 - 0.485) / 0.229, 3)
    expect(u2net[1]).toBeCloseTo((0 - 0.456) / 0.224, 3)

    const ormbg = preprocessRgbaToNchw(px, 1, 1, 'zero-to-one')
    expect(ormbg[0]).toBeCloseTo(1, 3)
    expect(ormbg[1]).toBeCloseTo(0, 3)
    expect(ormbg[2]).toBeCloseTo(128 / 255, 3)

    const mm = normalizeMatteOutput([2, 4, 6], 3, 'minmax')
    expect(Array.from(mm)).toEqual([0, 0.5, 1])

    const clamped = normalizeMatteOutput([-0.2, 0.4, 1.3], 3, 'clamp')
    expect(clamped[0]).toBe(0)
    expect(clamped[1]).toBeCloseTo(0.4, 4)
    expect(clamped[2]).toBe(1)

    const sig = normalizeMatteOutput([-25, 0, 25], 3, 'sigmoid')
    expect(sig[0]).toBe(0)
    expect(sig[1]).toBeCloseTo(0.5, 4)
    expect(sig[2]).toBe(1)
    expect(perceptualColorDistance(255, 255, 255, 0, 0, 0)).toBeCloseTo(441.67, 1)
  })

  it('punches enclosed holes with magic-wand flood erase and erases/restores with alpha brush', () => {
    // Dark ring with an enclosed white hole inside (like headphone earcup gap).
    const original = makeCanvas(24, 24, [20, 20, 20, 255])
    paintRect(original, 24, 8, 8, 8, 8, [245, 245, 245, 255])

    const wand = floodEraseAtPoint(original, 24, 24, 12, 12, { tolerance: 30, feather: 10 })
    expect(wand.erasedPixels).toBeGreaterThanOrEqual(64)
    expect(alphaAt(wand.rgba, 24, 12, 12)).toBe(0)
    expect(alphaAt(wand.rgba, 24, 2, 2)).toBe(255)

    // Erase a dark stroke across (2,2)->(5,2), then restore it back from original!
    paintAlphaBrushStroke(wand.rgba, original, 24, 24, { x: 2, y: 2 }, { x: 5, y: 2 }, {
      mode: 'erase',
      radius: 2,
      hardness: 1,
    })
    expect(alphaAt(wand.rgba, 24, 3, 2)).toBe(0)

    paintAlphaBrushStroke(wand.rgba, original, 24, 24, { x: 2, y: 2 }, { x: 5, y: 2 }, {
      mode: 'restore',
      radius: 2,
      hardness: 1,
    })
    expect(alphaAt(wand.rgba, 24, 3, 2)).toBe(255)
    expect(wand.rgba[(2 * 24 + 3) * 4]).toBe(20)
  })
})
