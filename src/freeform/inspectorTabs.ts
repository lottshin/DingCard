// Keynote/PPT-style property category tabs for the right inspector so each
// element type displays short, scannable, single-screen panels instead of one
// long scroll wall.

import type { FreeformElement } from './types'

export type InspectorSubTabId = 'image' | 'cutout' | 'text' | 'content' | 'style' | 'arrange'

export interface InspectorSubTabDef {
  id: InspectorSubTabId
  label: string
}

const IMAGE_TABS: readonly InspectorSubTabDef[] = [
  { id: 'image', label: '图片' },
  { id: 'cutout', label: '抠图' },
  { id: 'style', label: '样式' },
  { id: 'arrange', label: '排列' },
]

const MASKED_IMAGE_TABS: readonly InspectorSubTabDef[] = [
  { id: 'image', label: '图片' },
  { id: 'style', label: '样式' },
  { id: 'arrange', label: '排列' },
]

const TEXT_TABS: readonly InspectorSubTabDef[] = [
  { id: 'text', label: '文字' },
  { id: 'style', label: '样式' },
  { id: 'arrange', label: '排列' },
]

const CONTENT_TABS: readonly InspectorSubTabDef[] = [
  { id: 'content', label: '内容' },
  { id: 'style', label: '样式' },
  { id: 'arrange', label: '排列' },
]

const STYLE_ARRANGE_TABS: readonly InspectorSubTabDef[] = [
  { id: 'style', label: '样式' },
  { id: 'arrange', label: '排列' },
]

/** Return the ordered sub-tabs for a single selected element, or empty when no sub-tabs apply. */
export function inspectorSubTabsForElement(
  element: FreeformElement | null | undefined,
): readonly InspectorSubTabDef[] {
  if (!element) return []
  switch (element.type) {
    case 'image':
      return IMAGE_TABS
    case 'shape':
      return element.fill.type === 'image' ? MASKED_IMAGE_TABS : STYLE_ARRANGE_TABS
    case 'text':
      return TEXT_TABS
    case 'chart':
    case 'table':
    case 'timeline':
    case 'progress':
    case 'qrcode':
      return CONTENT_TABS
    case 'path':
      return element.fill.type === 'image' ? MASKED_IMAGE_TABS : STYLE_ARRANGE_TABS
    case 'line':
      return STYLE_ARRANGE_TABS
    default:
      return []
  }
}

/**
 * Pick the active sub-tab: preserve the user's last chosen tab across elements
 * when available (e.g. staying on "排列" while aligning several nodes), else
 * fall back to the element's primary default tab.
 */
export function resolveInspectorSubTab(
  tabs: readonly InspectorSubTabDef[],
  preferred: InspectorSubTabId | null,
): InspectorSubTabId | null {
  if (tabs.length === 0) return null
  if (preferred && tabs.some((tab) => tab.id === preferred)) return preferred
  return tabs[0].id
}
