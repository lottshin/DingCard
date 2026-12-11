// Headless render entry — the automation counterpart of the editor's export.
//
// A driver (Playwright, via the dingcard-mcp package) injects a payload
// BEFORE this module runs:
//
//   window.__DINGCARD_RENDER__ = { document: <FreeformDocument JSON> }
//     → renders every slide through the same artboard markup and export
//       pipeline the freeform editor uses (presentation-only scene nodes,
//       framed-image readiness wait, character-subset font embedding,
//       html-to-image to a canvas at pixelRatio 1, encoded as PNG).
//
//   window.__DINGCARD_RENDER__ = { markdown: <MarkdownCardDocument JSON> }
//     → renders the markdown workspace's card pipeline: register embedded
//       images, parseBlocks, DOM-measured pagination, per-page Card with the
//       platform chrome, html-to-image toPng at pixelRatio 3 — identical to
//       the workspace's own export.
//
// Both paths write PNG data URLs back, each with a small JPEG preview a
// client can show to the model that made the document:
//
//   window.__DINGCARD_RENDER_RESULT__ =
//     | { ok: true; slides: Array<{ slideId; name; width; height; dataUrl; previewDataUrl }> }
//     | { ok: false; error: string }
//
//   window.__DINGCARD_RENDER__ = { document, output: { format, scale, quality, long, grid } }
//     → the same, as PNG or JPEG (on white) at `scale` times the page size;
//       with `long`, every page also goes into one tall picture, written
//       back as `long: { dataUrl, width, height, scale }` (the scale drops
//       when the pages wouldn't fit one canvas).
//
//   window.__DINGCARD_RENDER__ = { document, inspect: true }
//     → mounts every slide the same way but exports nothing: it measures the
//       laid-out page instead (each node's box, each text's lines, whether
//       the words overflow their box and the size at which they would fit,
//       where each path's drawing lands in its box, and on a picture
//       background the colour behind each text) and writes
//       { ok: true; inspected: InspectedSlide[] }.
//
//   window.__DINGCARD_RENDER__ = { html: { source, width?, height? } }
//     → lays the HTML out in a sandboxed frame and reads it back as an
//       editable freeform document (htmlImportRun.ts), written as
//       { ok: true; imported: { document, notes } }.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { toCanvas, toPng } from 'html-to-image'
import { FreeformPageBackground } from '../freeform/FreeformPageBackground'
import { FreeformSceneNodeView } from '../freeform/FreeformSceneNodeView'
import { waitForFramedImages } from '../freeform/imageReadiness'
import { buildFreeformFontCSS, collectFreeformFontRequests } from '../freeform/fontRequests'
import { normalizeFreeformDocument } from '../freeform/sceneDocument'
import { slideBackgroundToCss } from '../freeform/paint'
import { inspectArtboard, type InspectedSlide } from '../freeform/layoutInspect'
import type { FreeformDocument } from '../freeform/types'
import { isMarkdownDocument, type MarkdownCardDocument } from '../drafts'
import { parseBlocks } from '../markdown'
import { overflowMessage, paginateWhenImagesSettled, type Page } from '../paginate'
import { Card } from '../Card'
import { buildFontEmbedPlanCSS } from '../fontEmbed'
import { markdownFontPlan, markdownRunningTitle } from '../markdownLooks'
import { PLATFORMS, buildConfig, cardVars, resolveTheme } from '../theme'
import { store } from '../storage'
import { createLongImage, longImageScale } from '../exportLongImage'
import { sliceIntoGrid } from '../exportGrid'
import { onWhite } from '../exportOpaque'
import type { HtmlImportNote } from '../freeform/htmlImport'
import { runHtmlImport, type HtmlImportPayload } from './htmlImportRun'
import type { CutoutModelId, CutoutMode, CutoutRuntimeConfig } from '../freeform/imageCutoutAi'
import type { EdgeFadeDirection } from '../freeform/imageCutout'
import type { ImageAnalysisResult } from '../freeform/imageAnalyze'
import '../styles.css'

