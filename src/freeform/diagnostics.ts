// Explains, in the reader's own words, why a document fails strict
// validation: which page, which node, which keys, and which version the
// document should have been. The normalizer itself stays a pure null-on-
// failure function; this module finds the answer by probing it with
// smaller documents — one page, one node, one child — until the failing
// piece is alone, then describing it with the same key sets the strict
// validator uses.

import { FREEFORM_DOCUMENT_VERSION } from './types'
import { describeNodeKeyProblem, normalizeFreeformDocument } from './sceneDocument'

type StrictVersion = Parameters<typeof describeNodeKeyProblem>[1]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** `第 2 页（id cover）` — the id is only named when it is a usable string. */
function pageWhere(index: number, slide: unknown): string {
  const id = isRecord(slide) && typeof slide.id === 'string' ? `（id ${slide.id}）` : ''
  return `第 ${index + 1} 页${id}`
}

/** `第 2 页（id cover）的第 3 个节点「图表」` — the name only when readable. */
function nodeWhere(page: string, index: number, node: unknown): string {
  const name = isRecord(node) && typeof node.name === 'string' && node.name !== ''
    ? `「${node.name}」`
    : ''
  return `${page}的第 ${index + 1} 个节点${name}`
}

/** Does `node` alone pass at `version`, on an otherwise clean page? */
function nodePassesAt(node: unknown, version: number, width: number, height: number): boolean {
  return normalizeFreeformDocument({
    documentVersion: version,
    activeSlideId: 'probe-slide',
    slides: [{
      id: 'probe-slide',
      name: 'probe',
      width,
      height,
      background: { type: 'solid', color: '#ffffff' },
      nodes: [node],
    }],
  }) !== null
}

/** The smallest version from `from` that accepts `node`; null when none does. */
function smallestAcceptingVersion(node: unknown, from: number, width: number, height: number): number | null {
  for (let version = from; version <= FREEFORM_DOCUMENT_VERSION; version += 1) {
    if (nodePassesAt(node, version, width, height)) return version
  }
  return null
}

/**
 * Find the failing node inside `slide` and say what is wrong with it.
 * `page` carries the already-localized page position for the message.
 */
function diagnoseNode(page: string, slide: Record<string, unknown>, claimedVersion: number): string | null {
  const width = isFiniteNumber(slide.width) ? slide.width : 1080
  const height = isFiniteNumber(slide.height) ? slide.height : 1440
  const nodes = Array.isArray(slide.nodes) ? slide.nodes : []
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    const where = nodeWhere(page, index, node)
    if (!isRecord(node)) return `${where}不是对象`
    if (nodePassesAt(node, claimedVersion, width, height)) continue
    // A group is only as valid as its children; try each one on its own.
    if (node.type === 'group' && Array.isArray(node.children)) {
      const children = node.children
      const seenChildIds = new Set<string>()
      for (let childIndex = 0; childIndex < children.length; childIndex += 1) {
        const child = children[childIndex]
        const childWhere = `${where}里的第 ${childIndex + 1} 个子节点`
        if (!isRecord(child)) return `${childWhere}不是对象`
        if (typeof child.id === 'string') {
          if (typeof node.id === 'string' && child.id === node.id) {
            return `${childWhere}的 id「${child.id}」与所在组重复`
          }
          if (seenChildIds.has(child.id)) {
            return `${childWhere}的 id「${child.id}」与同组前面的节点重复`
          }
          seenChildIds.add(child.id)
        }
        if (!nodePassesAt(child, claimedVersion, width, height)) {
          const childReason = diagnoseChild(child, childWhere, claimedVersion, width, height)
          if (childReason) return childReason
        }
      }
    }
    const reason = diagnoseChild(node, where, claimedVersion, width, height)
    if (reason) return reason
  }
  return null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** Optional boolean flags that only accept literal `true` (omit the key when off). */
const TRUE_ONLY_BOOLEAN_KEYS = new Set(['italic', 'vertical'])

