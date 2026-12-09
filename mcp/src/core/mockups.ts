// Device mockup catalogue for MCP clients (`list_assets(kind: "mockups")`).
// Every mockup is a ready-to-insert FreeformGroupNode containing a named
// `屏幕画面` shape slot whose `fill` accepts `{ type: "image", src, fit, framing }`.

import {
  MOCKUP_PRESETS,
  createMockupGroup,
  mockupBox,
  type MockupPreset,
} from '../../../src/freeform/mockups'

export interface MockupEntry {
  id: string
  name: string
  en: string
  aspect: number
  screenAspect: number
  /** Path `[groupId, screenNodeId]` to pass into `node/update-style` when placing a screenshot. */
  screenPath: [string, string]
  /** Complete ready-to-insert device frame group node. */
  example: ReturnType<typeof createMockupGroup>['group']
}

export interface MockupCatalogue {
  mockups: MockupEntry[]
  usage: string
}

const USAGE = 'Insert `example` via apply_actions `node/insert-children`, then replace the screen slot at `screenPath` via `node/update-style` with `{ fill: { type: "image", src, fit: "cover", framing: { focusX: 0.5, focusY: 0.5, zoom: 1 } } }`. Pass pageWidth/pageHeight to size for your slide (default 1080×1440).'

function entryFor(
  preset: MockupPreset,
  page: { width: number; height: number },
): MockupEntry {
  const box = mockupBox(preset, page)
  let seq = 0
  const { group, screenNodeId } = createMockupGroup(preset, {
    box,
    idFactory: () => `mockup-${preset.id}-${++seq}`,
  })
  return {
    id: preset.id,
    name: preset.label,
    en: preset.en,
    aspect: preset.aspect,
    screenAspect: preset.screenAspect,
    screenPath: [group.id, screenNodeId],
    example: group,
  }
}

export function listMockups(pageWidth = 1080, pageHeight = 1440): MockupCatalogue {
  const width = Number.isFinite(pageWidth) ? Math.max(128, Math.min(4096, pageWidth)) : 1080
  const height = Number.isFinite(pageHeight) ? Math.max(128, Math.min(4096, pageHeight)) : 1440
  return {
    mockups: MOCKUP_PRESETS.map((preset) => entryFor(preset, { width, height })),
    usage: USAGE,
  }
}
