import { describe, expect, test } from 'vitest'
import { normalizeFreeformDocument } from '../../../src/freeform/sceneDocument'
import {
  freeformTemplateIds,
  posterTemplateIds,
  instantiateTemplate,
  listTemplates,
  templateCards,
  templateDetails,
  templatePages,
} from './templates'

describe('listTemplates', () => {
  test('lists every built-in template with full metadata', () => {
    const templates = listTemplates()
    const ids = templates.map((template) => template.id)
    expect(ids).toEqual(expect.arrayContaining([
      'column-markdown',
      'memo-markdown',
      'journal-markdown',
      'editorial-freeform',
      'checklist-freeform',
      'signal-freeform',
      'night-flight-freeform',
      'brutalist-freeform',
      'blueprint-freeform',
      'exhibition-poster-freeform',
      'portfolio-cover-freeform',
    ]))
    for (const template of templates) {
      expect(template.title.length).toBeGreaterThan(0)
      expect(template.description.length).toBeGreaterThan(0)
      expect(template.pageCount).toBeGreaterThan(0)
      expect(template.tags.length).toBeGreaterThan(0)
      // Filed the way the template center files it.
      expect(template.uses.length, template.id).toBeGreaterThan(0)
      expect(template.styles.length, template.id).toBeGreaterThan(0)
      expect(template.colors.length, template.id).toBeGreaterThan(0)
    }
  })

  test('q finds templates by what they are for and their style, not only their words', () => {
    const ids = (q: string) => listTemplates({ q }).map((template) => template.id)
    expect(ids('国风')).toEqual(expect.arrayContaining(['xuan-markdown', 'solar-term-freeform', 'festival-poster-freeform']))
    expect(ids('菜单价目')).toEqual(['menu-freeform', 'dessert-menu-freeform', 'price-list-freeform'])
    expect(listTemplates({ q: '长文卡片' }).every((template) => template.workspace === 'markdown')).toBe(true)
    expect(listTemplates({ kind: 'poster', q: 'PPT' }).map((template) => template.id)).toContain('pitch-cover-freeform')
    expect(ids('editorial')[0]).toBe('editorial-freeform')
    expect(ids('magazine')[0]).toBe('magazine-cover-freeform')
    expect(ids('product').slice(0, 2)).toEqual(['product-card-freeform', 'product-launch-freeform'])
  })

  test('freeform template ids cover the ten decks, poster ids the ninety-seven posters', () => {
    expect(freeformTemplateIds()).toHaveLength(10)
    expect(posterTemplateIds()).toHaveLength(97)
  })

  test('says what each template makes and the size it is drawn at, and what a poster has room for', () => {
    const templates = listTemplates()
    const talk = templates.find((template) => template.id === 'talk-poster-freeform')!
    expect(talk).toMatchObject({ kind: 'poster', format: { id: 'story', ratio: '9:16', width: 1080, height: 1920 } })
    expect(talk.posterCapacity).toEqual({ subtitle: true, body: false, recipient: false, details: 3, cta: true, tag: true, brand: true, image: true, chart: false, timeline: false })
    expect(talk.capacity).toBeUndefined()
    expect(templates.find((template) => template.id === 'certificate-freeform')).toMatchObject({
      format: { id: 'a4-landscape', width: 1754, height: 1240 },
      posterCapacity: { recipient: true, details: 2 },
    })
    expect(templates.find((template) => template.id === 'timetable-freeform')!.posterCapacity!.table).toEqual({ maxRows: 12, maxColumns: 8 })
    expect(templates.find((template) => template.id === 'compare-table-freeform')!.posterCapacity!.table).toEqual({ maxRows: 12, maxColumns: 6 })
    expect(templates.find((template) => template.id === 'menu-freeform')!.posterCapacity!.details).toBe(8)
    expect(templates.find((template) => template.id === 'data-roundup-freeform')!.posterCapacity!.chart).toBe(true)
    expect(templates.find((template) => template.id === 'growth-timeline-freeform')!.posterCapacity).toMatchObject({ details: 5, chart: false, timeline: false })
    expect(templates.find((template) => template.id === 'moments-grid-freeform')).toMatchObject({ format: { id: 'moments-grid', width: 3240, height: 3240 } })
    for (const [id, format, width, height] of [
      ['layered-hero-freeform', 'xhs', 1080, 1440],
      ['layered-banner-freeform', 'landscape', 1920, 1080],
      ['layered-square-freeform', 'square', 1080, 1080],
      ['layered-story-freeform', 'story', 1080, 1920],
    ] as const) {
      expect(templates.find((template) => template.id === id)).toMatchObject({
        kind: 'poster',
        format: { id: format, width, height },
        posterCapacity: {
          foregroundImage: true,
          surfaceLabels: 3,
          campaignFormats: ['xhs', 'landscape', 'square', 'story'],
          darkTone: true,
        },
      })
    }
    // Non-layered posters omit optional layered capacity keys.
    expect('foregroundImage' in talk.posterCapacity!).toBe(false)
    expect('surfaceLabels' in talk.posterCapacity!).toBe(false)
    expect('campaignFormats' in talk.posterCapacity!).toBe(false)
    expect('darkTone' in talk.posterCapacity!).toBe(false)
    expect(listTemplates({ q: 'layered' }).map((template) => template.id)).toEqual([
      'layered-hero-freeform',
      'layered-banner-freeform',
      'layered-square-freeform',
      'layered-story-freeform',
    ])
    const editorial = templates.find((template) => template.id === 'editorial-freeform')!
    expect(editorial).toMatchObject({ kind: 'deck', format: { id: 'xhs', width: 1080, height: 1440 } })
    expect(editorial.capacity).toBeDefined()
    expect(editorial.posterCapacity).toBeUndefined()
  })
})

