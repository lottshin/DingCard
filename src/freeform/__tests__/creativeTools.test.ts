import { describe, expect, it } from 'vitest'
import { applyEdgeFade } from '../imageCutout'
import {
  IMAGE_MASK_PRESETS,
  activeImageMaskPreset,
  applyImageMaskPreset,
  isMaskableImageNode,
} from '../imageMasks'
import { contrastRatio, extractPaletteFromPixels } from '../imagePalette'
import { buildFreehandPathNode, pointsToSmoothSvgPath, simplifyPoints } from '../freehandDraw'
import { paletteColorMap, restyleDocument } from '../restyle'
import { normalizeFreeformDocument } from '../sceneDocument'
import { createDefaultImageFraming } from '../imageFraming'
import { FREEFORM_DOCUMENT_VERSION, type FreeformDocument, type FreeformImageElement } from '../types'

function sampleDocumentWithNodes(nodes: FreeformDocument['slides'][number]['nodes']): FreeformDocument {
  return {
    documentVersion: FREEFORM_DOCUMENT_VERSION,
    activeSlideId: 'slide-1',
    slides: [
      {
        id: 'slide-1',
        name: 'Test',
        width: 1080,
        height: 1440,
        background: { type: 'solid', color: '#ffffff' },
        nodes,
      },
    ],
  }
}

describe('imagePalette', () => {
  it('extracts dominant swatches and generates WCAG-safe light & dark palettes compatible with restyle', () => {
    const w = 30
    const h = 30
    const rgba = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const off = (y * w + x) * 4
        if (x < 15 && y < 15) {
          // Deep teal sky
          rgba[off] = 20
          rgba[off + 1] = 110
          rgba[off + 2] = 135
        } else if (x >= 15 && y < 15) {
          // Warm terracotta accent
          rgba[off] = 215
          rgba[off + 1] = 85
          rgba[off + 2] = 55
        } else {
          // Cream sand
          rgba[off] = 240
          rgba[off + 1] = 228
          rgba[off + 2] = 205
        }
        rgba[off + 3] = 255
      }
    }

    const extracted = extractPaletteFromPixels(rgba, w, h)
    expect(extracted.swatches.length).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(extracted.light.text, extracted.light.background)).toBeGreaterThanOrEqual(7)
    expect(contrastRatio(extracted.dark.text, extracted.dark.background)).toBeGreaterThanOrEqual(7)
    expect(extracted.light.accents).toHaveLength(2)
    expect(extracted.dark.accents).toHaveLength(2)

    const doc = sampleDocumentWithNodes([
      {
        id: 'title-1',
        name: 'Title',
        locked: false,
        hidden: false,
        type: 'text',
        x: 80,
        y: 80,
        width: 600,
        height: 120,
        rotation: 0,
        scale: 1,
        text: 'Hello',
        fontSize: 64,
        fontFamily: "'Noto Sans SC', sans-serif",
        textFill: { type: 'solid', color: '#111111' },
        align: 'left',
        fontWeight: 'bold',
      },
    ])
    const map = paletteColorMap(doc, extracted.dark)
    const restyled = restyleDocument(doc, { colors: Object.fromEntries(map) })
    expect(restyled.slides[0].background).toEqual({ type: 'solid', color: extracted.dark.background })
  })
})

describe('applyEdgeFade', () => {
  it('smoothly fades the chosen edge or vignette to transparent while preserving the core', () => {
    const w = 20
    const h = 20
    const rgba = new Uint8ClampedArray(w * h * 4).fill(255)

    const bottom = applyEdgeFade(rgba, w, h, 'bottom', 0.4)
    expect(bottom.rgba[(0 * w + 10) * 4 + 3]).toBe(255)
    expect(bottom.rgba[((h - 1) * w + 10) * 4 + 3]).toBe(0)

    const top = applyEdgeFade(rgba, w, h, 'top', 0.4)
    expect(top.rgba[(0 * w + 10) * 4 + 3]).toBe(0)
    expect(top.rgba[((h - 1) * w + 10) * 4 + 3]).toBe(255)

    const vignette = applyEdgeFade(rgba, w, h, 'vignette', 0.45)
    expect(vignette.rgba[(10 * w + 10) * 4 + 3]).toBe(255)
    expect(vignette.rgba[(0 * w + 0) * 4 + 3]).toBe(0)
  })
})

describe('imageMasks', () => {
  const baseImage: FreeformImageElement = {
    id: 'img-1',
    name: 'Hero Photo',
    locked: false,
    hidden: false,
    type: 'image',
    x: 120,
    y: 160,
    width: 400,
    height: 500,
    rotation: 5,
    scale: 1,
    src: 'data:image/png;base64,iVBORw0KGgo=',
    alt: 'Hero Photo',
    fit: 'cover',
    framing: createDefaultImageFraming(),
    opacity: 0.9,
  }

  it('converts an image through every mask preset and back to rect as valid v44 nodes', () => {
    let current = baseImage as ReturnType<typeof applyImageMaskPreset>
    for (const preset of IMAGE_MASK_PRESETS) {
      expect(isMaskableImageNode(current)).toBe(true)
      const next = applyImageMaskPreset(current as typeof baseImage, preset.id)
      expect(activeImageMaskPreset(next as typeof baseImage)).toBe(preset.id)
      expect(next.x).toBe(baseImage.x)
      expect(next.y).toBe(baseImage.y)
      expect(next.width).toBe(baseImage.width)
      expect(next.height).toBe(baseImage.height)
      expect(next.rotation).toBe(baseImage.rotation)
      expect(next.opacity).toBe(baseImage.opacity)
      expect(normalizeFreeformDocument(sampleDocumentWithNodes([next]))).not.toBeNull()
      current = next
    }
    const restored = applyImageMaskPreset(current as typeof baseImage, 'rect')
    expect(restored.type).toBe('image')
    if (restored.type === 'image') {
      expect(restored.src).toBe(baseImage.src)
    }
  })
})

describe('freehandDraw', () => {
  it('simplifies collinear trails and builds smooth v44 pen & highlighter path nodes', () => {
    const line = [
      { x: 0, y: 0 },
      { x: 50, y: 0.2 },
      { x: 100, y: 0 },
      { x: 150, y: -0.2 },
      { x: 200, y: 0 },
    ]
    const simplified = simplifyPoints(line, 1.5)
    expect(simplified).toHaveLength(2)

    const curve = [
      { x: 100, y: 120 },
      { x: 140, y: 160 },
      { x: 210, y: 130 },
      { x: 280, y: 210 },
    ]
    const svgD = pointsToSmoothSvgPath(curve)
    expect(svgD).toMatch(/^M /)
    expect(svgD).toContain(' Q ')

    const penNode = buildFreehandPathNode(
      curve,
      { mode: 'pen', color: '#d94836', strokeWidth: 10 },
      'stroke-1',
      'Pen Stroke',
    )
    expect(penNode).not.toBeNull()
    expect(penNode!.type).toBe('path')
    expect(penNode!.blendMode).toBeUndefined()
    expect(normalizeFreeformDocument(sampleDocumentWithNodes([penNode!]))).not.toBeNull()

    const hiNode = buildFreehandPathNode(
      curve,
      { mode: 'highlighter', color: '#fde047', strokeWidth: 36 },
      'stroke-2',
      'Highlighter',
    )
    expect(hiNode).not.toBeNull()
    expect(hiNode!.blendMode).toBe('multiply')
    expect(hiNode!.opacity).toBeCloseTo(0.48, 2)
    expect(normalizeFreeformDocument(sampleDocumentWithNodes([hiNode!]))).not.toBeNull()
  })
})