/** Safe probe defaults for required keys so value errors can be isolated one key at a time. */
function probeRequiredDefaults(node: Record<string, unknown>, version: number): Record<string, unknown> | null {
  const type = node.type
  if (typeof type !== 'string') return null
  const base: Record<string, unknown> = {
    id: '__probe_node__',
    name: 'probe',
    locked: false,
    hidden: false,
    type,
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
  }
  const sized = { ...base, width: 200, height: 100 }
  switch (type) {
    case 'text':
      return {
        ...sized,
        text: 'a',
        fontSize: 24,
        fontFamily: 'system',
        textFill: { type: 'solid', color: '#18181b' },
        align: 'left',
        fontWeight: 'normal',
      }
    case 'image':
      return {
        ...sized,
        src: 'https://example.com/probe.png',
        alt: '',
        fit: 'cover',
        ...(version >= 4 ? { framing: { focusX: 0.5, focusY: 0.5, zoom: 1 } } : {}),
      }
    case 'shape':
      return {
        ...sized,
        shape: 'rect',
        fill: { type: 'solid', color: '#18181b' },
        stroke: '#18181b',
        strokeWidth: 0,
      }
    case 'line':
      return {
        ...sized,
        lineKind: 'line',
        stroke: '#18181b',
        strokeWidth: 2,
      }
    case 'path':
      return {
        ...sized,
        d: 'M0 0L10 10',
        viewBox: { x: 0, y: 0, width: 10, height: 10 },
        fill: { type: 'solid', color: '#18181b' },
        stroke: '#18181b',
        strokeWidth: 0,
      }
    case 'qrcode':
      return {
        ...sized,
        payload: 'https://example.com',
        dark: '#18181b',
        light: '#ffffff',
      }
    case 'chart':
      return version >= 26
        ? { ...sized, chartKind: 'bar', labels: ['A'], series: [{ values: [1], color: '#18181b' }] }
        : { ...sized, chartKind: 'bar', labels: ['A'], values: [1], accent: '#18181b' }
    case 'table':
      return { ...sized, rows: 2, cols: 1, cells: ['A', 'B'] }
    case 'timeline':
      return { ...sized, items: [{ text: 'A' }, { text: 'B' }] }
    case 'progress':
      return { ...sized, progressKind: 'bar', value: 50 }
    case 'group':
      return {
        ...base,
        children: [{
          id: '__probe_group_child__',
          name: 'probe-child',
          locked: false,
          hidden: false,
          type: 'text',
          x: 0,
          y: 0,
          width: 200,
          height: 100,
          rotation: 0,
          scale: 1,
          text: 'a',
          fontSize: 24,
          fontFamily: 'system',
          textFill: { type: 'solid', color: '#18181b' },
          align: 'left',
          fontWeight: 'normal',
        }],
      }
    default:
      return null
  }
}

function briefValue(value: unknown): string {
  if (typeof value === 'string') {
    const clipped = value.length > 32 ? `${value.slice(0, 32)}…` : value
    return JSON.stringify(clipped)
  }
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return String(value)
  if (Array.isArray(value)) return `[数组，共 ${value.length} 项]`
  if (typeof value === 'object') return '{对象}'
  return String(value)
}

function syntheticLabels(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `L${index + 1}`)
}

/**
 * Isolate coupled required fields for `chart` and `table` without fixed-size
 * default mismatches (e.g. a 3-point chart or 3×2 table). Returns keys to skip
 * from generic single-field probing, the offending coupled keys, and a patched
 * copy of the coupled fields to keep `validBase` dimensional-consistent.
 */
