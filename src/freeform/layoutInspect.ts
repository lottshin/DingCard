// Shared DOM layout inspection: measures every mounted slide at 1:1 scale
// (node bounding boxes, text overflow & largest fitting font size, vector path
// paint masks, and average photo backdrop color under each text run).
// Used identically by render.html (MCP check_document) and the browser editor's
// one-click layout check.

export interface InspectedRect {
  x: number
  y: number
  width: number
  height: number
}

export interface InspectedSlide {
  slideId: string
  /** Boxes in page pixels, rotation included (the axis-aligned bounds). */
  nodes: Array<{ nodeId: string; rect: InspectedRect }>
  texts: Array<{
    nodeId: string
    /** How far the words run past the box, down (what the glyphs lose) and across. */
    overflowY: number
    overflowX: number
    /** The largest whole font size at which they fit; null when they already do. */
    fitFontSize: number | null
    /** The visible lines (clipped to the box), or null for an empty text. */
    area: InspectedRect | null
  }>
  /** Each path's drawing (its geometry, stroke left out) in its own box's pixels, and where over its box it paints. */
  paths?: Array<{ nodeId: string; bounds: InspectedRect; mask?: string }>
  /** On a picture background: the picture's average colour behind each text's lines. */
  backdrops?: Array<{ nodeId: string; color: string }>
  /** Pictures that didn't load. */
  imageError: string | null
}

function relativeRect(rect: DOMRect, origin: DOMRect): InspectedRect {
  return {
    x: Math.round(rect.left - origin.left),
    y: Math.round(rect.top - origin.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  }
}

/** Whether nothing between the artboard and an element rotates or scales it, so client rects are its own pixels. */
function drawnUpright(element: HTMLElement, artboard: HTMLElement): boolean {
  for (let current: HTMLElement | null = element; current && current !== artboard; current = current.parentElement) {
    const transform = getComputedStyle(current).transform
    if (transform !== 'none' && transform !== 'matrix(1, 0, 0, 1, 0, 0)') return false
  }
  return true
}

/** A text node's characters as [start, end) offsets, from either end, keeping surrogate pairs whole. */
function* characters(text: Text, fromEnd: boolean): Generator<[number, number]> {
  const data = text.data
  if (fromEnd) {
    for (let end = data.length; end > 0;) {
      const start = end >= 2 && /[\uDC00-\uDFFF]/.test(data[end - 1]) && /[\uD800-\uDBFF]/.test(data[end - 2]) ? end - 2 : end - 1
      yield [start, end]
      end = start
    }
  } else {
    for (let start = 0; start < data.length;) {
      const end = /[\uD800-\uDBFF]/.test(data[start]) && /[\uDC00-\uDFFF]/.test(data[start + 1] ?? '') ? start + 2 : start + 1
      yield [start, end]
      start = end
    }
  }
}

/** How far a text's glyphs reach past its box, which clips them. */
function clippedInk(box: HTMLElement): number {
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return Math.max(0, box.scrollHeight - box.clientHeight)
  const clip = box.getBoundingClientRect()
  const style = getComputedStyle(box)
  const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2
  const stroke = (Number.parseFloat(style.webkitTextStrokeWidth) || 0) / 2
  const texts: Text[] = []
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text)

  const edgeLine = (fromEnd: boolean): { top: number; bottom: number } | null => {
    let lineTop: number | null = null
    let top = Infinity
    let bottom = -Infinity
    let run = ''
    let runStyle: Element | null = null
    let runTop = 0
    const flush = () => {
      if (!run || !runStyle) return
      const font = getComputedStyle(runStyle)
      context.font = `${font.fontStyle} ${font.fontWeight} ${font.fontSize} ${font.fontFamily}`
      const metrics = context.measureText(run)
      const baseline = runTop + metrics.fontBoundingBoxAscent
      top = Math.min(top, baseline - metrics.actualBoundingBoxAscent)
      bottom = Math.max(bottom, baseline + metrics.actualBoundingBoxDescent)
      run = ''
    }
    for (const text of fromEnd ? [...texts].reverse() : texts) {
      for (const [start, end] of characters(text, fromEnd)) {
        const range = document.createRange()
        range.setStart(text, start)
        range.setEnd(text, end)
        const rect = range.getClientRects()[0]
        if (!rect || rect.width === 0) continue
        if (lineTop === null) lineTop = rect.top
        else if (Math.abs(rect.top - lineTop) >= lineHeight / 2) {
          flush()
          return { top, bottom }
        }
        if (text.parentElement !== runStyle) {
          flush()
          runStyle = text.parentElement
          runTop = rect.top
        }
        const char = text.data.slice(start, end)
        run = fromEnd ? char + run : run + char
      }
    }
    flush()
    return lineTop === null ? null : { top, bottom }
  }

  const first = edgeLine(false)
  const last = edgeLine(true)
  if (!first || !last) return 0
  return Math.max(0, last.bottom + stroke - clip.bottom, clip.top - (first.top - stroke))
}

