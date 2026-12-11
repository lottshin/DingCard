// Headless renderer — document JSON in, PNG / JPEG / PDF files on disk.
//
// Pipeline: validate → ensure the built render page exists (one `npm run
// build` at the repo root, output kept off stdout to protect the stdio MCP
// protocol) → serve dist/ on a loopback port → drive Chromium via
// playwright-core (system Chrome first, matching the e2e suites'
// zero-download setup — playwright-core never downloads browsers) →
// collect the data URLs the render page produced → write files (a PDF is
// assembled here from the pages' JPEGs, with the editor's own PDF writer).
//
// Two payload variants reach the render page: `{ document }` for freeform
// documents and `{ markdown }` for markdown card envelopes. Every resource
// (page, browser, static server) is released in a finally block; errors
// surface as structured { ok: false, error } results.

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser } from 'playwright-core'
import { buildPdf, pdfPageFor } from '../../../src/exportPdf'
import { normalizeFreeformDocument } from '../../../src/freeform/sceneDocument'
import type { FreeformDocument } from '../../../src/freeform/types'
import type { HtmlImportNote } from '../../../src/freeform/htmlImport'
import { isMarkdownDocument } from '../../../src/drafts'
import { gridCells, isGridPage } from '../../../src/exportGrid'
import { installOfflineRoutes, type OfflineRenderPolicy } from './offlineRender'
import { BrowserPool } from './browserPool'
import { createStaticServer } from './staticServer'
import { createCutoutAssetHandler, cutoutRuntimeEnvConfig } from './cutoutCache'
import { browserFetcher, FontCache, fontCacheDir, fontsSource, payloadFontStacks, WebFontRoutes, type FontFallback } from './webFonts'
import type { CutoutModelId, CutoutMode, CutoutRuntimeConfig } from '../../../src/freeform/imageCutoutAi'
import type { EdgeFadeDirection } from '../../../src/freeform/imageCutout'
import type { ImageAnalysisResult } from '../../../src/freeform/imageAnalyze'

const RENDER_TIMEOUT_MS = 120_000
const BUILD_TIMEOUT_MS = 5 * 60_000

export interface RenderFile {
  path: string
  /** The page in it; a PDF or long image lists its `pages` instead. */
  slideId?: string
  name?: string
  /** A PDF's or long image's pages, in order. */
  pages?: Array<{ slideId: string; name: string }>
  /** Pixels of a picture; a PDF gives its first page's size in CSS px. */
  width: number
  height: number
  /** A long image's pixel ratio, lower than asked for when the pages wouldn't fit one picture. */
  scale?: number
  /** A grid square's place in its page's nine, 1–9 left to right, top to bottom. */
  tile?: number
  bytes: number
}

/** A small JPEG of one page, for the client to show its model. */
export interface RenderPreview {
  slideId: string
  name: string
  dataUrl: string
}

export interface RenderSuccess {
  ok: true
  files: RenderFile[]
  distDir: string
  previews: RenderPreview[]
  /** Present when some web fonts couldn't be loaded and a system font stood in. */
  fonts?: FontFallback
}

export type RenderResult =
  | RenderSuccess
  | { ok: false; error: string }

export interface RenderOptions {
  /** Offline browser context for documents submitted to the HTTP service. */
  serverRender?: OfflineRenderPolicy
  maxPages?: number
  outputDir: string
  baseName?: string
  slideIds?: string[]
  /** png (default) or jpeg: one picture per page; pdf: one file holding every page. */
  format?: 'png' | 'jpeg' | 'pdf'
  /** Pixel ratio, 1 (default) or 2. */
  scale?: 1 | 2
  /** JPEG quality for jpeg and pdf, 0.5–1 (default 0.92). */
  quality?: number
  /** png / jpeg: every page stacked into one tall picture, <baseName>-long.png, instead of one per page. */
  long?: boolean
  /** png / jpeg: each square page cut into nine, <baseName>-01-1.png … -01-9.png, instead of one per page. */
  grid?: boolean
}

/**
 * Walk up from `start` to the repository root: the first directory holding
 * package.json and mcp/package.json. An installed package never belongs to a
 * checkout above its node_modules (Glama installs the npm package inside a
 * clone of this repository), so the walk stops there.
 */
