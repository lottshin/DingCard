// One-click shaped masks for pictures: turns a plain image node into a shaped
// image-filled shape or vector arch path (and restores it back to a plain
// rectangular image node) without changing the v44 document schema.

import { createDefaultImageFraming } from './imageFraming'
import type {
  FreeformImageElement,
  FreeformPathElement,
  FreeformSceneNode,
  FreeformShapeElement,
  ImageFraming,
} from './types'

export type ImageMaskPresetId =
  | 'rect'
  | 'circle'
  | 'arch'
  | 'pill'
  | 'diamond'
  | 'hexagon'
  | 'star'
  | 'heart'

export interface ImageMaskPreset {
  id: ImageMaskPresetId
  label: string
  /** 24x24 preview icon SVG path for the inspector grid. */
  previewPath: string
}

/** Semicircular editorial arch in 0..100 coordinates. */
export const ARCH_MASK_PATH = 'M 0 100 L 0 42 A 50 42 0 0 1 100 42 L 100 100 Z'

export const IMAGE_MASK_PRESETS: readonly ImageMaskPreset[] = [
  { id: 'rect', label: '矩形', previewPath: 'M 3 5 H 21 V 19 H 3 Z' },
  { id: 'circle', label: '圆形', previewPath: 'M 12 3 A 9 9 0 1 0 12 21 A 9 9 0 1 0 12 3 Z' },
  { id: 'arch', label: '拱门', previewPath: 'M 4 21 V 10 A 8 7 0 0 1 20 10 V 21 Z' },
  { id: 'pill', label: '胶囊', previewPath: 'M 8 4 H 16 A 6 8 0 0 1 16 20 H 8 A 6 8 0 0 1 8 4 Z' },
  { id: 'diamond', label: '菱形', previewPath: 'M 12 3 L 21 12 L 12 21 L 3 12 Z' },
  { id: 'hexagon', label: '六边形', previewPath: 'M 12 3 L 20 7.5 V 16.5 L 12 21 L 4 16.5 V 7.5 Z' },
  { id: 'star', label: '星形', previewPath: 'M 12 2.5 L 14.9 8.5 L 21.5 9.4 L 16.7 14 L 17.9 20.5 L 12 17.4 L 6.1 20.5 L 7.3 14 L 2.5 9.4 L 9.1 8.5 Z' },
  { id: 'heart', label: '心形', previewPath: 'M 12 20.5 C 5.5 16 3 12.2 3 8.8 A 4.5 4.5 0 0 1 12 6.8 A 4.5 4.5 0 0 1 21 8.8 C 21 12.2 18.5 16 12 20.5 Z' },
]

export type MaskableImageNode =
  | FreeformImageElement
  | (FreeformShapeElement & { fill: { type: 'image'; src: string; fit: 'cover' | 'contain'; framing: ImageFraming } })
  | (FreeformPathElement & { fill: { type: 'image'; src: string; fit: 'cover' | 'contain'; framing: ImageFraming } })

export function isMaskableImageNode(node: FreeformSceneNode | null | undefined): node is MaskableImageNode {
  if (!node) return false
  if (node.type === 'image') return true
  if (node.type === 'shape' && node.fill.type === 'image') return true
  if (node.type === 'path' && node.fill.type === 'image') return true
  return false
}

export function extractImageMaskSource(node: MaskableImageNode): {
  src: string
  fit: 'cover' | 'contain'
  framing: ImageFraming
} {
  if (node.type === 'image') {
    return { src: node.src, fit: node.fit, framing: node.framing }
  }
  return { src: node.fill.src, fit: node.fill.fit, framing: node.fill.framing }
}

export function activeImageMaskPreset(node: MaskableImageNode): ImageMaskPresetId | null {
  if (node.type === 'image') return 'rect'
  if (node.type === 'path') {
    return node.d.trim() === ARCH_MASK_PATH ? 'arch' : null
  }
  if (node.shape === 'ellipse') return 'circle'
  if (node.shape === 'diamond') return 'diamond'
  if (node.shape === 'hexagon') return 'hexagon'
  if (node.shape === 'star') return 'star'
  if (node.shape === 'heart') return 'heart'
  if (node.shape === 'rect' && (node.cornerRadius ?? 0) >= Math.floor(Math.min(node.width, node.height) / 2) - 2) {
    return 'pill'
  }
  return null
}

function shapeKindForMask(mask: Exclude<ImageMaskPresetId, 'rect' | 'arch' | 'pill'>): FreeformShapeElement['shape'] {
  if (mask === 'circle') return 'ellipse'
  return mask
}

/**
 * Convert an image (or already-masked image shape/path) into the requested
 * mask preset while keeping geometry, framing, filters, shadows, and blend mode.
 */
export function applyImageMaskPreset(
  node: MaskableImageNode,
  mask: ImageMaskPresetId,
  id: string = node.id,
): FreeformImageElement | FreeformShapeElement | FreeformPathElement {
  const picture = extractImageMaskSource(node)
  const common = {
    id,
    name: node.name,
    locked: node.locked,
    hidden: node.hidden,
    x: node.x,
    y: node.y,
    width: node.width,
    height: node.height,
    rotation: node.rotation,
    scale: node.scale,
    ...(node.flipX ? { flipX: true as const } : {}),
    ...(node.flipY ? { flipY: true as const } : {}),
    ...(node.opacity !== undefined ? { opacity: node.opacity } : {}),
    ...(node.shadow !== undefined ? { shadow: node.shadow } : {}),
    ...(node.filter !== undefined ? { filter: node.filter } : {}),
    ...(node.blendMode !== undefined ? { blendMode: node.blendMode } : {}),
  }
  const framing = picture.framing ?? createDefaultImageFraming()

  if (mask === 'rect') {
    return {
      ...common,
      type: 'image',
      src: picture.src,
      alt: node.type === 'image' ? node.alt : node.name,
      fit: picture.fit,
      framing,
    }
  }

  const imageFill = {
    type: 'image' as const,
    src: picture.src,
    fit: 'cover' as const,
    framing,
  }

  if (mask === 'arch') {
    return {
      ...common,
      type: 'path',
      d: ARCH_MASK_PATH,
      viewBox: { x: 0, y: 0, width: 100, height: 100 },
      fill: imageFill,
      stroke: '#000000',
      strokeWidth: 0,
    }
  }

  if (mask === 'pill') {
    return {
      ...common,
      type: 'shape',
      shape: 'rect',
      cornerRadius: Math.max(1, Math.round(Math.min(node.width, node.height) / 2)),
      fill: imageFill,
      stroke: 'transparent',
      strokeWidth: 0,
    }
  }

  return {
    ...common,
    type: 'shape',
    shape: shapeKindForMask(mask),
    fill: imageFill,
    stroke: 'transparent',
    strokeWidth: 0,
  }
}
