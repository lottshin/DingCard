// Local image background removal, matte refinement, sticker outline, and tight
// transparency trimming. Pure pixel routines operate on RGBA Uint8ClampedArrays
// so they run identically in the browser editor, headless MCP renderer, and
// Node unit tests with zero external dependencies.

export type RgbColor = readonly [number, number, number]

export interface PixelBuffer {
  rgba: Uint8ClampedArray
  width: number
  height: number
}

export interface BackdropAnalysis {
  /** Whether the border is clean enough for instant solid-color removal. */
  isUniform: boolean
  /** True when the border is already mostly transparent (already a cutout). */
  alreadyTransparent: boolean
  /** Dominant border color (per-channel median). */
  color: RgbColor
  /** Fraction of opaque border samples close to the dominant color (0–1). */
  uniformity: number
}

export interface SolidCutoutOptions {
  /** Perceptual RGB tolerance (4–140, default 36). */
  tolerance?: number
  /** Soft transition feather band beyond tolerance (0–60, default 18). */
  feather?: number
  /** Override auto-detected border backdrop color. */
  backgroundColor?: RgbColor
}

export interface AlphaMaskOptions {
  /** Matte values at or below this floor snap to transparent (default 0.06). */
  lowThreshold?: number
  /** Matte values at or above this ceiling snap to opaque (default 0.94). */
  highThreshold?: number
  /** Optional backdrop color for edge decontamination. */
  decontaminateColor?: RgbColor | null
}

export interface StickerOutlineOptions {
  /** Outline thickness in pixels (1–64). */
  width: number
  /** Solid #RRGGBB outline color (default #ffffff). */
  color?: string
}

export interface TrimResult extends PixelBuffer {
  trimmed: boolean
  bounds: { x: number; y: number; width: number; height: number }
}

const INF = 1e12

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function clampByte(value: number): number {
  return value <= 0 ? 0 : value >= 255 ? 255 : Math.round(value)
}

/** Perceptual weighted RGB distance scaled to 0–441 (matches 0–255 intuition). */
export function perceptualColorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  return Math.sqrt(3 * (0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db))
}

export function parseHexRgb(hex: string, fallback: RgbColor = [255, 255, 255]): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-f]{6}$/i.test(cleaned)) return fallback
  return [
    parseInt(cleaned.slice(0, 2), 16),
    parseInt(cleaned.slice(2, 4), 16),
    parseInt(cleaned.slice(4, 6), 16),
  ]
}

