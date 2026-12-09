// Lazy AI background removal via MIT/Apache-2.0 ONNX models (BiRefNet-lite
// 512px fp16 ~94 MB MIT for all-round subject + hollow/detail accuracy;
// u2netp 4.4 MB fast fallback; MODNet int8 6.3 MB for portraits/hair) on top
// of onnxruntime-web (MIT), loaded dynamically on first click with zero
// initial bundle or npm/Docker impact.

import {
  addStickerOutline,
  applyAlphaMask,
  applyEdgeFade,
  detectUniformBackdrop,
  hasPaintedTransparency,
  loadImageToPixels,
  pixelsToPngDataUrl,
  removeSolidBackground,
  trimTransparentBounds,
  type EdgeFadeDirection,
  type PixelBuffer,
} from './imageCutout'

export type CutoutMode = 'auto' | 'solid' | 'ai' | 'none'
export type CutoutModelId = 'hd' | 'general' | 'portrait'

export interface CutoutRuntimeConfig {
  /** Base URL for onnxruntime-web dist/ (ort.wasm.min.mjs + .wasm files). */
  ortBaseUrl?: string
  /** Override model URLs by model id (for self-hosted /models/ or custom mirrors). */
  modelUrls?: Partial<Record<CutoutModelId, string[]>>
}

export interface CutoutProgress {
  stage: 'loading-runtime' | 'downloading-model' | 'inferring' | 'postprocessing'
  /** 0–1 when known. */
  progress?: number
  loadedBytes?: number
  totalBytes?: number
}

export interface RunCutoutOptions {
  mode?: CutoutMode
  model?: CutoutModelId
  tolerance?: number
  feather?: number
  trim?: boolean
  outlineWidth?: number
  outlineColor?: string
  /** Optional directional feathered alpha fade (bottom/top/left/right/vignette). */
  edgeFade?: EdgeFadeDirection
  /** Edge fade band ratio (0.1–0.85, default 0.38). */
  edgeFadeStrength?: number
  maxEdge?: number
  /** Prefer China-reachable mirror first (defaults from document/navigator language). */
  preferChinaMirror?: boolean
  config?: CutoutRuntimeConfig
  onProgress?: (event: CutoutProgress) => void
}

export interface CutoutResult {
  dataUrl: string
  width: number
  height: number
  modeUsed: 'solid' | 'ai' | 'passthrough'
  modelUsed?: CutoutModelId
  trimmed: boolean
  hasTransparency: boolean
  /** Placement of the trimmed cutout inside the pre-trim source dimensions (for lossless restore). */
  trimOffset?: { x: number; y: number; sourceWidth: number; sourceHeight: number }
}

export interface CutoutModelSpec {
  id: CutoutModelId
  cacheId: string
  inputSize: number
  norm: 'imagenet' | 'minus-one-to-one' | 'zero-to-one'
  normalizeOutput: 'minmax' | 'clamp' | 'sigmoid'
  approxMb: number
  mirrorsZh: readonly string[]
  mirrorsGlobal: readonly string[]
}

export const ORT_VERSION = '1.31.1'
export const DEFAULT_ORT_BASES: readonly string[] = [
  `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`,
  `https://unpkg.com/onnxruntime-web@${ORT_VERSION}/dist/`,
]

export const CUTOUT_MODELS: Record<CutoutModelId, CutoutModelSpec> = {
  hd: {
    id: 'hd',
    cacheId: 'birefnet-lite-512-fp16',
    inputSize: 512,
    norm: 'imagenet',
    normalizeOutput: 'sigmoid',
    approxMb: 93.9,
    mirrorsZh: [
      'https://hf-mirror.com/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx',
      'https://huggingface.co/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx',
    ],
    mirrorsGlobal: [
      'https://huggingface.co/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx',
      'https://hf-mirror.com/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx',
    ],
  },
  general: {
    id: 'general',
    cacheId: 'u2netp',
    inputSize: 320,
    norm: 'imagenet',
    normalizeOutput: 'minmax',
    approxMb: 4.4,
    mirrorsZh: [
      'https://hf-mirror.com/edgetools/u2netp/resolve/main/u2netp.onnx',
      'https://huggingface.co/edgetools/u2netp/resolve/main/u2netp.onnx',
    ],
    mirrorsGlobal: [
      'https://huggingface.co/edgetools/u2netp/resolve/main/u2netp.onnx',
      'https://hf-mirror.com/edgetools/u2netp/resolve/main/u2netp.onnx',
    ],
  },
  portrait: {
    id: 'portrait',
    cacheId: 'modnet-int8',
    inputSize: 512,
    norm: 'minus-one-to-one',
    normalizeOutput: 'clamp',
    approxMb: 6.3,
    mirrorsZh: [
      'https://hf-mirror.com/Xenova/modnet/resolve/main/onnx/model_quantized.onnx',
      'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx',
    ],
    mirrorsGlobal: [
      'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx',
      'https://hf-mirror.com/Xenova/modnet/resolve/main/onnx/model_quantized.onnx',
    ],
  },
}

