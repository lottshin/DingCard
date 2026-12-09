import { describe, expect, it } from 'vitest'
import { collapseSpaces, cssShadowToPaint, progressShare, readHtmlTable, type Run } from '../htmlImport'
import { gradientPaint, parseBackdropFilter, parseGradient } from '../htmlImportCss'

/** A run as the importer reads it, each chunk mapped to itself. */
function run(text: string): Run {
  const map: Run['map'] = []
  const pattern = / +|[^ ]+/g
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    map.push([match.index, match.index + match[0].length, match.index, match.index + match[0].length])
  }
  return { text, node: null, element: {} as Element, map }
}

const texts = (runs: Run[]) => runs.map((entry) => entry.text)

describe('html import whitespace', () => {
  it('keeps one space where words meet, none at the ends or beside a line break', () => {
    expect(texts(collapseSpaces([run(' Every cup '), run(' is'), run(' brewed ')], () => true))).toEqual(['Every cup ', 'is', ' brewed'])
    expect(texts(collapseSpaces([run('a '), run('\n'), run(' b')], () => true))).toEqual(['a', '\n', 'b'])
  })

  it('keeps every space of preformatted text', () => {
    expect(texts(collapseSpaces([run('  indented  ')], () => false))).toEqual(['  indented  '])
  })
})

describe('html table reading', () => {
  const cell = (tag: string, text: string) => ({ tagName: tag, textContent: text }) as unknown as Element

  it('reads header, rows and cells, padding short rows', () => {
    const read = readHtmlTable([
      [cell('TH', ' 来源 '), cell('TH', '金额')],
      [cell('TD', '广告'), cell('TD', '3000')],
      [cell('TD', '带货')],
    ])
    expect(read).toMatchObject({ rows: 3, cols: 2, headerRow: true, droppedRows: 0, droppedCells: 0, cutChars: 0 })
    expect(read.cells).toEqual(['来源', '金额', '广告', '3000', '带货', ''])
  })

  it('an all-td table is not a header table', () => {
    expect(readHtmlTable([[cell('TD', 'a'), cell('TD', 'b')], [cell('TD', 'c'), cell('TD', 'd')]]).headerRow).toBe(false)
  })

  it('drops rows past 12, cells past 6 columns, and cuts cells past 24 characters', () => {
    const long = Array.from({ length: 15 }, () => Array.from({ length: 8 }, (_, index) => cell('TD', `格${index}`)))
    const read = readHtmlTable(long)
    expect(read.rows).toBe(12)
    expect(read.cols).toBe(6)
    expect(read.cells).toHaveLength(72)
    expect(read.droppedRows).toBe(3)
    expect(read.droppedCells).toBe(24)

    const cut = readHtmlTable([
      [cell('TH', 'a'), cell('TH', 'b')],
      [cell('TD', '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十'), cell('TD', 'ok')],
    ])
    expect(cut.cells[2]).toHaveLength(24)
    expect(cut.cutChars).toBe(1)
    expect(cut.cells[3]).toBe('ok')
  })

  it('squeezes a cell\'s whitespace to single spaces', () => {
    const read = readHtmlTable([[cell('TH', 'a'), cell('TH', 'b')], [cell('TD', '换行\n和   空格'), cell('TD', 'x')]])
    expect(read.cells[2]).toBe('换行 和 空格')
  })
})

describe('html progress share', () => {
  it('reads the share of the max, clamped and rounded to one decimal', () => {
    expect(progressShare(65, 100)).toBe(65)
    expect(progressShare(0.42, 1)).toBe(42)
    expect(progressShare(1.5, 1)).toBe(100)
    expect(progressShare(-3, 100)).toBe(0)
    expect(progressShare(1, 3)).toBeCloseTo(33.3, 6)
    expect(progressShare(7, 0)).toBe(100)
  })
})

describe('html shadow conversion', () => {
  it('preserves opacity, spread, and inset for box-shadow while omitting defaults', () => {
    expect(cssShadowToPaint(
      { inset: false, x: 0, y: 22, blur: 48, spread: -6, color: { r: 15, g: 23, b: 42, a: 0.28 } },
      { boxShadow: true },
    )).toEqual({
      color: '#0f172a',
      blur: 48,
      offsetX: 0,
      offsetY: 22,
      opacity: 0.28,
      spread: -6,
    })

    expect(cssShadowToPaint(
      { inset: true, x: 0, y: 4, blur: 16, spread: 0, color: { r: 15, g: 23, b: 42, a: 0.26 } },
      { boxShadow: true },
    )).toEqual({
      color: '#0f172a',
      blur: 16,
      offsetX: 0,
      offsetY: 4,
      opacity: 0.26,
      inset: true,
    })

    // Non-box shadows (text-shadow / filter: drop-shadow) omit spread and inset but keep opacity.
    expect(cssShadowToPaint(
      { inset: true, x: 2, y: 4, blur: 12, spread: 8, color: { r: 0, g: 0, b: 0, a: 0.5 } },
    )).toEqual({
      color: '#000000',
      blur: 12,
      offsetX: 2,
      offsetY: 4,
      opacity: 0.5,
    })

    // Fully opaque shadow omits default opacity, and transparent shadow is dropped.
    expect(cssShadowToPaint(
      { inset: false, x: 6, y: 6, blur: 0, spread: 0, color: { r: 24, g: 24, b: 27, a: 1 } },
      { boxShadow: true },
    )).toEqual({
      color: '#18181b',
      blur: 0,
      offsetX: 6,
      offsetY: 6,
    })
    expect(cssShadowToPaint(
      { inset: false, x: 0, y: 4, blur: 8, spread: 0, color: { r: 0, g: 0, b: 0, a: 0 } },
      { boxShadow: true },
    )).toBeUndefined()
  })
})

describe('html gradient alpha stops & backdrop-filter conversion', () => {
  it('converts alpha-varying linear gradients natively instead of dropping to rasterization', () => {
    const parsed = parseGradient('linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(15, 23, 42, 0.8) 100%)', 400, 600)
    expect(parsed).not.toBeNull()
    const converted = gradientPaint(parsed!)
    expect(converted).toEqual({
      alpha: 1,
      paint: {
        type: 'linear-gradient',
        angle: 180,
        stops: [
          { offset: 0, color: '#000000', opacity: 0 },
          { offset: 1, color: '#0f172a', opacity: 0.8 },
        ],
      },
    })
  })

  it('extracts blur() from backdrop-filter and reports unsupported functions separately', () => {
    expect(parseBackdropFilter('blur(16px)')).toEqual({ blur: 16, unsupported: [] })
    expect(parseBackdropFilter('blur(120px) saturate(180%)')).toEqual({ blur: 80, unsupported: ['saturate'] })
    expect(parseBackdropFilter('none')).toEqual({ blur: null, unsupported: [] })
  })
})