function medianChannel(values: number[]): number {
  if (values.length === 0) return 255
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/** Sample all four borders to tell solid backdrops from photographic scenes. */
export function detectUniformBackdrop(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): BackdropAnalysis {
  if (width <= 0 || height <= 0) {
    return { isUniform: false, alreadyTransparent: false, color: [255, 255, 255], uniformity: 0 }
  }
  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []
  let totalSamples = 0
  let transparentSamples = 0

  const sample = (x: number, y: number) => {
    const offset = (y * width + x) * 4
    totalSamples += 1
    if (rgba[offset + 3] < 128) {
      transparentSamples += 1
      return
    }
    rs.push(rgba[offset])
    gs.push(rgba[offset + 1])
    bs.push(rgba[offset + 2])
  }

  const stepX = Math.max(1, Math.floor(width / 24))
  const stepY = Math.max(1, Math.floor(height / 24))
  for (let x = 0; x < width; x += stepX) {
    sample(x, 0)
    if (height > 1) sample(x, height - 1)
  }
  for (let y = stepY; y < height - 1; y += stepY) {
    sample(0, y)
    if (width > 1) sample(width - 1, y)
  }
  // Always include the four corners.
  sample(0, 0)
  if (width > 1) sample(width - 1, 0)
  if (height > 1) sample(0, height - 1)
  if (width > 1 && height > 1) sample(width - 1, height - 1)

  const alreadyTransparent = totalSamples > 0 && transparentSamples / totalSamples >= 0.4
  const color: RgbColor = [medianChannel(rs), medianChannel(gs), medianChannel(bs)]
  if (rs.length === 0) {
    return { isUniform: false, alreadyTransparent, color, uniformity: 0 }
  }

  let matching = 0
  for (let i = 0; i < rs.length; i += 1) {
    if (perceptualColorDistance(rs[i], gs[i], bs[i], color[0], color[1], color[2]) <= 30) {
      matching += 1
    }
  }
  const uniformity = matching / rs.length
  return {
    isUniform: !alreadyTransparent && uniformity >= 0.72,
    alreadyTransparent,
    color,
    uniformity,
  }
}

/**
 * Edge-seeded flood-fill solid background removal (0 MB, millisecond runtime).
 * Preserves interior highlights of the same color (e.g. white shirts or labels)
 * and decontaminates semi-transparent edge pixels to prevent color halos.
 */
export function removeSolidBackground(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: SolidCutoutOptions = {},
): PixelBuffer {
  const out = new Uint8ClampedArray(rgba)
  if (width <= 0 || height <= 0) return { rgba: out, width, height }

  const tolerance = clamp(options.tolerance ?? 36, 4, 140)
  const feather = clamp(options.feather ?? 18, 0, 60)
  const limit = tolerance + feather
  const bg = options.backgroundColor ?? detectUniformBackdrop(rgba, width, height).color

  const total = width * height
  const visited = new Uint8Array(total)
  const dists = new Float32Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  const trySeed = (index: number) => {
    if (visited[index]) return
    const off = index * 4
    if (out[off + 3] === 0) {
      visited[index] = 1
      dists[index] = 0
      queue[tail++] = index
      return
    }
    const dist = perceptualColorDistance(out[off], out[off + 1], out[off + 2], bg[0], bg[1], bg[2])
    if (dist <= limit) {
      visited[index] = 1
      dists[index] = dist
      queue[tail++] = index
    }
  }

  for (let x = 0; x < width; x += 1) {
    trySeed(x)
    if (height > 1) trySeed((height - 1) * width + x)
  }
  for (let y = 1; y < height - 1; y += 1) {
    trySeed(y * width)
    if (width > 1) trySeed(y * width + (width - 1))
  }

  while (head < tail) {
    const index = queue[head++]
    const x = index % width
    const y = (index - x) / width
    if (x > 0) trySeed(index - 1)
    if (x + 1 < width) trySeed(index + 1)
    if (y > 0) trySeed(index - width)
    if (y + 1 < height) trySeed(index + width)
  }

  for (let index = 0; index < total; index += 1) {
    if (!visited[index]) continue
    const off = index * 4
    const dist = dists[index]
    if (dist <= tolerance || feather === 0) {
      out[off + 3] = 0
    } else {
      const t = clamp((dist - tolerance) / feather, 0, 1)
      const smooth = t * t * (3 - 2 * t)
      const nextAlpha = clampByte(out[off + 3] * smooth)
      out[off + 3] = nextAlpha
      if (nextAlpha > 0 && nextAlpha < 255) {
        const a = Math.max(nextAlpha / 255, 0.25)
        out[off] = clampByte((out[off] - bg[0] * (1 - a)) / a)
        out[off + 1] = clampByte((out[off + 1] - bg[1] * (1 - a)) / a)
        out[off + 2] = clampByte((out[off + 2] - bg[2] * (1 - a)) / a)
      }
    }
  }

  // Soft 1-pixel fringe cleanup on foreground pixels touching erased backdrop.
  if (feather > 0) {
    const fringeLimit = tolerance + feather * 1.45
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x
        if (visited[index]) continue
        const touchesErased =
          (x > 0 && visited[index - 1])
          || (x + 1 < width && visited[index + 1])
          || (y > 0 && visited[index - width])
          || (y + 1 < height && visited[index + width])
        if (!touchesErased) continue
        const off = index * 4
        const dist = perceptualColorDistance(out[off], out[off + 1], out[off + 2], bg[0], bg[1], bg[2])
        if (dist < fringeLimit) {
          const t = clamp((dist - tolerance) / (fringeLimit - tolerance), 0.15, 1)
          const nextAlpha = clampByte(out[off + 3] * t)
          out[off + 3] = nextAlpha
          const a = Math.max(nextAlpha / 255, 0.35)
          out[off] = clampByte((out[off] - bg[0] * (1 - a)) / a)
          out[off + 1] = clampByte((out[off + 1] - bg[1] * (1 - a)) / a)
          out[off + 2] = clampByte((out[off + 2] - bg[2] * (1 - a)) / a)
        }
      }
    }
  }

  return { rgba: out, width, height }
}

/**
 * Apply a single-channel float alpha matte (0..1) from an AI segmentation model
 * back onto full-resolution RGBA pixels using bilinear upsampling and edge
 * cleanup.
 */