const MODEL_CACHE_NAME = 'dingcard-cutout-models-v1'
const MODEL_FETCH_TIMEOUT_MS = 180_000
const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const
const IMAGENET_STD = [0.229, 0.224, 0.225] as const

declare global {
  interface Window {
    __DINGCARD_CUTOUT_CONFIG__?: CutoutRuntimeConfig
  }
}

interface OrtTensor {
  data: Float32Array | Uint8Array | Int32Array
  dims: readonly number[]
  dispose?: () => void
}

interface OrtSession {
  inputNames: readonly string[]
  outputNames: readonly string[]
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>
}

interface OrtModule {
  env: {
    wasm: {
      wasmPaths?: string | Record<string, string>
      numThreads?: number
      proxy?: boolean
    }
    logLevel?: string
  }
  Tensor: new (type: 'float32', data: Float32Array, dims: readonly number[]) => OrtTensor
  InferenceSession: {
    create(
      model: Uint8Array,
      options?: { executionProviders?: string[]; graphOptimizationLevel?: string },
    ): Promise<OrtSession>
  }
}

let ortPromise: Promise<OrtModule> | null = null
const sessionPromises = new Map<CutoutModelId, Promise<OrtSession>>()

/** Convert resized RGBA pixels into NCHW Float32Array for u2netp or MODNet. */
export function preprocessRgbaToNchw(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  norm: CutoutModelSpec['norm'],
): Float32Array {
  const area = width * height
  const tensor = new Float32Array(3 * area)
  for (let i = 0; i < area; i += 1) {
    const off = i * 4
    const r = rgba[off] / 255
    const g = rgba[off + 1] / 255
    const b = rgba[off + 2] / 255
    if (norm === 'imagenet') {
      tensor[i] = (r - IMAGENET_MEAN[0]) / IMAGENET_STD[0]
      tensor[area + i] = (g - IMAGENET_MEAN[1]) / IMAGENET_STD[1]
      tensor[2 * area + i] = (b - IMAGENET_MEAN[2]) / IMAGENET_STD[2]
    } else if (norm === 'zero-to-one') {
      tensor[i] = r
      tensor[area + i] = g
      tensor[2 * area + i] = b
    } else {
      tensor[i] = (r - 0.5) / 0.5
      tensor[area + i] = (g - 0.5) / 0.5
      tensor[2 * area + i] = (b - 0.5) / 0.5
    }
  }
  return tensor
}

/** Normalize raw model output tensor into 0..1 alpha matte values. */
export function normalizeMatteOutput(
  raw: ArrayLike<number>,
  length: number,
  strategy: CutoutModelSpec['normalizeOutput'],
): Float32Array {
  const out = new Float32Array(length)
  if (strategy === 'sigmoid') {
    for (let i = 0; i < length; i += 1) {
      const v = raw[i] ?? 0
      out[i] = v >= 20 ? 1 : v <= -20 ? 0 : 1 / (1 + Math.exp(-v))
    }
    return out
  }
  if (strategy === 'clamp') {
    for (let i = 0; i < length; i += 1) {
      const v = raw[i] ?? 0
      out[i] = v <= 0 ? 0 : v >= 1 ? 1 : v
    }
    return out
  }
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < length; i += 1) {
    const v = raw[i] ?? 0
    if (v < min) min = v
    if (v > max) max = v
  }
  const span = max - min
  if (span <= 1e-5) {
    out.fill(max > 0.5 ? 1 : 0)
    return out
  }
  for (let i = 0; i < length; i += 1) {
    out[i] = ((raw[i] ?? min) - min) / span
  }
  return out
}

function envString(key: string): string | undefined {
  const env = (import.meta as unknown as { env?: Record<string, unknown> }).env
  const val = env?.[key]
  return typeof val === 'string' && val.trim() ? val.trim() : undefined
}

