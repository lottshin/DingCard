// Editable device mockup frames built purely from native DingCard shapes inside
// a FreeformGroupNode — crisp vector borders at any DPI, zero external PNGs,
// and an ordinary image-fillable `屏幕画面` rect node inside every frame.

import { randomId } from '../uid'
import { createDefaultImageFraming } from './imageFraming'
import type {
  FreeformGroupNode,
  FreeformSceneLeaf,
  FreeformShapeElement,
  ImageFraming,
  ShapeFill,
} from './types'

export type MockupPresetId =
  | 'phone-dark'
  | 'phone-light'
  | 'browser-light'
  | 'browser-dark'
  | 'laptop-dark'
  | 'tablet-dark'

export interface MockupPreset {
  id: MockupPresetId
  label: string
  en: string
  /** Outer bounding width / height ratio. */
  aspect: number
  /** Screen slot width / height ratio (helps AI pick matching screenshots). */
  screenAspect: number
  /** Compact icon glyph kind for the Elements panel tile. */
  kind: 'phone' | 'browser' | 'laptop' | 'tablet'
  dark: boolean
}

export const MOCKUP_PRESETS: readonly MockupPreset[] = [
  { id: 'phone-dark', label: '深色手机', en: 'Phone Dark', aspect: 0.49, screenAspect: 0.46, kind: 'phone', dark: true },
  { id: 'phone-light', label: '浅色手机', en: 'Phone Light', aspect: 0.49, screenAspect: 0.46, kind: 'phone', dark: false },
  { id: 'browser-light', label: '浅色浏览器', en: 'Browser Light', aspect: 1.52, screenAspect: 1.68, kind: 'browser', dark: false },
  { id: 'browser-dark', label: '深色浏览器', en: 'Browser Dark', aspect: 1.52, screenAspect: 1.68, kind: 'browser', dark: true },
  { id: 'laptop-dark', label: '笔记本电脑', en: 'Laptop Dark', aspect: 1.62, screenAspect: 1.6, kind: 'laptop', dark: true },
  { id: 'tablet-dark', label: '横屏平板', en: 'Tablet Dark', aspect: 1.38, screenAspect: 1.4, kind: 'tablet', dark: true },
]

export function mockupById(id: string): MockupPreset | undefined {
  return MOCKUP_PRESETS.find((preset) => preset.id === id)
}

export interface MockupBox {
  x: number
  y: number
  width: number
  height: number
}

/** Default placement box for a mockup centered on `page`. */
export function mockupBox(
  preset: MockupPreset,
  page: { width: number; height: number },
): MockupBox {
  const maxW = Math.round(page.width * (preset.kind === 'phone' ? 0.52 : 0.82))
  const maxH = Math.round(page.height * 0.72)
  const width = Math.min(maxW, Math.round(maxH * preset.aspect))
  const height = Math.round(width / preset.aspect)
  return {
    x: Math.round((page.width - width) / 2),
    y: Math.round((page.height - height) / 2),
    width: Math.max(120, width),
    height: Math.max(120, height),
  }
}

function shapeNode(
  id: string,
  name: string,
  rect: { x: number; y: number; width: number; height: number },
  props: Partial<FreeformShapeElement> & { fill: ShapeFill },
): FreeformShapeElement {
  return {
    id,
    name,
    locked: false,
    hidden: false,
    type: 'shape',
    x: Math.round(rect.x * 10) / 10,
    y: Math.round(rect.y * 10) / 10,
    width: Math.max(2, Math.round(rect.width * 10) / 10),
    height: Math.max(2, Math.round(rect.height * 10) / 10),
    rotation: 0,
    scale: 1,
    shape: 'rect',
    stroke: 'transparent',
    strokeWidth: 0,
    ...props,
  }
}

export interface CreateMockupOptions {
  box: MockupBox
  /** Optional screenshot URL / local path / data URL to fill the screen slot. */
  imageSrc?: string
  fit?: 'cover' | 'contain'
  framing?: ImageFraming
  idFactory?: () => string
}

/**
 * Build a ready-to-insert editable device mockup group.
 * The screen slot is always named `屏幕画面` so users and AI can swap its
 * image fill via the inspector or `node/update-style`.
 */
