// How the template center sorts templates for finding them, the way
// commercial galleries do (Canva, 稿定): by what a template is for, then by
// its style and its colours. Sizes are formats.ts. Every template in the
// registry has an entry here (registry.test.ts).

import type { TemplateDefinition, TemplateSeriesId } from './types'

/** What a template is for, the first thing a gallery asks. */
export const TEMPLATE_USES = [
  { id: 'article', name: '长文卡片' },
  { id: 'carousel', name: '图文套图' },
  { id: 'social', name: '社交配图' },
  { id: 'event', name: '活动海报' },
  { id: 'promo', name: '营销电商' },
  { id: 'menu', name: '菜单价目' },
  { id: 'festival', name: '节日节气' },
  { id: 'invite', name: '邀请贺卡' },
  { id: 'office', name: '办公学习' },
] as const

export const TEMPLATE_STYLES = [
  { id: 'minimal', name: '简约' },
  { id: 'editorial', name: '杂志' },
  { id: 'literary', name: '文艺' },
  { id: 'chinese', name: '国风' },
  { id: 'retro', name: '复古' },
  { id: 'handdrawn', name: '手绘' },
  { id: 'elegant', name: '优雅' },
  { id: 'bold', name: '潮酷' },
  { id: 'business', name: '商务' },
  { id: 'fresh', name: '清新' },
] as const

/** Colour families, each with the swatch the filter shows. */
export const TEMPLATE_COLORS = [
  { id: 'white', name: '白色', swatch: '#ffffff' },
  { id: 'beige', name: '米色', swatch: '#efe4cf' },
  { id: 'gray', name: '灰色', swatch: '#9b9b98' },
  { id: 'black', name: '黑色', swatch: '#1d1d1f' },
  { id: 'red', name: '红色', swatch: '#d33b2c' },
  { id: 'orange', name: '橙色', swatch: '#ec8a3c' },
  { id: 'yellow', name: '黄色', swatch: '#f2c84b' },
  { id: 'green', name: '绿色', swatch: '#3c8c5b' },
  { id: 'blue', name: '蓝色', swatch: '#3467d6' },
  { id: 'purple', name: '紫色', swatch: '#8b62d9' },
  { id: 'pink', name: '粉色', swatch: '#ef93b4' },
] as const

export type TemplateUseId = (typeof TEMPLATE_USES)[number]['id']
export type TemplateStyleId = (typeof TEMPLATE_STYLES)[number]['id']
export type TemplateColorId = (typeof TEMPLATE_COLORS)[number]['id']

export interface TemplateFacets {
  uses: readonly TemplateUseId[]
  styles: readonly TemplateStyleId[]
  colors: readonly TemplateColorId[]
}

const facets = (uses: TemplateUseId[], styles: TemplateStyleId[], colors: TemplateColorId[]): TemplateFacets => ({ uses, styles, colors })

