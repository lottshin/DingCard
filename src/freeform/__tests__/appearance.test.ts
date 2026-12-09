import { describe, expect, it } from 'vitest'
import {
  SHADOW_PRESETS,
  boxShadowCss,
  cloneShadowPaint,
  shadowColorCss,
  shadowCss,
  shadowPaintEquals,
} from '../appearance'

describe('shadow appearance helpers', () => {
  it('clones legacy 4-key shadows unchanged and validates optional opacity, spread, inset', () => {
    const legacy = { color: '#101828', blur: 24, offsetX: 0, offsetY: 8 }
    expect(cloneShadowPaint(legacy)).toEqual(legacy)

    const rich = { color: '#0f172a', blur: 32, offsetX: 0, offsetY: 16, opacity: 0.24, spread: -4, inset: true }
    expect(cloneShadowPaint(rich)).toEqual(rich)

    // Default optional values are omitted for compact canonical serialization.
    expect(cloneShadowPaint({ ...legacy, opacity: 1, spread: 0, inset: false })).toEqual(legacy)

    // Invalid bounds or unknown keys are rejected.
    expect(cloneShadowPaint({ ...legacy, opacity: 1.5 })).toBeNull()
    expect(cloneShadowPaint({ ...legacy, spread: -150 })).toBeNull()
    expect(cloneShadowPaint({ ...legacy, inset: 'yes' })).toBeNull()
    expect(cloneShadowPaint({ ...legacy, extra: 1 })).toBeNull()
  })

  it('compares shadows with default-equivalent optional fields cleanly', () => {
    expect(shadowPaintEquals(
      { color: '#0f172a', blur: 24, offsetX: 0, offsetY: 8 },
      { color: '#0f172a', blur: 24, offsetX: 0, offsetY: 8, opacity: 1, spread: 0, inset: false },
    )).toBe(true)
    expect(shadowPaintEquals(
      { color: '#0f172a', blur: 24, offsetX: 0, offsetY: 8, opacity: 0.2 },
      { color: '#0f172a', blur: 24, offsetX: 0, offsetY: 8, opacity: 0.3 },
    )).toBe(false)
  })

  it('formats translucent rgba colors, drop-shadows, and inset/spread box-shadows', () => {
    expect(shadowColorCss('#0f172a', 0.25)).toBe('rgba(15, 23, 42, 0.25)')
    expect(shadowColorCss('#0f172a', 1)).toBe('#0f172a')
    expect(shadowCss({ color: '#0f172a', offsetX: 0, offsetY: 12, blur: 32, opacity: 0.18 }))
      .toBe('0px 12px 32px rgba(15, 23, 42, 0.18)')
    expect(boxShadowCss({ color: '#0f172a', offsetX: 0, offsetY: 20, blur: 48, spread: -6, opacity: 0.28 }))
      .toBe('0px 20px 48px -6px rgba(15, 23, 42, 0.28)')
    expect(boxShadowCss({ color: '#0f172a', offsetX: 0, offsetY: 4, blur: 16, opacity: 0.26, inset: true }))
      .toBe('inset 0px 4px 16px rgba(15, 23, 42, 0.26)')
    expect(SHADOW_PRESETS.every((p) => cloneShadowPaint(p.shadow) !== null)).toBe(true)
  })
})