export function createMockupGroup(
  preset: MockupPreset,
  options: CreateMockupOptions,
): { group: FreeformGroupNode; screenNodeId: string } {
  const nextId = options.idFactory ?? randomId
  const { x, y, width: w, height: h } = options.box
  const screenId = nextId()
  const screenFill: ShapeFill = options.imageSrc
    ? {
        type: 'image',
        src: options.imageSrc,
        fit: options.fit ?? 'cover',
        framing: options.framing ? { ...options.framing } : createDefaultImageFraming(),
      }
    : preset.dark
      ? { type: 'linear-gradient', from: '#1e293b', to: '#0f172a', angle: 145 }
      : { type: 'linear-gradient', from: '#f1f5f9', to: '#e2e8f0', angle: 145 }

  const children: FreeformSceneLeaf[] = []

  if (preset.kind === 'phone') {
    const outerRadius = Math.round(w * 0.145)
    const bezel = Math.max(8, Math.round(w * 0.042))
    const innerRadius = Math.max(8, outerRadius - Math.round(bezel * 0.8))
    const islandW = Math.round(w * 0.28)
    const islandH = Math.max(10, Math.round(w * 0.068))
    const barW = Math.round(w * 0.34)
    const barH = Math.max(4, Math.round(w * 0.012))

    children.push(
      shapeNode(nextId(), '机身外壳', { x: 0, y: 0, width: w, height: h }, {
        fill: preset.dark
          ? { type: 'linear-gradient', from: '#27272a', to: '#18181b', angle: 160 }
          : { type: 'linear-gradient', from: '#ffffff', to: '#e4e4e7', angle: 160 },
        stroke: preset.dark ? '#52525b' : '#cbd5e1',
        strokeWidth: Math.max(2, Math.round(w * 0.008)),
        cornerRadius: outerRadius,
        shadow: { color: '#0f172a', blur: 48, offsetX: 0, offsetY: 22, opacity: 0.26, spread: -6 },
      }),
      shapeNode(screenId, '屏幕画面', {
        x: bezel,
        y: bezel,
        width: w - bezel * 2,
        height: h - bezel * 2,
      }, {
        fill: screenFill,
        stroke: preset.dark ? '#09090b' : '#e2e8f0',
        strokeWidth: 1,
        cornerRadius: innerRadius,
      }),
      shapeNode(nextId(), '灵动岛', {
        x: (w - islandW) / 2,
        y: bezel + Math.round(w * 0.032),
        width: islandW,
        height: islandH,
      }, {
        fill: { type: 'solid', color: '#09090b' },
        cornerRadius: Math.round(islandH / 2),
      }),
      shapeNode(nextId(), '底部指示条', {
        x: (w - barW) / 2,
        y: h - bezel - Math.round(w * 0.042),
        width: barW,
        height: barH,
      }, {
        fill: { type: 'solid', color: preset.dark ? '#ffffff' : '#18181b', opacity: 0.45 },
        cornerRadius: Math.round(barH / 2),
      }),
    )
  } else if (preset.kind === 'browser') {
    const radius = Math.max(12, Math.round(w * 0.022))
    const barH = Math.max(30, Math.round(h * 0.092))
    const dotSize = Math.max(8, Math.round(barH * 0.28))
    const dotY = (barH - dotSize) / 2
    const dotStart = Math.round(barH * 0.42)
    const dotStep = Math.round(dotSize * 1.65)
    const urlW = Math.round(w * 0.46)
    const urlH = Math.max(14, Math.round(barH * 0.52))

    children.push(
      shapeNode(nextId(), '浏览器窗口', { x: 0, y: 0, width: w, height: h }, {
        fill: { type: 'solid', color: preset.dark ? '#1e293b' : '#f8fafc' },
        stroke: preset.dark ? '#334155' : '#cbd5e1',
        strokeWidth: 2,
        cornerRadius: radius,
        shadow: { color: '#0f172a', blur: 44, offsetX: 0, offsetY: 20, opacity: 0.22, spread: -4 },
      }),
      shapeNode(nextId(), '关闭灯', { x: dotStart, y: dotY, width: dotSize, height: dotSize }, {
        shape: 'ellipse',
        fill: { type: 'solid', color: '#ff5f57' },
      }),
      shapeNode(nextId(), '最小化灯', { x: dotStart + dotStep, y: dotY, width: dotSize, height: dotSize }, {
        shape: 'ellipse',
        fill: { type: 'solid', color: '#febc2e' },
      }),
      shapeNode(nextId(), '最大化灯', { x: dotStart + dotStep * 2, y: dotY, width: dotSize, height: dotSize }, {
        shape: 'ellipse',
        fill: { type: 'solid', color: '#28c840' },
      }),
      shapeNode(nextId(), '地址栏', {
        x: (w - urlW) / 2,
        y: (barH - urlH) / 2,
        width: urlW,
        height: urlH,
      }, {
        fill: { type: 'solid', color: preset.dark ? '#0f172a' : '#e2e8f0', opacity: 0.85 },
        cornerRadius: Math.round(urlH / 2),
      }),
      shapeNode(screenId, '屏幕画面', {
        x: 2,
        y: barH,
        width: w - 4,
        height: h - barH - 2,
      }, {
        fill: screenFill,
        cornerRadii: { topLeft: 0, topRight: 0, bottomRight: Math.max(4, radius - 2), bottomLeft: Math.max(4, radius - 2) },
      }),
    )
  } else if (preset.kind === 'laptop') {
    const lidW = Math.round(w * 0.84)
    const lidX = (w - lidW) / 2
    const baseH = Math.max(14, Math.round(h * 0.068))
    const lidH = h - baseH
    const bezel = Math.max(10, Math.round(lidW * 0.028))
    const lidRadius = Math.max(10, Math.round(lidW * 0.028))
    const camSize = Math.max(5, Math.round(bezel * 0.36))
    const notchW = Math.round(w * 0.14)
    const notchH = Math.max(4, Math.round(baseH * 0.28))

    children.push(
      shapeNode(nextId(), '屏幕顶盖', { x: lidX, y: 0, width: lidW, height: lidH }, {
        fill: { type: 'linear-gradient', from: '#27272a', to: '#18181b', angle: 180 },
        stroke: '#52525b',
        strokeWidth: 2,
        cornerRadii: { topLeft: lidRadius, topRight: lidRadius, bottomRight: 4, bottomLeft: 4 },
        shadow: { color: '#0f172a', blur: 36, offsetX: 0, offsetY: 16, opacity: 0.22 },
      }),
      shapeNode(screenId, '屏幕画面', {
        x: lidX + bezel,
        y: bezel,
        width: lidW - bezel * 2,
        height: lidH - bezel * 1.8,
      }, {
        fill: screenFill,
        cornerRadius: Math.max(4, Math.round(lidRadius * 0.4)),
      }),
      shapeNode(nextId(), '摄像头', {
        x: (w - camSize) / 2,
        y: (bezel - camSize) / 2,
        width: camSize,
        height: camSize,
      }, {
        shape: 'ellipse',
        fill: { type: 'solid', color: '#3f3f46' },
      }),
      shapeNode(nextId(), '机身底座', { x: 0, y: lidH - 2, width: w, height: baseH + 2 }, {
        fill: { type: 'linear-gradient', from: '#e4e4e7', to: '#a1a1aa', angle: 180 },
        stroke: '#71717a',
        strokeWidth: 1,
        cornerRadii: { topLeft: 4, topRight: 4, bottomRight: Math.round(baseH * 0.75), bottomLeft: Math.round(baseH * 0.75) },
        shadow: { color: '#0f172a', blur: 32, offsetX: 0, offsetY: 14, opacity: 0.24, spread: -4 },
      }),
      shapeNode(nextId(), '开合凹槽', {
        x: (w - notchW) / 2,
        y: lidH - 1,
        width: notchW,
        height: notchH,
      }, {
        fill: { type: 'solid', color: '#71717a', opacity: 0.55 },
        cornerRadii: { topLeft: 0, topRight: 0, bottomRight: Math.round(notchH / 2), bottomLeft: Math.round(notchH / 2) },
      }),
    )
  } else {
    // tablet-dark
    const outerRadius = Math.max(16, Math.round(w * 0.045))
    const bezel = Math.max(14, Math.round(w * 0.042))
    const innerRadius = Math.max(8, outerRadius - Math.round(bezel * 0.55))
    const camSize = Math.max(6, Math.round(bezel * 0.34))

    children.push(
      shapeNode(nextId(), '平板外壳', { x: 0, y: 0, width: w, height: h }, {
        fill: { type: 'linear-gradient', from: '#27272a', to: '#18181b', angle: 155 },
        stroke: '#52525b',
        strokeWidth: 2,
        cornerRadius: outerRadius,
        shadow: { color: '#0f172a', blur: 44, offsetX: 0, offsetY: 20, opacity: 0.25, spread: -6 },
      }),
      shapeNode(screenId, '屏幕画面', {
        x: bezel,
        y: bezel,
        width: w - bezel * 2,
        height: h - bezel * 2,
      }, {
        fill: screenFill,
        cornerRadius: innerRadius,
      }),
      shapeNode(nextId(), '前置摄像头', {
        x: (w - camSize) / 2,
        y: (bezel - camSize) / 2,
        width: camSize,
        height: camSize,
      }, {
        shape: 'ellipse',
        fill: { type: 'solid', color: '#3f3f46' },
      }),
    )
  }

  return {
    screenNodeId: screenId,
    group: {
      id: nextId(),
      name: preset.label,
      locked: false,
      hidden: false,
      type: 'group',
      x,
      y,
      rotation: 0,
      scale: 1,
      children,
    },
  }
}