function probeCoupledRequired(
  node: Record<string, unknown>,
  defaults: Record<string, unknown>,
  claimedVersion: number,
  width: number,
  height: number,
): { handled: Set<string>; bad: string[]; cleanValues: Record<string, unknown> } {
  if (node.type === 'chart') {
    const dataKey = claimedVersion >= 26 ? 'series' : 'values'
    const handled = new Set(['labels', dataKey])
    const bad: string[] = []

    const rawLabels = node.labels
    const labelLen = Array.isArray(rawLabels) && rawLabels.length > 0 && rawLabels.length <= 64 ? rawLabels.length : 1
    const labelsOk = nodePassesAt(
      {
        ...defaults,
        labels: rawLabels,
        ...(dataKey === 'series'
          ? { series: [{ values: Array(labelLen).fill(1), color: '#18181b' }] }
          : { values: Array(labelLen).fill(1) }),
      },
      claimedVersion,
      width,
      height,
    )
    if (!labelsOk) bad.push('labels')

    const rawData = node[dataKey]
    let dataLen = 1
    if (dataKey === 'series' && Array.isArray(rawData) && isRecord(rawData[0]) && Array.isArray(rawData[0].values)) {
      const n = rawData[0].values.length
      if (n > 0 && n <= 64) dataLen = n
    } else if (dataKey === 'values' && Array.isArray(rawData) && rawData.length > 0 && rawData.length <= 64) {
      dataLen = rawData.length
    }
    const dataOk = nodePassesAt(
      { ...defaults, labels: syntheticLabels(dataLen), [dataKey]: rawData },
      claimedVersion,
      width,
      height,
    )
    if (!dataOk) bad.push(dataKey)

    if (labelsOk && dataOk) {
      const togetherOk = nodePassesAt(
        { ...defaults, labels: rawLabels, [dataKey]: rawData },
        claimedVersion,
        width,
        height,
      )
      if (!togetherOk) bad.push('labels', dataKey)
    }

    const cleanValues: Record<string, unknown> = bad.length === 0
      ? { labels: rawLabels, [dataKey]: rawData }
      : { labels: defaults.labels, [dataKey]: defaults[dataKey] }
    return { handled, bad, cleanValues }
  }

  if (node.type === 'table') {
    const handled = new Set(['rows', 'cols', 'cells'])
    const bad: string[] = []
    const rawRows = node.rows
    const rawCols = node.cols
    const rawCells = node.cells

    const rowsInt = typeof rawRows === 'number' && Number.isInteger(rawRows) && rawRows >= 1 && rawRows <= 64
    const rowsOk = rowsInt && nodePassesAt(
      { ...defaults, rows: rawRows, cols: 1, cells: Array(rawRows).fill('A') },
      claimedVersion,
      width,
      height,
    )
    if (!rowsOk) bad.push('rows')

    const colsInt = typeof rawCols === 'number' && Number.isInteger(rawCols) && rawCols >= 1 && rawCols <= 64
    const colsOk = colsInt && nodePassesAt(
      { ...defaults, rows: 2, cols: rawCols, cells: Array(2 * rawCols).fill('A') },
      claimedVersion,
      width,
      height,
    )
    if (!colsOk) bad.push('cols')

    if (!Array.isArray(rawCells)) {
      bad.push('cells')
    } else if (rowsOk && colsOk) {
      const cellsOk = nodePassesAt(
        { ...defaults, rows: rawRows, cols: rawCols, cells: rawCells },
        claimedVersion,
        width,
        height,
      )
      if (!cellsOk) bad.push('cells')
    } else {
      // rows or cols is invalid; still check whether any cell entry itself is invalid.
      const cellInvalid = rawCells.some((cell) => !nodePassesAt(
        { ...defaults, rows: 2, cols: 1, cells: [cell, 'A'] },
        claimedVersion,
        width,
        height,
      ))
      if (cellInvalid) bad.push('cells')
    }

    const cleanValues: Record<string, unknown> = bad.length === 0
      ? { rows: rawRows, cols: rawCols, cells: rawCells }
      : colsOk
        ? { rows: 2, cols: rawCols, cells: Array(2 * (rawCols as number)).fill('A') }
        : { rows: defaults.rows, cols: defaults.cols, cells: defaults.cells }
    return { handled, bad, cleanValues }
  }

  return { handled: new Set(), bad: [], cleanValues: {} }
}

