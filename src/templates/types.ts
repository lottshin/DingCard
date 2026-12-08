import type { FreeformDocument } from '../freeform/types'
import type { Profile } from '../theme'

export type MarkdownTemplateSeriesId =
  | 'column'
  | 'memo'
  | 'letter'
  | 'night'
  | 'aurora'
  | 'doc'
  | 'xuan'
  | 'swiss'
  | 'journal'

/** Freeform templates that make a deck: a cover, pages for the sections, an ending. */
export type FreeformDeckSeriesId =
  | 'editorial'
  | 'checklist'
  | 'signal'
  | 'night-flight'
  | 'brutalist'
  | 'blueprint'
  | 'spotlight'
  | 'thesis'
  | 'founder-pitch'
  | 'linkedin-carousel'
  | 'xhs-howto'
  | 'xhs-roundup'
  | 'xhs-travel'
  | 'xhs-reading'

/**
 * Pages a deck can draw besides its section and closing pages, picked by what
 * a page holds: a paragraph or a point or two (statement), three or more
 * points (list), a chart, table, timeline or progress (data); and a closing
 * page that is only a sentence (closing).
 */
export type DeckLayoutId = 'statement' | 'list' | 'data' | 'closing'

/** Freeform templates that make one page: posters, covers, cards and flyers. */
export type FreeformPosterSeriesId =
  | 'talk-poster'
  | 'sale-poster'
  | 'hiring-poster'
  | 'festival-poster'
  | 'invitation'
  | 'quote-card'
  | 'product-card'
  | 'video-cover'
  | 'article-cover'
  | 'flyer'
  | 'note-cover'
  | 'photo-cover'
  | 'menu'
  | 'price-list'
  | 'certificate'
  | 'moments-grid'
  | 'timetable'
  | 'data-roundup'
  | 'birthday-card'
  | 'growth-timeline'
  | 'compare-table'
  | 'exhibition-poster'
  | 'launch-poster'
  | 'solar-term'
  | 'podcast-cover'
  | 'pitch-cover'
  | 'portfolio-cover'
  | 'dessert-menu'
  | 'wedding-invitation'
  | 'autumn-market'
  | 'magazine-cover'
  | 'book-list'
  | 'word-of-year'
  | 'music-festival'
  | 'travel-postcard'
  | 'design-week'
  | 'double-eleven'
  | 'christmas-card'
  | 'new-year-calendar'
  | 'spring-festival'
  | 'listicle-cover'
  | 'ridge-cover'
  | 'summit-visual'
  | 'gala-backdrop'
  | 'agenda-sheet'
  | 'annual-report'
  | 'stat-card'
  | 'countdown'
  | 'versus-cover'
  | 'habit-tracker'
  | 'fun-fact'
  | 'trip-route'
  | 'ranking-cover'
  | 'grand-opening'
  | 'race-bib'
  | 'live-show'
  | 'qixi-stars'
  | 'dragon-boat'
  | 'vinyl-cover'
  | 'intro-card'
  | 'daily-quote'
  | 'masthead-cover'
  | 'interview-cover'
  | 'resume'
  | 'notice'
  | 'food-review'
  | 'course-cover'
  | 'book-note'
  | 'event-banner'
  | 'mood-square'
  | 'article-hero'
  | 'og-card'
  | 'product-launch'
  | 'x-thread'
  | 'creator-card'
  | 'bento-grid'
  | 'release-notes'
  | 'youtube-thumb'
  | 'pricing-card'
  | 'architecture-card'
  | 'app-showcase'
  | 'jazz-night'
  | 'arch-biennale'
  | 'cinema-night'
  | 'kinetic-type'
  | 'ink-salon'
  | 'sonic-art'
  // Everyday sheets for a first design: what a beginner needs most often.
  | 'morning-note'
  | 'tip-list'
  | 'qa-card'
  | 'step-guide'
  | 'checklist-sheet'
  | 'poem-vertical'
  | 'outfit-log'
  | 'mood-note'
  | 'recipe-steps'
  | 'study-notes'
  // Modern single pages: rounded cards, gradients, a line icon in a disc.
  | 'wechat-topic'
  | 'blog-og'
  | 'podcast-episode'
  | 'newsletter-head'
  | 'product-hero'
  | 'review-verdict'
  | 'lesson-cover'
  | 'event-recap'
  | 'x-post'
  | 'webinar-invite'
  // Shop and print: vouchers, cards, lists and quotes.
  | 'coupon'
  | 'flash-sale'
  | 'member-card'
  | 'anniversary-sale'
  | 'drinks-menu'
  | 'teatime-set'
  | 'booking-slip'
  | 'referral'
  | 'franchise'
  | 'quote-sheet'
  // Life events: a first month, a new flat, a graduation, a festival, a mother's day, a pet.
  | 'baby-month'
  | 'housewarming'
  | 'graduation'
  | 'lantern-festival'
  | 'mothers-day'
  | 'pet-adoption'

export type FreeformTemplateSeriesId = FreeformDeckSeriesId | FreeformPosterSeriesId
export type TemplateSeriesId = MarkdownTemplateSeriesId | FreeformTemplateSeriesId
export type TemplateWorkspace = 'markdown' | 'freeform'

/** What a template makes: a deck of pages, or one poster page. */
export type TemplateKind = 'deck' | 'poster'

/** The page size a template is drawn at (formats.ts). */
export type TemplateFormatId =
  | 'xhs'
  | 'story'
  | 'square'
  | 'landscape'
  | 'wechat-cover'
  | 'a4'
  | 'a4-landscape'
  | 'moments-grid'
  | 'og'
  | 'portrait-4x5'

export interface MarkdownTemplateDocument {
  source: string
  platformId: string
  themeId: string
  fontFamily: string
  radius: number
  profile: Profile
}

export interface TemplateDefinition {
  id: string
  series: TemplateSeriesId
  workspace: TemplateWorkspace
  title: string
  description: string
  pageCount: number
  tags: readonly string[]
  kind: TemplateKind
  format: TemplateFormatId
  /** Native copy language; omitted defaults to Chinese ('zh'). Used for natural locale ordering. */
  locale?: 'zh' | 'en'
  createMarkdown?: () => MarkdownTemplateDocument
  createFreeform?: (lang?: 'zh' | 'en') => FreeformDocument
}
