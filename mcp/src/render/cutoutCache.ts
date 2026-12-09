// Disk cache for lazy AI cutout runtime (onnxruntime-web) and Apache-2.0 ONNX
// models in headless MCP runs. Mirrors webFonts.ts: keeps zero binaries in git
// or the dingcard-mcp npm package, fetches once through Chromium's network
// stack (honoring system/browser proxies), and serves offline from disk on
// every subsequent run.

import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { Page, Route } from 'playwright-core'
import {
  CUTOUT_MODELS,
  DEFAULT_ORT_BASES,
  ORT_VERSION,
  type CutoutModelId,
} from '../../../src/freeform/imageCutoutAi'

const CUTOUT_ASSET_HOSTS = new Set([
  'cdn.jsdelivr.net',
  'unpkg.com',
  'hf-mirror.com',
  'huggingface.co',
])

const CUTOUT_FETCH_TIMEOUT_MS = 180_000

/** Where cutout models & WASM assets are cached: DINGCARD_MODEL_CACHE_DIR, else <cache>/dingcard/models. */
export function modelCacheDir(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.DINGCARD_MODEL_CACHE_DIR?.trim()
  if (configured) return path.resolve(configured)
  const base = env.XDG_CACHE_HOME?.trim() || path.join(os.homedir(), '.cache')
  return path.join(base, 'dingcard', 'models')
}

export function cutoutRuntimeEnvConfig(env: NodeJS.ProcessEnv = process.env): {
  ortBaseUrl?: string
  modelUrls?: Partial<Record<'hd' | 'general' | 'portrait', string[]>>
} {
  const ortBaseUrl = env.DINGCARD_ORT_BASE_URL?.trim() || undefined
  const hd = env.DINGCARD_CUTOUT_HD_MODEL_URL?.trim() || undefined
  const general = env.DINGCARD_CUTOUT_MODEL_URL?.trim() || undefined
  const portrait = env.DINGCARD_CUTOUT_PORTRAIT_MODEL_URL?.trim() || undefined
  const modelUrls: Partial<Record<'hd' | 'general' | 'portrait', string[]>> = {
    ...(hd ? { hd: [hd] } : {}),
    ...(general ? { general: [general] } : {}),
    ...(portrait ? { portrait: [portrait] } : {}),
  }
  return {
    ...(ortBaseUrl ? { ortBaseUrl } : {}),
    ...(Object.keys(modelUrls).length > 0 ? { modelUrls } : {}),
  }
}

export function isCacheableCutoutAssetUrl(rawUrl: string, extraHosts: ReadonlySet<string> = new Set()): boolean {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
  const pathname = url.pathname.toLowerCase()
  const isAssetExt = pathname.endsWith('.onnx')
    || pathname.endsWith('.wasm')
    || pathname.endsWith('.mjs')
  if (!isAssetExt) return false
  return CUTOUT_ASSET_HOSTS.has(url.hostname) || extraHosts.has(url.hostname)
}

function contentTypeForPath(pathname: string, fallback?: string): string {
  const lower = pathname.toLowerCase()
  if (lower.endsWith('.mjs') || lower.endsWith('.js')) return 'application/javascript; charset=utf-8'
  if (lower.endsWith('.wasm')) return 'application/wasm'
  if (lower.endsWith('.onnx')) return 'application/octet-stream'
  return fallback || 'application/octet-stream'
}

export class CutoutAssetCache {
  private readonly dir: string

  constructor(dir: string = modelCacheDir()) {
    this.dir = dir
  }

  private filePath(key: string): string {
    const hash = createHash('sha256').update(key).digest('hex')
    return path.join(this.dir, `${hash}.bin`)
  }

  async read(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.filePath(key))
    } catch {
      return null
    }
  }

  async write(key: string, body: Buffer): Promise<void> {
    await mkdir(this.dir, { recursive: true })
    const target = this.filePath(key)
    const temp = `${target}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`
    await writeFile(temp, body)
    await rename(temp, target)
  }
}

/** Canonical cache key so mirrors of the same ONNX model share one cached file. */
export function canonicalCutoutCacheKey(rawUrl: string): string {
  try {
    const url = new URL(rawUrl)
    const base = path.posix.basename(url.pathname).toLowerCase()
    if (base === 'u2netp.onnx') return 'model:u2netp.onnx'
    if (base === 'model_fp16.onnx' && url.pathname.toLowerCase().includes('birefnet-lite-512')) {
      return 'model:birefnet-lite-512-fp16.onnx'
    }
    if (base === 'model_quantized.onnx' && url.pathname.toLowerCase().includes('ormbg')) {
      return 'model:ormbg-quantized.onnx'
    }
    if (base === 'model_quantized.onnx' && url.pathname.toLowerCase().includes('modnet')) {
      return 'model:modnet-quantized.onnx'
    }
    if (url.pathname.includes('onnxruntime-web@')) {
      const idx = url.pathname.indexOf('onnxruntime-web@')
      return `ort:${url.pathname.slice(idx)}`
    }
  } catch {
    // Fall through to raw URL.
  }
  return rawUrl
}

async function fetchUpstreamBuffer(urls: readonly string[], timeoutMs: number): Promise<Buffer | null> {
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!res.ok) continue
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.byteLength > 0) return buf
    } catch {
      // Try next mirror.
    }
  }
  return null
}

/**
 * Loopback HTTP handler for StaticServer that serves cached ORT runtime files
 * (`/__cutout_ort__/<file>`) and ONNX models (`/__cutout_model__/<id>`) over
 * direct TCP streaming instead of Playwright CDP route.fulfill (which fails
 * above ~75 MB raw / ~100 MB base64 JSON message limits).
 */
