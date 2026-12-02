import { describe, expect, it } from 'vitest'
import type { FreeformSceneLeaf, FreeformSceneNode } from '../freeform/types'
import { ENGLISH_TEMPLATE_COPY } from './localizedCopy'
import { TEMPLATE_REGISTRY } from './registry'
import type { FreeformTemplateSeriesId } from './types'

const CJK = /[\u3400-\u9fff]/

function sceneLeaves(nodes: FreeformSceneNode[]): FreeformSceneLeaf[] {
  return nodes.flatMap((node) => (node.type === 'group' ? sceneLeaves(node.children) : [node]))
}

describe('localized template copy', () => {
  const localizedSeries = Object.keys(ENGLISH_TEMPLATE_COPY) as FreeformTemplateSeriesId[]

  it('covers at least 24 crown-jewel templates (including all 16 event posters)', () => {
    expect(localizedSeries.length).toBeGreaterThanOrEqual(24)
  })

  it('replaces all visible Chinese copy with English when lang is "en" while keeping Chinese default untouched', () => {
    const leftoverCjk: string[] = []
    const unmatchedKeys: string[] = []
    const outOfBounds: string[] = []

    for (const series of localizedSeries) {
      const template = TEMPLATE_REGISTRY.find((entry) => entry.series === series && entry.workspace === 'freeform')
      expect(template, `missing template for ${series}`).toBeDefined()

      const zhDoc = template!.createFreeform!('zh')
      const defaultDoc = template!.createFreeform!()
      const enDoc = template!.createFreeform!('en')
      const overrides = ENGLISH_TEMPLATE_COPY[series]!

      // Default call matches explicit 'zh'
      expect(defaultDoc.slides.map((s) => s.name)).toEqual(zhDoc.slides.map((s) => s.name))
      expect(enDoc.slides).toHaveLength(zhDoc.slides.length)

      for (let i = 0; i < enDoc.slides.length; i += 1) {
        const slide = enDoc.slides[i]
        const leaves = sceneLeaves(slide.nodes)
        const textNames = new Set(leaves.filter((n) => n.type === 'text').map((n) => n.name))
        for (const key of Object.keys(overrides[i]?.nodes ?? {})) {
          if (!textNames.has(key)) unmatchedKeys.push(`${series}[${i}].${key}`)
        }
        if (CJK.test(slide.name)) leftoverCjk.push(`${series}[${i}].slideName=${slide.name}`)
        for (const leaf of leaves) {
          if (leaf.type !== 'text') continue
          if (CJK.test(leaf.text)) leftoverCjk.push(`${series}[${i}].${leaf.name}=${leaf.text}`)
          if (leaf.x < 0 || leaf.y < 0 || leaf.x + leaf.width > slide.width || leaf.y + leaf.height > slide.height) {
            outOfBounds.push(`${series}[${i}].${leaf.name}`)
          }
        }
      }
    }

    expect(unmatchedKeys).toEqual([])
    expect(leftoverCjk).toEqual([])
    expect(outOfBounds).toEqual([])
  })
})