/** How a freeform document's pages are written out. */
interface RenderOutput {
  format: 'png' | 'jpeg'
  /** Pixel ratio: 1 renders each page at its own size. */
  scale: number
  /** JPEG quality, 0–1. */
  quality: number
  /** Also stack every page into one tall picture. */
  long: boolean
  /** Also cut each (square) page into its nine squares, for WeChat Moments. */
  grid: boolean
}

interface CutoutPayload {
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

interface AnalyzePayload {
  src: string
  detectSubject?: boolean
  model?: CutoutModelId
  preferChinaMirror?: boolean
  config?: CutoutRuntimeConfig
}

interface CutoutPageResult {
  dataUrl: string
  previewDataUrl: string
  width: number
  height: number
  modeUsed: 'solid' | 'ai' | 'passthrough'
  modelUsed?: CutoutModelId
  trimmed: boolean
  hasTransparency: boolean
}

interface RenderPayload {
  document?: unknown
  maxPages?: number
  markdown?: unknown
  html?: HtmlImportPayload
  cutout?: CutoutPayload
  analyze?: AnalyzePayload
  inspect?: boolean
  output?: Partial<RenderOutput>
}

const DEFAULT_OUTPUT: RenderOutput = { format: 'png', scale: 1, quality: 0.92, long: false, grid: false }

function renderOutputOf(value: Partial<RenderOutput> | undefined): RenderOutput {
  return {
    format: value?.format === 'jpeg' ? 'jpeg' : 'png',
    scale: value?.scale === 2 ? 2 : 1,
    quality: typeof value?.quality === 'number' && value.quality >= 0.5 && value.quality <= 1 ? value.quality : DEFAULT_OUTPUT.quality,
    long: value?.long === true,
    grid: value?.grid === true,
  }
}

interface RenderedSlide {
  slideId: string
  name: string
  width: number
  height: number
  dataUrl: string
  previewDataUrl: string
  /** With `grid`: the page's nine squares, left to right, top to bottom. */
  tiles?: string[]
}

export type { InspectedSlide }

export type RenderResult =
  | { ok: true; slides: RenderedSlide[]; long?: { dataUrl: string; width: number; height: number; scale: number } }
  | { ok: true; inspected: InspectedSlide[] }
  | { ok: true; imported: { document: FreeformDocument; notes: HtmlImportNote[] } }
  | { ok: true; cutout: CutoutPageResult }
  | { ok: true; analysis: ImageAnalysisResult }
  | { ok: false; error: string }

const EXPORT_IMAGE_WAIT_MS = 3_500

declare global {
  interface Window {
    __DINGCARD_RENDER__?: RenderPayload
    __DINGCARD_RENDER_RESULT__?: RenderResult
  }
}

function writeResult(result: RenderResult): void {
  window.__DINGCARD_RENDER_RESULT__ = result
}

const PREVIEW_WIDTH = 432

/** A small JPEG of an exported page, for a client to show its model. */
async function previewOf(dataUrl: string, width: number, height: number): Promise<string> {
  const image = new Image()
  image.src = dataUrl
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = PREVIEW_WIDTH
  canvas.height = Math.max(1, Math.round((height / width) * PREVIEW_WIDTH))
  const context = canvas.getContext('2d')
  if (!context) return dataUrl
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.82)
}

/** Checkerboard-backed JPEG preview so transparent cutouts and white borders stay visible. */
async function cutoutPreviewOf(dataUrl: string, width: number, height: number): Promise<string> {
  const image = new Image()
  image.src = dataUrl
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = PREVIEW_WIDTH
  canvas.height = Math.max(1, Math.round((height / width) * PREVIEW_WIDTH))
  const context = canvas.getContext('2d')
  if (!context) return dataUrl
  const tile = 16
  for (let y = 0; y < canvas.height; y += tile) {
    for (let x = 0; x < canvas.width; x += tile) {
      context.fillStyle = ((x / tile + y / tile) & 1) === 0 ? '#f3f4f6' : '#dfe3e8'
      context.fillRect(x, y, tile, tile)
    }
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.84)
}

function waitForDoubleFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  })
}

/**
 * Best-effort wait for plain markdown card images. The workspace export does
 * not wait at all (the preview has already loaded them); here we wait up to
 * the timeout, then export whatever state the images are in — matching the
 * UI rather than failing a document the UI would export.
 */
