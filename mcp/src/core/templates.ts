// Template tools — thin, typed access to the app's template registry.
//
// The registry lives in the shared frontend source (pure TypeScript, no DOM
// imports), so the MCP package compiles against the exact same factory code
// the in-app template center runs.

import { TEMPLATE_REGISTRY } from '../../../src/templates/registry'
import { colorName, styleName, templateScore, useName } from '../../../src/templates/finder'
import { templateFormat } from '../../../src/templates/formats'
import { templateFacets } from '../../../src/templates/taxonomy'
import { FREEFORM_POSTER_SLOTS, FREEFORM_TEMPLATE_SLOTS, type SlideSlots } from '../../../src/templates/slots'
import type {
  DeckLayoutId,
  FreeformPosterSeriesId,
  MarkdownTemplateDocument,
  TemplateFormatId,
  TemplateKind,
  TemplateWorkspace,
} from '../../../src/templates/types'
import type { FreeformDocument, FreeformSlide } from '../../../src/freeform/types'
import { TIMELINE_ITEMS_MAX } from '../../../src/freeform/timeline'

/** How much content a freeform template's pages hold before it spills over. */
export interface TemplateCapacity {
  /** The pages the deck draws besides its cover, section and ending, picked by what a page holds. */
  layouts?: DeckLayoutId[]
  coverSubtitle: boolean
  /** The cover lists the first page titles (a contents block). */
  coverContents: number
  sectionPoints: number
  sectionBody: boolean
  sectionQuote: boolean
  endingPoints: number
  endingBody: boolean
  endingQuote: boolean
}

/** What a poster template has room for (create_poster_from_content). */
export interface PosterCapacity {
  subtitle: boolean
  body: boolean
  /** A name to put on it (a certificate's recipient). */
  recipient: boolean
  /** Information lines ("时间：…", a menu's "拿铁：28"); a timeline takes them as its entries. */
  details: number
  cta: boolean
  tag: boolean
  brand: boolean
  image: boolean
  /** A table it draws at the content's size, up to this many rows and columns. */
  table?: { maxRows: number; maxColumns: number }
  /** A chart it fills from `chart` content (labels and series). */
  chart: boolean
  /** A timeline it fills with `details` lines (the part before the colon the time label). */
  timeline: boolean
  /** Transparent cutout subject layered above the display headline (`foregroundImage`). */
  foregroundImage?: boolean
  /** Editable multiply-blended surface label lines on the subject (`surfaceLabels`). */
  surfaceLabels?: number
  /** Companion formats supported for one-call multi-size campaign generation (`formats`). */
  campaignFormats?: TemplateFormatId[]
  /** Supports `tone: "dark"` to flip poster typography/CTA to warm ivory on moody backdrops while keeping surface labels dark. */
  darkTone?: boolean
}

export interface TemplateSummary {
  id: string
  series: string
  workspace: TemplateWorkspace
  /** deck: a cover, section pages and an ending (create_document_from_content); poster: one page (create_poster_from_content). */
  kind: TemplateKind
  /** The page size it is drawn at. */
  format: { id: string; name: string; ratio: string; width: number; height: number }
  title: string
  description: string
  pageCount: number
  tags: string[]
  /** What it is for, its style and its colours, as the template center files it (taxonomy.ts). */
  uses: string[]
  styles: string[]
  colors: string[]
  capacity?: TemplateCapacity
  posterCapacity?: PosterCapacity
}

function pointRoom(slots: SlideSlots): number {
  return slots.list ? 6 : slots.items?.length ?? 0
}

function capacityOf(series: string): TemplateCapacity | undefined {
  const slots = FREEFORM_TEMPLATE_SLOTS[series as keyof typeof FREEFORM_TEMPLATE_SLOTS]
  if (!slots) return undefined
  const layouts = Object.keys(slots.layouts ?? {}) as DeckLayoutId[]
  return {
    ...(layouts.length > 0 ? { layouts } : {}),
    coverSubtitle: Boolean(slots.cover.lead),
    coverContents: slots.cover.toc?.items?.length ?? (slots.cover.toc?.list ? 4 : 0),
    sectionPoints: pointRoom(slots.section),
    sectionBody: Boolean(slots.section.lead),
    sectionQuote: Boolean(slots.section.quote),
    endingPoints: pointRoom(slots.ending),
    endingBody: Boolean(slots.ending.lead),
    endingQuote: Boolean(slots.ending.quote),
  }
}

export type TemplateInstantiation =
  | { workspace: 'freeform'; document: FreeformDocument }
  | { workspace: 'markdown'; document: MarkdownTemplateDocument }

function posterCapacityOf(series: string): PosterCapacity | undefined {
  const slots = FREEFORM_POSTER_SLOTS[series as FreeformPosterSeriesId]
  if (!slots) return undefined
  return {
    subtitle: Boolean(slots.subtitle),
    body: Boolean(slots.body),
    recipient: Boolean(slots.recipient),
    details: slots.details?.length ?? (slots.timeline ? TIMELINE_ITEMS_MAX : 0),
    cta: Boolean(slots.cta),
    tag: Boolean(slots.tag),
    brand: Boolean(slots.brand),
    image: Boolean(slots.image),
    ...(slots.table ? { table: { maxRows: slots.table.layout.maxRows, maxColumns: slots.table.layout.maxColumns } } : {}),
    ...(slots.tableElement ? { table: { maxRows: 12, maxColumns: 6 } } : {}),
    chart: Boolean(slots.chart),
    timeline: Boolean(slots.timeline),
    ...(slots.foregroundImage ? { foregroundImage: true } : {}),
    ...(slots.surfaceLabels?.length ? { surfaceLabels: slots.surfaceLabels.length } : {}),
    ...(slots.campaignFormats ? { campaignFormats: Object.keys(slots.campaignFormats) as TemplateFormatId[] } : {}),
    ...(slots.darkTone ? { darkTone: true } : {}),
  }
}