describe('templateCards and templateDetails', () => {
  test('a card carries what picking needs, the same filters apply', () => {
    const cards = templateCards({ kind: 'poster', format: 'a4' })
    expect(cards.map((card) => card.id)).toEqual(listTemplates({ kind: 'poster', format: 'a4' }).map((template) => template.id))
    expect(cards.find((card) => card.id === 'menu-freeform')).toEqual({
      id: 'menu-freeform', title: '菜单', description: expect.any(String), kind: 'poster', format: 'a4', uses: expect.any(Array), styles: expect.any(Array),
    })
  })

  test('details come in the order asked, unknown ids named', () => {
    const { templates, unknown } = templateDetails(['menu-freeform', 'nope-freeform', 'editorial-freeform'])
    expect(templates.map((template) => template.id)).toEqual(['menu-freeform', 'editorial-freeform'])
    expect(templates[0].posterCapacity?.details).toBe(8)
    expect(templates[1].capacity?.sectionPoints).toBe(3)
    expect(unknown).toEqual(['nope-freeform'])
  })
})

describe('instantiateTemplate', () => {
  test('freeform templates produce v7-valid documents', () => {
    for (const id of freeformTemplateIds()) {
      const instantiation = instantiateTemplate(id)
      expect(instantiation.workspace).toBe('freeform')
      if (instantiation.workspace !== 'freeform') continue
      expect(normalizeFreeformDocument(instantiation.document)).not.toBeNull()
      expect(instantiation.document.slides.length).toBeGreaterThan(0)
    }
  })

  test('each instantiation returns a fresh document (no shared node ids)', () => {
    const first = instantiateTemplate('editorial-freeform')
    const second = instantiateTemplate('editorial-freeform')
    if (first.workspace !== 'freeform' || second.workspace !== 'freeform') {
      throw new Error('expected freeform instantiations')
    }
    const slideIdsA = first.document.slides.map((slide) => slide.id).join(',')
    const slideIdsB = second.document.slides.map((slide) => slide.id).join(',')
    expect(slideIdsA).not.toEqual(slideIdsB)
  })

  test('markdown templates return their source envelope', () => {
    const instantiation = instantiateTemplate('column-markdown')
    expect(instantiation.workspace).toBe('markdown')
    if (instantiation.workspace !== 'markdown') return
    expect(instantiation.document.source).toContain('#')
    expect(instantiation.document.platformId).toBe('rednote')
    expect(instantiation.document.fontFamily.length).toBeGreaterThan(0)
  })

  test('unknown template ids fail with a pointer to list_templates, not the whole id list', () => {
    expect(() => instantiateTemplate('nope-freeform')).toThrow(/list_templates/)
  })
})

describe('templatePages', () => {
  test('gives a template\'s pages by number, each a fresh copy', () => {
    const all = templatePages('editorial-freeform')
    if (!all.ok) throw new Error(all.error)
    expect(all.slides.map((slide) => slide.name)).toEqual(['封面', '内页', '结尾'])

    const picked = templatePages('editorial-freeform', [2, 2, 3])
    if (!picked.ok) throw new Error(picked.error)
    expect(picked.slides.map((slide) => slide.name)).toEqual(['内页', '内页', '结尾'])
    // The same page twice: two pages, no id shared between them.
    expect(new Set(picked.slides.map((slide) => slide.id)).size).toBe(3)
    expect(picked.slides[0].nodes[0].id).not.toBe(picked.slides[1].nodes[0].id)

    const poster = templatePages('talk-poster-freeform')
    expect(poster.ok && poster.slides.map((slide) => [slide.width, slide.height])).toEqual([[1080, 1920]])
  })

  test('says what it cannot give', () => {
    expect(templatePages('editorial-freeform', [4])).toMatchObject({ ok: false, error: expect.stringContaining('只有 3 页') })
    expect(templatePages('nope')).toMatchObject({ ok: false, error: expect.stringContaining('未知模板') })
    expect(templatePages('column-markdown')).toMatchObject({ ok: false, error: expect.stringContaining('Markdown') })
  })
})
