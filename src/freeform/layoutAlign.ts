// Semantic layout math for `node/align` and `node/distribute` actions.
// Operates on exact visual bounds (`sceneNodeBoundsInParent`) so rotated
// leaves and grouped subtrees align and space cleanly without manual pixel math.

import {
  invert,
  sceneNodeBoundsInParent,
  sceneNodesBoundsInParent,
  sceneParentWorldMatrix,
  transformVector,
  type SceneBounds,
} from './sceneTransform'
import type { FreeformSceneNode, ScenePath } from './types'

export type NodeAlignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
export type DistributeAxis = 'horizontal' | 'vertical'

export const NODE_ALIGNMENTS: ReadonlySet<string> = new Set([
  'left', 'center', 'right', 'top', 'middle', 'bottom',
])

export function isNodeAlignment(value: unknown): value is NodeAlignment {
  return typeof value === 'string' && NODE_ALIGNMENTS.has(value)
}

export function isDistributeAxis(value: unknown): value is DistributeAxis {
  return value === 'horizontal' || value === 'vertical'
}

function roundCoord(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Compute per-node `(dx, dy)` translations in parent coordinates to align
 * `selectedNodes` along `alignment`, relative to either their shared selection
 * bounds or the slide frame (inset by optional `margin`).
 */
export function computeAlignDeltas(
  slideNodes: readonly FreeformSceneNode[],
  parentPath: ScenePath,
  selectedNodes: readonly FreeformSceneNode[],
  slideSize: { width: number; height: number },
  alignment: NodeAlignment,
  relativeTo: 'selection' | 'slide',
  margin = 0,
): Map<string, { dx: number; dy: number }> | null {
  if (selectedNodes.length === 0) return null
  if (!Number.isFinite(margin) || margin < 0) return null

  const entries: Array<{ node: FreeformSceneNode; bounds: SceneBounds }> = []
  for (const node of selectedNodes) {
    const bounds = sceneNodeBoundsInParent(node)
    if (!bounds) return null
    entries.push({ node, bounds })
  }

  let reference: SceneBounds
  if (relativeTo === 'selection') {
    const union = sceneNodesBoundsInParent(selectedNodes)
    if (!union) return null
    reference = union
  } else if (parentPath.length === 0) {
    const clampedMargin = Math.min(margin, Math.min(slideSize.width, slideSize.height) / 2)
    reference = {
      x: clampedMargin,
      y: clampedMargin,
      width: Math.max(0, slideSize.width - clampedMargin * 2),
      height: Math.max(0, slideSize.height - clampedMargin * 2),
    }
  } else {
    // Nested inside a group: map world slide frame deltas back into parent space.
    const parentWorld = sceneParentWorldMatrix(slideNodes, parentPath)
    const inv = parentWorld ? invert(parentWorld) : null
    if (!parentWorld || !inv) return null
    const clampedMargin = Math.min(margin, Math.min(slideSize.width, slideSize.height) / 2)
    const worldRef: SceneBounds = {
      x: clampedMargin,
      y: clampedMargin,
      width: Math.max(0, slideSize.width - clampedMargin * 2),
      height: Math.max(0, slideSize.height - clampedMargin * 2),
    }
    const deltas = new Map<string, { dx: number; dy: number }>()
    for (const { node, bounds } of entries) {
      // Transform the 4 corners of `bounds` to world space to compute world delta.
      const corners = [
        { x: bounds.x, y: bounds.y },
        { x: bounds.x + bounds.width, y: bounds.y },
        { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
        { x: bounds.x, y: bounds.y + bounds.height },
      ].map((pt) => ({
        x: parentWorld[0] * pt.x + parentWorld[2] * pt.y + parentWorld[4],
        y: parentWorld[1] * pt.x + parentWorld[3] * pt.y + parentWorld[5],
      }))
      const minX = Math.min(...corners.map((c) => c.x))
      const maxX = Math.max(...corners.map((c) => c.x))
      const minY = Math.min(...corners.map((c) => c.y))
      const maxY = Math.max(...corners.map((c) => c.y))
      const worldBox: SceneBounds = { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
      const worldDelta = alignDelta(worldBox, worldRef, alignment)
      const localDelta = transformVector(inv, { x: worldDelta.dx, y: worldDelta.dy })
      deltas.set(node.id, { dx: roundCoord(localDelta.x), dy: roundCoord(localDelta.y) })
    }
    return deltas
  }

  const deltas = new Map<string, { dx: number; dy: number }>()
  for (const { node, bounds } of entries) {
    const delta = alignDelta(bounds, reference, alignment)
    deltas.set(node.id, { dx: roundCoord(delta.dx), dy: roundCoord(delta.dy) })
  }
  return deltas
}

function alignDelta(bounds: SceneBounds, ref: SceneBounds, alignment: NodeAlignment): { dx: number; dy: number } {
  switch (alignment) {
    case 'left':
      return { dx: ref.x - bounds.x, dy: 0 }
    case 'center':
      return { dx: ref.x + ref.width / 2 - (bounds.x + bounds.width / 2), dy: 0 }
    case 'right':
      return { dx: ref.x + ref.width - (bounds.x + bounds.width), dy: 0 }
    case 'top':
      return { dx: 0, dy: ref.y - bounds.y }
    case 'middle':
      return { dx: 0, dy: ref.y + ref.height / 2 - (bounds.y + bounds.height / 2) }
    case 'bottom':
      return { dx: 0, dy: ref.y + ref.height - (bounds.y + bounds.height) }
  }
}

/**
 * Compute per-node `(dx, dy)` translations in parent coordinates to distribute
 * `selectedNodes` evenly along `axis`, or stack them with an explicit `gap`
 * and/or target `bounds: { start, end }`.
 */
export function computeDistributeDeltas(
  selectedNodes: readonly FreeformSceneNode[],
  axis: DistributeAxis,
  options?: { gap?: number; bounds?: { start: number; end: number } },
): Map<string, { dx: number; dy: number }> | null {
  const gap = options?.gap
  const span = options?.bounds
  if (gap !== undefined && (!Number.isFinite(gap) || gap < -2000 || gap > 4000)) return null
  if (
    span !== undefined
    && (!Number.isFinite(span.start) || !Number.isFinite(span.end) || span.end <= span.start)
  ) {
    return null
  }
  const minItems = gap !== undefined || span !== undefined ? 2 : 3
  if (selectedNodes.length < minItems) return null

  const entries: Array<{ node: FreeformSceneNode; bounds: SceneBounds; start: number; size: number }> = []
  for (const node of selectedNodes) {
    const bounds = sceneNodeBoundsInParent(node)
    if (!bounds) return null
    entries.push({
      node,
      bounds,
      start: axis === 'horizontal' ? bounds.x : bounds.y,
      size: axis === 'horizontal' ? bounds.width : bounds.height,
    })
  }
  // Stable order along the active axis.
  entries.sort((a, b) => a.start - b.start)

  const deltas = new Map<string, { dx: number; dy: number }>()
  if (gap !== undefined) {
    let cursor = span ? span.start : entries[0].start
    for (const entry of entries) {
      const shift = roundCoord(cursor - entry.start)
      deltas.set(entry.node.id, axis === 'horizontal' ? { dx: shift, dy: 0 } : { dx: 0, dy: shift })
      cursor += entry.size + gap
    }
    return deltas
  }

  const totalSize = entries.reduce((sum, entry) => sum + entry.size, 0)
  const rangeStart = span ? span.start : entries[0].start
  const rangeEnd = span
    ? span.end
    : entries[entries.length - 1].start + entries[entries.length - 1].size
  const evenGap = (rangeEnd - rangeStart - totalSize) / (entries.length - 1)
  let cursor = rangeStart
  for (const entry of entries) {
    const shift = roundCoord(cursor - entry.start)
    deltas.set(entry.node.id, axis === 'horizontal' ? { dx: shift, dy: 0 } : { dx: 0, dy: shift })
    cursor += entry.size + evenGap
  }
  return deltas
}
