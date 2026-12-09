import { describe, expect, it } from 'vitest'
import {
  createFreeformDocument,
  createImageElement,
  createShapeElement,
  describeFreeformActionRejection,
  reduceFreeformDocument,
} from '../document'
import type { FreeformDocument } from '../types'

describe('semantic layout actions: node/align, node/distribute, node/apply-mask', () => {
  it('aligns a single node to the slide with optional margin, and aligns multiple nodes to each other', () => {
    const base = createFreeformDocument()
    const slide = base.slides[0] // 1080x1440
    const a = { ...createShapeElement(slide, 'rect'), id: 'a', x: 50, y: 100, width: 200, height: 100 }
    const b = { ...createShapeElement(slide, 'rect'), id: 'b', x: 400, y: 300, width: 160, height: 120 }
    let doc: FreeformDocument = { ...base, slides: [{ ...slide, nodes: [a, b] }] }

    // Single node defaults to aligning to slide.
    doc = reduceFreeformDocument(doc, {
      type: 'node/align',
      slideId: slide.id,
      parentPath: [],
      nodeIds: ['a'],
      alignment: 'center',
    })
    expect(doc.slides[0].nodes[0].x).toBe(440) // (1080 - 200) / 2

    // Align right to slide with 64px margin.
    doc = reduceFreeformDocument(doc, {
      type: 'node/align',
      slideId: slide.id,
      parentPath: [],
      nodeIds: ['a'],
      alignment: 'right',
      relativeTo: 'slide',
      margin: 64,
    })
    expect(doc.slides[0].nodes[0].x).toBe(816) // 1080 - 64 - 200

    // Two nodes align left to their selection bounds (min x = 400).
    doc = reduceFreeformDocument(doc, {
      type: 'node/align',
      slideId: slide.id,
      parentPath: [],
      nodeIds: ['a', 'b'],
      alignment: 'left',
    })
    expect(doc.slides[0].nodes[0].x).toBe(400)
    expect(doc.slides[0].nodes[1].x).toBe(400)
  })

  it('distributes nodes evenly, stacks with fixed gap, and distributes across explicit bounds', () => {
    const base = createFreeformDocument()
    const slide = base.slides[0]
    const a = { ...createShapeElement(slide, 'rect'), id: 'a', x: 80, y: 100, width: 200, height: 100 }
    const b = { ...createShapeElement(slide, 'rect'), id: 'b', x: 140, y: 260, width: 200, height: 100 }
    const c = { ...createShapeElement(slide, 'rect'), id: 'c', x: 680, y: 600, width: 200, height: 100 }
    let doc: FreeformDocument = { ...base, slides: [{ ...slide, nodes: [a, b, c] }] }

    // Classic 3-item horizontal distribute: span 80..880 (800px), 3×200=600px, gap=100px -> x: 80, 380, 680.
    doc = reduceFreeformDocument(doc, {
      type: 'node/distribute',
      slideId: slide.id,
      parentPath: [],
      nodeIds: ['a', 'b', 'c'],
      axis: 'horizontal',
    })
    expect(doc.slides[0].nodes.map((n) => n.x)).toEqual([80, 380, 680])

    // Fixed-gap vertical stack starting at first node's y=100 with gap=24 -> y: 100, 224, 348.
    doc = reduceFreeformDocument(doc, {
      type: 'node/distribute',
      slideId: slide.id,
      parentPath: [],
      nodeIds: ['a', 'b', 'c'],
      axis: 'vertical',
      gap: 24,
    })
    expect(doc.slides[0].nodes.map((n) => n.y)).toEqual([100, 224, 348])

    // Explicit bounds horizontal distribute for 2 items across 100..900 -> x: 100, 700.
    doc = reduceFreeformDocument(doc, {
      type: 'node/distribute',
      slideId: slide.id,
      parentPath: [],
      nodeIds: ['a', 'b'],
      axis: 'horizontal',
      bounds: { start: 100, end: 900 },
    })
    expect(doc.slides[0].nodes[0].x).toBe(100)
    expect(doc.slides[0].nodes[1].x).toBe(700)
  })

  it('applies and restores image shape masks via node/apply-mask while preserving styling', () => {
    const base = createFreeformDocument()
    const slide = base.slides[0]
    const img = {
      ...createImageElement(slide, 'https://example.com/photo.jpg', 'Photo'),
      id: 'hero',
      shadow: { color: '#0f172a', blur: 24, offsetX: 0, offsetY: 12, opacity: 0.2 },
    }
    let doc: FreeformDocument = { ...base, slides: [{ ...slide, nodes: [img] }] }

    doc = reduceFreeformDocument(doc, {
      type: 'node/apply-mask',
      slideId: slide.id,
      path: ['hero'],
      mask: 'arch',
    })
    expect(doc.slides[0].nodes[0].type).toBe('path')
    expect(doc.slides[0].nodes[0].id).toBe('hero')
    expect(doc.slides[0].nodes[0].type === 'path' && doc.slides[0].nodes[0].fill.type).toBe('image')
    expect(doc.slides[0].nodes[0].type === 'path' && doc.slides[0].nodes[0].shadow?.opacity).toBe(0.2)

    // Switch arch -> circle -> rect restores plain image node cleanly.
    doc = reduceFreeformDocument(doc, {
      type: 'node/apply-mask',
      slideId: slide.id,
      path: ['hero'],
      mask: 'circle',
    })
    expect(doc.slides[0].nodes[0].type === 'shape' && doc.slides[0].nodes[0].shape).toBe('ellipse')

    doc = reduceFreeformDocument(doc, {
      type: 'node/apply-mask',
      slideId: slide.id,
      path: ['hero'],
      mask: 'rect',
    })
    expect(doc.slides[0].nodes[0].type).toBe('image')

    // Rejects non-image nodes with a clear diagnostic reason.
    const shape = { ...createShapeElement(slide, 'rect'), id: 'box' }
    const withBox: FreeformDocument = { ...base, slides: [{ ...slide, nodes: [shape] }] }
    expect(describeFreeformActionRejection(withBox, {
      type: 'node/apply-mask',
      slideId: slide.id,
      path: ['box'],
      mask: 'arch',
    })).toContain('不是图片节点')
  })
})