export function applyAlphaMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Float32Array | number[],
  maskWidth: number,
  maskHeight: number,
  options: AlphaMaskOptions = {},
): PixelBuffer {
  const out = new Uint8ClampedArray(rgba)
  if (width <= 0 || height <= 0 || maskWidth <= 0 || maskHeight <= 0) {
    return { rgba: out, width, height }
  }
  const low = clamp(options.lowThreshold ?? 0.06, 0, 0.45)
  const high = clamp(options.highThreshold ?? 0.94, low + 0.05, 1)
  const span = high - low
  const bg = options.decontaminateColor ?? null

  const scaleX = maskWidth / width
  const scaleY = maskHeight / height

  for (let y = 0; y < height; y += 1) {
    const sy = clamp((y + 0.5) * scaleY - 0.5, 0, maskHeight - 1)
    const y0 = Math.floor(sy)
    const y1 = Math.min(maskHeight - 1, y0 + 1)
    const fy = sy - y0
    const row0 = y0 * maskWidth
    const row1 = y1 * maskWidth

    for (let x = 0; x < width; x += 1) {
      const sx = clamp((x + 0.5) * scaleX - 0.5, 0, maskWidth - 1)
      const x0 = Math.floor(sx)
      const x1 = Math.min(maskWidth - 1, x0 + 1)
      const fx = sx - x0

      const m00 = mask[row0 + x0] ?? 0
      const m10 = mask[row0 + x1] ?? 0
      const m01 = mask[row1 + x0] ?? 0
      const m11 = mask[row1 + x1] ?? 0
      const raw = (m00 * (1 - fx) + m10 * fx) * (1 - fy) + (m01 * (1 - fx) + m11 * fx) * fy

      let alphaNorm: number
      if (raw <= low) alphaNorm = 0
      else if (raw >= high) alphaNorm = 1
      else alphaNorm = (raw - low) / span

      const off = (y * width + x) * 4
      const nextAlpha = clampByte(out[off + 3] * alphaNorm)
      out[off + 3] = nextAlpha
      if (bg && nextAlpha > 0 && nextAlpha < 240) {
        const a = Math.max(nextAlpha / 255, 0.3)
        out[off] = clampByte((out[off] - bg[0] * (1 - a)) / a)
        out[off + 1] = clampByte((out[off + 1] - bg[1] * (1 - a)) / a)
        out[off + 2] = clampByte((out[off + 2] - bg[2] * (1 - a)) / a)
      }
    }
  }

  return { rgba: out, width, height }
}

