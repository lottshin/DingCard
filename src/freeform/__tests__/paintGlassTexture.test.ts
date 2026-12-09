import { describe, expect, it } from 'vitest'
import { createFreeformDocument, createShapeElement, reduceFreeformDocument } from '../document'
import { normalizeFreeformDocument } from '../sceneDocument'
import {
  cloneSlideTexture,
  colorWithOpacity,
  paintToCssBackground,
  patternPaintToCssBackground,
  slideTextureOverlayStyle,
} from '../paint'
import { restyleDocument } from '../restyle'
import type { FreeformDocument } from '../types'

describe('paint stop/solid opacity, glass backdropBlur, and slide textures', () => {
  it('renders CSS colorWithOpacity and alpha-stop gradients cleanly', () => {
    expect(colorWithOpacity('#0f172a')).toBe('#0f172a')
    expect(colorWithOpacity('#0f172a', 1)).toBe('#0f172a')
    expect(colorWithOpacity('#0f172a', 0.25)).toBe('rgba(15, 23, 42, 0.25)')

    expect(paintToCssBackground({ type: 'solid', color: '#ffffff', opacity: 0.24 }))
      .toBe('rgba(255, 255, 255, 0.24)')
    expect(paintToCssBackground({
      type: 'linear-gradient',
      angle: 180,
      stops: [
        { offset: 0, color: '#000000', opacity: 0 },
        { offset: 1, color: '#000000', opacity: 0.8 },
      ],
    })).toBe('linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.8) 100%)')
  })

  it('validates solid opacity, gradient stop opacity, backdropBlur, and slide texture on v44 and rejects on legacy versions', () => {
    const doc = createFreeformDocument()
    const slide = doc.slides[0]
    const shape = createShapeElement(slide, 'rect')
    const withShape: FreeformDocument = {
      ...doc,
      slides: [{
        ...slide,
        texture: { kind: 'grain', opacity: 0.4 },
        nodes: [{
          ...shape,
          fill: {
            type: 'linear-gradient',
            angle: 180,
            stops: [
              { offset: 0, color: '#0f172a', opacity: 0 },
              { offset: 1, color: '#0f172a', opacity: 0.78 },
            ],
          },
          backdropBlur: 16,
        }],
      }],
    }
    const normalized = normalizeFreeformDocument(withShape)
    expect(normalized).not.toBeNull()
    expect(normalized?.slides[0].texture).toEqual({ kind: 'grain', opacity: 0.4 })
    const outShape = normalized?.slides[0].nodes[0]
    expect(outShape?.type === 'shape' && outShape.backdropBlur).toBe(16)
    expect(outShape?.type === 'shape' && outShape.fill).toEqual({
      type: 'linear-gradient',
      angle: 180,
      stops: [
        { offset: 0, color: '#0f172a', opacity: 0 },
        { offset: 1, color: '#0f172a', opacity: 0.78 },
      ],
    })

    // Legacy v42 rejects backdropBlur, slide.texture, and stop opacity.
    expect(normalizeFreeformDocument({ ...withShape, documentVersion: 42 })).toBeNull()
  })

  it('supports reducer mutations for backdropBlur, translucent solid fill, and slide texture', () => {
    const base = createFreeformDocument()
    const slide = base.slides[0]
    const shape = createShapeElement(slide, 'rect')
    let doc: FreeformDocument = {
      ...base,
      slides: [{ ...slide, nodes: [shape] }],
    }

    doc = reduceFreeformDocument(doc, {
      type: 'node/update-style',
      slideId: slide.id,
      updates: [{
        path: [shape.id],
        patch: {
          fill: { type: 'solid', color: '#ffffff', opacity: 0.24 },
          backdropBlur: 18,
        },
      }],
    })
    const updatedShape = doc.slides[0].nodes[0]
    expect(updatedShape.type === 'shape' && updatedShape.fill).toEqual({
      type: 'solid',
      color: '#ffffff',
      opacity: 0.24,
    })
    expect(updatedShape.type === 'shape' && updatedShape.backdropBlur).toBe(18)

    // Restyle keeps translucent solid fill opacity intact.
    const restyled = restyleDocument(doc, { colors: { '#ffffff': '#f8fafc' } })
    const restyledShape = restyled.slides[0].nodes[0]
    expect(restyledShape.type === 'shape' && restyledShape.fill).toEqual({
      type: 'solid',
      color: '#f8fafc',
      opacity: 0.24,
    })

    // Clearing backdropBlur via 0 or null removes the stored field.
    doc = reduceFreeformDocument(doc, {
      type: 'node/update-style',
      slideId: slide.id,
      updates: [{ path: [shape.id], patch: { backdropBlur: 0 } }],
    })
    expect('backdropBlur' in doc.slides[0].nodes[0]).toBe(false)

    // Setting and clearing slide texture.
    doc = reduceFreeformDocument(doc, {
      type: 'slide/update',
      slideId: slide.id,
      patch: { texture: { kind: 'paper', opacity: 0.5 } },
    })
    expect(doc.slides[0].texture).toEqual({ kind: 'paper', opacity: 0.5 })
    doc = reduceFreeformDocument(doc, {
      type: 'slide/update',
      slideId: slide.id,
      patch: { texture: null },
    })
    expect('texture' in doc.slides[0]).toBe(false)
  })

  it('generates deterministic CSS for grain, paper, and halftone patterns & overlays', () => {
    expect(patternPaintToCssBackground({ type: 'pattern', color: '#fdf6ec', patternColor: '#18181b', pattern: 'grain', size: 20 }))
      .toContain('data:image/svg+xml')
    expect(patternPaintToCssBackground({ type: 'pattern', color: '#fdf6ec', patternColor: '#18181b', pattern: 'paper', size: 20 }))
      .toContain('data:image/svg+xml')
    expect(patternPaintToCssBackground({ type: 'pattern', color: '#fdf6ec', patternColor: '#18181b', pattern: 'halftone', size: 20 }))
      .toContain('radial-gradient')

    expect(cloneSlideTexture({ kind: 'grain', opacity: 0.35 })).toEqual({ kind: 'grain' })
    expect(cloneSlideTexture({ kind: 'grain', opacity: 0 })).toBeNull()
    expect(slideTextureOverlayStyle({ kind: 'grain', opacity: 0.4 }, true).backgroundImage)
      .toContain('%23ffffff')
  })
})