const PAINT_GRID = 32

function paintMask(drawing: SVGPathElement, width: number, height: number): string {
  const style = getComputedStyle(drawing)
  const filled = style.fill !== 'none'
  const stroked = style.stroke !== 'none' && Number.parseFloat(style.strokeWidth) > 0
  const point = new DOMPoint()
  let mask = ''
  for (let row = 0; row < PAINT_GRID; row += 1) {
    for (let column = 0; column < PAINT_GRID; column += 1) {
      point.x = ((column + 0.5) * width) / PAINT_GRID
      point.y = ((row + 0.5) * height) / PAINT_GRID
      mask += (filled && drawing.isPointInFill(point)) || (stroked && drawing.isPointInStroke(point)) ? '1' : '0'
    }
  }
  return mask
}

function columnsOverflow(box: HTMLElement): number {
  const style = getComputedStyle(box)
  const room = box.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
  const blocks = Array.from(box.children).map((child) => child.getBoundingClientRect()).filter((rect) => rect.width > 0)
  if (blocks.length === 0) return 0
  const used = Math.max(...blocks.map((rect) => rect.right)) - Math.min(...blocks.map((rect) => rect.left))
  return Math.max(0, used - room)
}

function wordRects(box: HTMLElement): DOMRect[] {
  const rects: DOMRect[] = []
  const range = document.createRange()
  for (const paragraph of Array.from(box.children)) {
    let first: DOMRect | null = null
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      range.selectNodeContents(node)
      for (const rect of Array.from(range.getClientRects())) {
        first ??= rect
        rects.push(rect)
      }
    }
    if (first && box.hasAttribute('data-list')) {
      const left = paragraph.getBoundingClientRect().left
      rects.push(new DOMRect(left, first.top, Math.max(0, first.left - left), first.height))
    }
  }
  return rects
}