export const TEMPLATE_FACETS: Record<TemplateSeriesId, TemplateFacets> = {
  // Markdown looks
  column: facets(['article'], ['editorial', 'literary'], ['beige', 'red']),
  memo: facets(['article'], ['minimal', 'fresh'], ['white', 'yellow']),
  letter: facets(['article'], ['literary', 'retro'], ['beige', 'red']),
  night: facets(['article'], ['literary'], ['black']),
  aurora: facets(['article'], ['fresh'], ['purple', 'pink', 'blue']),
  doc: facets(['article'], ['business', 'minimal'], ['white', 'blue']),
  xuan: facets(['article'], ['chinese'], ['beige', 'red']),
  swiss: facets(['article'], ['bold', 'minimal'], ['white', 'red']),
  journal: facets(['article'], ['handdrawn', 'fresh'], ['beige', 'orange']),
  // Decks
  editorial: facets(['carousel'], ['editorial'], ['beige', 'red']),
  checklist: facets(['carousel'], ['minimal', 'fresh'], ['green', 'white']),
  signal: facets(['carousel'], ['bold'], ['beige', 'red']),
  'night-flight': facets(['carousel'], ['literary'], ['black', 'blue']),
  brutalist: facets(['carousel'], ['bold'], ['yellow', 'black']),
  blueprint: facets(['carousel'], ['business'], ['blue']),
  spotlight: facets(['carousel', 'office'], ['minimal', 'business'], ['orange', 'white']),
  thesis: facets(['carousel', 'office'], ['business', 'elegant'], ['blue', 'white']),
  'founder-pitch': facets(['carousel', 'office'], ['business', 'bold'], ['black', 'blue', 'purple']),
  'linkedin-carousel': facets(['carousel', 'social'], ['editorial', 'minimal'], ['beige', 'blue']),
  'xhs-howto': facets(['carousel'], ['minimal', 'fresh'], ['white', 'blue']),
  'xhs-roundup': facets(['carousel'], ['editorial'], ['beige', 'red']),
  'xhs-travel': facets(['carousel'], ['fresh', 'handdrawn'], ['blue', 'beige']),
  'xhs-reading': facets(['carousel'], ['literary', 'elegant'], ['beige', 'orange']),
  // Posters
  'note-cover': facets(['social'], ['fresh'], ['beige', 'yellow']),
  'photo-cover': facets(['social'], ['retro'], ['beige', 'black']),
  'portfolio-cover': facets(['social'], ['elegant', 'editorial'], ['black', 'red']),
  menu: facets(['menu'], ['minimal', 'retro'], ['beige', 'orange']),
  'dessert-menu': facets(['menu'], ['handdrawn'], ['beige', 'orange', 'yellow']),
  'price-list': facets(['menu', 'promo'], ['retro'], ['red', 'white']),
  certificate: facets(['office'], ['elegant'], ['beige', 'yellow']),
  'moments-grid': facets(['social', 'festival'], ['handdrawn'], ['purple', 'orange', 'pink']),
  timetable: facets(['office'], ['fresh'], ['white', 'blue', 'yellow']),
  'exhibition-poster': facets(['event'], ['bold', 'minimal'], ['white', 'black']),
  'talk-poster': facets(['event'], ['editorial'], ['beige', 'black']),
  'launch-poster': facets(['promo', 'event'], ['bold'], ['black', 'blue', 'purple']),
  'sale-poster': facets(['promo'], ['bold'], ['orange']),
  'hiring-poster': facets(['office', 'event'], ['minimal', 'fresh'], ['beige', 'blue', 'orange']),
  'festival-poster': facets(['festival'], ['chinese'], ['blue', 'yellow']),
  'solar-term': facets(['festival'], ['chinese'], ['beige', 'red']),
  invitation: facets(['invite'], ['elegant'], ['green', 'yellow']),
  'wedding-invitation': facets(['invite'], ['elegant'], ['white', 'green']),
  'birthday-card': facets(['invite'], ['fresh'], ['pink', 'beige']),
  'autumn-market': facets(['event'], ['handdrawn'], ['beige', 'orange']),
  'quote-card': facets(['social'], ['minimal', 'literary'], ['beige', 'red']),
  'product-card': facets(['promo'], ['fresh'], ['green']),
  'video-cover': facets(['social'], ['bold'], ['black', 'yellow']),
  'pitch-cover': facets(['office'], ['business', 'minimal'], ['blue', 'white']),
  'podcast-cover': facets(['social'], ['retro', 'bold'], ['beige', 'red', 'blue']),
  'article-cover': facets(['social'], ['editorial'], ['blue', 'black']),
  flyer: facets(['event'], ['fresh'], ['beige', 'orange']),
  'data-roundup': facets(['office'], ['editorial', 'business'], ['beige', 'red']),
  'compare-table': facets(['office'], ['business'], ['blue', 'white']),
  'growth-timeline': facets(['office'], ['elegant'], ['green', 'yellow']),
  'magazine-cover': facets(['social'], ['editorial', 'elegant'], ['beige', 'black']),
  'book-list': facets(['social'], ['literary', 'fresh'], ['beige', 'green', 'orange']),
  'word-of-year': facets(['festival', 'social'], ['chinese', 'minimal'], ['white', 'red', 'black']),
  'music-festival': facets(['event'], ['bold', 'retro'], ['purple', 'pink', 'yellow']),
  'travel-postcard': facets(['invite', 'social'], ['retro'], ['beige', 'red', 'blue']),
  'design-week': facets(['event'], ['bold', 'minimal'], ['white', 'red', 'black']),
  'double-eleven': facets(['promo', 'festival'], ['bold'], ['red', 'yellow']),
  'christmas-card': facets(['festival', 'invite'], ['retro', 'handdrawn'], ['red', 'green']),
  'new-year-calendar': facets(['festival', 'social'], ['retro', 'minimal'], ['blue', 'red', 'beige']),
  'spring-festival': facets(['festival', 'invite'], ['chinese'], ['red', 'yellow']),
  'listicle-cover': facets(['social'], ['editorial', 'minimal'], ['red', 'beige']),
  'ridge-cover': facets(['social'], ['literary', 'fresh'], ['blue', 'beige']),
  'summit-visual': facets(['event'], ['business', 'bold'], ['black', 'blue', 'green']),
  'gala-backdrop': facets(['event', 'festival'], ['elegant', 'retro'], ['black', 'yellow']),
  'agenda-sheet': facets(['event', 'office'], ['business', 'minimal'], ['blue', 'white']),
  'annual-report': facets(['office'], ['business', 'elegant'], ['white', 'blue']),
  'stat-card': facets(['social', 'office'], ['minimal', 'bold'], ['blue']),
  'countdown': facets(['event', 'promo'], ['minimal'], ['beige', 'black']),
  'versus-cover': facets(["social", "promo"], ["bold"], ["yellow", "black"]),
  'habit-tracker': facets(["social", "office"], ["fresh", "minimal"], ["green"]),
  'fun-fact': facets(["social"], ["bold"], ["yellow"]),
  'trip-route': facets(["social"], ["handdrawn", "fresh"], ["blue", "beige"]),
  'ranking-cover': facets(["social", "promo"], ["bold"], ["black", "orange"]),
  'grand-opening': facets(["promo", "event"], ["retro"], ["red", "beige"]),
  'race-bib': facets(["event"], ["bold"], ["orange", "black"]),
  'live-show': facets(["promo", "event"], ["bold"], ["black", "red"]),
  'qixi-stars': facets(["festival", "invite"], ["elegant", "chinese"], ["purple", "blue"]),
  'dragon-boat': facets(["festival"], ["chinese"], ["red", "beige"]),
  'vinyl-cover': facets(["social"], ["retro"], ["blue", "black"]),
  'intro-card': facets(["social"], ["bold"], ["red", "beige"]),
  'daily-quote': facets(["social"], ["elegant", "literary"], ["blue", "yellow"]),
  'masthead-cover': facets(["social"], ["editorial", "retro"], ["beige", "black"]),
  'interview-cover': facets(["social"], ["editorial", "elegant"], ["orange", "beige"]),
  'resume': facets(["office"], ["minimal", "business"], ["white", "blue"]),
  'notice': facets(["office"], ["business"], ["red", "white"]),
  'food-review': facets(["social"], ["handdrawn", "fresh"], ["beige", "orange"]),
  'course-cover': facets(["office"], ["fresh", "minimal"], ["yellow", "white"]),
  'book-note': facets(["social"], ["literary", "handdrawn"], ["beige", "red"]),
  'event-banner': facets(["event"], ["retro"], ["blue", "beige"]),
  'mood-square': facets(["social"], ["minimal", "bold"], ["beige", "red"]),
  'article-hero': facets(["social"], ["literary"], ["green", "white"]),
  'og-card': facets(['social', 'promo'], ['bold', 'business'], ['black', 'blue']),
  'product-launch': facets(['promo', 'social'], ['editorial', 'minimal'], ['beige', 'orange']),
  'x-thread': facets(['social'], ['minimal', 'bold'], ['white', 'black', 'blue']),
  'creator-card': facets(['social'], ['editorial', 'elegant'], ['green', 'beige']),
  'bento-grid': facets(['promo', 'social', 'office'], ['minimal', 'bold'], ['beige', 'orange', 'black']),
  'release-notes': facets(['social', 'promo'], ['minimal', 'business'], ['beige', 'green', 'blue']),
  'youtube-thumb': facets(['social', 'promo'], ['bold'], ['black', 'yellow', 'red']),
  'pricing-card': facets(['promo', 'office'], ['business', 'minimal'], ['beige', 'black', 'yellow']),
  'architecture-card': facets(['office', 'social'], ['business', 'minimal'], ['beige', 'blue', 'orange']),
  'app-showcase': facets(['promo', 'social'], ['editorial', 'minimal'], ['beige', 'blue', 'black']),
  'jazz-night': facets(['event', 'social'], ['retro', 'editorial'], ['beige', 'blue', 'red', 'yellow']),
  'arch-biennale': facets(['event'], ['minimal', 'editorial'], ['beige', 'gray', 'black', 'orange']),
  'cinema-night': facets(['event', 'social'], ['elegant', 'literary'], ['black', 'red', 'orange', 'blue']),
  'kinetic-type': facets(['event'], ['bold', 'minimal'], ['white', 'blue', 'black', 'red']),
  'ink-salon': facets(['event', 'invite'], ['chinese', 'literary'], ['beige', 'black', 'red']),
  'sonic-art': facets(['event', 'promo'], ['bold'], ['black', 'green', 'blue', 'pink']),
  // Everyday sheets for a first design.
  'morning-note': facets(['social'], ['elegant', 'literary'], ['beige', 'orange']),
  'tip-list': facets(['social', 'office'], ['minimal'], ['white', 'blue']),
  'qa-card': facets(['social'], ['bold'], ['black', 'yellow']),
  'step-guide': facets(['social', 'office'], ['fresh', 'minimal'], ['green', 'white']),
  'checklist-sheet': facets(['office', 'social'], ['handdrawn', 'minimal'], ['beige', 'red']),
  'poem-vertical': facets(['social'], ['chinese', 'literary'], ['beige', 'black']),
  'outfit-log': facets(['social'], ['elegant', 'minimal'], ['beige', 'gray']),
  'mood-note': facets(['social'], ['handdrawn', 'fresh'], ['pink', 'yellow']),
  'recipe-steps': facets(['social'], ['fresh'], ['green', 'orange']),
  'study-notes': facets(['office', 'social'], ['minimal', 'editorial'], ['yellow', 'black']),
  // Modern single pages
  'wechat-topic': facets(['social'], ['business', 'minimal'], ['blue', 'black']),
  'blog-og': facets(['social', 'office'], ['minimal', 'editorial'], ['white', 'purple']),
  'podcast-episode': facets(['social'], ['bold', 'retro'], ['purple', 'black']),
  'newsletter-head': facets(['social', 'office'], ['minimal', 'editorial'], ['white', 'blue']),
  'product-hero': facets(['promo'], ['minimal', 'fresh'], ['white', 'red']),
  'review-verdict': facets(['social', 'office'], ['minimal', 'business'], ['white', 'green']),
  'lesson-cover': facets(['office', 'social'], ['fresh', 'minimal'], ['blue', 'purple']),
  'event-recap': facets(['event', 'office'], ['editorial', 'business'], ['black', 'blue']),
  'x-post': facets(['social'], ['minimal'], ['white', 'black']),
  'webinar-invite': facets(['event', 'office'], ['bold', 'business'], ['black', 'blue']),
  // Shop and print
  coupon: facets(['promo', 'event'], ['retro', 'bold'], ['orange', 'yellow']),
  'flash-sale': facets(['promo'], ['bold'], ['red', 'black']),
  'member-card': facets(['promo'], ['elegant', 'business'], ['black', 'yellow']),
  'anniversary-sale': facets(['promo', 'festival'], ['retro', 'elegant'], ['pink', 'red']),
  'drinks-menu': facets(['menu'], ['elegant'], ['beige', 'gray']),
  'teatime-set': facets(['menu'], ['elegant', 'fresh'], ['beige', 'green']),
  'booking-slip': facets(['promo', 'office'], ['minimal', 'fresh'], ['green', 'white']),
  referral: facets(['promo'], ['bold', 'minimal'], ['blue', 'white']),
  franchise: facets(['promo', 'office'], ['business'], ['blue', 'white']),
  'quote-sheet': facets(['office', 'promo'], ['business', 'minimal'], ['white', 'blue']),
  // Life events
  'baby-month': facets(['invite'], ['elegant', 'fresh'], ['pink', 'beige']),
  housewarming: facets(['invite'], ['chinese', 'elegant'], ['red', 'beige']),
  graduation: facets(['invite', 'event'], ['fresh', 'minimal'], ['blue', 'white']),
  'lantern-festival': facets(['festival', 'invite'], ['chinese'], ['red', 'yellow']),
  'mothers-day': facets(['festival', 'invite'], ['literary', 'elegant'], ['pink', 'beige']),
  'pet-adoption': facets(['social', 'invite'], ['fresh'], ['green', 'beige']),
}

export function templateFacets(template: Pick<TemplateDefinition, 'series'>): TemplateFacets {
  return TEMPLATE_FACETS[template.series]
}
