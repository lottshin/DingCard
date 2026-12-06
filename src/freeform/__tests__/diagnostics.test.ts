import { describe, expect, it } from 'vitest'

import { diagnoseFreeformDocument } from '../diagnostics'
import { createFreeformDocument } from '../document'
import { normalizeFreeformDocument } from '../sceneDocument'
import { FREEFORM_DOCUMENT_VERSION, type FreeformSceneNode, type FreeformSlide } from '../types'

const slide: FreeformSlide = {
  id: 'slide-1',
  name: '第 1 页',
  width: 1080,
  height: 1440,
  background: { type: 'solid', color: '#ffffff' },
  nodes: [],
}

function documentWith(nodes: unknown[], version = FREEFORM_DOCUMENT_VERSION) {
  return { documentVersion: version, activeSlideId: slide.id, slides: [{ ...slide, nodes }] }
}

describe('freeform document diagnostics', () => {
  it('stays quiet for a valid document and hands odd shapes to the normalizer', () => {
    expect(diagnoseFreeformDocument(createFreeformDocument())).toBeNull()
    expect(diagnoseFreeformDocument(normalizeFreeformDocument(documentWith([])))).toBeNull()
    expect(diagnoseFreeformDocument(null)).toContain('JSON 对象')
    expect(diagnoseFreeformDocument('nope')).toContain('JSON 对象')
    expect(diagnoseFreeformDocument({})).toContain('documentVersion')
    expect(diagnoseFreeformDocument({ documentVersion: 0, slides: [slide], activeSlideId: slide.id })).toContain('documentVersion 需要')
    expect(diagnoseFreeformDocument({ documentVersion: FREEFORM_DOCUMENT_VERSION + 1, slides: [slide], activeSlideId: slide.id })).toContain('documentVersion 需要')
    expect(diagnoseFreeformDocument({ documentVersion: FREEFORM_DOCUMENT_VERSION, slides: [], activeSlideId: 'x' })).toContain('slides')
    expect(diagnoseFreeformDocument({ documentVersion: FREEFORM_DOCUMENT_VERSION, slides: [slide], activeSlideId: 7 })).toContain('activeSlideId')
  })

  it('names the page and the exact key gap of a node', () => {
    const progress = {
      id: 'progress-1',
      name: '进度',
      locked: false,
      hidden: false,
      type: 'progress',
      x: 100,
      y: 100,
      width: 480,
      height: 96,
      rotation: 0,
      scale: 1,
      progressKind: 'bar',
    }
    const missing = diagnoseFreeformDocument(documentWith([progress]))
    expect(missing).toContain('第 1 页')
    expect(missing).toContain('「进度」')
    expect(missing).toContain('缺少必需的键：value')

    const unknown = diagnoseFreeformDocument(documentWith([{ ...progress, type: 'widget', value: 65 }]))
    expect(unknown).toContain('「widget」')
    expect(unknown).toContain('不是已知的')

    const extra = diagnoseFreeformDocument(documentWith([{ ...progress, value: 65, flavour: 'sweet' }]))
    expect(extra).toContain('多了 v44 的 progress 不接受的键：flavour')

    const noType = diagnoseFreeformDocument(documentWith([{ ...progress, type: undefined, value: 65 }]))
    expect(noType).toContain('没有 type 字段')
  })

  it('names the exact version a node needs', () => {
    const element = {
      id: 'progress-1',
      name: '进度',
      locked: false,
      hidden: false,
      type: 'progress',
      x: 100,
      y: 100,
      width: 480,
      height: 96,
      rotation: 0,
      scale: 1,
      progressKind: 'bar',
      value: 65,
      label: '读书进度',
    }
    // The same node is fine on a v39 document but the label rejects at v38 —
    // the diagnosis says which version to write instead.
    expect(normalizeFreeformDocument(documentWith([element], 39))).not.toBeNull()
    const reason = diagnoseFreeformDocument(documentWith([element], 38))
    expect(reason).toContain('需要 v39 的字段')
    expect(reason).toContain('写的是 v38')
  })

  it('reports bad field values and page-level problems in place', () => {
    const badHex = {
      id: 'progress-1',
      name: '进度',
      locked: false,
      hidden: false,
      type: 'progress',
      x: 0,
      y: 0,
      width: 480,
      height: 96,
      rotation: 0,
      scale: 1,
      progressKind: 'bar',
      value: 65,
      accent: 'blue',
    }
    expect(diagnoseFreeformDocument(documentWith([badHex]))).toContain('字段「accent」的值')

    const badBackground = { documentVersion: FREEFORM_DOCUMENT_VERSION, activeSlideId: slide.id, slides: [{ ...slide, background: { type: 'solid', color: 'cream' } }] }
    expect(diagnoseFreeformDocument(badBackground)).toContain('background 不合法')

    const badGuides = { documentVersion: FREEFORM_DOCUMENT_VERSION, activeSlideId: slide.id, slides: [{ ...slide, guides: [{ id: 'g1', axis: 'z', position: 4 }] }] }
    expect(diagnoseFreeformDocument(badGuides)).toContain('guides 不合法')

    const badSize = { documentVersion: FREEFORM_DOCUMENT_VERSION, activeSlideId: slide.id, slides: [{ ...slide, width: 50 }] }
    expect(diagnoseFreeformDocument(badSize)).toContain('width / height')

    const strayActive = { documentVersion: FREEFORM_DOCUMENT_VERSION, activeSlideId: 'nowhere', slides: [slide] }
    expect(diagnoseFreeformDocument(strayActive)).toContain('不在 slides 里')

    const duplicatePage = { documentVersion: FREEFORM_DOCUMENT_VERSION, activeSlideId: slide.id, slides: [slide, { ...slide }] }
    expect(diagnoseFreeformDocument(duplicatePage)).toContain('重复')
  })

  it('pinpoints true-only boolean flags like vertical:false and multiple bad fields', () => {
    const baseText = {
      id: 'text-1',
      name: '页眉',
      locked: false,
      hidden: false,
      type: 'text',
      x: 0,
      y: 0,
      width: 400,
      height: 80,
      rotation: 0,
      scale: 1,
      text: '你好',
      fontSize: 28,
      fontFamily: 'system',
      textFill: { type: 'solid', color: '#18181b' },
      align: 'left',
      fontWeight: 'normal',
    }
    const verticalFalse = diagnoseFreeformDocument(documentWith([{ ...baseText, vertical: false }]))
    expect(verticalFalse).toContain('字段「vertical」的值（false）不合法')
    expect(verticalFalse).toContain('仅接受 true，关闭请直接省略')

    const italicFalse = diagnoseFreeformDocument(documentWith([{ ...baseText, italic: false }]))
    expect(italicFalse).toContain('字段「italic」的值（false）不合法')
    expect(italicFalse).toContain('仅接受 true，关闭请直接省略')

    const bothBad = diagnoseFreeformDocument(documentWith([{ ...baseText, vertical: false, letterSpacing: 999 }]))
    expect(bothBad).toContain('「vertical」')
    expect(bothBad).toContain('「letterSpacing」')

    const badTableCells = diagnoseFreeformDocument(documentWith([{
      id: 'tbl-1',
      name: '表',
      locked: false,
      hidden: false,
      type: 'table',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      rotation: 0,
      scale: 1,
      rows: 2,
      cols: 2,
      cells: ['只有一格'],
    }]))
    expect(badTableCells).toContain('cells')

    // 3x2 table with one over-length cell and valid colWidths must blame only cells, not rows/cols/colWidths.
    const longCell = 'x'.repeat(40)
    const badLongCell = diagnoseFreeformDocument(documentWith([{
      id: 'tbl-2',
      name: '长格表',
      locked: false,
      hidden: false,
      type: 'table',
      x: 0,
      y: 0,
      width: 400,
      height: 200,
      rotation: 0,
      scale: 1,
      rows: 3,
      cols: 2,
      cells: ['A', 'B', longCell, 'D', 'E', 'F'],
      colWidths: [1, 2],
    }]))
    expect(badLongCell).toContain('字段「cells」')
    expect(badLongCell).not.toContain('rows')
    expect(badLongCell).not.toContain('cols')
    expect(badLongCell).not.toContain('colWidths')

    // 3-point chart (v44 and v25) with one bad color/value blames only series/values, not labels.
    const badChartSeries = diagnoseFreeformDocument(documentWith([{
      id: 'chart-1',
      name: '柱图',
      locked: false,
      hidden: false,
      type: 'chart',
      x: 0,
      y: 0,
      width: 400,
      height: 240,
      rotation: 0,
      scale: 1,
      chartKind: 'bar',
      labels: ['一月', '二月', '三月'],
      series: [{ values: [10, 20, 30], color: 'red' }],
    }]))
    expect(badChartSeries).toContain('字段「series」')
    expect(badChartSeries).not.toContain('labels')

    const badChartV25 = diagnoseFreeformDocument(documentWith([{
      id: 'chart-v25',
      name: '旧柱图',
      locked: false,
      hidden: false,
      type: 'chart',
      x: 0,
      y: 0,
      width: 400,
      height: 240,
      rotation: 0,
      scale: 1,
      chartKind: 'bar',
      labels: ['一月', '二月', '三月'],
      values: [10, -5, 30],
      accent: '#18181b',
    }], 25))
    expect(badChartV25).toContain('字段「values」')
    expect(badChartV25).not.toContain('labels')

    // Coupled optional fields (text spans, line points) are not falsely blamed when unrelated required fields fail.
    const textWithSpans = diagnoseFreeformDocument(documentWith([{
      ...baseText,
      text: '你好世界',
      spans: [{ start: 0, end: 4, bold: true }],
      fontSize: 'big',
      align: 'sideways',
    }]))
    expect(textWithSpans).toContain('「fontSize」')
    expect(textWithSpans).toContain('「align」')
    expect(textWithSpans).not.toContain('spans')

    const lineWithPoints = diagnoseFreeformDocument(documentWith([{
      id: 'line-1',
      name: '折线',
      locked: false,
      hidden: false,
      type: 'line',
      x: 0,
      y: 0,
      width: 300,
      height: 160,
      rotation: 0,
      scale: 1,
      lineKind: 'curve',
      stroke: 123,
      strokeWidth: 2,
      points: [{ x: 0, y: 0 }, { x: 260, y: 120 }],
    }]))
    expect(lineWithPoints).toContain('「lineKind」')
    expect(lineWithPoints).toContain('「stroke」')
    expect(lineWithPoints).not.toContain('points')

    // Older v3 image without framing, and non-finite/undefined values.
    const badV3Image = diagnoseFreeformDocument(documentWith([{
      id: 'img-v3',
      name: '旧图',
      locked: false,
      hidden: false,
      type: 'image',
      x: 0,
      y: 0,
      width: 300,
      height: 200,
      rotation: 0,
      scale: 1,
      src: 'https://example.com/a.png',
      alt: '',
      fit: 'stretch',
    }], 3))
    expect(badV3Image).toContain('字段「fit」')

    const nanScale = diagnoseFreeformDocument(documentWith([{ ...baseText, scale: Number.NaN }]))
    expect(nanScale).toContain('字段「scale」的值（NaN）不合法')
    const infOpacity = diagnoseFreeformDocument(documentWith([{ ...baseText, opacity: Number.POSITIVE_INFINITY }]))
    expect(infOpacity).toContain('字段「opacity」的值（Infinity）不合法')
    const undefOpacity = diagnoseFreeformDocument(documentWith([{ ...baseText, opacity: undefined }]))
    expect(undefOpacity).toContain('字段「opacity」')
  })

  it('looks inside groups for the failing child and reports group-level errors accurately', () => {
    const text = {
      id: 'text-1',
      name: '正文',
      locked: false,
      hidden: false,
      type: 'text',
      x: 0,
      y: 0,
      width: 400,
      height: 80,
      rotation: 0,
      scale: 1,
      text: '你好',
      fontSize: 28,
      fontFamily: 'system',
      textFill: { type: 'solid', color: '#18181b' },
      align: 'left',
      fontWeight: 'normal',
    } as unknown as FreeformSceneNode
    const broken = { ...text, id: 'text-2', fontSize: 'big' } as unknown
    const group = {
      id: 'group-1',
      name: '组',
      locked: false,
      hidden: false,
      type: 'group',
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
      children: [text, broken],
    }
    const reason = diagnoseFreeformDocument(documentWith([group]))
    expect(reason).toContain('「组」')
    expect(reason).toContain('第 2 个子节点')
    expect(reason).toContain('字段「fontSize」的值')

    const emptyGroup = diagnoseFreeformDocument(documentWith([{ ...group, children: [] }]))
    expect(emptyGroup).toContain('「组」')
    expect(emptyGroup).toContain('字段「children」')

    const badGroupScale = diagnoseFreeformDocument(documentWith([{ ...group, scale: 0, children: [text] }]))
    expect(badGroupScale).toContain('「组」')
    expect(badGroupScale).toContain('字段「scale」')
    expect(badGroupScale).not.toContain('第 1 个子节点')

    const dupGroupId = diagnoseFreeformDocument(documentWith([{ ...group, id: 'dup', children: [{ ...text, id: 'dup' }] }]))
    expect(dupGroupId).toContain('与所在组重复')

    const dupSiblingId = diagnoseFreeformDocument(documentWith([{ ...group, children: [text, { ...text }] }]))
    expect(dupSiblingId).toContain('与同组前面的节点重复')
  })
})
