import { describe, expect, it } from 'vitest'
import { createFreeformDocument, reduceFreeformDocument } from '../document'
import { createMockupGroup, MOCKUP_PRESETS, mockupBox } from '../mockups'
import { normalizeFreeformDocument } from '../sceneDocument'
import type { FreeformDocument } from '../types'

describe('editable device mockup frames', () => {
  it('generates valid v44 FreeformGroupNode frames for every preset with an image-fillable screen slot', () => {
    const base = createFreeformDocument()
    const slide = base.slides[0]

    for (const preset of MOCKUP_PRESETS) {
      const box = mockupBox(preset, slide)
      expect(box.width).toBeGreaterThanOrEqual(120)
      expect(box.height).toBeGreaterThanOrEqual(120)

      const { group, screenNodeId } = createMockupGroup(preset, { box })
      expect(group.type).toBe('group')
      expect(group.children.length).toBeGreaterThanOrEqual(3)

      const screen = group.children.find((child) => child.id === screenNodeId)
      expect(screen).toBeDefined()
      expect(screen?.name).toBe('屏幕画面')

      const doc: FreeformDocument = {
        ...base,
        slides: [{ ...slide, nodes: [group] }],
      }
      expect(normalizeFreeformDocument(doc)).not.toBeNull()

      // Replacing the screen slot with a screenshot image fill succeeds cleanly via reducer.
      const filled = reduceFreeformDocument(doc, {
        type: 'node/update-style',
        slideId: slide.id,
        updates: [{
          path: [group.id, screenNodeId],
          patch: {
            fill: {
              type: 'image',
              src: 'https://example.com/app-shot.png',
              fit: 'cover',
              framing: { focusX: 0.5, focusY: 0.5, zoom: 1 },
            },
          },
        }],
      })
      const updatedGroup = filled.slides[0].nodes[0]
      expect(updatedGroup.type).toBe('group')
      if (updatedGroup.type === 'group') {
        const updatedScreen = updatedGroup.children.find((child) => child.id === screenNodeId)
        expect(updatedScreen?.type === 'shape' && updatedScreen.fill.type).toBe('image')
      }
    }
  })

  it('supports pre-filling the screen image directly when imageSrc is provided', () => {
    const preset = MOCKUP_PRESETS[0]
    const { group, screenNodeId } = createMockupGroup(preset, {
      box: { x: 100, y: 120, width: 420, height: 860 },
      imageSrc: '/tmp/screenshot.png',
    })
    const screen = group.children.find((child) => child.id === screenNodeId)
    expect(screen?.type === 'shape' && screen.fill).toMatchObject({
      type: 'image',
      src: '/tmp/screenshot.png',
      fit: 'cover',
    })
  })
})