function waitForCardImages(root: HTMLElement, timeoutMs: number): Promise<void> {
  const deadline = performance.now() + timeoutMs
  const tick = (resolve: () => void): void => {
    const images = Array.from(root.querySelectorAll('img'))
    if (images.every((img) => img.complete) || performance.now() >= deadline) {
      resolve()
      return
    }
    setTimeout(() => tick(resolve), 50)
  }
  return new Promise(tick)
}

function RenderApp({ document: doc, inspect, output }: { document: FreeformDocument; inspect: boolean; output: RenderOutput }) {
  const [index, setIndex] = useState(0)
  const artboardRef = useRef<HTMLDivElement>(null)
  const startedRef = useRef(false)

  const slide = doc.slides[Math.min(index, doc.slides.length - 1)]

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    void (async () => {
      try {
        const fontCSS = await buildFreeformFontCSS(collectFreeformFontRequests(doc.slides))
        if (inspect) {
          // Lay the words out in the fonts the export embeds.
          const style = document.createElement('style')
          style.textContent = fontCSS
          document.head.appendChild(style)
          await document.fonts.ready
          const inspected: InspectedSlide[] = []
          for (let i = 0; i < doc.slides.length; i++) {
            setIndex(i)
            await waitForDoubleFrame()
            const artboard = artboardRef.current
            if (!artboard) throw new Error('render artboard missing')
            const imageWait = await waitForFramedImages(artboard, { timeoutMs: EXPORT_IMAGE_WAIT_MS })
            await waitForDoubleFrame()
            inspected.push(inspectArtboard(
              artboard,
              doc.slides[i].id,
              imageWait.ok ? null : imageWait.reason === 'timeout' ? '图片加载超时' : '图片加载失败',
            ))
          }
          writeResult({ ok: true, inspected })
          return
        }
        const slides: RenderedSlide[] = []
        const jpeg = output.format === 'jpeg'
        const longScale = output.long ? longImageScale(doc.slides, output.scale) : null
        if (output.long && longScale === null) throw new Error('页面太多，拼不成一张长图（最长 32000 像素），请分批渲染')
        const long = longScale === null ? null : createLongImage(doc.slides, longScale, jpeg ? '#ffffff' : undefined)
        // Sequential slide rendering, mirroring the editor's ZIP export: one
        // artboard, one slide mounted at a time, one picture per slide.
        for (let i = 0; i < doc.slides.length; i++) {
          setIndex(i)
          const current = doc.slides[i]
          // Let React commit the slide before waiting on its images.
          await waitForDoubleFrame()
          const artboard = artboardRef.current
          if (!artboard) throw new Error('render artboard missing')
          const imageWait = await waitForFramedImages(artboard, {
            timeoutMs: EXPORT_IMAGE_WAIT_MS,
          })
          if (!imageWait.ok) {
            throw new Error(imageWait.reason === 'timeout'
              ? '图片加载超时，渲染已取消'
              : '图片加载失败，渲染已取消')
          }
          await waitForDoubleFrame()
          // JPEG has no alpha channel: set on white, as the editor's JPG export does.
          const draw = async (pixelRatio: number) => {
            const picture = await toCanvas(artboard, {
              pixelRatio,
              width: current.width,
              height: current.height,
              fontEmbedCSS: fontCSS,
            })
            return jpeg ? onWhite(picture) : picture
          }
          const canvas = await draw(output.scale)
          const encode = (picture: HTMLCanvasElement) => jpeg ? picture.toDataURL('image/jpeg', output.quality) : picture.toDataURL('image/png')
          const dataUrl = encode(canvas)
          if (long && longScale !== null) long.draw(i, longScale === output.scale ? canvas : await draw(longScale))
          slides.push({
            slideId: current.id,
            name: current.name,
            width: current.width,
            height: current.height,
            dataUrl,
            previewDataUrl: await previewOf(dataUrl, current.width, current.height),
            ...(output.grid ? { tiles: sliceIntoGrid(canvas).map(encode) } : {}),
          })
        }
        writeResult({
          ok: true,
          slides,
          ...(long && longScale !== null
            ? {
                long: {
                  dataUrl: jpeg ? long.canvas.toDataURL('image/jpeg', output.quality) : long.canvas.toDataURL('image/png'),
                  width: long.canvas.width,
                  height: long.canvas.height,
                  scale: longScale,
                },
              }
            : {}),
        })
      } catch (error) {
        writeResult({
          ok: false,
          error: error instanceof Error && error.message.trim()
            ? error.message
            : '渲染失败',
        })
      }
    })()
  }, [doc, inspect])

  return (
    <div
      className="dingcard-render-stage"
      style={{ position: 'relative', margin: 0, padding: 0 }}
    >
      <div
        ref={artboardRef}
        className="freeform-artboard"
        style={{
          width: slide.width,
          height: slide.height,
          background: slideBackgroundToCss(slide.background),
        }}
      >
        <div className="freeform-artwork-clip">
          <FreeformPageBackground slide={slide} presentationOnly />
          <FreeformSceneNodeView
            nodes={slide.nodes}
            slideId={slide.id}
            presentationOnly
            activeParentPath={[]}
            selectedPaths={[]}
            onNodePointerDown={() => undefined}
            onNodeDoubleClick={() => undefined}
            onTextChange={() => undefined}
            onTextFocus={() => undefined}
          />
        </div>
      </div>
    </div>
  )
}