/** Sample the page's picture background (alone, at a quarter size) under each text's lines. */
function pictureBackdrops(
  artboard: HTMLElement,
  origin: DOMRect,
  texts: InspectedSlide['texts'],
): NonNullable<InspectedSlide['backdrops']> {
  const picture = artboard.querySelector<HTMLImageElement>('.freeform-page-background img')
  if (!picture || !picture.complete || picture.naturalWidth === 0) return []
  const scale = 0.25
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(origin.width * scale))
  canvas.height = Math.max(1, Math.round(origin.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return []
  const placed = picture.getBoundingClientRect()
  context.drawImage(
    picture,
    (placed.left - origin.left) * scale,
    (placed.top - origin.top) * scale,
    placed.width * scale,
    placed.height * scale,
  )
  const hex = (value: number) => Math.round(value).toString(16).padStart(2, '0')
  const backdrops: NonNullable<InspectedSlide['backdrops']> = []
  for (const text of texts) {
    if (!text.area) continue
    const x = Math.max(0, Math.floor(text.area.x * scale))
    const y = Math.max(0, Math.floor(text.area.y * scale))
    const width = Math.min(canvas.width - x, Math.max(1, Math.ceil(text.area.width * scale)))
    const height = Math.min(canvas.height - y, Math.max(1, Math.ceil(text.area.height * scale)))
    if (width <= 0 || height <= 0) continue
    let data: Uint8ClampedArray
    try {
      data = context.getImageData(x, y, width, height).data
    } catch {
      return []
    }
    let red = 0
    let green = 0
    let blue = 0
    let weight = 0
    for (let index = 0; index < data.length; index += 4) {
      const alpha = data[index + 3] / 255
      red += data[index] * alpha
      green += data[index + 1] * alpha
      blue += data[index + 2] * alpha
      weight += alpha
    }
    if (weight < (data.length / 4) * 0.5) continue
    backdrops.push({ nodeId: text.nodeId, color: `#${hex(red / weight)}${hex(green / weight)}${hex(blue / weight)}` })
  }
  return backdrops
}

/** Measure a 1:1 mounted slide: node boxes, text overflow + fitting font size, paths, and photo backdrops. */
export function inspectArtboard(artboard: HTMLElement, slideId: string, imageError: string | null): InspectedSlide {
  const origin = artboard.getBoundingClientRect()
  const nodes: InspectedSlide['nodes'] = []
  const texts: InspectedSlide['texts'] = []
  const paths: NonNullable<InspectedSlide['paths']> = []
  for (const element of Array.from(artboard.querySelectorAll<HTMLElement>('[data-preview-node-id]'))) {
    const nodeId = element.dataset.previewNodeId!
    nodes.push({ nodeId, rect: relativeRect(element.getBoundingClientRect(), origin) })
    const drawing = element.querySelector<SVGPathElement>(':scope > .freeform-preview-path > path')
    if (drawing) {
      const bounds = drawing.getBBox()
      const round = (value: number) => Math.round(value * 10) / 10
      paths.push({
        nodeId,
        bounds: { x: round(bounds.x), y: round(bounds.y), width: round(bounds.width), height: round(bounds.height) },
        mask: paintMask(drawing, element.offsetWidth, element.offsetHeight),
      })
      continue
    }
    const box = element.querySelector<HTMLElement>(':scope > .freeform-preview-textbox')
    if (!box) continue
    const horizontal = getComputedStyle(box).writingMode === 'horizontal-tb'
    const byInk = drawnUpright(element, artboard) && horizontal
    const overflowDown = () => {
      const lines = Math.max(0, box.scrollHeight - box.clientHeight)
      return byInk && lines > 1 ? clippedInk(box) : lines
    }
    const overflowAcross = () => (horizontal ? Math.max(0, box.scrollWidth - box.clientWidth) : columnsOverflow(box))
    const overflowY = overflowDown()
    const overflowX = overflowAcross()
    let fitFontSize: number | null = null
    if (overflowY > 1 || overflowX > 1) {
      const original = box.style.fontSize
      const start = Math.floor(Number.parseFloat(getComputedStyle(box).fontSize))
      for (let size = start - 1; size >= 8; size -= 1) {
        box.style.fontSize = `${size}px`
        if (overflowDown() <= 1 && overflowAcross() <= 1) {
          fitFontSize = size
          break
        }
      }
      box.style.fontSize = original
    }
    const clip = box.getBoundingClientRect()
    const lines = wordRects(box)
      .map((rect) => ({
        left: Math.max(rect.left, clip.left),
        top: Math.max(rect.top, clip.top),
        right: Math.min(rect.right, clip.right),
        bottom: Math.min(rect.bottom, clip.bottom),
      }))
      .filter((rect) => rect.right > rect.left && rect.bottom > rect.top)
    const area = lines.length === 0 ? null : relativeRect(new DOMRect(
      Math.min(...lines.map((rect) => rect.left)),
      Math.min(...lines.map((rect) => rect.top)),
      Math.max(...lines.map((rect) => rect.right)) - Math.min(...lines.map((rect) => rect.left)),
      Math.max(...lines.map((rect) => rect.bottom)) - Math.min(...lines.map((rect) => rect.top)),
    ), origin)
    texts.push({ nodeId, overflowY, overflowX, fitFontSize, area })
  }
  return { slideId, nodes, texts, paths, backdrops: pictureBackdrops(artboard, origin, texts), imageError }
}