export function repoRootFrom(start: string): string | null {
  let dir = start
  for (;;) {
    if (path.basename(dir) === 'node_modules') return null
    if (
      existsSync(path.join(dir, 'package.json')) &&
      existsSync(path.join(dir, 'mcp', 'package.json'))
    ) {
      return dir
    }
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/** Walk up from this module (bundled or source) to the repo root. */
export function resolveRepoRoot(): string {
  const root = repoRootFrom(path.dirname(fileURLToPath(import.meta.url)))
  if (root === null) throw new Error('无法定位仓库根目录（未找到包含 mcp/ 的项目根）')
  return root
}

/** The frontend an installed package carries next to its server bundle (dist/app, copied in by build:app). */
function bundledFrontendDir(): string | null {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'app')
  return existsSync(path.join(dir, 'render.html')) ? dir : null
}

async function runFrontendBuild(repoRoot: string): Promise<void> {
  const build = spawn('npm', ['run', 'build'], {
    cwd: repoRoot,
    // stdout must stay silent: the MCP protocol owns it. Keep stderr for
    // diagnostics, buffered so failures can be quoted in the error result.
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  const stderr: Buffer[] = []
  build.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk))
  const code = await new Promise<number | null>((resolve, reject) => {
    const timer = setTimeout(() => {
      build.kill('SIGKILL')
      reject(new Error('前端构建超时'))
    }, BUILD_TIMEOUT_MS)
    build.once('error', reject)
    build.once('close', (exitCode) => {
      clearTimeout(timer)
      resolve(exitCode)
    })
  })
  if (code !== 0) {
    const tail = Buffer.concat(stderr).toString('utf8').split('\n').slice(-12).join('\n')
    throw new Error(`前端构建失败（退出码 ${code}）：\n${tail}`)
  }
}

/**
 * The built frontend: DINGCARD_DIST_DIR if set; inside the repository its
 * dist/ (built first if missing, so a checkout just works); else the copy an
 * installed package carries.
 */
async function resolveFrontend(): Promise<string> {
  const override = process.env.DINGCARD_DIST_DIR?.trim()
  if (override) {
    const distDir = path.resolve(override)
    if (!existsSync(path.join(distDir, 'render.html'))) {
      throw new Error(`DINGCARD_DIST_DIR=${override} 下没有 render.html；请先在仓库根执行 npm run build，或去掉该环境变量`)
    }
    return distDir
  }
  let repoRoot: string | null
  try {
    repoRoot = resolveRepoRoot()
  } catch {
    repoRoot = null
  }
  if (repoRoot) {
    const distDir = path.join(repoRoot, 'dist')
    if (existsSync(path.join(distDir, 'render.html'))) return distDir
    await runFrontendBuild(repoRoot)
    if (!existsSync(path.join(distDir, 'render.html'))) throw new Error('前端构建完成但仍未找到 dist/render.html')
    return distDir
  }
  const bundled = bundledFrontendDir()
  if (bundled) return bundled
  throw new Error('找不到叮卡前端：不在叮卡仓库里，安装包里也没有 dist/app；请设 DINGCARD_DIST_DIR 指向构建好的 dist/')
}

/** Prefer the system Chrome (like the e2e suites); playwright-core ships no
 * browsers, so without a system Chrome the fallback explains the options.
 * DINGCARD_CHROME_PATH overrides the search (a distro Chromium, say).
 * Inside the Docker image (DINGCARD_IMAGE=1) the system Chromium cannot use
 * its sandbox as a non-root user, and /dev/shm is small. */
function containerLaunchArgs() {
  return process.env.DINGCARD_IMAGE === '1'
    ? ['--no-sandbox', '--disable-dev-shm-usage']
    : []
}

async function launchBrowser(restricted = false) {
  if (process.env.DINGCARD_IMAGE === '1' && (!restricted || process.getuid?.() !== 65534 || process.getgid?.() !== 65534)) {
    throw new Error('容器内的浏览器仅允许由隔离渲染任务启动')
  }
  const args = containerLaunchArgs()
  const env: Record<string, string> = {}
  if (restricted) {
    for (const key of ['PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'SystemRoot', 'LANG', 'LC_ALL', 'FONTCONFIG_PATH']) {
      if (process.env[key]) env[key] = process.env[key]!
    }
    args.push('--disable-background-networking', '--dns-prefetch-disable', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp')
  }
  const launch = {
    headless: true, args,
    ...(restricted ? { env, chromiumSandbox: process.env.DINGCARD_IMAGE !== '1' } : {}),
  }
  const chromePath = process.env.DINGCARD_CHROME_PATH?.trim()
  if (chromePath) {
    try {
      return await chromium.launch({ executablePath: chromePath, ...launch })
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      console.error(`[dingcard-mcp] DINGCARD_CHROME_PATH=${chromePath} 启动失败（${reason}），回退系统 Chrome`)
    }
  }
  try {
    return await chromium.launch({ channel: 'chrome', ...launch })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    console.error(`[dingcard-mcp] 系统 Chrome 不可用（${reason}），尝试默认 Chromium`)
    try {
      return await chromium.launch(launch)
    } catch {
      throw new Error(
        '无可用浏览器：渲染需要系统安装的 Google Chrome（推荐），'
        + '或设 DINGCARD_CHROME_PATH 指向浏览器（如 /usr/bin/chromium），'
        + '或另行执行 npx playwright install chromium 后重试。'
        + `（Chrome 启动失败原因：${reason}）`,
      )
    }
  }
}

function dataUrlToBuffer(dataUrl: string): Buffer {
  const comma = dataUrl.indexOf(',')
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  return Buffer.from(base64, 'base64')
}

function sanitizeBaseName(value: string | undefined): string {
  const cleaned = (value ?? 'dingcard').replace(/[^A-Za-z0-9._-]/g, '-')
  return cleaned.length > 0 ? cleaned : 'dingcard'
}

interface RenderPageSlide {
  slideId: string
  name: string
  width: number
  height: number
  dataUrl: string
  previewDataUrl: string
  /** With grid: the page's nine squares in reading order. */
  tiles?: string[]
}

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The render page's measurements of one laid-out slide (see src/render/renderPage.tsx). */
export interface InspectedSlide {
  slideId: string
  nodes: Array<{ nodeId: string; rect: Rect }>
  texts: Array<{ nodeId: string; overflowY: number; overflowX: number; fitFontSize: number | null; area: Rect | null }>
  /**
   * Each path's drawing in its own box's pixels, and its paint mask: '1' for
   * every cell of an even grid over its box (row by row) that it paints
   * (older render builds leave these out).
   */
  paths?: Array<{ nodeId: string; bounds: Rect; mask?: string }>
  /** On a picture background: its average colour behind each text (older builds leave it out). */
  backdrops?: Array<{ nodeId: string; color: string }>
  imageError: string | null
}

interface RenderPageOutput {
  format: 'png' | 'jpeg'
  scale: number
  quality: number
  long: boolean
  grid: boolean
}

export interface CutoutRenderPayload {
  src: string
  mode?: CutoutMode
  model?: CutoutModelId
  tolerance?: number
  feather?: number
  trim?: boolean
  outlineWidth?: number
  outlineColor?: string
  edgeFade?: EdgeFadeDirection
  edgeFadeStrength?: number
  maxEdge?: number
  preferChinaMirror?: boolean
  config?: CutoutRuntimeConfig
}

export interface AnalyzeRenderPayload {
  src: string
  detectSubject?: boolean
  model?: CutoutModelId
  preferChinaMirror?: boolean
  config?: CutoutRuntimeConfig
}

export interface CutoutPageData {
  dataUrl: string
  previewDataUrl: string
  width: number
  height: number
  modeUsed: 'solid' | 'ai' | 'passthrough'
  modelUsed?: CutoutModelId
  trimmed: boolean
  hasTransparency: boolean
}

type RenderPayload =
  | { document: unknown; inspect?: boolean; output?: RenderPageOutput }
  | { markdown: unknown; maxPages?: number }
  | { html: { source: string; width?: number; height?: number } }
  | { cutout: CutoutRenderPayload }
  | { analyze: AnalyzeRenderPayload }

interface RenderPageLong {
  dataUrl: string
  width: number
  height: number
  scale: number
}

type PageResult = {
  ok?: boolean
  error?: string
  slides?: RenderPageSlide[]
  long?: RenderPageLong
  inspected?: InspectedSlide[]
  imported?: { document: unknown; notes: HtmlImportNote[] }
  cutout?: CutoutPageData
  analysis?: ImageAnalysisResult
  /** Set here, not by the page: the web fonts the page went without. */
  fonts?: FontFallback
}

const sharedBrowser = new BrowserPool<Browser>(launchBrowser)
const offlineBrowser = new BrowserPool<Browser>(() => launchBrowser(true))

/** Close the shared headless browser (if running) and cancel its idle timer. */
export async function closeSharedBrowser(): Promise<void> {
  await Promise.all([sharedBrowser.close(), offlineBrowser.close()])
}

async function runInBrowser(payload: RenderPayload, port: number, policy?: OfflineRenderPolicy): Promise<PageResult> {
  const restricted = policy !== undefined
  const source = restricted ? null : fontsSource()
  return (restricted ? offlineBrowser : sharedBrowser).withBrowser(async (browser) => {
    // Each call gets a fresh BrowserContext so storage, routes and memory stay isolated.
    // The font fetcher must open its helper page on `browser` (its own BrowserContext),
    // not inside `context`: a second tab in the same BrowserContext backgrounds `page`
    // and triggers Chromium's background requestAnimationFrame throttling.
    const context = await browser.newContext(restricted ? { offline: true, serviceWorkers: 'block', acceptDownloads: false } : {})
    const fetcher = browserFetcher(browser)
    const fonts = new WebFontRoutes(new FontCache(fontCacheDir()), fetcher.fetch, source)
    const page = await context.newPage()
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(String(error)))
    try {
      const checkImages = policy ? await installOfflineRoutes(context, port, policy) : null
      if (!policy) await fonts.install(page)
      // The callback and evaluate bodies below run inside the browser page; use
      // globalThis so this Node module needs no DOM type library.
      await page.addInitScript(
        (init: RenderPayload) => {
          ;(globalThis as unknown as Record<string, unknown>).__DINGCARD_RENDER__ = init
        },
        payload,
      )
      // The page loads the web font stylesheet before it fires load; the font
      // routes answer it from the cache or give up within their time limit.
      await page.goto(`http://127.0.0.1:${port}/render.html`, { waitUntil: 'load', timeout: RENDER_TIMEOUT_MS })
      await page.waitForFunction(
        () =>
          (globalThis as unknown as Record<string, unknown>).__DINGCARD_RENDER_RESULT__
            !== undefined,
        undefined,
        { timeout: RENDER_TIMEOUT_MS },
      )
      const raw = (await page.evaluate(
        () => (globalThis as unknown as Record<string, unknown>).__DINGCARD_RENDER_RESULT__,
      )) as PageResult
      checkImages?.()
      if (!raw || raw.ok !== true) throw new Error(raw?.error ?? '渲染页未返回结果')
      const fallback = restricted ? undefined : fonts.fallback(payloadFontStacks(payload))
      return fallback ? { ...raw, fonts: fallback } : raw
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      const contextDetail = pageErrors.length > 0 ? `；页面错误：${pageErrors.slice(0, 3).join(' | ')}` : ''
      throw new Error(`${detail}${contextDetail}`)
    } finally {
      await page.close().catch(() => undefined)
      await fetcher.close()
      await context.close().catch(() => undefined)
    }
  })
}

async function renderInBrowser(payload: RenderPayload, port: number, policy?: OfflineRenderPolicy): Promise<{ slides: RenderPageSlide[]; long?: RenderPageLong; fonts?: FontFallback }> {
  const result = await runInBrowser(payload, port, policy)
  if (!result.slides) throw new Error('渲染页未返回页面')
  return { slides: result.slides, long: result.long, fonts: result.fonts }
}

const EXTENSIONS = { png: 'png', jpeg: 'jpg', pdf: 'pdf' } as const

/** The pages the render page produced, in the order asked for. */
function inOrder(rendered: RenderPageSlide[], order: Array<{ slideId: string; name: string }>): RenderPageSlide[] {
  const bySlideId = new Map(rendered.map((slide) => [slide.slideId, slide]))
  return order.map((expected) => {
    const produced = bySlideId.get(expected.slideId)
    if (!produced) throw new Error(`渲染结果缺少页面 ${expected.slideId}`)
    return produced
  })
}

async function writeOneFile(options: RenderOptions, suffix: string, bytes: Uint8Array): Promise<string> {
  const outputDir = path.resolve(options.outputDir)
  await mkdir(outputDir, { recursive: true })
  const filePath = path.join(outputDir, `${sanitizeBaseName(options.baseName)}${suffix}`)
  await writeFile(filePath, bytes)
  return filePath
}

/** Every page in one PDF, each page as large as its slide, from the JPEGs the render page made. */
async function writePdfFile(slides: RenderPageSlide[], options: RenderOptions): Promise<RenderFile> {
  const scale = options.scale ?? 1
  const bytes = buildPdf(slides.map((slide) => pdfPageFor(
    new Uint8Array(dataUrlToBuffer(slide.dataUrl)),
    slide,
    { width: Math.round(slide.width * scale), height: Math.round(slide.height * scale) },
  )))
  return {
    path: await writeOneFile(options, '.pdf', bytes),
    pages: slides.map((slide) => ({ slideId: slide.slideId, name: slide.name })),
    width: slides[0].width,
    height: slides[0].height,
    bytes: bytes.length,
  }
}

async function writeLongFile(slides: RenderPageSlide[], long: RenderPageLong, options: RenderOptions): Promise<RenderFile> {
  const bytes = dataUrlToBuffer(long.dataUrl)
  if (bytes.length === 0) throw new Error('长图渲染出了空文件')
  return {
    path: await writeOneFile(options, `-long.${EXTENSIONS[options.format === 'jpeg' ? 'jpeg' : 'png']}`, bytes),
    pages: slides.map((slide) => ({ slideId: slide.slideId, name: slide.name })),
    width: long.width,
    height: long.height,
    scale: long.scale,
    bytes: bytes.length,
  }
}

/** Each page's nine squares as files: <baseName>-01-1.png … -01-9.png, in the order Moments posts them. */
async function writeGridFiles(rendered: RenderPageSlide[], options: RenderOptions): Promise<RenderFile[]> {
  const extension = EXTENSIONS[options.format === 'jpeg' ? 'jpeg' : 'png']
  const scale = options.scale ?? 1
  const files: RenderFile[] = []
  for (const [index, slide] of rendered.entries()) {
    if (!slide.tiles || slide.tiles.length !== 9) throw new Error(`页面 ${slide.slideId} 没有切出九宫格`)
    const cells = gridCells(Math.round(slide.width * scale), Math.round(slide.height * scale))
    for (const [tile, dataUrl] of slide.tiles.entries()) {
      const bytes = dataUrlToBuffer(dataUrl)
      if (bytes.length === 0) throw new Error(`页面 ${slide.slideId} 第 ${tile + 1} 格渲染出了空文件`)
      files.push({
        path: await writeOneFile(options, `-${String(index + 1).padStart(2, '0')}-${tile + 1}.${extension}`, bytes),
        slideId: slide.slideId,
        name: slide.name,
        tile: tile + 1,
        width: cells[tile].width,
        height: cells[tile].height,
        bytes: bytes.length,
      })
    }
  }
  return files
}

async function writeResultFiles(
  rendered: Array<RenderPageSlide>,
  order: Array<{ slideId: string; name: string }>,
  options: RenderOptions,
): Promise<RenderFile[]> {
  const bySlideId = new Map(rendered.map((slide) => [slide.slideId, slide]))
  const baseName = sanitizeBaseName(options.baseName)
  const outputDir = path.resolve(options.outputDir)
  await mkdir(outputDir, { recursive: true })
  const files: RenderFile[] = []
  for (let index = 0; index < order.length; index++) {
    const expected = order[index]
    const produced = bySlideId.get(expected.slideId)
    if (!produced) {
      throw new Error(`渲染结果缺少页面 ${expected.slideId}`)
    }
    const fileName = `${baseName}-${String(index + 1).padStart(2, '0')}.${EXTENSIONS[options.format === 'jpeg' ? 'jpeg' : 'png']}`
    const filePath = path.join(outputDir, fileName)
    const bytes = dataUrlToBuffer(produced.dataUrl)
    if (bytes.length === 0) {
      throw new Error(`页面 ${expected.slideId} 渲染出了空文件`)
    }
    await writeFile(filePath, bytes)
    const scale = options.scale ?? 1
    files.push({
      path: filePath,
      slideId: expected.slideId,
      name: produced.name || expected.name,
      width: Math.round(produced.width * scale),
      height: Math.round(produced.height * scale),
      bytes: bytes.length,
    })
  }
  return files
}

/** The built frontend (dist/), built first if it isn't there yet. */
export async function builtFrontendDir(): Promise<string> {
  return resolveFrontend()
}

/** The built render page, served on a loopback port for the duration of `work`. */
async function withRenderPage<T>(work: (port: number) => Promise<T>): Promise<T> {
  const server = await createStaticServer(await resolveFrontend())
  try {
    return await work(server.port)
  } finally {
    await server.close().catch(() => undefined)
  }
}

/** Every slide as the render page measured it, and the web fonts it went without. */
export interface InspectedLayout {
  slides: InspectedSlide[]
  fonts?: FontFallback
}

/** Lay a freeform document out in the render page and measure every slide (nothing is exported). */
export async function inspectLayout(document: FreeformDocument): Promise<InspectedLayout> {
  return withRenderPage(async (port) => {
    const result = await runInBrowser({ document, inspect: true }, port)
    if (!result.inspected) throw new Error('渲染页未返回测量结果')
    return result.fonts ? { slides: result.inspected, fonts: result.fonts } : { slides: result.inspected }
  })
}

export type HtmlImportResult =
  | { ok: true; document: FreeformDocument; notes: HtmlImportNote[]; fonts?: FontFallback }
  | { ok: false; error: string }

/** HTML laid out in the render page and read back as an editable freeform document (src/freeform/htmlImport.ts). */
export async function importHtml(source: string, size: { width?: number; height?: number } = {}): Promise<HtmlImportResult> {
  if (!source.trim()) return { ok: false, error: '缺少 HTML' }
  try {
    return await withRenderPage(async (port) => {
      const result = await runInBrowser({ html: { source, ...size } }, port)
      if (!result.imported) throw new Error('渲染页未返回转换结果')
      const document = normalizeFreeformDocument(result.imported.document)
      if (!document) throw new Error('转换结果没有通过自由画布文档校验')
      return { ok: true as const, document, notes: result.imported.notes, ...(result.fonts ? { fonts: result.fonts } : {}) }
    })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

/** Small JPEGs of a freeform document's pages, without writing any files. */
export async function renderPreviews(document: FreeformDocument): Promise<RenderPreview[]> {
  return withRenderPage(async (port) => {
    const output: RenderPageOutput = { format: 'png', scale: 1, quality: 0.92, long: false, grid: false }
    const { slides } = await renderInBrowser({ document, output }, port)
    return slides.map((slide) => ({ slideId: slide.slideId, name: slide.name, dataUrl: slide.previewDataUrl }))
  })
}

/** Shared plumbing: build check → loopback server → browser → files.
 * `order` pre-declares the expected pages (freeform, slideId-keyed); pass
 * null when the page count is only known after in-browser pagination
 * (markdown) — then the produced slides are written in their own order. */
async function runRender(
  payload: RenderPayload,
  order: Array<{ slideId: string; name: string }> | null,
  options: RenderOptions,
): Promise<RenderResult> {
  if (!options.outputDir || typeof options.outputDir !== 'string') {
    return { ok: false, error: '缺少 outputDir（PNG 输出目录）' }
  }

  let distDir: string
  try {
    distDir = await resolveFrontend()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }

  const server = await createStaticServer(distDir)
  try {
    const { slides: rendered, long, fonts } = await renderInBrowser(payload, server.port, options.serverRender)
    if (rendered.length === 0) {
      return { ok: false, error: '没有可渲染的页面' }
    }
    const expected = order ?? rendered.map((slide) => ({
      slideId: slide.slideId,
      name: slide.name,
    }))
    let files: RenderFile[]
    if (options.format === 'pdf') files = [await writePdfFile(inOrder(rendered, expected), options)]
    else if (options.long && long) files = [await writeLongFile(inOrder(rendered, expected), long, options)]
    else if (options.grid) files = await writeGridFiles(inOrder(rendered, expected), options)
    else files = await writeResultFiles(rendered, expected, options)
    const previews = rendered.map((slide) => ({
      slideId: slide.slideId,
      name: slide.name,
      dataUrl: slide.previewDataUrl,
    }))
    return { ok: true, files, distDir, previews, ...(fonts ? { fonts } : {}) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  } finally {
    await server.close().catch(() => undefined)
  }
}

export async function renderDocument(
  value: unknown,
  options: RenderOptions,
): Promise<RenderResult> {
  const document = normalizeFreeformDocument(value)
  if (!document) {
    return { ok: false, error: '文档未通过自由画布文档校验，已拒绝渲染' }
  }
  const selected = options.slideIds
    ? document.slides.filter((slide) => options.slideIds!.includes(slide.id))
    : document.slides
  if (selected.length === 0) {
    return { ok: false, error: '没有可渲染的页面（slideIds 过滤后为空或不匹配）' }
  }
  if (options.long && options.format === 'pdf') {
    return { ok: false, error: 'long（拼成长图）只用于 png / jpeg；PDF 本来就把每页放在同一个文件里' }
  }
  if (options.grid) {
    if (options.format === 'pdf' || options.long) return { ok: false, error: 'grid（切成九宫格）只用于 png / jpeg 的逐页图片，不能和 PDF 或长图一起用' }
    const uneven = selected.filter((slide) => !isGridPage(slide))
    if (uneven.length > 0) {
      return { ok: false, error: `九宫格只切正方形的页面：${uneven.map((slide) => `${slide.name}（${slide.width}×${slide.height}）`).join('、')} 不是正方形；用 slideIds 只选正方形的页，或先把页面改成正方形（如 3240×3240）` }
    }
  }
  const order = selected.map((slide) => ({ slideId: slide.id, name: slide.name }))
  const output = {
    // A PDF is assembled here from JPEG pages.
    format: options.format === 'jpeg' || options.format === 'pdf' ? 'jpeg' as const : 'png' as const,
    scale: options.scale === 2 ? 2 : 1,
    quality: options.quality ?? 0.92,
    long: options.long === true,
    grid: options.grid === true,
  }
  // Only the pages asked for, so a long image or PDF holds just those.
  const shown: FreeformDocument = { ...document, slides: selected, activeSlideId: selected[0].id }
  return runRender({ document: shown, output }, order, options)
}

export async function renderMarkdownDocument(
  value: unknown,
  options: Omit<RenderOptions, 'slideIds'>,
): Promise<RenderResult> {
  if (!isMarkdownDocument(value)) {
    return {
      ok: false,
      error: '文档未通过 Markdown 文档校验：需要 source、platformId、themeId、fontFamily、profile、radius',
    }
  }
  // Page count is only known after in-browser pagination: write whatever
  // pages the render page produced, in produced order.
  return runRender({ markdown: value, maxPages: options.maxPages }, null, options)
}

export interface CutoutOptions {
  src: string
  mode?: CutoutMode
  model?: CutoutModelId
  tolerance?: number
  feather?: number
  trim?: boolean
  outlineWidth?: number
  outlineColor?: string
  edgeFade?: EdgeFadeDirection
  edgeFadeStrength?: number
  maxEdge?: number
  outputPath?: string
  distDir?: string
}

export interface AnalyzeImageOptions {
  src: string
  detectSubject?: boolean
  model?: CutoutModelId
  distDir?: string
}

export type AnalyzeImageRenderResult =
  | ({ ok: true } & ImageAnalysisResult)
  | { ok: false; error: string }

export type CutoutRenderResult =
  | {
    ok: true
    dataUrl: string
    previewDataUrl: string
    width: number
    height: number
    modeUsed: 'solid' | 'ai' | 'passthrough' | 'external-api'
    modelUsed?: CutoutModelId
    trimmed: boolean
    hasTransparency: boolean
    path?: string
    bytes?: number
  }
  | { ok: false; error: string }

async function callExternalRemoveBg(src: string, endpoint: string, apiKey?: string): Promise<string> {
  let bytes: Uint8Array
  let mime = 'image/png'
  if (src.startsWith('data:')) {
    const match = /^data:([^;,]+);base64,(.+)$/i.exec(src)
    if (!match) throw new Error('外部抠图仅支持 Base64 data URL 或 HTTP 图片地址')
    mime = match[1]
    bytes = Buffer.from(match[2], 'base64')
  } else {
    const res = await fetch(src)
    if (!res.ok) throw new Error(`拉取待抠图源图片失败（HTTP ${res.status}）`)
    mime = res.headers.get('content-type')?.split(';')[0] || 'image/png'
    bytes = new Uint8Array(await res.arrayBuffer())
  }
  const form = new FormData()
  const ext = mime.includes('jpeg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png'
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  form.append('image_file', new Blob([copy.buffer], { type: mime }), `input.${ext}`)
  const headers: Record<string, string> = {}
  if (apiKey) headers['X-Api-Key'] = apiKey
  const res = await fetch(endpoint, { method: 'POST', headers, body: form })
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200)
    throw new Error(`外部抠图接口返回 HTTP ${res.status}${detail ? `：${detail}` : ''}`)
  }
  const outBytes = Buffer.from(await res.arrayBuffer())
  return `data:image/png;base64,${outBytes.toString('base64')}`
}

/**
 * Remove background from an image (solid-color 0 MB instant flood-fill, lazy
 * Apache-2.0 ONNX u2netp/MODNet cached on disk, or optional external API).
 */
export async function cutoutImage(options: CutoutOptions): Promise<CutoutRenderResult> {
  let distDir: string
  try {
    distDir = options.distDir ? path.resolve(options.distDir) : await resolveFrontend()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }

  let workingSrc = options.src
  let usedExternalApi = false
  const externalUrl = process.env.DINGCARD_REMOVE_BG_URL?.trim()
  if (externalUrl && options.mode !== 'solid' && options.mode !== 'none') {
    try {
      workingSrc = await callExternalRemoveBg(
        options.src,
        externalUrl,
        process.env.DINGCARD_REMOVE_BG_KEY?.trim() || undefined,
      )
      usedExternalApi = true
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  const server = await createStaticServer(distDir, { handle: createCutoutAssetHandler() })
  try {
    const envCfg = cutoutRuntimeEnvConfig()
    const localOrigin = `http://127.0.0.1:${server.port}`
    const config: CutoutRuntimeConfig = {
      ortBaseUrl: `${localOrigin}/__cutout_ort__/`,
      modelUrls: {
        hd: [`${localOrigin}/__cutout_model__/hd`, ...(envCfg.modelUrls?.hd ?? [])],
        general: [`${localOrigin}/__cutout_model__/general`, ...(envCfg.modelUrls?.general ?? [])],
        portrait: [`${localOrigin}/__cutout_model__/portrait`, ...(envCfg.modelUrls?.portrait ?? [])],
      },
    }
    const payload: RenderPayload = {
      cutout: {
        src: workingSrc,
        mode: usedExternalApi ? 'auto' : (options.mode ?? 'auto'),
        model: options.model ?? 'hd',
        tolerance: options.tolerance,
        feather: options.feather,
        trim: options.trim ?? (options.mode !== 'none'),
        outlineWidth: options.outlineWidth ?? 0,
        outlineColor: options.outlineColor ?? '#ffffff',
        edgeFade: options.edgeFade,
        edgeFadeStrength: options.edgeFadeStrength,
        maxEdge: options.maxEdge ?? 1800,
        config,
      },
    }
    const result = await runInBrowser(payload, server.port)
    if (!result.cutout) return { ok: false, error: '渲染页未返回抠图结果' }
    const cutout = result.cutout
    let writtenPath: string | undefined
    let writtenBytes: number | undefined
    if (options.outputPath?.trim()) {
      const target = path.resolve(options.outputPath.trim())
      await mkdir(path.dirname(target), { recursive: true })
      const pngBytes = dataUrlToBuffer(cutout.dataUrl)
      await writeFile(target, pngBytes)
      writtenPath = target
      writtenBytes = pngBytes.byteLength
    }
    return {
      ok: true,
      dataUrl: cutout.dataUrl,
      previewDataUrl: cutout.previewDataUrl,
      width: cutout.width,
      height: cutout.height,
      modeUsed: usedExternalApi ? 'external-api' : cutout.modeUsed,
      ...(cutout.modelUsed && !usedExternalApi ? { modelUsed: cutout.modelUsed } : {}),
      trimmed: cutout.trimmed,
      hasTransparency: cutout.hasTransparency,
      ...(writtenPath ? { path: writtenPath, bytes: writtenBytes } : {}),
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  } finally {
    await server.close().catch(() => undefined)
  }
}

/**
 * Inspect an image's visual properties: dominant palette + WCAG light/dark themes,
 * subject bounding box + focal point, and ranked negative-space safe text zones.
 */
export async function analyzeImage(options: AnalyzeImageOptions): Promise<AnalyzeImageRenderResult> {
  let distDir: string
  try {
    distDir = options.distDir ? path.resolve(options.distDir) : await resolveFrontend()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }

  const server = await createStaticServer(distDir, { handle: createCutoutAssetHandler() })
  try {
    const envCfg = cutoutRuntimeEnvConfig()
    const localOrigin = `http://127.0.0.1:${server.port}`
    const config: CutoutRuntimeConfig = {
      ortBaseUrl: `${localOrigin}/__cutout_ort__/`,
      modelUrls: {
        hd: [`${localOrigin}/__cutout_model__/hd`, ...(envCfg.modelUrls?.hd ?? [])],
        general: [`${localOrigin}/__cutout_model__/general`, ...(envCfg.modelUrls?.general ?? [])],
        portrait: [`${localOrigin}/__cutout_model__/portrait`, ...(envCfg.modelUrls?.portrait ?? [])],
      },
    }
    const payload: RenderPayload = {
      analyze: {
        src: options.src,
        detectSubject: options.detectSubject ?? true,
        model: options.model ?? 'general',
        config,
      },
    }
    const result = await runInBrowser(payload, server.port)
    if (!result.analysis) return { ok: false, error: '渲染页未返回视觉分析结果' }
    return { ok: true, ...result.analysis }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  } finally {
    await server.close().catch(() => undefined)
  }
}
