// dingcard-mcp — MCP server exposing DingCard's freeform document model,
// template registry, reducer, and headless PNG rendering to AI clients.
//
// Protocol: stdio. All diagnostics go to stderr; stdout is JSON-RPC only.

import path from 'node:path'
import { realpathSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { version as packageVersion } from '../package.json'
import { MAX_FREEFORM_SLIDES } from '../../src/freeform/constants'
import { FREEFORM_DOCUMENT_VERSION } from '../../src/freeform/types'
import type { FreeformDocument, FreeformSceneNode, FreeformSlide } from '../../src/freeform/types'
import { createDefaultImageFraming } from '../../src/freeform/imageFraming'
import {
  ACTIONS_SCHEMA_HINT,
  DOCUMENT_GUIDE_POINTER,
  DOCUMENT_SCHEMA_HINT,
  FREEFORM_NODE_TYPES,
  GUIDE_IDS,
  GUIDE_SECTIONS,
  GUIDE_TOPICS,
  MAX_PREVIEWS,
  assertNoMissingNodeType,
} from './guides'
import { registerDingcardPrompts } from './prompts'
import { composeDeck } from './core/compose'
import { applyActions, inspectDocument, validateDocument } from './core/document'
import { DocumentStore, expandPath, resolveDocumentInput, documentRoot, exportDocument, type DocumentInput, type StoredDocument } from './core/documents'
import { absolutizeRootRelativeImages, embedLocalHtmlImages, embedLocalImages, embedLocalImageSource } from './core/localImages'
import { listDecorations, placeDecorations } from './core/decorations'
import { iconCatalogue, listIcons } from './core/icons'
import { createDocumentFromOutline } from './core/outline'
import { composePoster } from './core/poster'
import { listCollages } from './core/collages'
import { listMockups } from './core/mockups'
import { serverClientFromEnv } from './core/serverClient'
import { importStockImage, searchStockImages } from './core/stock'
import { listFilterPresets, listImageMasks, listShadowPresets, listStyles, listTextStyles } from './core/styles'
import { instantiateTemplate, listTemplates, templateCards, templateDetails, templatePages } from './core/templates'
import { checkDocument } from './render/check'
import { handOff, openInBrowser } from './render/handoff'
import { analyzeImage, closeSharedBrowser, cutoutImage, importHtml, renderDocument, renderMarkdownDocument, renderPreviews, type RenderPreview, type RenderResult } from './render/renderer'

export { FREEFORM_NODE_TYPES, assertNoMissingNodeType }

// Answers are read by a model, not a person, so they carry no indentation:
// two-space indents were four tenths of a long answer.
function jsonResult(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] }
}

/** A render result as text plus the pages as small images, so the model can look at what it made. */
function renderResult(result: RenderResult, previews: boolean) {
  if (!result.ok) return jsonResult(result)
  const { previews: pages, ...rest } = result
  if (!previews) return jsonResult(rest)
  return withPreviews(rest, pages)
}

/** An answer as text with the pages after it as small JPEGs. */
function withPreviews(value: Record<string, unknown>, pages: readonly RenderPreview[]) {
  const shown = pages.slice(0, MAX_PREVIEWS)
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({
          ...value,
          previews: `${shown.length} page thumbnail(s) attached in order${pages.length > shown.length ? ` (${pages.length - shown.length} more omitted)` : ''}.`,
        }),
      },
      ...shown.map((page) => ({
        type: 'image' as const,
        data: page.dataUrl.slice(page.dataUrl.indexOf(',') + 1),
        mimeType: 'image/jpeg',
      })),
    ],
  }
}

function errorResult(error: unknown) {
  const message = error instanceof Error && error.message.trim()
    ? error.message
    : typeof error === 'string' && error.trim()
      ? error
      : 'Unknown error'
  return { content: [{ type: 'text' as const, text: message }], isError: true as const }
}

/**
 * Pages into a document with slide/insert: after a page (the last one when
 * none is named) or in place of one. Says where they went, or why not.
 */
function insertPages(
  document: FreeformDocument,
  slides: FreeformSlide[],
  where: { afterSlideId?: string; replaceSlideId?: string },
): { ok: true; document: FreeformDocument; added: Array<{ slideId: string; name: string; page: number; width: number; height: number }> } | { ok: false; error: string } {
  const anchor = where.replaceSlideId ?? where.afterSlideId
  if (anchor !== undefined && !document.slides.some((slide) => slide.id === anchor)) {
    return { ok: false, error: `Slide "${anchor}" not found (call inspect_document to list slide ids)` }
  }
  const applied = applyActions(document, [{
    type: 'slide/insert',
    slides,
    ...(where.replaceSlideId !== undefined
      ? { replaceSlideId: where.replaceSlideId }
      : { afterSlideId: where.afterSlideId ?? document.slides[document.slides.length - 1].id }),
  }])
  if (!applied.ok) return applied
  if (!applied.changes[0]) return { ok: false, error: `Cannot insert slides: a document holds at most ${MAX_FREEFORM_SLIDES} pages` }
  const ids = new Set(slides.map((slide) => slide.id))
  return {
    ok: true,
    document: applied.document,
    added: applied.document.slides.flatMap((slide, index) => (
      ids.has(slide.id) ? [{ slideId: slide.id, name: slide.name, page: index + 1, width: slide.width, height: slide.height }] : []
    )),
  }
}

// The page shape of create_document_from_content, used for every page and the ending.
// zod 4 writes a schema used twice out in full in tools/list unless it has an id; with
// one, both places point at #/definitions/deckPage.
const pageSchema = z.object({
  title: z.string().describe('Slide title'),
  body: z.string().optional().describe('Body paragraph'),
  points: z.array(z.string()).optional().describe('Bullet points ("Label: detail" splits into 2 lines)'),
  quote: z.string().optional().describe('Quote ("quote — author" places author below)'),
  templateId: z.string().optional().describe('Override deck template id for this slide'),
  layout: z.enum(['section', 'statement', 'list', 'data']).optional().describe('Layout variant; auto-selected when omitted'),
  chart: z.object({
    kind: z.enum(['bar', 'ring', 'line', 'radar']).describe('Chart kind'),
    labels: z.array(z.string()).min(1).describe('1–12 category labels (1–24 chars each)'),
    series: z.array(z.object({
      name: z.string().optional().describe('Series name (<=12 chars)'),
      values: z.array(z.number()).describe('Values matching labels length'),
      color: z.string().optional().describe('#RRGGBB override'),
    })).min(1).describe('1–3 data series'),
  }).optional().describe('Optional chart for this slide'),
  table: z.object({
    header: z.array(z.string()).optional().describe('Optional header row'),
    rows: z.array(z.array(z.string())).min(1).describe('Data rows (<=12 rows, <=6 cols, <=24 chars/cell)'),
  }).optional().describe('Optional table for this slide'),
  timeline: z.array(z.object({
    label: z.string().optional().describe('Step/date label (1–12 chars)'),
    text: z.string().describe('Entry text (1–48 chars)'),
  })).min(2).optional().describe('Optional 2–8 step timeline'),
  progress: z.object({
    value: z.number().describe('Progress 0–100 (<=1 decimal)'),
    label: z.string().optional().describe('Goal label (1–12 chars)'),
  }).optional().describe('Optional progress bar/ring'),
}).meta({ id: 'deckPage' })