/** 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher, O(n)). */
function edt1d(
  input: Float64Array,
  n: number,
  out: Float64Array,
  v: Int32Array,
  z: Float64Array,
): void {
  let k = 0
  v[0] = 0
  z[0] = -INF
  z[1] = INF

  for (let q = 1; q < n; q += 1) {
    let s = ((input[q] + q * q) - (input[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    while (s <= z[k]) {
      k -= 1
      s = ((input[q] + q * q) - (input[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k])
    }
    k += 1
    v[k] = q
    z[k] = s
    z[k + 1] = INF
  }

  k = 0
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1] < q) k += 1
    const diff = q - v[k]
    out[q] = diff * diff + input[v[k]]
  }
}

/**
 * Add a smooth, antialiased circular sticker border behind a transparent cutout.
 * Automatically expands the canvas so the outline never clips at frame edges.
 */
export function addStickerOutline(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: StickerOutlineOptions,
): PixelBuffer {
  const outlineWidth = clamp(Math.round(options.width), 0, 64)
  if (outlineWidth <= 0 || width <= 0 || height <= 0) {
    return { rgba: new Uint8ClampedArray(rgba), width, height }
  }

  const [or, og, ob] = parseHexRgb(options.color ?? '#ffffff')
  const pad = outlineWidth + 2
  const outW = width + pad * 2
  const outH = height + pad * 2
  const total = outW * outH

  const grid = new Float64Array(total)
  grid.fill(INF)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (rgba[(y * width + x) * 4 + 3] >= 128) {
        grid[(y + pad) * outW + (x + pad)] = 0
      }
    }
  }

  const maxDim = Math.max(outW, outH)
  const f = new Float64Array(maxDim)
  const d = new Float64Array(maxDim)
  const v = new Int32Array(maxDim)
  const z = new Float64Array(maxDim + 1)

  // Pass 1: columns.
  for (let x = 0; x < outW; x += 1) {
    for (let y = 0; y < outH; y += 1) f[y] = grid[y * outW + x]
    edt1d(f, outH, d, v, z)
    for (let y = 0; y < outH; y += 1) grid[y * outW + x] = d[y]
  }
  // Pass 2: rows.
  for (let y = 0; y < outH; y += 1) {
    const row = y * outW
    for (let x = 0; x < outW; x += 1) f[x] = grid[row + x]
    edt1d(f, outW, d, v, z)
    for (let x = 0; x < outW; x += 1) grid[row + x] = d[x]
  }

  const out = new Uint8ClampedArray(total * 4)
  const aaWidth = 1.25
  for (let y = 0; y < outH; y += 1) {
    for (let x = 0; x < outW; x += 1) {
      const idx = y * outW + x
      const dist = Math.sqrt(grid[idx])
      let borderA = 0
      if (dist <= outlineWidth) borderA = 1
      else if (dist < outlineWidth + aaWidth) {
        const t = 1 - (dist - outlineWidth) / aaWidth
        borderA = t * t * (3 - 2 * t)
      }

      const sx = x - pad
      const sy = y - pad
      let fgR = 0
      let fgG = 0
      let fgB = 0
      let fgA = 0
      if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
        const soff = (sy * width + sx) * 4
        fgR = rgba[soff]
        fgG = rgba[soff + 1]
        fgB = rgba[soff + 2]
        fgA = rgba[soff + 3] / 255
      }

      const outA = fgA + borderA * (1 - fgA)
      if (outA <= 0) continue
      const off = idx * 4
      out[off] = clampByte((fgR * fgA + or * borderA * (1 - fgA)) / outA)
      out[off + 1] = clampByte((fgG * fgA + og * borderA * (1 - fgA)) / outA)
      out[off + 2] = clampByte((fgB * fgA + ob * borderA * (1 - fgA)) / outA)
      out[off + 3] = clampByte(outA * 255)
    }
  }

  return { rgba: out, width: outW, height: outH }
}

/** Crop away empty transparent margins around a cutout subject. */
export function trimTransparentBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  padding = 2,
): TrimResult {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (rgba[(y * width + x) * 4 + 3] >= 8) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return {
      rgba: new Uint8ClampedArray(rgba),
      width,
      height,
      trimmed: false,
      bounds: { x: 0, y: 0, width, height },
    }
  }
  const pad = Math.max(0, Math.round(padding))
  const x0 = Math.max(0, minX - pad)
  const y0 = Math.max(0, minY - pad)
  const x1 = Math.min(width - 1, maxX + pad)
  const y1 = Math.min(height - 1, maxY + pad)
  const outW = x1 - x0 + 1
  const outH = y1 - y0 + 1
  if (x0 === 0 && y0 === 0 && outW === width && outH === height) {
    return {
      rgba: new Uint8ClampedArray(rgba),
      width,
      height,
      trimmed: false,
      bounds: { x: 0, y: 0, width, height },
    }
  }
  const out = new Uint8ClampedArray(outW * outH * 4)
  for (let y = 0; y < outH; y += 1) {
    const srcStart = ((y0 + y) * width + x0) * 4
    out.set(rgba.subarray(srcStart, srcStart + outW * 4), y * outW * 4)
  }
  return {
    rgba: out,
    width: outW,
    height: outH,
    trimmed: true,
    bounds: { x: x0, y: y0, width: outW, height: outH },
  }
}

/** True when at least 1% of pixels carry meaningful transparency. */
export function hasPaintedTransparency(rgba: Uint8ClampedArray): boolean {
  const total = rgba.length / 4
  if (total === 0) return false
  let transparent = 0
  const threshold = Math.max(1, Math.floor(total * 0.01))
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 245) {
      transparent += 1
      if (transparent >= threshold) return true
    }
  }
  return false
}