/**
 * Probe which specific field value(s) on an already-failing node make it
 * fail strict validation, returning the offending key names in source order.
 */
function findInvalidFields(
  node: Record<string, unknown>,
  claimedVersion: number,
  width: number,
  height: number,
): string[] {
  const keys = Object.keys(node)
  const optionalKeys: string[] = []
  const requiredKeys: string[] = []
  for (const key of keys) {
    if (key === 'type') {
      requiredKeys.push(key)
      continue
    }
    const without = { ...node }
    delete without[key]
    if (describeNodeKeyProblem(without, claimedVersion as StrictVersion) === null) {
      optionalKeys.push(key)
    } else {
      requiredKeys.push(key)
    }
  }

  const baseRequired: Record<string, unknown> = {}
  for (const key of requiredKeys) baseRequired[key] = node[key]

  const badRequired = new Set<string>()
  let validBase: Record<string, unknown> | null = null

  if (nodePassesAt(baseRequired, claimedVersion, width, height)) {
    validBase = baseRequired
  } else {
    const defaults = probeRequiredDefaults(node, claimedVersion)
    if (defaults && nodePassesAt(defaults, claimedVersion, width, height)) {
      const coupled = probeCoupledRequired(node, defaults, claimedVersion, width, height)
      for (const key of coupled.bad) badRequired.add(key)

      for (const key of requiredKeys) {
        if (key === 'type' || coupled.handled.has(key) || !(key in defaults)) continue
        const tested = { ...defaults, [key]: node[key] }
        if (!nodePassesAt(tested, claimedVersion, width, height)) {
          badRequired.add(key)
        }
      }

      // Preserve every valid required field from `node` so coupled optional fields
      // (like text `spans`, line `points`, table `colWidths`) validate against real geometry/content.
      const rebuilt: Record<string, unknown> = { ...baseRequired, ...coupled.cleanValues }
      for (const key of badRequired) {
        if (key in defaults && !(key in coupled.cleanValues)) rebuilt[key] = defaults[key]
      }
      validBase = nodePassesAt(rebuilt, claimedVersion, width, height) ? rebuilt : defaults
    }
  }

  const badOptional = new Set<string>()
  if (validBase) {
    for (const key of optionalKeys) {
      // Skip optional fields whose coupled required field is already reported as invalid.
      if (key === 'spans' && badRequired.has('text')) continue
      if (key === 'points' && (badRequired.has('width') || badRequired.has('height'))) continue
      if (key === 'colWidths' && badRequired.has('cols')) continue
      const tested = { ...validBase, [key]: node[key] }
      if (!nodePassesAt(tested, claimedVersion, width, height)) {
        badOptional.add(key)
      }
    }
  }

  return keys.filter((key) => badRequired.has(key) || badOptional.has(key))
}

/** Describe one already-failing node: key problem, version gap, or bad value. */
function diagnoseChild(
  node: Record<string, unknown>,
  where: string,
  claimedVersion: number,
  width: number,
  height: number,
): string | null {
  const keyProblem = describeNodeKeyProblem(node, claimedVersion as StrictVersion)
  // A key gap that a higher version fills is worth the exact version.
  if (claimedVersion < FREEFORM_DOCUMENT_VERSION) {
    const accepting = smallestAcceptingVersion(node, claimedVersion + 1, width, height)
    if (accepting !== null) {
      return `${where}用了需要 v${accepting} 的字段，但这份文档写的是 v${claimedVersion}：把 documentVersion 改成 ${accepting}（或 ${FREEFORM_DOCUMENT_VERSION}）即可`
    }
  }
  if (keyProblem) return `${where}${keyProblem}`
  const badFields = findInvalidFields(node, claimedVersion, width, height)
  if (badFields.length === 1) {
    const field = badFields[0]
    const val = node[field]
    if (TRUE_ONLY_BOOLEAN_KEYS.has(field) && val === false) {
      return `${where}的字段「${field}」的值（false）不合法（该键仅接受 true，关闭请直接省略）`
    }
    return `${where}的字段「${field}」的值（${briefValue(val)}）不合法（检查数值范围、#RRGGBB 颜色、枚举值和文本长度）`
  }
  if (badFields.length > 1) {
    const details = badFields.map((field) => (
      TRUE_ONLY_BOOLEAN_KEYS.has(field) && node[field] === false
        ? `「${field}」（仅接受 true，关闭请省略）`
        : `「${field}」`
    ))
    return `${where}的字段${details.join('、')}的值不合法（检查数值范围、#RRGGBB 颜色、枚举值和文本长度）`
  }
  return `${where}的键与类型匹配，但某个字段的值不合法（检查数值范围、#RRGGBB 颜色、枚举值和文本长度）`
}