function MarkdownRenderApp({ markdown, maxPages }: { markdown: MarkdownCardDocument; maxPages?: number }) {
  const [pages, setPages] = useState<Page[] | null>(null)
  const [index, setIndex] = useState(0)
  const cardRef = useRef<HTMLDivElement>(null)
  const startedRef = useRef(false)

  const platform = PLATFORMS.find((candidate) => candidate.id === markdown.platformId) ?? PLATFORMS[0]
  const theme = resolveTheme(markdown.themeId)
  // One config for the page's life: the pagination effect below depends on
  // it, and a new object on every render would lay the article out again
  // after every render — while the export is walking the pages.
  const config = useMemo(
    () => buildConfig(platform, theme, markdown.fontFamily),
    [platform, theme, markdown.fontFamily],
  )
  // Same CSS variable set the workspace mounts around the Card, so the Card
  // renders with identical dimensions, colors, typography, and radius.
  const cssVars = cardVars(config, markdown.radius) as CSSProperties

  // Images must be registered (img:<id> → data URL) BEFORE parseBlocks: the
  // marked image renderer resolves refs while producing block HTML. And
  // paginate() measures real DOM nodes, so it runs after React commits —
  // never during render (same rule the workspace follows).
  useEffect(() => {
    if (markdown.images) {
      for (const [ref, url] of Object.entries(markdown.images)) {
        store.images.register(ref, url)
      }
    }
    // The pictures are awaited first, so the pages are measured around the
    // space they really take. A block taller than any page (it could be
    // neither cut nor shrunk) would be clipped on its card: the client gets
    // an error naming it instead of pages that quietly lose it.
    let cancelled = false
    const blocks = parseBlocks(markdown.source)
    void paginateWhenImagesSettled(blocks, config, markdown.profile.headerFirstPageOnly, maxPages).then((next) => {
      if (cancelled) return
      const clipped = next.findIndex((candidate) => candidate.overflow)
      if (clipped >= 0) {
        writeResult({ ok: false, error: overflowMessage(clipped + 1, next[clipped].overflow!) })
        return
      }
      setPages(next)
    }).catch((error: Error) => { if (!cancelled) writeResult({ ok: false, error: error.message }) })
    return () => {
      cancelled = true
    }
  }, [markdown, config, maxPages])

  const page = pages ? pages[Math.min(index, pages.length - 1)] : null

  useEffect(() => {
    if (startedRef.current || pages === null) return
    startedRef.current = true

    void (async () => {
      try {
        let fontCSS: string | undefined
        try {
          fontCSS = await buildFontEmbedPlanCSS(markdownFontPlan(config.look, markdown.source, markdown.fontFamily))
        } catch {
          fontCSS = undefined // fall back to no explicit embed rather than failing
        }
        const slides: RenderedSlide[] = []
        for (let i = 0; i < pages.length; i++) {
          setIndex(i)
          await waitForDoubleFrame()
          const card = cardRef.current
          if (!card) throw new Error('render card missing')
          await waitForCardImages(card, EXPORT_IMAGE_WAIT_MS)
          const dataUrl = await toPng(card, {
            pixelRatio: 3,
            width: config.width,
            height: config.height,
            fontEmbedCSS: fontCSS,
            // Keep the in-preview drag handles out of the exported PNG.
            filter: (element) =>
              !(element instanceof HTMLElement && element.classList.contains('img-handle')),
          })
          if (!dataUrl) throw new Error('页面导出失败')
          slides.push({
            slideId: `page-${i + 1}`,
            name: `第 ${i + 1} 页`,
            width: config.width * 3,
            height: config.height * 3,
            dataUrl,
            previewDataUrl: await previewOf(dataUrl, config.width, config.height),
          })
        }
        writeResult({ ok: true, slides })
      } catch (error) {
        writeResult({
          ok: false,
          error: error instanceof Error && error.message.trim()
            ? error.message
            : '渲染失败',
        })
      }
    })()
  }, [markdown, pages, config])

  return (
    <div
      className="dingcard-render-stage"
      style={{ position: 'relative', margin: 0, padding: 0, ...cssVars }}
    >
      {page && (
        <Card
          ref={cardRef}
          config={config}
          profile={markdown.profile}
          pageIndex={Math.min(index, pages!.length - 1)}
          pageCount={pages!.length}
          pageRole={page.role}
          showHeader={!markdown.profile.headerFirstPageOnly || index === 0}
          html={page.blocks.map((block) => block.html).join('')}
          title={markdownRunningTitle(markdown.source)}
        />
      )}
    </div>
  )
}

