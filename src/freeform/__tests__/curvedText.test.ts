import { describe, expect, it } from 'vitest'
import { curvedTextArc, curvedTextDisplay } from '../curvedText'
import { createFreeformDocument, createTextElement, reduceFreeformDocument } from '../document'
import { normalizeFreeformDocument } from '../sceneDocument'
import type { FreeformDocument } from '../types'

describe('curved / arc text', () => {
  it('computes valid SVG circular arc paths for upward, downward, and deep stamp curves', () => {
    const up = curvedTextArc(400, 180, 40, 36, 'center')
    expect(up.d).toMatch(/^M [\d.-]+ [\d.-]+ A [\d.-]+ [\d.-]+ 0 0 1 [\d.-]+ [\d.-]+$/)
    expect(up.startOffset).toBe('50%')
    expect(up.textAnchor).toBe('middle')

    const down = curvedTextArc(400, 180, -40, 36, 'left')
    expect(down.d).toMatch(/^M [\d.-]+ [\d.-]+ A [\d.-]+ [\d.-]+ 0 0 0 [\d.-]+ [\d.-]+$/)
    expect(down.startOffset).toBe('0%')
    expect(down.textAnchor).toBe('start')

    const deep = curvedTextArc(360, 360, 100, 32, 'right')
    expect(deep.d).toMatch(/^M [\d.-]+ [\d.-]+ A [\d.-]+ [\d.-]+ 0 1 1 [\d.-]+ [\d.-]+$/)
    expect(deep.startOffset).toBe('100%')
    expect(deep.textAnchor).toBe('end')

    expect(curvedTextDisplay('SUMMER\nFESTIVAL')).toBe('SUMMER FESTIVAL')
  })

  it('validates curve on v44 documents, rejects on legacy versions, and mutates via reducer', () => {
    const base = createFreeformDocument()
    const slide = base.slides[0]
    const text = { ...createTextElement(slide), text: 'LIMITED EDITION' }
    let doc: FreeformDocument = {
      ...base,
      slides: [{ ...slide, nodes: [text] }],
    }

    doc = reduceFreeformDocument(doc, {
      type: 'node/update-style',
      slideId: slide.id,
      updates: [{ path: [text.id], patch: { curve: 55 } }],
    })
    expect(doc.slides[0].nodes[0].type === 'text' && doc.slides[0].nodes[0].curve).toBe(55)
    expect(normalizeFreeformDocument(doc)).not.toBeNull()
    expect(normalizeFreeformDocument({ ...doc, documentVersion: 42 })).toBeNull()

    // Clearing with 0 removes the field cleanly.
    doc = reduceFreeformDocument(doc, {
      type: 'node/update-style',
      slideId: slide.id,
      updates: [{ path: [text.id], patch: { curve: 0 } }],
    })
    expect('curve' in doc.slides[0].nodes[0]).toBe(false)

    // Out-of-range curve is rejected without changing the document.
    const rejected = reduceFreeformDocument(doc, {
      type: 'node/update-style',
      slideId: slide.id,
      updates: [{ path: [text.id], patch: { curve: 180 } }],
    })
    expect(rejected).toBe(doc)
  })
})