const SERVER_INSTRUCTIONS = [
  'DingCard builds editable visual designs (social card decks, single-page posters, Markdown cards, and custom layered graphics) that export to PNG/JPEG/PDF and open in the browser editor.',
  'Workflow:',
  '1. For multi-page decks or posters, start with list_templates (supports Chinese and English style/use keywords), inspect shortlisted ids, then call create_document_from_content, create_poster_from_content, or create_document_from_outline.',
  '2. For photo-backed designs, call analyze_image first to get WCAG light/dark palettes, subject focalPoint, and cleanest safeZones (recommendedInk + needsScrim); for depth-layered commercial posters & multi-size campaigns, read get_guide("layered-poster"); for bespoke layouts, read get_guide("html-import") or get_guide("document-model") before create_document_from_html or validate_document.',
  '3. For freeform documents, always run check_document(fix: true) and render_document (inspecting thumbnails) before delivering; for Markdown cards, use render_markdown.',
].join('\n')

/** Build a dingcard MCP server with all tools, resources, and prompts registered. */
export function createDingcardServer(root = documentRoot()): McpServer {
  const server = new McpServer(
    {
      name: 'dingcard-mcp',
      version: packageVersion,
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    },
  )
  const documents = new DocumentStore()

  const documentInput = {
    documentId: z.string().optional().describe('Document handle (recommended)'),
    document: z.unknown().optional().describe(`Freeform v${FREEFORM_DOCUMENT_VERSION} JSON`),
    documentPath: z.string().optional().describe('JSON in DINGCARD_DOCUMENT_DIR'),
  }
  const includeDocument = z.boolean().optional().describe('Return full document JSON (default false)')

  /** A tool's document, validated, with its pictures on disk embedded; or why not. */
  const documentFor = async (input: DocumentInput) => {
    const resolved = await resolveDocumentInput(input, documents, root)
    if (!resolved.ok) return resolved
    const validated = validateDocument(resolved.value)
    if (!validated.ok) return validated
    const embedded = await embedLocalImages(validated.document, resolved.baseDir)
    if (!embedded.ok) return embedded
    return { ok: true as const, document: embedded.document, documentId: resolved.documentId, baseDir: resolved.baseDir }
  }
  /** Keep what a tool made or changed: in place when it came by id, else under a new id. */
  const keep = (document: FreeformDocument, documentId: string | null): StoredDocument =>
    documentId ? documents.update(documentId, document) : documents.add(document)
  /** The part of an answer naming the kept document, with the whole document if asked for. */
  const handleOf = (stored: StoredDocument, withDocument: boolean | undefined) => ({
    documentId: stored.documentId,
    version: stored.version,
    ...(withDocument ? { document: stored.document } : {}),
  })

  server.tool(
    'get_guide',
    `Read detailed DingCard reference guides by topic before writing complex payloads. Tool descriptions stay brief; complete syntax, node schemas, action specs, HTML import rules, layout check kinds, and export modes live here. Pass section id (omit to list all topics): ${GUIDE_TOPICS}.`,
    {
      section: z.enum(GUIDE_IDS).optional().describe('Topic id (e.g. "actions"); omit to list all topics'),
    },
    async ({ section }) => {
      if (section === undefined) {
        return jsonResult({ sections: Object.entries(GUIDE_SECTIONS).map(([id, guide]) => ({ id, title: guide.title })) })
      }
      const guide = GUIDE_SECTIONS[section]
      return jsonResult({ ok: true, section, title: guide.title, text: guide.text })
    },
  )

  server.tool(
    'list_templates',
    'Browse built-in DingCard templates and pick templateId values. Returns compact cards by default (id, title, description, kind, format, uses, styles). kind is "deck" (multi-page series for create_document_from_content / outline) or "poster" (single page for create_poster_from_content). Filter with kind, format, or q. After shortlisting, pass ids (up to 12) for capacity, posterCapacity, dimensions, tags, and colors. Details: get_guide("templates").',
    {
      kind: z.enum(['deck', 'poster']).optional().describe('Filter by template kind: deck or poster'),
      format: z.string().optional().describe('Case-insensitive format id substring (e.g. "xhs", "a4", "landscape")'),
      q: z.string().optional().describe('Chinese or English keyword matching title, tags, uses, styles, and description'),
      ids: z.array(z.string()).min(1).max(12).optional().describe('Fetch full metadata & capacity for these template ids (ignores filters)'),
    },
    async ({ kind, format, q, ids }) => {
      if (!ids) return jsonResult({ templates: templateCards({ kind, format, q }) })
      const { templates, unknown } = templateDetails(ids)
      return jsonResult({ templates, ...(unknown.length > 0 ? { unknown, hint: 'Unknown template id(s): call list_templates without ids to browse available ids.' } : {}) })
    },
  )

  server.tool(
    'create_document_from_template',
    'Instantiate a built-in template by templateId into an editable document. Freeform templates are stored server-side and return documentId plus slide ids/names for inspect_document, apply_actions, check_document, and render_document. Markdown templates return a Markdown envelope ({ source, platformId, themeId, fontFamily, radius, profile, images? }) for render_markdown.',
    {
      templateId: z.string().describe('Template id from list_templates (e.g. "editorial-freeform")'),
      includeDocument,
    },
    async ({ templateId, includeDocument: withDocument }) => {
      try {
        const instance = instantiateTemplate(templateId)
        if (instance.workspace !== 'freeform') return jsonResult(instance)
        const stored = documents.add(instance.document)
        return jsonResult({
          workspace: 'freeform',
          ...handleOf(stored, withDocument),
          slides: stored.document.slides.map((slide) => ({ id: slide.id, name: slide.name })),
        })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'add_template_pages',
    'Insert one or more pages from any freeform template into an existing document (preserving each page\'s size and placeholder copy). Useful for adding extra inner pages, swapping an ending slide, or mixing templates. Edit inserted text via inspect_document + apply_actions; check_document flags any leftover sample text. To fill content automatically instead, use create_document_from_content (per-page templateId) or create_poster_from_content (with documentId). Returns added pages and thumbnails by default.',
    {
      ...documentInput,
      templateId: z.string().describe('Freeform template id from list_templates'),
      pages: z.array(z.number().int().min(1)).optional().describe('1-based page numbers to add (repeatable; default all pages)'),
      afterSlideId: z.string().optional().describe('Insert after this slide id (default: end of deck)'),
      replaceSlideId: z.string().optional().describe('Replace this slide id (cannot combine with afterSlideId)'),
      previews: z.boolean().optional().describe('Attach JPEG thumbnails of added pages (default true)'),
      includeDocument,
    },
    async ({ templateId, pages, afterSlideId, replaceSlideId, previews, includeDocument: withDocument, ...input }) => {
      try {
        if (afterSlideId && replaceSlideId) return jsonResult({ ok: false, error: 'Specify only one of afterSlideId or replaceSlideId' })
        const resolved = await documentFor(input)
        if (!resolved.ok) return jsonResult(resolved)
        const picked = templatePages(templateId, pages)
        if (!picked.ok) return jsonResult(picked)
        const placed = insertPages(resolved.document, picked.slides, { afterSlideId, replaceSlideId })
        if (!placed.ok) return jsonResult(placed)
        const stored = keep(placed.document, resolved.documentId)
        const answer = { ok: true, ...handleOf(stored, withDocument), added: placed.added, slideCount: stored.document.slides.length }
        if (previews === false) return jsonResult(answer)
        const shown = stored.document.slides.filter((slide) => placed.added.some((entry) => entry.slideId === slide.id))
        return withPreviews(answer, await renderPreviews({ ...stored.document, activeSlideId: shown[0].id, slides: shown }).catch(() => []))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'create_document_from_html',
    `Convert custom HTML/CSS into an editable freeform v${FREEFORM_DOCUMENT_VERSION} DingCard document. Ideal when no template fits: DingCard lays out the HTML in headless Chromium and reads back every block, text box, image, inline SVG, table, and progress bar as native editable nodes (preserving positions, typography, gradients, shadows, blends, and z-order). Returns documentId, slide metadata, conversion notes, and thumbnails. Read get_guide("html-import") before authoring HTML.`,
    {
      html: z.string().optional().describe('HTML source (a <style> block and <section> pages suffice)'),
      htmlPath: z.string().optional().describe('Path to an HTML file; relative assets resolve from its directory'),
      width: z.number().int().min(128).max(4096).optional().describe('Default page width & 100vw in px (default 1080)'),
      height: z.number().int().min(128).max(4096).optional().describe('Default page height & 100vh in px (default 1440)'),
      previews: z.boolean().optional().describe('Attach JPEG thumbnails (default true)'),
      includeDocument,
    },
    async ({ html, htmlPath, width, height, previews, includeDocument: withDocument }) => {
      try {
        if (!html && !htmlPath) return jsonResult({ ok: false, error: 'Provide either html or htmlPath' })
        let source = html ?? ''
        let baseDir = process.cwd()
        if (htmlPath) {
          const file = expandPath(htmlPath, process.cwd())
          source = await readFile(file, 'utf8')
          baseDir = path.dirname(file)
        }
        const embedded = await embedLocalHtmlImages(source, baseDir)
        const imported = await importHtml(embedded.html, { width, height })
        if (!imported.ok) return jsonResult(imported)
        const stored = documents.add(imported.document)
        const answer = {
          ok: true,
          ...handleOf(stored, withDocument),
          slides: stored.document.slides.map((slide) => ({ id: slide.id, name: slide.name, width: slide.width, height: slide.height })),
          notes: [
            ...embedded.missing.map((missing) => ({ page: 0, target: missing, message: 'Local image could not be read and was skipped' })),
            ...imported.notes,
          ],
          ...(imported.fonts ? { fonts: imported.fonts } : {}),
        }
        if (previews === false) return jsonResult(answer)
        return withPreviews(answer, await renderPreviews(stored.document).catch(() => []))
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'create_document_from_content',
    `Compose a multi-page freeform v${FREEFORM_DOCUMENT_VERSION} deck (cover + inner pages + optional ending) from structured content using a deck template. Replaces all placeholder copy, auto-picks per-page layouts, and supports one data element per page (chart, table, timeline, or progress). Full schema and rules: get_guide("deck-content"). Follow up with check_document(fix: true) and render_document.`,
    {
      templateId: z.string().describe('Freeform deck template id from list_templates (e.g. "editorial-freeform")'),
      content: z.object({
        title: z.string().describe('Cover title'),
        subtitle: z.string().optional().describe('Cover subtitle'),
        pages: z.array(pageSchema).min(1).describe('Inner slides (one per entry)'),
        ending: pageSchema.optional().describe('Optional closing slide'),
      }),
      includeDocument,
    },
    async ({ templateId, content, includeDocument: withDocument }) => {
      const composed = composeDeck(templateId, content)
      if (!composed.ok) return jsonResult(composed)
      const { document, ...rest } = composed
      return jsonResult({ ...rest, ...handleOf(documents.add(document), withDocument) })
    },
  )

  server.tool(
    'create_poster_from_content',
    'Compose a poster or multi-size layered campaign from a poster template (kind="poster"). Replaces placeholder copy, drops unused slots, and supports transparent cutout foregrounds, multiply surface labels, and multi-size formats[] reflow on layered templates. Details: get_guide("poster-content") and get_guide("layered-poster"). Pass documentId to append.',
    {
      templateId: z.string().describe('Poster template id from list_templates (kind="poster")'),
      content: z.object({
        title: z.string().describe('Poster headline ("\\n" breaks)'),
        subtitle: z.string().optional().describe('Subtitle or lead copy'),
        body: z.string().optional().describe('Body paragraph'),
        recipient: z.string().optional().describe('Recipient name (certificates)'),
        details: z.array(z.string()).optional().describe('Info lines ("Label: value")'),
        table: z.array(z.array(z.string())).optional().describe('2D table rows'),
        chart: z.object({
          kind: z.enum(['bar', 'ring', 'line', 'radar']).optional(),
          labels: z.array(z.string()).optional(),
          series: z.array(z.object({ name: z.string().optional(), values: z.array(z.number()), color: z.string().optional() })).min(1),
        }).optional().describe('Chart data (data posters)'),
        cta: z.string().optional().describe('CTA button text'),
        tag: z.string().optional().describe('Badge, tag, price pill, or year'),
        brand: z.string().optional().describe('Brand or footer credit'),
        image: z.string().optional().describe('Backdrop/hero image: local path, URL, or data URL'),
        foregroundImage: z.string().optional().describe('Cutout PNG/WebP/SVG over title: local path, URL, or data URL'),
        surfaceLabels: z.array(z.string()).optional().describe('1–3 multiply-blended label lines on subject (layered templates)'),
      }),
      formats: z.array(z.string()).optional().describe('Multi-size formats to emit in one doc (e.g. ["xhs","landscape","square","story"])'),
      backgrounds: z.record(z.string(), z.string()).optional().describe('Per-format Clean Plate backdrop map keyed by format id'),
      tone: z.enum(['light', 'dark']).optional().describe('Backdrop tone for layered templates: "dark" flips typography to warm ivory while keeping surfaceLabels dark'),
      ...documentInput,
      documentId: z.string().optional().describe('Append slide(s) to this existing document'),
      afterSlideId: z.string().optional().describe('Insert after this slide id when appending'),
      includeDocument,
    },
    async ({ templateId, content, formats, backgrounds, tone, afterSlideId, includeDocument: withDocument, ...input }) => {
      try {
        const composed = composePoster(templateId, content, { formats, backgrounds, tone })
        if (!composed.ok) return jsonResult(composed)
        const embedded = await embedLocalImages(composed.document, process.cwd())
        if (!embedded.ok) return jsonResult(embedded)
        if (input.documentId === undefined && input.document === undefined && input.documentPath === undefined) {
          return jsonResult({ ok: true, summary: composed.summary, ...handleOf(documents.add(embedded.document), withDocument) })
        }
        const resolved = await documentFor(input)
        if (!resolved.ok) return jsonResult(resolved)
        const placed = insertPages(resolved.document, embedded.document.slides, { afterSlideId })
        if (!placed.ok) return jsonResult(placed)
        const summary = composed.summary.pages
          ? {
              ...composed.summary,
              pages: composed.summary.pages.map((entry, index) => ({
                ...entry,
                page: placed.added[index]?.page ?? entry.page,
              })),
            }
          : composed.summary
        return jsonResult({ ok: true, summary, ...handleOf(keep(placed.document, resolved.documentId), withDocument), added: placed.added })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'create_document_from_outline',
    `Compose a multi-page freeform v${FREEFORM_DOCUMENT_VERSION} deck from a Markdown outline (# cover title, ## section per slide, bullets, quotes, and Markdown pipe tables). Full syntax and layout rules: get_guide("outline"). Follow up with check_document(fix: true) and render_document.`,
    {
      outline: z.string().describe('Markdown outline: # Cover Title + ## Section slides'),
      templateId: z.string().describe('Freeform deck template id from list_templates'),
      includeDocument,
    },
    async ({ outline, templateId, includeDocument: withDocument }) => {
      try {
        const composed = createDocumentFromOutline(outline, templateId)
        if (!composed.ok) return jsonResult(composed)
        const { document, ...rest } = composed
        return jsonResult({ ...rest, ...handleOf(documents.add(document), withDocument) })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  server.tool(
    'list_assets',
    'Browse built-in libraries by kind: icons, decorations, styles, text_styles, collages, mockups (editable device frames), image_masks (arch/circle/pill/star/heart masks for node/apply-mask), filter_presets, and shadow_presets. Omit kind for overview.',
    {
      kind: z.enum(['icons', 'decorations', 'styles', 'text_styles', 'collages', 'mockups', 'image_masks', 'filter_presets', 'shadow_presets']).optional().describe('Asset category; omit for summary'),
      query: z.string().optional().describe('icons/decorations: Chinese or English keywords'),
      ids: z.array(z.string()).optional().describe('icons/decorations: exact ids'),
      category: z.enum(['hand-drawn', 'sticker', 'label']).optional().describe('decorations: category filter'),
      pageWidth: z.number().optional().describe('collages/mockups: slide width px (default 1080)'),
      pageHeight: z.number().optional().describe('collages/mockups: slide height px (default 1440)'),
    },
    async ({ kind, query, ids, category, pageWidth, pageHeight }) => {
      switch (kind) {
        case 'icons':
          return jsonResult(listIcons({ query, ids }))
        case 'decorations':
          return jsonResult(listDecorations({ query, category, ids }))
        case 'styles':
          return jsonResult(listStyles())
        case 'text_styles':
          return jsonResult(listTextStyles())
        case 'collages':
          return jsonResult(listCollages(pageWidth, pageHeight))
        case 'mockups':
          return jsonResult(listMockups(pageWidth, pageHeight))
        case 'image_masks':
          return jsonResult(listImageMasks())
        case 'filter_presets':
          return jsonResult(listFilterPresets())
        case 'shadow_presets':
          return jsonResult(listShadowPresets())
        default:
          return jsonResult({
            kinds: {
              icons: 'Built-in 24×24 icons: filter by query/ids, insert example via node/insert-children',
              decorations: 'Hand-drawn strokes, stickers, labels: filter by query/category/ids, place via add_decorations',
              styles: 'Color palettes and font pairings: apply via document/restyle',
              text_styles: 'Stylized text effects: apply patch via node/update-style',
              collages: 'Multi-photo grid layouts: insert example via node/insert-children',
              mockups: 'Editable device frames (phone/browser/laptop/tablet): insert example via node/insert-children and fill screenPath with image',
              image_masks: 'Shaped image masks (rect/circle/arch/pill/diamond/hexagon/star/heart): apply via node/apply-mask',
              filter_presets: 'Image color filters: apply patch via node/update-style',
              shadow_presets: 'Shadow presets (soft/elevated/hard/glow/inset): apply patch via node/update-style',
            },
          })
      }
    },
  )

  server.tool(
    'add_decorations',
    'Place built-in decorations (ids from list_assets("decorations")) onto a slide with x/y, size, color, label text, rotation, or below an existing top-level node. Updates documentId in place.',
    {
      ...documentInput,
      slideId: z.string().optional().describe('Target slide id (default activeSlideId)'),
      items: z.array(z.object({
        decoration: z.string().describe('Decoration id'),
        x: z.number().describe('Left px'),
        y: z.number().describe('Top px'),
        width: z.number().positive().optional().describe('Width px'),
        height: z.number().positive().optional().describe('Height px (stretchable only)'),
        color: z.string().optional().describe('Color #RRGGBB'),
        text: z.string().optional().describe('Label text'),
        rotation: z.number().optional().describe('Rotation deg'),
        below: z.string().optional().describe('Place below this top-level node id/name'),
      })).min(1).describe('Decorations in stacking order'),
      includeDocument,
    },
    async ({ slideId, items, includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const placed = placeDecorations(resolved.document, slideId, items)
      if (!placed.ok) return jsonResult(placed)
      const { document, ...rest } = placed
      return jsonResult({ ...rest, ...handleOf(keep(document, resolved.documentId), withDocument) })
    },
  )

  server.tool(
    'validate_document',
    `Strictly validate a freeform v${FREEFORM_DOCUMENT_VERSION} document (v1–v${FREEFORM_DOCUMENT_VERSION - 1} auto-migrate; local image paths embed as data URLs). Stores valid documents and returns documentId; reports exact slide, node, and key errors if invalid. Top-level: { documentVersion: ${FREEFORM_DOCUMENT_VERSION}, slides, activeSlideId }; ${FREEFORM_NODE_TYPES.length} node types (${FREEFORM_NODE_TYPES.join(' / ')}). Full schema: dingcard://schema/freeform or get_guide("document-model").`,
    { ...documentInput, includeDocument },
    async ({ includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const stored = resolved.documentId ? documents.get(resolved.documentId)! : documents.add(resolved.document)
      return jsonResult({ ok: true, ...handleOf(stored, withDocument) })
    },
  )

  server.tool(
    'inspect_document',
    `Inspect a freeform document's structure: slide summaries (size, background, node count), recursive node tree (id, name, type, geometry, text snippet, built-in icon/decoration id), and deck-wide style summary (colors sorted by area with share/uses, fonts with count/largest size, and bodySize). Run before apply_actions to obtain exact slideIds and node paths. ${DOCUMENT_GUIDE_POINTER}.`,
    documentInput,
    async (input) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      return jsonResult({ ...inspectDocument(resolved.document), ...(resolved.documentId ? { documentId: resolved.documentId } : {}) })
    },
  )

  server.tool(
    'apply_actions',
    `Apply a batch of FreeformAction edits using the exact same reducer as the DingCard editor. Returns per-action changes[] booleans and reasons[] explaining any rejected action. Updates documentId in place (incrementing version) and embeds local image paths automatically. Supports node/insert-children, node/update-content, node/update-style, node/update-geometry, slide/*, document/find-replace, and document/restyle. Full action reference: get_guide("actions"). ${DOCUMENT_GUIDE_POINTER}.`,
    {
      ...documentInput,
      actions: z.array(z.unknown()).describe('Array of FreeformAction objects'),
      includeDocument,
    },
    async ({ actions, includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const applied = applyActions(resolved.document, actions)
      if (!applied.ok) return jsonResult(applied)
      const embedded = await embedLocalImages(applied.document, resolved.baseDir)
      if (!embedded.ok) return jsonResult(embedded)
      return jsonResult({
        ok: true,
        ...handleOf(keep(embedded.document, resolved.documentId), withDocument),
        changes: applied.changes,
        reasons: applied.reasons,
      })
    },
  )

  server.tool(
    'check_document',
    `Lay out a freeform document in the real export renderer and report visual issues: clipped/overlapping/occluded/off-page text, low contrast, leftover sample copy, broken images, vector/QR/table/chart defects, slight misalignment, weak hierarchy, large empty bands, and empty image frames. Issue kinds: get_guide("check"). Set fix: true to auto-shrink overflowing text and snap near-miss edges (saving updates to documentId). ${DOCUMENT_GUIDE_POINTER}.`,
    {
      ...documentInput,
      fix: z.boolean().optional().describe('Auto-shrink overflowing text and snap near-miss edges (saves updates to documentId)'),
      includeDocument,
    },
    async ({ fix, includeDocument: withDocument, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const checked = await checkDocument(resolved.document, { fix })
      // Resized text and snapped edges both change the deck; either is saved.
      const changed = checked.ok && ((checked.fixed?.length ?? 0) > 0 || (checked.snapped?.length ?? 0) > 0)
      if (!checked.ok || !checked.document || !changed) {
        const { document: _unchanged, ...rest } = checked as typeof checked & { document?: unknown }
        return jsonResult(rest)
      }
      const { document, ...rest } = checked
      return jsonResult({ ...rest, ...handleOf(keep(document, resolved.documentId), withDocument) })
    },
  )

  server.tool(
    'render_document',
    `Headlessly render a freeform v${FREEFORM_DOCUMENT_VERSION} document (v1–v${FREEFORM_DOCUMENT_VERSION - 1} auto-migrate) using the editor's export pipeline (subset web-font embedding, image readiness). Writes PNGs by default to outputDir and attaches JPEG thumbnails for visual inspection. Also supports JPEG, multi-page PDF, stitched long image, 3×3 grid, and 2× scale. Details: get_guide("render-export"). ${DOCUMENT_GUIDE_POINTER}.`,
    {
      ...documentInput,
      outputDir: z.string().describe('Output directory (created if missing)'),
      baseName: z.string().optional().describe('Output filename prefix (default "dingcard")'),
      slideIds: z.array(z.string()).optional().describe('Render only these slide ids (in document order)'),
      format: z.enum(['png', 'jpeg', 'pdf']).optional().describe('Output format: png (default), jpeg, or pdf'),
      scale: z.union([z.literal(1), z.literal(2)]).optional().describe('Pixel scale: 1 (default) or 2'),
      quality: z.number().min(0.5).max(1).optional().describe('JPEG quality for jpeg/pdf (default 0.92)'),
      long: z.boolean().optional().describe('png/jpeg: stitch all slides vertically into one long image'),
      grid: z.boolean().optional().describe('png/jpeg: slice each square slide into 9 grid tiles'),
      previews: z.boolean().optional().describe('Attach JPEG thumbnails inline (default true)'),
    },
    async ({ outputDir, baseName, slideIds, format, scale, quality, long, grid, previews, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      return renderResult(await renderDocument(resolved.document, { outputDir, baseName, slideIds, format, scale, quality, long, grid }), previews !== false)
    },
  )

  server.tool(
    'get_document',
    'Return document JSON inline, or export a new .json file under DINGCARD_DOCUMENT_DIR.',
    {
      ...documentInput,
      path: z.string().optional().describe('New document file path'),
    },
    async ({ path: filePath, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      const named = resolved.documentId ? { documentId: resolved.documentId } : {}
      if (filePath !== undefined) {
        try {
          return jsonResult({ ok: true, ...named, ...(await exportDocument(resolved.document, filePath, root)) })
        } catch (error) {
          return jsonResult({ ok: false, error: error instanceof Error ? error.message : String(error) })
        }
      }
      return jsonResult({ ok: true, ...named, document: resolved.document })
    },
  )

  server.tool(
    'open_in_editor',
    'Hand off a freeform document to the DingCard web editor so a human can fine-tune it visually. Serves the document on a loopback URL and opens the editor import link (saving a local project, no login required). Defaults to the bundled local editor on port 5390 (override with DINGCARD_APP_URL or appUrl). Set open: false to return the URL without launching a browser.',
    {
      ...documentInput,
      title: z.string().optional().describe('Project title in the editor'),
      appUrl: z.string().optional().describe('Target DingCard editor URL (e.g. http://127.0.0.1:5173)'),
      open: z.boolean().optional().describe('Open in the default browser (default true)'),
    },
    async ({ title, appUrl, open, ...input }) => {
      const resolved = await documentFor(input)
      if (!resolved.ok) return jsonResult(resolved)
      try {
        const handed = await handOff(resolved.document, { title, appUrl })
        const opened = open === false ? false : openInBrowser(handed.url)
        return jsonResult({ ok: true, ...handed, opened, ...(resolved.documentId ? { documentId: resolved.documentId } : {}) })
      } catch (error) {
        return errorResult(error)
      }
    },
  )

  // ---- Delivery to a human anywhere: put the deck behind a share link on
  // the deployed server. Configure once with environment variables; the
  // link (or its QR code) then opens on any device, no account needed. ----

  const SHARE_SERVER_UNCONFIGURED = {
    ok: false as const,
    error: 'Server not configured: set DINGCARD_SERVER_URL (e.g. https://cards.example.com) and DINGCARD_SERVER_TOKEN (or DINGCARD_SERVER_USERNAME / DINGCARD_SERVER_PASSWORD), then restart dingcard-mcp.',
  }

  server.tool(
    'share_document',
    `Render a freeform v${FREEFORM_DOCUMENT_VERSION} document or Markdown card envelope, upload its pages to a deployed DingCard server, and return a public share URL plus QR code so anyone can view and long-press save on a phone without logging in. Also supports action: "list" and "revoke". Requires DINGCARD_SERVER_URL plus token or account env vars.`,
    {
      action: z.enum(['share', 'list', 'revoke']).optional().describe('share (default), list existing shares, or revoke by id'),
      id: z.string().optional().describe('revoke: share id from action="list"'),
      ...documentInput,
      title: z.string().optional().describe('Share page title'),
      expiresInHours: z.number().int().min(1).max(720).optional().describe('Link expiry in hours: 1–720 (default 24)'),
      qr: z.boolean().optional().describe('Attach QR code PNG image (default true)'),
    },
    async ({ action, id, title, expiresInHours, qr, ...input }) => {
      const client = serverClientFromEnv()
      if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
      if (action === 'list') {
        try {
          return jsonResult({ ok: true, shares: await client.listShares() })
        } catch (error) {
          return errorResult(error)
        }
      }
      if (action === 'revoke') {
        if (!id) return jsonResult({ ok: false, error: 'revoke requires id (from action="list")' })
        try {
          await client.revokeShare(id)
          return jsonResult({ ok: true, id })
        } catch (error) {
          return errorResult(error)
        }
      }
      const resolved = await resolveDocumentInput(input, documents, root)
      if (!resolved.ok) return jsonResult(resolved)
      // The pages only need to exist until they are uploaded.
      let tempDir: string | null = null
      try {
        tempDir = await mkdtemp(path.join(tmpdir(), 'dingcard-share-'))
        // A Markdown card envelope (no slides, a source and a platform) goes
        // down the Markdown pipeline; everything else is a freeform document.
        const isMarkdown = typeof (resolved.value as { slides?: unknown })?.slides === 'undefined'
          && typeof (resolved.value as { source?: unknown })?.source === 'string'
          && typeof (resolved.value as { platformId?: unknown })?.platformId === 'string'
        const rendered = isMarkdown
          ? await renderMarkdownDocument(resolved.value, { outputDir: tempDir })
          : await (async () => {
            const embedded = await embedLocalImages(resolved.value as FreeformDocument, resolved.baseDir)
            if (!embedded.ok) return embedded
            const validated = validateDocument(embedded.document)
            if (!validated.ok) return validated
            return renderDocument(validated.document, { outputDir: tempDir, format: 'png' })
          })()
        if (!rendered.ok) return jsonResult(rendered)
        const urls: string[] = []
        for (const [index, file] of rendered.files.entries()) {
          const bytes = await readFile(file.path)
          urls.push(await client.uploadImage(bytes, `page-${String(index + 1).padStart(2, '0')}.png`))
        }
        if (urls.length === 0) throw new Error('Render produced no pages to share')
        const share = await client.createShare(title ?? 'DingCard Share', urls, expiresInHours)
        const value = {
          ok: true as const,
          share: { id: share.id, url: share.url, expiresAt: share.expiresAt, imageCount: share.imageCount },
          note: 'Share link works without login. Scan the QR code or open the URL in any browser; revoke anytime with action="revoke".',
          ...(resolved.documentId ? { documentId: resolved.documentId } : {}),
          ...(rendered.fonts ? { fonts: rendered.fonts } : {}),
        }
        if (qr === false) return jsonResult(value)
        const QRCode = await import('qrcode')
        const dataUrl = await QRCode.toDataURL(share.url, { margin: 1, width: 480 })
        return {
          content: [
            { type: 'text' as const, text: JSON.stringify(value) },
            { type: 'image' as const, data: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/png' },
          ],
        }
      } catch (error) {
        return errorResult(error)
      } finally {
        if (tempDir !== null) await rm(tempDir, { recursive: true, force: true })
      }
    },
  )

  // ---- Reading the account's saved work: pick up a deck a human started in
  // the editor and continue on it — inspect, change, render, re-share. ----

  const openServerProject = async (id: string, withDocument: boolean | undefined) => {
    const client = serverClientFromEnv()
    if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
    try {
      const draft = await client.getDraft(id)
      if (draft.mode === 'markdown-card') {
        return jsonResult({
          ok: true,
          mode: 'markdown-card',
          title: draft.title,
          markdownDocument: draft.document,
          note: 'Markdown projects cannot use freeform tools; pass markdownDocument to render_markdown.',
        })
      }
      if (draft.mode === 'freeform-slide') {
        // A same-origin deployment saves root-relative "/uploads/…" picture
        // srcs; against any other origin they would render as broken images.
        const relocated = absolutizeRootRelativeImages(draft.document as FreeformDocument, client.serverUrl)
        const validated = validateDocument(relocated)
        if (!validated.ok) return jsonResult(validated)
        const stored = documents.add(validated.document)
        return jsonResult({
          ok: true,
          mode: 'freeform-slide',
          title: draft.title,
          projectId: draft.id,
          ...handleOf(stored, withDocument),
          slides: stored.document.slides.map((slide) => ({ id: slide.id, name: slide.name })),
          note: 'Loaded: use inspect_document, apply_actions, render_document, share_document, server_projects(action="save"), or open_in_editor.',
        })
      }
      return jsonResult({ ok: false, error: `Unknown project mode: ${draft.mode}` })
    } catch (error) {
      return errorResult(error)
    }
  }

  const listServerProjects = async (query: string | undefined) => {
    const client = serverClientFromEnv()
    if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
    try {
      const needle = query?.trim().toLowerCase() ?? ''
      const drafts = await client.listDrafts()
      const matched = needle === ''
        ? drafts
        : drafts.filter((draft) => draft.title.toLowerCase().includes(needle))
      return jsonResult({
        ok: true,
        ...(needle !== '' ? { query: needle, matched: matched.length, total: drafts.length } : {}),
        projects: matched.map((draft) => ({
          id: draft.id,
          title: draft.title,
          mode: draft.mode,
          updatedAt: draft.updatedAt,
        })),
      })
    } catch (error) {
      return errorResult(error)
    }
  }

  const saveServerProject = async (
    input: DocumentInput,
    title: string | undefined,
    projectId: string | undefined,
  ) => {
    const client = serverClientFromEnv()
    if (!client) return jsonResult(SHARE_SERVER_UNCONFIGURED)
    const resolved = await documentFor(input)
    if (!resolved.ok) return jsonResult(resolved)
    try {
      const saved = await client.saveDraft({
        ...(projectId !== undefined ? { id: projectId } : {}),
        ...(title !== undefined ? { title } : {}),
        mode: 'freeform-slide',
        document: resolved.document,
      })
      return jsonResult({
        ok: true,
        project: { id: saved.id, title: saved.title, mode: saved.mode, updatedAt: saved.updatedAt },
        ...(resolved.documentId ? { documentId: resolved.documentId } : {}),
        note: projectId !== undefined
          ? 'Saved back to the existing server project.'
          : 'Saved as a new server project.',
      })
    } catch (error) {
      return errorResult(error)
    }
  }

  server.tool(
    'server_projects',
    'List, open, or save projects stored on a deployed DingCard server so AI and humans can collaborate on the same account. list returns project ids/titles/modes (optional query filter); open loads a freeform project into documentId (or returns markdownDocument for Markdown projects); save writes a freeform document as a new project or overwrites projectId. Requires DINGCARD_SERVER_URL plus token (drafts scope) or account env vars.',
    {
      action: z.enum(['list', 'open', 'save']).describe('Operation to perform'),
      query: z.string().optional().describe('list: case-insensitive title filter'),
      id: z.string().optional().describe('open: project id from action="list"'),
      projectId: z.string().optional().describe('save: existing project id to overwrite (omit to create new)'),
      title: z.string().optional().describe('save: project title (defaults to first slide name)'),
      ...documentInput,
      includeDocument,
    },
    async ({ action, query, id, projectId, title, includeDocument: withDocument, ...input }) => {
      if (action === 'list') return listServerProjects(query)
      if (action === 'open') {
        if (!id) return jsonResult({ ok: false, error: 'open requires id (from action="list")' })
        return openServerProject(id, withDocument)
      }
      return saveServerProject(input, title, projectId)
    },
  )

  server.tool(
    'search_images',
    'Search commercial-safe stock photos for posters, slides, and backgrounds. Uses the deployed server stock proxy (Pixabay / Unsplash / Pexels / Openverse) when DINGCARD_SERVER_URL is configured (then call import_stock_image to persist), or queries Openverse CC0 directly with no key needed (URLs usable as-is). Accepts Chinese or English queries.',
    {
      query: z.string().min(1).describe('Search keywords in English or Chinese'),
      page: z.number().int().min(1).max(50).optional().describe('Page number (default 1, ~12 results/page)'),
      source: z.string().optional().describe('Stock provider id in server mode (pixabay, unsplash, pexels, openverse)'),
    },
    async ({ query, page, source }) => {
      const result = await searchStockImages(query, { page, source, server: serverClientFromEnv() })
      return jsonResult(result)
    },
  )

  server.tool(
    'import_stock_image',
    'Persist a stock photo returned by search_images into your deployed DingCard server\'s image library, returning a stable full-resolution URL for poster image fields or image nodes. Requires DINGCARD_SERVER_URL (without a server, use Openverse URLs from search_images directly).',
    {
      source: z.string().describe('Stock provider id from search_images (e.g. pixabay, openverse)'),
      id: z.string().describe('Photo id from search_images'),
    },
    async ({ source, id }) => {
      return jsonResult(await importStockImage(source, id, { server: serverClientFromEnv() }))
    },
  )

  server.tool(
    'render_markdown',
    'Headlessly paginate and render a Markdown card envelope into PNG cards (pixelRatio 3) using the Markdown workbench pipeline (DOM-measured pagination, --- manual breaks, platform header, look theme, embedded web fonts). Outputs <baseName>-01.png… to outputDir and attaches thumbnails. Get a ready envelope via create_document_from_template with any *-markdown templateId.',
    {
      document: z.unknown().describe('Markdown envelope: { source, platformId, themeId, fontFamily, radius, profile, images? }'),
      outputDir: z.string().describe('Output directory (created if missing)'),
      baseName: z.string().optional().describe('Output filename prefix (default "dingcard")'),
      previews: z.boolean().optional().describe('Attach JPEG thumbnails inline (default true)'),
    },
    async ({ document, outputDir, baseName, previews }) =>
      renderResult(await renderMarkdownDocument(document, { outputDir, baseName }), previews !== false),
  )

  server.tool(
    'remove_background',
    'Cut out an image background (instant solid flood-fill, local AI BiRefNet-lite/u2netp/MODNet, or DINGCARD_REMOVE_BG_URL) and optionally apply directional edge fade (bottom/top/left/right/vignette), trim margins, or sticker outline. Use mode:"none" for edge-fade-only. Pass image for a PNG file or documentId+nodeId to update in place. See get_guide("layered-poster").',
    {
      image: z.string().optional().describe('Source path/URL/data URL (omit for documentId+nodeId)'),
      ...documentInput,
      slideId: z.string().optional().describe('Target slide id'),
      nodeId: z.string().optional().describe('Image node id to update in place'),
      mode: z.enum(['auto', 'solid', 'ai', 'none']).optional().describe('auto (default), solid, ai, or none (edge fade / outline only)'),
      model: z.enum(['hd', 'general', 'portrait']).optional().describe('hd (BiRefNet-lite, default), general (u2netp), portrait (MODNet)'),
      tolerance: z.number().min(4).max(140).optional().describe('Solid backdrop tolerance (default 36)'),
      trim: z.boolean().optional().describe('Trim transparent margins (default true unless mode:"none")'),
      edgeFade: z.enum(['bottom', 'top', 'left', 'right', 'vignette']).optional().describe('Feathered alpha edge fade'),
      edgeFadeStrength: z.number().min(0.1).max(0.85).optional().describe('Edge fade band ratio (default 0.38)'),
      outlineWidth: z.number().int().min(0).max(64).optional().describe('Sticker border px (0 = none)'),
      outlineColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Sticker border #RRGGBB'),
      addShadow: z.boolean().optional().describe('Also add soft drop shadow on doc node'),
      outputPath: z.string().optional().describe('Output PNG path'),
      preview: z.boolean().optional().describe('Attach preview JPEG (default true)'),
    },
    async ({
      image, slideId, nodeId, mode, model, tolerance, trim, edgeFade, edgeFadeStrength, outlineWidth, outlineColor, addShadow, outputPath, preview,
      ...docInput
    }) => {
      const hasDocTarget = Boolean(nodeId || docInput.documentId || docInput.document !== undefined || docInput.documentPath)
      if (!image && !hasDocTarget) {
        return jsonResult({ ok: false, error: 'Provide either image (path/URL) or documentId + nodeId.' })
      }

      if (hasDocTarget && !image) {
        const resolved = await documentFor(docInput)
        if (!resolved.ok) return jsonResult(resolved)
        const targetSlides = slideId
          ? resolved.document.slides.filter((slide) => slide.id === slideId)
          : resolved.document.slides
        if (targetSlides.length === 0) {
          return jsonResult({ ok: false, error: `Slide "${slideId}" not found` })
        }

        const findImage = (
          nodes: readonly FreeformSceneNode[],
          prefix: string[] = [],
        ): { path: string[]; src: string; nodeId: string } | null => {
          for (const node of nodes) {
            const currentPath = [...prefix, node.id]
            if (node.type === 'image' && (!nodeId || node.id === nodeId)) {
              return { path: currentPath, src: node.src, nodeId: node.id }
            }
            if (node.type === 'group') {
              const nested = findImage(node.children, currentPath)
              if (nested) return nested
            }
          }
          return null
        }

        let foundSlide: FreeformSlide | null = null
        let foundNode: { path: string[]; src: string; nodeId: string } | null = null
        for (const slide of targetSlides) {
          const hit = findImage(slide.nodes)
          if (hit) {
            foundSlide = slide
            foundNode = hit
            break
          }
        }
        if (!foundSlide || !foundNode) {
          return jsonResult({ ok: false, error: nodeId ? `Image node "${nodeId}" not found` : 'No image node found on slide' })
        }

        const embedded = await embedLocalImageSource(foundNode.src, resolved.baseDir ?? process.cwd())
        if (!embedded.ok) return jsonResult(embedded)
        const cut = await cutoutImage({
          src: embedded.src,
          mode,
          model,
          tolerance,
          trim,
          edgeFade,
          edgeFadeStrength,
          outlineWidth,
          outlineColor,
          outputPath,
        })
        if (!cut.ok) return jsonResult(cut)

        const applied = applyActions(resolved.document, [
          {
            type: 'node/update-content',
            slideId: foundSlide.id,
            updates: [{ path: foundNode.path, patch: { src: cut.dataUrl } }],
          },
          {
            type: 'node/update-style',
            slideId: foundSlide.id,
            updates: [{
              path: foundNode.path,
              patch: {
                ...(mode !== 'none' ? { fit: 'contain' as const, framing: createDefaultImageFraming() } : {}),
                ...(addShadow ? { shadow: { color: '#0f172a', blur: 32, offsetX: 0, offsetY: 16, opacity: 0.28 } } : {}),
              },
            }],
          },
        ].filter((act) => act.type !== 'node/update-style' || Object.keys(act.updates[0].patch).length > 0))
        if (!applied.ok) return jsonResult(applied)
        const saved = keep(applied.document, resolved.documentId)
        const summary: Record<string, unknown> = {
          ok: true,
          documentId: saved.documentId,
          version: saved.version,
          slideId: foundSlide.id,
          nodeId: foundNode.nodeId,
          width: cut.width,
          height: cut.height,
          modeUsed: cut.modeUsed,
          ...(cut.modelUsed ? { modelUsed: cut.modelUsed } : {}),
          trimmed: cut.trimmed,
          hasTransparency: cut.hasTransparency,
          ...(cut.path ? { path: cut.path, bytes: cut.bytes } : {}),
        }
        if (preview === false) return jsonResult(summary)
        return withPreviews(summary, [{ slideId: foundSlide.id, name: foundNode.nodeId, dataUrl: cut.previewDataUrl }])
      }

      const embedded = await embedLocalImageSource(image!, process.cwd())
      if (!embedded.ok) return jsonResult(embedded)
      const targetPath = outputPath?.trim()
        ? expandPath(outputPath.trim(), process.cwd())
        : path.join(tmpdir(), 'dingcard-cutouts', `cutout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.png`)
      const cut = await cutoutImage({
        src: embedded.src,
        mode,
        model,
        tolerance,
        trim,
        edgeFade,
        edgeFadeStrength,
        outlineWidth,
        outlineColor,
        outputPath: targetPath,
      })
      if (!cut.ok) return jsonResult(cut)
      const summary: Record<string, unknown> = {
        ok: true,
        path: cut.path,
        bytes: cut.bytes,
        width: cut.width,
        height: cut.height,
        modeUsed: cut.modeUsed,
        ...(cut.modelUsed ? { modelUsed: cut.modelUsed } : {}),
        trimmed: cut.trimmed,
        hasTransparency: cut.hasTransparency,
      }
      if (preview === false) return jsonResult(summary)
      return withPreviews(summary, [{ slideId: 'cutout', name: 'cutout', dataUrl: cut.previewDataUrl }])
    },
  )

  server.tool(
    'analyze_image',
    'Analyze a photo before designing: returns dominant color swatches + WCAG light/dark palettes (for document/restyle), subject bounding box & focalPoint (for framing), and ranked negative-space safeZones (with recommendedInk and needsScrim) so headlines never cover faces or main subjects. Pass image path/URL or documentId (+ optional slideId/nodeId).',
    {
      image: z.string().optional().describe('Image path/URL/data URL'),
      ...documentInput,
      slideId: z.string().optional().describe('Target slide id'),
      nodeId: z.string().optional().describe('Image/shape node id (omit for first image or photo background)'),
      detectSubject: z.boolean().optional().describe('Run saliency subject detection (default true)'),
      model: z.enum(['general', 'hd', 'portrait']).optional().describe('Saliency model: general (fast u2netp, default), hd, or portrait'),
    },
    async ({ image, slideId, nodeId, detectSubject, model, ...docInput }) => {
      const hasDocTarget = Boolean(nodeId || docInput.documentId || docInput.document !== undefined || docInput.documentPath)
      if (!image && !hasDocTarget) {
        return jsonResult({ ok: false, error: 'Provide either image (path/URL) or documentId (+ optional nodeId).' })
      }
      let targetSrc = image
      let baseDir = process.cwd()
      if (!targetSrc && hasDocTarget) {
        const resolved = await documentFor(docInput)
        if (!resolved.ok) return jsonResult(resolved)
        baseDir = resolved.baseDir ?? process.cwd()
        const slides = slideId
          ? resolved.document.slides.filter((slide) => slide.id === slideId)
          : resolved.document.slides
        if (slides.length === 0) return jsonResult({ ok: false, error: `Slide "${slideId}" not found` })
        const findImgSrc = (nodes: readonly FreeformSceneNode[]): string | null => {
          for (const node of nodes) {
            if (node.type === 'image' && (!nodeId || node.id === nodeId)) return node.src
            if ((node.type === 'shape' || node.type === 'path') && node.fill.type === 'image' && (!nodeId || node.id === nodeId)) {
              return node.fill.src
            }
            if (node.type === 'group') {
              const nested = findImgSrc(node.children)
              if (nested) return nested
            }
          }
          return null
        }
        for (const slide of slides) {
          const hit = findImgSrc(slide.nodes)
          if (hit) {
            targetSrc = hit
            break
          }
          if (!nodeId && slide.background.type === 'image') {
            targetSrc = slide.background.src
            break
          }
        }
        if (!targetSrc) {
          return jsonResult({ ok: false, error: nodeId ? `Image node "${nodeId}" not found` : 'No image found on slide' })
        }
      }
      const embedded = await embedLocalImageSource(targetSrc!, baseDir)
      if (!embedded.ok) return jsonResult(embedded)
      return jsonResult(await analyzeImage({
        src: embedded.src,
        detectSubject,
        model,
      }))
    },
  )

  // ---- Resources: static read-only references for schemas, catalogues, and examples ----
  const textResource = (text: string) => async (uri: URL) => ({
    contents: [{ uri: uri.href, mimeType: 'text/markdown', text }],
  })

  server.registerResource(
    'freeform-schema',
    'dingcard://schema/freeform',
    { description: `Freeform v${FREEFORM_DOCUMENT_VERSION} document model and strict validation schema` },
    textResource(DOCUMENT_SCHEMA_HINT),
  )
  server.registerResource(
    'actions-schema',
    'dingcard://schema/actions',
    { description: 'FreeformAction union reference for apply_actions' },
    textResource(ACTIONS_SCHEMA_HINT),
  )
  server.registerResource(
    'templates',
    'dingcard://templates',
    { description: 'Complete built-in template catalogue with capacities and dimensions', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify({ templates: listTemplates() }),
      }],
    }),
  )
  server.registerResource(
    'icons',
    'dingcard://icons',
    { description: 'Complete built-in 24×24 icon library with bilingual names and SVG path data', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(iconCatalogue()),
      }],
    }),
  )
  server.registerResource(
    'decorations',
    'dingcard://decorations',
    { description: 'Complete built-in decoration library (hand-drawn strokes, stickers, labels)', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(listDecorations()),
      }],
    }),
  )
  server.registerResource(
    'freeform-example',
    'dingcard://examples/freeform',
    { description: `Complete freeform v${FREEFORM_DOCUMENT_VERSION} example document (editorial deck)`, mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(instantiateTemplate('editorial-freeform').document),
      }],
    }),
  )
  server.registerResource(
    'markdown-example',
    'dingcard://examples/markdown',
    { description: 'Complete Markdown card envelope example (column look)', mimeType: 'application/json' },
    async (uri: URL) => ({
      contents: [{
        uri: uri.href,
        mimeType: 'application/json',
        text: JSON.stringify(instantiateTemplate('column-markdown').document),
      }],
    }),
  )

  registerDingcardPrompts(server)

  return server
}

async function main() {
  const server = createDingcardServer()
  let shuttingDown = false
  const shutdown = (exitCode?: number) => {
    if (shuttingDown) return
    shuttingDown = true
    void closeSharedBrowser().finally(() => {
      if (exitCode !== undefined) process.exit(exitCode)
    })
  }
  process.stdin.once('end', () => shutdown())
  process.stdin.once('close', () => shutdown())
  process.once('SIGINT', () => shutdown(0))
  process.once('SIGTERM', () => shutdown(0))
  await server.connect(new StdioServerTransport())
}

/** Whether this module is the program being run (through any symlink, like npx's bin); tests import it instead. */
function runDirectly(): boolean {
  const entryPath = process.argv[1]
  if (!entryPath) return false
  try {
    return realpathSync(path.resolve(entryPath)) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (runDirectly()) {
  main().catch((error) => {
    console.error('[dingcard-mcp] Failed to start:', error)
    process.exit(1)
  })
}
