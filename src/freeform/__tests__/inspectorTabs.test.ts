import { describe, expect, it } from 'vitest'
import { createDefaultImageFraming } from '../imageFraming'
import { inspectorSubTabsForElement, resolveInspectorSubTab } from '../inspectorTabs'
import type { FreeformElement } from '../types'

const makeEl = (partial: Record<string, unknown>): FreeformElement =>
  ({ id: 'n1', x: 0, y: 0, width: 100, height: 100, ...partial } as unknown as FreeformElement)

describe('inspectorTabs', () => {
  it('assigns Keynote/PPT-style sub-tabs by element kind', () => {
    const framing = createDefaultImageFraming()
    expect(inspectorSubTabsForElement(null)).toEqual([])
    expect(inspectorSubTabsForElement(undefined)).toEqual([])
    expect(inspectorSubTabsForElement(makeEl({ type: 'image', src: 'a.png', fit: 'cover', framing })).map((t) => t.id))
      .toEqual(['image', 'cutout', 'style', 'arrange'])
    expect(inspectorSubTabsForElement(makeEl({
      type: 'shape',
      shape: 'ellipse',
      fill: { type: 'image', src: 'a.png', fit: 'cover', framing },
      stroke: 'transparent',
      strokeWidth: 0,
    })).map((t) => t.id)).toEqual(['image', 'style', 'arrange'])
    expect(inspectorSubTabsForElement(makeEl({
      type: 'shape',
      shape: 'rect',
      fill: { type: 'solid', color: '#ffffff' },
      stroke: 'transparent',
      strokeWidth: 0,
    })).map((t) => t.id)).toEqual(['style', 'arrange'])
    expect(inspectorSubTabsForElement(makeEl({ type: 'text', text: 'hi' })).map((t) => t.id))
      .toEqual(['text', 'style', 'arrange'])
    expect(inspectorSubTabsForElement(makeEl({ type: 'qrcode', data: 'https://example.com' })).map((t) => t.id))
      .toEqual(['content', 'style', 'arrange'])
    expect(inspectorSubTabsForElement(makeEl({
      type: 'path',
      d: 'M 0 0 L 10 10 Z',
      viewBox: { x: 0, y: 0, width: 10, height: 10 },
      fill: { type: 'image', src: 'a.png', fit: 'cover', framing },
      stroke: 'transparent',
      strokeWidth: 0,
    })).map((t) => t.id)).toEqual(['image', 'style', 'arrange'])
    expect(inspectorSubTabsForElement(makeEl({ type: 'line', stroke: '#000', strokeWidth: 2 })).map((t) => t.id))
      .toEqual(['style', 'arrange'])
  })

  it('preserves preferred sub-tab when available and falls back to primary default otherwise', () => {
    const imgTabs = inspectorSubTabsForElement(makeEl({ type: 'image', src: 'a.png', fit: 'cover' }))
    const textTabs = inspectorSubTabsForElement(makeEl({ type: 'text', text: 'hi' }))

    expect(resolveInspectorSubTab(imgTabs, null)).toBe('image')
    expect(resolveInspectorSubTab(imgTabs, 'arrange')).toBe('arrange')
    expect(resolveInspectorSubTab(textTabs, 'arrange')).toBe('arrange')
    expect(resolveInspectorSubTab(textTabs, 'cutout')).toBe('text')
    expect(resolveInspectorSubTab([], 'arrange')).toBeNull()
  })
})