const payload = window.__DINGCARD_RENDER__

if (!payload || typeof payload !== 'object') {
  writeResult({ ok: false, error: '缺少渲染数据（window.__DINGCARD_RENDER__）' })
} else if (payload.cutout !== undefined) {
  const cutoutPayload = payload.cutout
  import('../freeform/imageCutoutAi')
    .then(({ runImageCutout }) => runImageCutout(cutoutPayload.src, cutoutPayload))
    .then(async (result) => {
      const previewDataUrl = await cutoutPreviewOf(result.dataUrl, result.width, result.height)
      writeResult({ ok: true, cutout: { ...result, previewDataUrl } })
    })
    .catch((error: unknown) => writeResult({ ok: false, error: error instanceof Error ? error.message : String(error) }))
} else if (payload.analyze !== undefined) {
  const analyzePayload = payload.analyze
  import('../freeform/imageAnalyze')
    .then(({ runImageAnalysis }) => runImageAnalysis(analyzePayload.src, analyzePayload))
    .then((analysis) => writeResult({ ok: true, analysis }))
    .catch((error: unknown) => writeResult({ ok: false, error: error instanceof Error ? error.message : String(error) }))
} else if (payload.html !== undefined) {
  runHtmlImport(payload.html).then(
    (outcome) => writeResult(outcome.ok ? { ok: true, imported: { document: outcome.document, notes: outcome.notes } } : outcome),
    (error: unknown) => writeResult({ ok: false, error: error instanceof Error ? error.message : String(error) }),
  )
} else if (payload.markdown !== undefined) {
  const markdown = isMarkdownDocument(payload.markdown)
    ? payload.markdown
    : null
  if (!markdown) {
    writeResult({ ok: false, error: '文档未通过 Markdown 文档校验（缺少 source/platformId/themeId/fontFamily/profile/radius）' })
  } else {
    createRoot(document.getElementById('root')!).render(
      <MarkdownRenderApp markdown={markdown} maxPages={payload.maxPages} />,
    )
  }
} else {
  const doc = normalizeFreeformDocument(payload.document)
  if (!doc) {
    writeResult({ ok: false, error: '文档未通过自由画布文档校验' })
  } else {
    createRoot(document.getElementById('root')!).render(
      <RenderApp document={doc} inspect={payload.inspect === true} output={renderOutputOf(payload.output)} />,
    )
  }
}