function runtimeConfig(override?: CutoutRuntimeConfig): CutoutRuntimeConfig {
  const globalCfg = typeof window !== 'undefined' ? window.__DINGCARD_CUTOUT_CONFIG__ : undefined
  const envOrt = envString('VITE_ORT_BASE_URL')
  const envHd = envString('VITE_CUTOUT_HD_MODEL_URL')
  const envGeneral = envString('VITE_CUTOUT_GENERAL_MODEL_URL')
  const envPortrait = envString('VITE_CUTOUT_PORTRAIT_MODEL_URL')
  const modelUrls: Partial<Record<CutoutModelId, string[]>> = {
    ...(envHd ? { hd: [envHd] } : {}),
    ...(envGeneral ? { general: [envGeneral] } : {}),
    ...(envPortrait ? { portrait: [envPortrait] } : {}),
    ...(globalCfg?.modelUrls ?? {}),
    ...(override?.modelUrls ?? {}),
  }
  return {
    ortBaseUrl: override?.ortBaseUrl ?? globalCfg?.ortBaseUrl ?? envOrt,
    modelUrls,
  }
}

function normalizeBaseUrl(url: string): string {
  return url.endsWith('/') ? url : `${url}/`
}

async function loadOrtRuntime(
  config: CutoutRuntimeConfig,
  onProgress?: (event: CutoutProgress) => void,
): Promise<OrtModule> {
  if (ortPromise) return ortPromise
  onProgress?.({ stage: 'loading-runtime' })
  const bases = config.ortBaseUrl
    ? [normalizeBaseUrl(config.ortBaseUrl), ...DEFAULT_ORT_BASES]
    : [...DEFAULT_ORT_BASES]

  const promise = (async (): Promise<OrtModule> => {
    let lastError: unknown = null
    for (const base of bases) {
      try {
        const entry = `${base}ort.wasm.min.mjs`
        const mod = (await import(/* @vite-ignore */ entry)) as OrtModule & { default?: OrtModule }
        const ort = (mod.InferenceSession ? mod : mod.default) as OrtModule
        if (!ort?.InferenceSession) throw new Error('ONNX Runtime 模块缺少 InferenceSession')
        ort.env.wasm.wasmPaths = base
        ort.env.wasm.numThreads = 1
        ort.env.wasm.proxy = false
        ort.env.logLevel = 'error'
        return ort
      } catch (err) {
        lastError = err
      }
    }
    throw new Error(`AI 抠图运行时加载失败：${lastError instanceof Error ? lastError.message : String(lastError)}`)
  })()

  ortPromise = promise.catch((err) => {
    ortPromise = null
    throw err
  })
  return ortPromise
}

function modelCandidateUrls(
  modelId: CutoutModelId,
  config: CutoutRuntimeConfig,
  preferChinaMirror: boolean,
): string[] {
  const spec = CUTOUT_MODELS[modelId]
  const custom = config.modelUrls?.[modelId] ?? []
  const defaults = preferChinaMirror ? spec.mirrorsZh : spec.mirrorsGlobal
  return [...new Set([...custom, ...defaults])]
}

async function fetchModelBytesWithCache(
  modelId: CutoutModelId,
  urls: string[],
  onProgress?: (event: CutoutProgress) => void,
): Promise<Uint8Array> {
  const cacheKey = `https://dingcard.local/cutout-models/${CUTOUT_MODELS[modelId].cacheId}.onnx`
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME)
      const hit = await cache.match(cacheKey)
      if (hit) {
        const buf = await hit.arrayBuffer()
        if (buf.byteLength > 100_000) return new Uint8Array(buf)
      }
    } catch {
      // Cache API unavailable (private browsing / opaque origin) — fall through to network.
    }
  }

  let lastError: unknown = null
  for (const url of urls) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), MODEL_FETCH_TIMEOUT_MS)
    try {
      const res = await fetch(url, { mode: 'cors', signal: controller.signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const totalBytes = Number(res.headers.get('content-length') ?? 0) || undefined
      let bytes: Uint8Array
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader()
        const chunks: Uint8Array[] = []
        let loadedBytes = 0
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          if (value) {
            chunks.push(value)
            loadedBytes += value.byteLength
            onProgress?.({
              stage: 'downloading-model',
              loadedBytes,
              totalBytes,
              progress: totalBytes ? Math.min(1, loadedBytes / totalBytes) : undefined,
            })
          }
        }
        bytes = new Uint8Array(loadedBytes)
        let offset = 0
        for (const chunk of chunks) {
          bytes.set(chunk, offset)
          offset += chunk.byteLength
        }
      } else {
        bytes = new Uint8Array(await res.arrayBuffer())
      }
      if (bytes.byteLength < 100_000) throw new Error('模型文件不完整')
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(MODEL_CACHE_NAME)
          const copy = new Uint8Array(bytes.byteLength)
          copy.set(bytes)
          await cache.put(cacheKey, new Response(copy.buffer, { headers: { 'content-type': 'application/octet-stream' } }))
        } catch {
          // Ignore quota/cache write failures.
        }
      }
      return bytes
    } catch (err) {
      lastError = err
    } finally {
      clearTimeout(timer)
    }
  }
  throw new Error(`AI 抠图模型下载失败，请检查网络或配置镜像：${lastError instanceof Error ? lastError.message : String(lastError)}`)
}