/** Narrow list_templates to what the caller is shopping for. */
export interface TemplateFilter {
  /** deck: full card sets; poster: single pages. */
  kind?: TemplateKind
  /** Page-size id, matched as a case-insensitive substring (如 "xhs"、"a4"). */
  format?: string
  /** Words matched against the title, tags, use, style, size and description (finder.ts). */
  q?: string
}

export function listTemplates(filter: TemplateFilter = {}): TemplateSummary[] {
  const query = filter.q?.trim() ?? ''
  const matched = TEMPLATE_REGISTRY
    .map((template, index) => ({
      template,
      index,
      score: query ? templateScore(template, query) : 1,
    }))
    .filter(({ template, score }) => {
      if (score <= 0) return false
      if (filter.kind && template.kind !== filter.kind) return false
      if (filter.format && !template.format.toLowerCase().includes(filter.format.toLowerCase())) return false
      return true
    })
  if (query) matched.sort((a, b) => b.score - a.score || a.index - b.index)
  return matched.map(({ template }) => {
    const capacity = template.workspace === 'freeform' && template.kind === 'deck' ? capacityOf(template.series) : undefined
    const posterCapacity = template.kind === 'poster' ? posterCapacityOf(template.series) : undefined
    const facets = templateFacets(template)
    return {
      id: template.id,
      series: template.series,
      workspace: template.workspace,
      kind: template.kind,
      format: { ...templateFormat(template.format) },
      title: template.title,
      description: template.description,
      pageCount: template.pageCount,
      tags: [...template.tags],
      uses: facets.uses.map(useName),
      styles: facets.styles.map(styleName),
      colors: facets.colors.map(colorName),
      ...(capacity ? { capacity } : {}),
      ...(posterCapacity ? { posterCapacity } : {}),
    }
  })
}

/**
 * What list_templates shows per template unless details are asked for:
 * enough to pick one. Every template added makes the default answer longer,
 * so a card stays this short; capacity and the rest come from templateDetails.
 */
export interface TemplateCard {
  id: string
  title: string
  description: string
  kind: TemplateKind
  /** The page-size id (the details carry its name and pixels). */
  format: string
  uses: string[]
  styles: string[]
}

function compactCardDescription(description: string): string {
  // Keep the first clause for picking; full copy comes back from templateDetails(ids).
  const firstClause = description.split(/[，；。]/)[0]?.trim() || description.trim()
  return firstClause.length <= 28 ? firstClause : `${firstClause.slice(0, 27)}…`
}

export function templateCards(filter: TemplateFilter = {}): TemplateCard[] {
  return listTemplates(filter).map(({ id, title, description, kind, format, uses, styles }) => ({
    id, title, description: compactCardDescription(description), kind, format: format.id, uses, styles,
  }))
}

/** The full summaries of the templates asked for, in the order asked, and the ids no template has. */
export function templateDetails(ids: readonly string[]): { templates: TemplateSummary[]; unknown: string[] } {
  const byId = new Map(listTemplates().map((template) => [template.id, template]))
  return {
    templates: ids.flatMap((id) => byId.get(id) ?? []),
    unknown: ids.filter((id) => !byId.has(id)),
  }
}

export function instantiateTemplate(templateId: string): TemplateInstantiation {
  const template = TEMPLATE_REGISTRY.find((candidate) => candidate.id === templateId)
  if (!template) throw new Error(`未知模板 id：${templateId}（先用 list_templates 查询）。`)
  if (template.workspace === 'freeform') {
    if (!template.createFreeform) throw new Error(`模板 ${templateId} 缺少自由画布工厂`)
    return { workspace: 'freeform', document: template.createFreeform() }
  }
  if (!template.createMarkdown) throw new Error(`模板 ${templateId} 缺少 Markdown 工厂`)
  return { workspace: 'markdown', document: template.createMarkdown() }
}

export type TemplatePagesResult =
  | { ok: true; slides: FreeformSlide[] }
  | { ok: false; error: string }

/**
 * A freeform template's pages for slide/insert, by page number from 1 (all
 * of them when none are named). Every page is a fresh copy with its own ids,
 * so a page asked for twice comes in twice.
 */
export function templatePages(templateId: string, pages?: readonly number[]): TemplatePagesResult {
  const template = TEMPLATE_REGISTRY.find((candidate) => candidate.id === templateId)
  if (!template) return { ok: false, error: `未知模板 id：${templateId}（先用 list_templates 查询）。` }
  const create = template.workspace === 'freeform' ? template.createFreeform : undefined
  if (!create) return { ok: false, error: `${templateId} 是 Markdown 模板，不能加进自由画布文档。` }
  const all = create().slides
  if (!pages || pages.length === 0) return { ok: true, slides: all }
  const outside = pages.filter((page) => !Number.isInteger(page) || page < 1 || page > all.length)
  if (outside.length > 0) return { ok: false, error: `${templateId} 只有 ${all.length} 页，没有第 ${outside.join('、')} 页。` }
  return { ok: true, slides: pages.map((page) => create().slides[page - 1]) }
}

/** The freeform deck templates (cover, sections, ending). */
export function freeformTemplateIds(): string[] {
  return TEMPLATE_REGISTRY
    .filter((template) => template.workspace === 'freeform' && template.kind === 'deck' && typeof template.createFreeform === 'function')
    .map((template) => template.id)
}

/** The one-page poster templates. */
export function posterTemplateIds(): string[] {
  return TEMPLATE_REGISTRY
    .filter((template) => template.workspace === 'freeform' && template.kind === 'poster' && typeof template.createFreeform === 'function')
    .map((template) => template.id)
}
