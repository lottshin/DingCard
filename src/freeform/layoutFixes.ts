// Tiny zero-dependency types and safe auto-fix action builder for layout check.
// Kept separate from layoutIssues.ts so the editor's main bundle does not pull
// in the full 20-check analyzer and template slot maps until the user clicks
// "Layout check".

import type { FreeformAction, ScenePath } from './types'

/** Every kind of issue check_document / editor layout check reports. */
export const LAYOUT_ISSUE_KINDS = [
  'text-overflow',
  'text-overlap',
  'covered-text',
  'off-page',
  'low-contrast',
  'sample-text',
  'empty-text',
  'image-failed',
  'path-overflow',
  'empty-path',
  'tiny-qrcode',
  'low-contrast-qrcode',
  'progress-label-overflow',
  'data-clipped',
  'misalignment',
  'edge-margin',
  'tiny-text',
  'too-many-fonts',
  'too-many-colors',
  'weak-heading',
  'empty-band',
  'empty-frame',
] as const

export type LayoutIssueKind = typeof LAYOUT_ISSUE_KINDS[number]

export interface LayoutIssue {
  page: number
  slideId: string
  kind: LayoutIssueKind
  nodeId: string | null
  /** The node's layer name; with path, enough to target it in apply_actions. */
  node: string | null
  path: ScenePath | null
  message: string
  /** A font size at which an overflowing text fits. */
  fitFontSize?: number
  /** With 'misalignment': the snap the fix pass would apply. */
  alignment?: {
    axis: 'x' | 'y'
    anchorId: string
    moves: Array<{ path: ScenePath; nodeId: string; from: number; to: number }>
  }
}

/** True when a layout issue has an automatic safe one-click fix (text resize or alignment snap). */
export function isFixableLayoutIssue(issue: LayoutIssue): boolean {
  if (issue.kind === 'text-overflow' && typeof issue.fitFontSize === 'number' && issue.path) return true
  if (issue.kind === 'misalignment' && issue.alignment && issue.alignment.moves.length > 0) return true
  return false
}

/** Build the FreeformAction[] that auto-fixes overflowing text and near-miss alignments. */
export function buildLayoutFixActions(issues: readonly LayoutIssue[]): FreeformAction[] {
  const actions: FreeformAction[] = []
  for (const issue of issues) {
    if (issue.kind === 'text-overflow' && issue.fitFontSize && issue.path) {
      actions.push({
        type: 'node/update-style',
        slideId: issue.slideId,
        updates: [{ path: [...issue.path], patch: { fontSize: issue.fitFontSize } }],
      })
    } else if (issue.kind === 'misalignment' && issue.alignment) {
      for (const move of issue.alignment.moves) {
        const patch = issue.alignment.axis === 'x' ? { x: move.to } : { y: move.to }
        actions.push({
          type: 'node/update-geometry',
          slideId: issue.slideId,
          updates: [{ path: [...move.path], patch }],
        })
      }
    }
  }
  return actions
}