async function loadModelSession(
  modelId: CutoutModelId,
  config: CutoutRuntimeConfig,
  preferChinaMirror: boolean,
  onProgress?: (event: CutoutProgress) => void,
): Promise<{ ort: OrtModule; session: OrtSession }> {
  const ort = await loadOrtRuntime(config, onProgress)
  const existing = sessionPromises.get(modelId)
  if (existing) return { ort, session: await existing }

  const promise = (async () => {
    const urls = modelCandidateUrls(modelId, config, preferChinaMirror)
    const bytes = await fetchModelBytesWithCache(modelId, urls, onProgress)
    return ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    })
  })()

  sessionPromises.set(modelId, promise)
  try {
    const session = await promise
    return { ort, session }
  } catch (err) {
    sessionPromises.delete(modelId)
    throw err
  }
}

function resizeRgbaWithCanvas(rgba: Uint8ClampedArray, width: number, height: number, size: number): Uint8ClampedArray {
  const srcCanvas = document.createElement('canvas')
  srcCanvas.width = width
  srcCanvas.height = height
  const srcCtx = srcCanvas.getContext('2d')
  if (!srcCtx) throw new Error('浏览器不支持 Canvas 2D')
  const imgData = srcCtx.createImageData(width, height)
  imgData.data.set(rgba)
  srcCtx.putImageData(imgData, 0, 0)

  const dstCanvas = document.createElement('canvas')
  dstCanvas.width = size
  dstCanvas.height = size
  const dstCtx = dstCanvas.getContext('2d')
  if (!dstCtx) throw new Error('浏览器不支持 Canvas 2D')
  dstCtx.imageSmoothingEnabled = true
  dstCtx.imageSmoothingQuality = 'high'
  dstCtx.drawImage(srcCanvas, 0, 0, size, size)
  return new Uint8ClampedArray(dstCtx.getImageData(0, 0, size, size).data)
}

function defaultPreferChinaMirror(): boolean {
  if (typeof navigator === 'undefined') return true
  const lang = (navigator.language || '').toLowerCase()
  return lang.startsWith('zh')
}

/** Run the cached local ONNX cutout model and return a width×height 0..255 foreground alpha mask. */
export async function inferSaliencyAlpha(
  pixels: PixelBuffer,
  modelId: CutoutModelId = 'general',
  options: { preferChinaMirror?: boolean; config?: CutoutRuntimeConfig; onProgress?: (event: CutoutProgress) => void } = {},
): Promise<Uint8Array> {
  const spec = CUTOUT_MODELS[modelId]
  const cfg = runtimeConfig(options.config)
  const preferChina = options.preferChinaMirror ?? defaultPreferChinaMirror()
  const { ort, session } = await loadModelSession(modelId, cfg, preferChina, options.onProgress)
  options.onProgress?.({ stage: 'inferring' })
  const resized = resizeRgbaWithCanvas(pixels.rgba, pixels.width, pixels.height, spec.inputSize)
  const nchw = preprocessRgbaToNchw(resized, spec.inputSize, spec.inputSize, spec.norm)
  const inputName = session.inputNames[0]
  const outputName = session.outputNames[0]
  const inputTensor = new ort.Tensor('float32', nchw, [1, 3, spec.inputSize, spec.inputSize])
  const outputs = await session.run({ [inputName]: inputTensor })
  const outTensor = outputs[outputName]
  const rawMask = outTensor.data as Float32Array
  const mask = normalizeMatteOutput(rawMask, spec.inputSize * spec.inputSize, spec.normalizeOutput)
  inputTensor.dispose?.()
  for (const tensor of Object.values(outputs)) tensor.dispose?.()

  const alphaBuffer = applyAlphaMask(pixels.rgba, pixels.width, pixels.height, mask, spec.inputSize, spec.inputSize)
  const alpha = new Uint8Array(pixels.width * pixels.height)
  for (let i = 0; i < alpha.length; i += 1) {
    alpha[i] = alphaBuffer.rgba[i * 4 + 3]
  }
  return alpha
}