export function createCutoutAssetHandler(
  cache: CutoutAssetCache = new CutoutAssetCache(),
  env: NodeJS.ProcessEnv = process.env,
): (req: IncomingMessage, res: ServerResponse) => boolean {
  const cfg = cutoutRuntimeEnvConfig(env)
  const ortBases = cfg.ortBaseUrl
    ? [cfg.ortBaseUrl.endsWith('/') ? cfg.ortBaseUrl : `${cfg.ortBaseUrl}/`, ...DEFAULT_ORT_BASES]
    : [...DEFAULT_ORT_BASES]

  return (req, res) => {
    const rawUrl = req.url ?? '/'
    let pathname: string
    try {
      pathname = decodeURIComponent(new URL(rawUrl, 'http://127.0.0.1').pathname)
    } catch {
      return false
    }

    if (pathname.startsWith('/__cutout_ort__/')) {
      const filename = pathname.slice('/__cutout_ort__/'.length)
      if (!filename || filename.includes('/') || filename.includes('..') || !/\.(mjs|wasm)$/i.test(filename)) {
        res.writeHead(400).end('bad cutout runtime asset')
        return true
      }
      const urls = ortBases.map((base) => `${base}${filename}`)
      const key = cfg.ortBaseUrl
        ? canonicalCutoutCacheKey(urls[0])
        : `ort:onnxruntime-web@${ORT_VERSION}/dist/${filename}`
      void (async () => {
        try {
          let body = await cache.read(key)
          if (!body || body.byteLength === 0) {
            body = await fetchUpstreamBuffer(urls, CUTOUT_FETCH_TIMEOUT_MS)
            if (body && body.byteLength > 0) {
              await cache.write(key, body).catch(() => undefined)
            }
          }
          if (!body || body.byteLength === 0) {
            res.writeHead(502).end('failed to fetch cutout runtime asset')
            return
          }
          res.writeHead(200, {
            'content-type': contentTypeForPath(filename),
            'content-length': String(body.byteLength),
            'access-control-allow-origin': '*',
          })
          res.end(body)
        } catch {
          if (!res.headersSent) res.writeHead(502).end('cutout runtime asset error')
        }
      })()
      return true
    }

    if (pathname.startsWith('/__cutout_model__/')) {
      const modelId = pathname.slice('/__cutout_model__/'.length) as CutoutModelId
      if (!(modelId in CUTOUT_MODELS)) {
        res.writeHead(404).end('unknown cutout model')
        return true
      }
      const spec = CUTOUT_MODELS[modelId]
      const custom = cfg.modelUrls?.[modelId] ?? []
      const urls = [...new Set([...custom, ...spec.mirrorsZh])]
      const key = canonicalCutoutCacheKey(urls[0])
      void (async () => {
        try {
          let body = await cache.read(key)
          if (!body || body.byteLength === 0) {
            body = await fetchUpstreamBuffer(urls, CUTOUT_FETCH_TIMEOUT_MS)
            if (body && body.byteLength > 100_000) {
              await cache.write(key, body).catch(() => undefined)
            }
          }
          if (!body || body.byteLength < 100_000) {
            res.writeHead(502).end('failed to fetch cutout model')
            return
          }
          res.writeHead(200, {
            'content-type': 'application/octet-stream',
            'content-length': String(body.byteLength),
            'access-control-allow-origin': '*',
          })
          res.end(body)
        } catch {
          if (!res.headersSent) res.writeHead(502).end('cutout model error')
        }
      })()
      return true
    }

    return false
  }
}

/**
 * Intercept ORT runtime and ONNX model downloads in a headless page and serve
 * them from the local disk cache after the first download.
 */
export async function installCutoutAssetRoutes(
  page: Page,
  cache: CutoutAssetCache = new CutoutAssetCache(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const extraHosts = new Set<string>()
  const cfg = cutoutRuntimeEnvConfig(env)
  for (const maybeUrl of [
    cfg.ortBaseUrl,
    ...(cfg.modelUrls?.hd ?? []),
    ...(cfg.modelUrls?.general ?? []),
    ...(cfg.modelUrls?.portrait ?? []),
  ]) {
    if (!maybeUrl) continue
    try {
      extraHosts.add(new URL(maybeUrl).hostname)
    } catch {
      // Ignore invalid override URL here; browser fetch will surface the error.
    }
  }

  await page.route('**/*', async (route: Route) => {
    const url = route.request().url()
    if (!isCacheableCutoutAssetUrl(url, extraHosts)) {
      await route.fallback()
      return
    }
    const key = canonicalCutoutCacheKey(url)
    const pathname = new URL(url).pathname
    const cached = await cache.read(key)
    if (cached && cached.byteLength > 0) {
      await route.fulfill({
        status: 200,
        body: cached,
        headers: {
          'content-type': contentTypeForPath(pathname),
          'content-length': String(cached.byteLength),
          'access-control-allow-origin': '*',
        },
      })
      return
    }
    try {
      const response = await route.fetch({ timeout: CUTOUT_FETCH_TIMEOUT_MS })
      const body = await response.body()
      if (response.ok() && body.byteLength > 0) {
        await cache.write(key, body).catch(() => undefined)
      }
      await route.fulfill({
        status: response.status(),
        body,
        headers: {
          ...response.headers(),
          'content-type': contentTypeForPath(pathname, response.headers()['content-type']),
          'content-length': String(body.byteLength),
          'access-control-allow-origin': '*',
        },
      })
    } catch {
      await route.abort('failed')
    }
  })
}