export async function loadImageToPixels(
  src: string,
  maxEdge = 2048,
): Promise<PixelBuffer & { naturalWidth: number; naturalHeight: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      el.crossOrigin = 'anonymous'
    }
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('图片加载失败，无法执行抠图'))
    el.src = src
  })
  const naturalWidth = img.naturalWidth || img.width
  const naturalHeight = img.naturalHeight || img.height
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    throw new Error('图片尺寸无效，无法执行抠图')
  }
  const scale = Math.min(1, maxEdge / Math.max(naturalWidth, naturalHeight))
  const width = Math.max(1, Math.round(naturalWidth * scale))
  const height = Math.max(1, Math.round(naturalHeight * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas 2D，无法执行抠图')
  ctx.drawImage(img, 0, 0, width, height)
  let data: Uint8ClampedArray
  try {
    data = ctx.getImageData(0, 0, width, height).data
  } catch {
    throw new Error('该远程图片未开放跨域读取（CORS），请先下载到本地后重新上传再抠图')
  }
  return { rgba: new Uint8ClampedArray(data), width, height, naturalWidth, naturalHeight }
}

export function pixelsToPngDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas 2D，无法导出抠图')
  const imageData = ctx.createImageData(width, height)
  imageData.data.set(rgba)
  ctx.putImageData(imageData, 0, 0)
  return canvas.toDataURL('image/png')
}

export type EdgeFadeDirection = 'bottom' | 'top' | 'left' | 'right' | 'vignette'

/**
 * Smoothly fade one edge (or all four edges in vignette mode) into transparency
 * so a photo melts seamlessly into any poster background.
 */
export function applyEdgeFade(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  direction: EdgeFadeDirection,
  strength = 0.42,
): PixelBuffer {
  const out = new Uint8ClampedArray(rgba)
  if (width <= 0 || height <= 0) return { rgba: out, width, height }
  const ratio = clamp(strength, 0.1, 0.85)
  const smoothstep = (t: number) => {
    const c = clamp(t, 0, 1)
    return c * c * (3 - 2 * c)
  }

  for (let y = 0; y < height; y += 1) {
    const ny = height > 1 ? y / (height - 1) : 0.5
    for (let x = 0; x < width; x += 1) {
      const nx = width > 1 ? x / (width - 1) : 0.5
      let factor = 1
      if (direction === 'bottom') {
        factor = smoothstep((1 - ny) / ratio)
      } else if (direction === 'top') {
        factor = smoothstep(ny / ratio)
      } else if (direction === 'left') {
        factor = smoothstep(nx / ratio)
      } else if (direction === 'right') {
        factor = smoothstep((1 - nx) / ratio)
      } else {
        const dx = (nx - 0.5) * 2
        const dy = (ny - 0.5) * 2
        const r = Math.sqrt(dx * dx + dy * dy)
        const inner = Math.max(0.05, 1 - ratio)
        factor = smoothstep((1.05 - r) / Math.max(0.05, 1.05 - inner))
      }
      if (factor < 1) {
        const off = (y * width + x) * 4
        out[off + 3] = clampByte(out[off + 3] * factor)
      }
    }
  }
  return { rgba: out, width, height }
}

export async function runImageEdgeFade(
  src: string,
  direction: EdgeFadeDirection,
  strength = 0.42,
): Promise<string> {
  const { rgba, width, height } = await loadImageToPixels(src, 1800)
  const faded = applyEdgeFade(rgba, width, height, direction, strength)
  return pixelsToPngDataUrl(faded.rgba, faded.width, faded.height)
}

export interface FloodEraseOptions {
  /** Perceptual RGB tolerance from the clicked pixel (6–130, default 38). */
  tolerance?: number
  /** Soft transition feather band beyond tolerance (0–48, default 14). */
  feather?: number
}

/**
 * Magic-wand point eraser: removes a contiguous color region starting at
 * (startX, startY) — ideal for punching out enclosed background holes (between
 * headphone cups, chair legs, cup handles) that auto cutout missed.
 */