export async function runImageCutout(
  src: string,
  options: RunCutoutOptions = {},
): Promise<CutoutResult> {
  const mode = options.mode ?? 'auto'
  const modelId = options.model ?? 'hd'
  const trim = options.trim ?? (mode !== 'none')
  const outlineWidth = Math.max(0, Math.min(64, Math.round(options.outlineWidth ?? 0)))
  const outlineColor = options.outlineColor ?? '#ffffff'

  const pixels = await loadImageToPixels(src, options.maxEdge ?? 1800)
  const backdrop = detectUniformBackdrop(pixels.rgba, pixels.width, pixels.height)

  let worked: PixelBuffer
  let modeUsed: CutoutResult['modeUsed']
  let modelUsed: CutoutModelId | undefined

  if (mode === 'none') {
    worked = { rgba: new Uint8ClampedArray(pixels.rgba), width: pixels.width, height: pixels.height }
    modeUsed = 'passthrough'
  } else if (mode === 'solid') {
    options.onProgress?.({ stage: 'postprocessing' })
    worked = removeSolidBackground(pixels.rgba, pixels.width, pixels.height, {
      tolerance: options.tolerance,
      feather: options.feather,
      backgroundColor: backdrop.color,
    })
    modeUsed = 'solid'
  } else if (mode === 'auto' && backdrop.alreadyTransparent) {
    worked = { rgba: pixels.rgba, width: pixels.width, height: pixels.height }
    modeUsed = 'passthrough'
  } else if (mode === 'auto' && backdrop.isUniform) {
    options.onProgress?.({ stage: 'postprocessing' })
    worked = removeSolidBackground(pixels.rgba, pixels.width, pixels.height, {
      tolerance: options.tolerance,
      feather: options.feather,
      backgroundColor: backdrop.color,
    })
    modeUsed = 'solid'
  } else {
    const spec = CUTOUT_MODELS[modelId]
    const cfg = runtimeConfig(options.config)
    const preferChina = options.preferChinaMirror ?? defaultPreferChinaMirror()
    const { ort, session } = await loadModelSession(modelId, cfg, preferChina, options.onProgress)
    options.onProgress?.({ stage: 'inferring' })
    const resized = resizeRgbaWithCanvas(pixels.rgba, pixels.width, pixels.height, spec.inputSize)
    const nchw = preprocessRgbaToNchw(resized, spec.inputSize, spec.inputSize, spec.norm)
    const inputName = session.inputNames[0]
    const outputName = session.outputNames[0]
    const inputTensor = new ort.Tensor('float32', nchw, [1, 3, spec.inputSize, spec.inputSize])
    const outputs = await session.run({ [inputName]: inputTensor })
    const outTensor = outputs[outputName]
    const rawMask = outTensor.data as Float32Array
    const mask = normalizeMatteOutput(rawMask, spec.inputSize * spec.inputSize, spec.normalizeOutput)
    inputTensor.dispose?.()
    for (const tensor of Object.values(outputs)) tensor.dispose?.()

    options.onProgress?.({ stage: 'postprocessing' })
    worked = applyAlphaMask(pixels.rgba, pixels.width, pixels.height, mask, spec.inputSize, spec.inputSize, {
      decontaminateColor: backdrop.uniformity >= 0.45 ? backdrop.color : null,
    })
    modeUsed = 'ai'
    modelUsed = modelId
  }

  let trimmed = false
  let trimOffset: CutoutResult['trimOffset']
  if (trim) {
    const sourceWidth = worked.width
    const sourceHeight = worked.height
    const trimResult = trimTransparentBounds(worked.rgba, worked.width, worked.height, 2)
    worked = { rgba: trimResult.rgba, width: trimResult.width, height: trimResult.height }
    trimmed = trimResult.trimmed
    trimOffset = { x: trimResult.bounds.x, y: trimResult.bounds.y, sourceWidth, sourceHeight }
  }

  if (options.edgeFade) {
    worked = applyEdgeFade(worked.rgba, worked.width, worked.height, options.edgeFade, options.edgeFadeStrength ?? 0.38)
  }

  if (outlineWidth > 0) {
    worked = addStickerOutline(worked.rgba, worked.width, worked.height, {
      width: outlineWidth,
      color: outlineColor,
    })
  }

  const hasTransparency = hasPaintedTransparency(worked.rgba)
  const dataUrl = pixelsToPngDataUrl(worked.rgba, worked.width, worked.height)
  return {
    dataUrl,
    width: worked.width,
    height: worked.height,
    modeUsed,
    modelUsed,
    trimmed,
    hasTransparency,
    ...(trimOffset ? { trimOffset } : {}),
  }
}