/**
 * Why `value` fails strict validation, in one readable Chinese sentence;
 * `null` when it is a valid document (the normalizer is the authority).
 */
export function diagnoseFreeformDocument(value: unknown): string | null {
  if (normalizeFreeformDocument(value)) return null
  if (!isRecord(value)) return '文档必须是 JSON 对象（{ documentVersion, slides, activeSlideId }）'
  const claimedVersion = value.documentVersion
  if (
    typeof claimedVersion !== 'number'
    || !Number.isInteger(claimedVersion)
    || claimedVersion < 1
    || claimedVersion > FREEFORM_DOCUMENT_VERSION
  ) {
    return `documentVersion 需要是 1–${FREEFORM_DOCUMENT_VERSION} 的整数，收到 ${JSON.stringify(claimedVersion) ?? '缺失'}`
  }
  if (!Array.isArray(value.slides) || value.slides.length === 0) {
    return `slides 必须是 1–500 页的非空数组，收到 ${Array.isArray(value.slides) ? '空数组' : JSON.stringify(value.slides)}`
  }
  if (typeof value.activeSlideId !== 'string') return 'activeSlideId 必须是字符串（当前页的 id）'

  for (let index = 0; index < value.slides.length; index += 1) {
    const slide = value.slides[index]
    const page = pageWhere(index, slide)
    if (!isRecord(slide)) return `${page}不是对象`
    const single = { documentVersion: claimedVersion, activeSlideId: slide.id, slides: [slide] }
    if (normalizeFreeformDocument(single)) continue
    if (isRecord(slide.background)) {
      const bare = { ...single, slides: [{ ...slide, background: { type: 'solid', color: '#ffffff' } }] }
      if (normalizeFreeformDocument(bare)) {
        return `${page}的 background 不合法（solid / linear-gradient / radial-gradient / transparent / image / pattern 之一，颜色写 #RRGGBB）`
      }
    }
    if ('guides' in slide) {
      const noGuides = { ...single, slides: [{ ...slide, guides: [] }] }
      if (normalizeFreeformDocument(noGuides)) {
        return `${page}的 guides 不合法（[{ id, axis: 'x'|'y', position }]，每页至多 64 条、id 不重复、位置在页面内）`
      }
    }
    if (!isFiniteNumber(slide.width) || !isFiniteNumber(slide.height)
      || slide.width < 128 || slide.width > 4096 || slide.height < 128 || slide.height > 4096) {
      return `${page}的 width / height 必须在 128–4096 px 之间`
    }
    const nodeProblem = diagnoseNode(page, slide, claimedVersion)
    if (nodeProblem) return nodeProblem
    return `${page}未通过校验（检查 id、name、nodes 和每页的节点 id 是否重复）`
  }
  if (!value.slides.some((slide) => isRecord(slide) && slide.id === value.activeSlideId)) {
    return `activeSlideId「${value.activeSlideId}」不在 slides 里`
  }
  const seen = new Set<string>()
  for (let index = 0; index < value.slides.length; index += 1) {
    const slide = value.slides[index]
    if (!isRecord(slide) || typeof slide.id !== 'string') continue
    if (seen.has(slide.id)) return `第 ${index + 1} 页的 id「${slide.id}」和前面的页重复`
    seen.add(slide.id)
  }
  return null
}