export function floodEraseAtPoint(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  options: FloodEraseOptions = {},
): PixelBuffer & { erasedPixels: number } {
  const out = new Uint8ClampedArray(rgba)
  const sx = Math.round(startX)
  const sy = Math.round(startY)
  if (width <= 0 || height <= 0 || sx < 0 || sx >= width || sy < 0 || sy >= height) {
    return { rgba: out, width, height, erasedPixels: 0 }
  }
  const seedIndex = sy * width + sx
  const seedOff = seedIndex * 4
  if (out[seedOff + 3] < 8) {
    return { rgba: out, width, height, erasedPixels: 0 }
  }

  const target: RgbColor = [out[seedOff], out[seedOff + 1], out[seedOff + 2]]
  const tolerance = clamp(options.tolerance ?? 38, 6, 130)
  const feather = clamp(options.feather ?? 14, 0, 48)
  const limit = tolerance + feather

  const total = width * height
  const visited = new Uint8Array(total)
  const dists = new Float32Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0

  visited[seedIndex] = 1
  dists[seedIndex] = 0
  queue[tail++] = seedIndex

  const tryVisit = (index: number) => {
    if (visited[index]) return
    const off = index * 4
    if (out[off + 3] < 8) return
    const dist = perceptualColorDistance(out[off], out[off + 1], out[off + 2], target[0], target[1], target[2])
    if (dist <= limit) {
      visited[index] = 1
      dists[index] = dist
      queue[tail++] = index
    }
  }

  while (head < tail) {
    const index = queue[head++]
    const x = index % width
    const y = (index - x) / width
    if (x > 0) tryVisit(index - 1)
    if (x + 1 < width) tryVisit(index + 1)
    if (y > 0) tryVisit(index - width)
    if (y + 1 < height) tryVisit(index + width)
  }

  let erasedPixels = 0
  for (let i = 0; i < tail; i += 1) {
    const index = queue[i]
    const off = index * 4
    const dist = dists[index]
    if (dist <= tolerance || feather === 0) {
      out[off + 3] = 0
      erasedPixels += 1
    } else {
      const t = clamp((dist - tolerance) / feather, 0, 1)
      const smooth = t * t * (3 - 2 * t)
      const nextAlpha = clampByte(out[off + 3] * smooth)
      if (nextAlpha < out[off + 3]) erasedPixels += 1
      out[off + 3] = nextAlpha
      if (nextAlpha > 0 && nextAlpha < 255) {
        const a = Math.max(nextAlpha / 255, 0.28)
        out[off] = clampByte((out[off] - target[0] * (1 - a)) / a)
        out[off + 1] = clampByte((out[off + 1] - target[1] * (1 - a)) / a)
        out[off + 2] = clampByte((out[off + 2] - target[2] * (1 - a)) / a)
      }
    }
  }
  return { rgba: out, width, height, erasedPixels }
}

export interface AlphaBrushStrokeOptions {
  mode: 'erase' | 'restore'
  /** Brush radius in image pixels. */
  radius: number
  /** 0 (very soft) to 1 (hard edge), default 0.72. */
  hardness?: number
}

/**
 * Paint a smooth circular erase or restore stroke in place on `rgba` along the
 * segment `from → to`. In 'restore' mode, both RGB and alpha are blended back
 * from `originalRgba` so accidentally removed details recover cleanly.
 */
export function paintAlphaBrushStroke(
  rgba: Uint8ClampedArray,
  originalRgba: Uint8ClampedArray | null,
  width: number,
  height: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  options: AlphaBrushStrokeOptions,
): void {
  const radius = Math.max(1, options.radius)
  const hardness = clamp(options.hardness ?? 0.72, 0.05, 1)
  const inner = radius * hardness
  const featherSpan = Math.max(0.5, radius - inner)

  const dx = to.x - from.x
  const dy = to.y - from.y
  const dist = Math.hypot(dx, dy)
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, radius * 0.25)))

  for (let s = 0; s <= steps; s += 1) {
    const t = steps === 0 ? 0 : s / steps
    const cx = from.x + dx * t
    const cy = from.y + dy * t
    const x0 = Math.max(0, Math.floor(cx - radius))
    const x1 = Math.min(width - 1, Math.ceil(cx + radius))
    const y0 = Math.max(0, Math.floor(cy - radius))
    const y1 = Math.min(height - 1, Math.ceil(cy + radius))

    for (let y = y0; y <= y1; y += 1) {
      const py = y - cy
      for (let x = x0; x <= x1; x += 1) {
        const px = x - cx
        const r = Math.hypot(px, py)
        if (r > radius) continue
        const strength = r <= inner ? 1 : 1 - (r - inner) / featherSpan
        const weight = strength * strength * (3 - 2 * strength)
        const off = (y * width + x) * 4
        if (options.mode === 'erase') {
          const nextAlpha = clampByte(rgba[off + 3] * (1 - weight))
          if (nextAlpha < rgba[off + 3]) rgba[off + 3] = nextAlpha
        } else if (originalRgba) {
          const origA = originalRgba[off + 3]
          const nextA = clampByte(rgba[off + 3] + (origA - rgba[off + 3]) * weight)
          if (nextA > rgba[off + 3]) {
            rgba[off] = originalRgba[off]
            rgba[off + 1] = originalRgba[off + 1]
            rgba[off + 2] = originalRgba[off + 2]
            rgba[off + 3] = nextA
          }
        }
      }
    }
  }
}
