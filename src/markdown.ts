import sanitizeHtml from 'sanitize-html'
import { marked } from 'marked'
import { store } from './storage'

export type MarkdownBlockKind =
  | 'paragraph'
  | 'heading'
  | 'blockquote'
  | 'list'
  | 'code'
  | 'image'
  | 'other'

export interface Block {
  /** rendered HTML for a single top-level markdown block */
  html: string
  /** raw source, kept for debugging / future editing features */
  raw: string
  /** stable semantic type used by template-aware pagination */
  kind: MarkdownBlockKind
  /** true when this is a manual page-break marker (a `---` line), not content */
  isBreak?: boolean
}

marked.setOptions({
  gfm: true,
  breaks: true,
})

/**
 * Collect image sources from parsed Markdown tokens.
 *
 * Traversing lexer output instead of matching source text keeps image-looking
 * content inside code spans and fenced code blocks out of the result.
 */
export function collectMarkdownImageSources(source: string): string[] {
  if (typeof source !== 'string' || !source.trim()) return []

  try {
    const sources: string[] = []
    const seenSources = new Set<string>()
    const seenNodes = new WeakSet<object>()

    const visit = (value: unknown) => {
      if (value === null || typeof value !== 'object' || seenNodes.has(value)) return
      seenNodes.add(value)

      if (Array.isArray(value)) {
        value.forEach(visit)
        return
      }

      const token = value as Record<string, unknown>
      if (token.type === 'image') {
        const href = typeof token.href === 'string' ? token.href.trim() : ''
        if (href && !seenSources.has(href)) {
          seenSources.add(href)
          sources.push(href)
        }
      }

      Object.values(token).forEach(visit)
    }

    visit(marked.lexer(source))
    return sources
  } catch {
    return []
  }
}

/**
 * Custom image rendering so images can be resized by dragging in the preview.
 *
 * Width is stored in the markdown itself using an `alt|width` convention:
 *   ![some caption|320](img:abc123)
 * The `|320` means "render this image 320px wide". Plain `![](url)` renders at
 * natural size (capped to the content width). We emit a wrapper span carrying
 * the width plus a drag handle; App wires the handle up to live-resize the
 * wrapper and write the new width back into the source. The handle is excluded
 * from PNG export via html-to-image's filter (see App.renderPage).
 *
 * The href in the markdown is usually a short `img:<id>` reference (see
 * imageStore.ts) — big base64 data URLs are kept OUT of the source so the
 * editor stays fast. We resolve the ref to the real data URL for the <img src>,
 * but keep the original href in data-href so the resize logic can locate this
 * exact image back in the source.
 */
marked.use({
  renderer: {
    image(href: string, _title: string | null, text: string): string {
      // Split a trailing `|<number>` off the alt text as the stored width.
      const m = text.match(/^(.*)\|(\d+)$/)
      const alt = m ? m[1] : text
      const width = m ? Number(m[2]) : null
      const widthStyle = width ? `width:${width}px;` : ''
      const ref = href ?? ''
      const src = store.images.resolve(ref)
      // data-href keeps the ORIGINAL href (short ref) so resize can find it in source.
      // data-alt lets a look print the description as a caption (marked has escaped it).
      return (
        `<span class="img-wrap" style="${widthStyle}" data-href="${encodeURIComponent(ref)}" data-alt="${alt}">` +
        `<img src="${src}" alt="${alt}" />` +
        `<span class="img-handle" aria-hidden="true"></span>` +
        `</span>`
      )
    },
  },
})

const wordSegmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl
  ? new Intl.Segmenter('zh-Hans', { granularity: 'word' })
  : null
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/

/** A clause this long may need to break inside; a shorter one breaks at its punctuation. */
const SHORT_CLAUSE = 8
const CLAUSE_END = /([，。！？；：、,.!?;:…—「」『』（）《》“”\s]+)/

/**
 * Mark the word boundaries inside runs of Chinese with U+200B. A look sets
 * headings and quotes `word-break: keep-all` with balanced lines, so they
 * break after a pause or between two words, never in the middle of one
 * (陌/生). A clause of up to eight characters gets no marks: it moves to the
 * next line whole, so the break falls on its punctuation. Tags and entities
 * are left alone: only a boundary with a Han character on both sides counts.
 */
export function markWordBreaks(html: string): string {
  if (!wordSegmenter) return html
  const markClause = (clause: string) => {
    if ([...clause].filter((character) => HAN.test(character)).length <= SHORT_CLAUSE) return clause
    let out = ''
    let previous = ''
    for (const { segment } of wordSegmenter.segment(clause)) {
      if (previous && HAN.test(previous.slice(-1)) && HAN.test(segment[0])) out += '\u200B'
      out += segment
      previous = segment
    }
    return out
  }
  return html.split(/(<[^>]*>)/).map((part, index) => {
    if (index % 2 === 1 || !HAN.test(part)) return part
    return part.split(CLAUSE_END).map((clause, at) => (at % 2 === 1 ? clause : markClause(clause))).join('')
  }).join('')
}

function isImageOnlyParagraph(raw: string): boolean {
  const token = marked.lexer(raw).find((candidate) => candidate.type !== 'space')
  if (!token || token.type !== 'paragraph' || !('tokens' in token) || !Array.isArray(token.tokens)) {
    return false
  }

  const meaningfulTokens = token.tokens.filter((inlineToken) => {
    if (inlineToken.type === 'space') return false
    return inlineToken.type !== 'text' || inlineToken.raw.trim().length > 0
  })

  return meaningfulTokens.length > 0 && meaningfulTokens.every((inlineToken) => inlineToken.type === 'image')
}

function renderParagraph(raw: string): Block | null {
  const text = raw.trim()
  if (!text) return null
  const html = `<p>${marked.parseInline(text) as string}</p>\n`
  return html.trim() ? { html, raw: text, kind: isImageOnlyParagraph(text) ? 'image' : 'paragraph' } : null
}

function renderListItem(text: string, ordered: boolean, start: number, raw = text): Block | null {
  const body = text.trim()
  if (!body) return null
  const tag = ordered ? 'ol' : 'ul'
  const startAttr = ordered ? ` start="${start}"` : ''
  // `- [ ] 买菜` / `- [x] 买菜`: a to-do, ticked or not, drawn by the stylesheet.
  const task = /^\[( |x|X)\]\s+(.*)$/.exec(body)
  if (task && task[2].trim()) {
    const done = task[1] !== ' '
    const html = `<${tag}${startAttr} class="task-list"><li class="task" data-done="${done}">${marked.parseInline(task[2].trim()) as string}</li></${tag}>\n`
    return { html, raw, kind: 'list' }
  }
  const html = `<${tag}${startAttr}><li>${marked.parseInline(body) as string}</li></${tag}>\n`
  return { html, raw, kind: 'list' }
}

function tokenKind(tokenType: string): MarkdownBlockKind {
  if (tokenType === 'heading') return 'heading'
  if (tokenType === 'blockquote') return 'blockquote'
  if (tokenType === 'code') return 'code'
  return 'other'
}

/** The marks a long line may be cut after; each one stays with the text it ends. */
const SENTENCE_END = '。！？!?；;'

/**
 * The stretches of a line that must not be cut: code spans, and links and
 * pictures whole — their words as well as their addresses. A picture's
 * description or address can hold a "！" or a ";" of its own, and cutting
 * there would tear the picture apart.
 */
function protectedRanges(line: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = []
  let index = 0
  while (index < line.length) {
    const character = line[index]
    if (character === '`') {
      const end = line.indexOf('`', index + 1)
      if (end === -1) break
      ranges.push([index, end + 1])
      index = end + 1
      continue
    }
    if (character === '[') {
      const end = linkEnd(line, index)
      if (end !== -1) {
        // A picture's "!" belongs to it.
        ranges.push([index > 0 && line[index - 1] === '!' ? index - 1 : index, end])
        index = end
        continue
      }
    }
    index += 1
  }
  return ranges
}

/**
 * Where the `[words](address)` that opens at `open` ends, nested brackets and
 * parentheses counted; -1 when the bracket opens no link.
 */
function linkEnd(line: string, open: number): number {
  let depth = 0
  let cursor = open
  for (; cursor < line.length; cursor += 1) {
    if (line[cursor] === '[') depth += 1
    else if (line[cursor] === ']' && --depth === 0) break
  }
  if (depth !== 0 || line[cursor + 1] !== '(') return -1
  depth = 1
  cursor += 2
  while (cursor < line.length && depth > 0) {
    if (line[cursor] === '(') depth += 1
    else if (line[cursor] === ')') depth -= 1
    cursor += 1
  }
  return depth === 0 ? cursor : -1
}

function splitLongLine(line: string): string[] {
  const text = line.trim()
  if (text.length <= 90) return text ? [text] : []

  // Cut after every sentence-ending mark, keeping the mark with the sentence
  // it closes. The pieces have to keep every character: a long line that
  // opens with "!" is a picture, and dropping that mark would turn the
  // picture into a plain link. A "!" that opens a picture ("![alt](…)") is
  // part of the picture's syntax, not the end of a sentence, and a mark
  // inside a code span or a link (its words or its address) is part of that
  // syntax too.
  const protectedSpans = protectedRanges(text)
  const isProtected = (index: number) =>
    protectedSpans.some(([start, end]) => index >= start && index < end)

  const pieces: string[] = []
  let current = ''
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    current += character
    const opensPicture = character === '!' && text[index + 1] === '['
    if (SENTENCE_END.includes(character) && !opensPicture && !isProtected(index)) {
      pieces.push(current)
      current = ''
    }
  }
  if (current) pieces.push(current)

  const chunks: string[] = []
  let buffer = ''

  for (const piece of pieces) {
    const next = buffer ? buffer + piece : piece
    if (buffer && next.length > 90) {
      chunks.push(buffer.trim())
      buffer = piece
    } else {
      buffer = next
    }
  }

  if (buffer.trim()) chunks.push(buffer.trim())
  return chunks.length ? chunks : [text]
}

function splitParagraph(raw: string): string[] {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .flatMap(splitLongLine)
    .filter(Boolean)
}

function listItemLines(raw: string): string[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  return lines
    .map((line, i) => {
      const trimmed = line.trim()
      if (!trimmed) return ''
      // First line owns the list marker; continuation lines should not remain
      // attached to the same <li>, otherwise one `1.` can swallow a whole article.
      return i === 0 ? trimmed.replace(/^([-+*]|\d+[.)])\s+/, '') : trimmed
    })
    .flatMap(splitLongLine)
    .filter(Boolean)
}

/**
 * Split markdown source into top-level blocks (paragraphs, headings, lists,
 * blockquotes, code fences, images, hr). Each block is rendered to HTML
 * independently so the paginator can measure and place it as an atomic unit.
 *
 * A horizontal rule (`---`) is NOT rendered as a line — it is emitted as a
 * manual page-break marker so users can force a new card wherever they want.
 *
 * Marked treats a long run of non-blank lines as ONE paragraph. That is bad for
 * card pagination because a single over-tall paragraph cannot be split safely by
 * the paginator after it has become HTML. For plain paragraphs, split by source
 * line first, then by long sentence chunks, so long articles can flow across
 * cards instead of being clipped at the bottom.
 */
/**
 * A standalone thematic-break line — `---`, `***` or `___` (3+ identical chars,
 * possibly spaced) alone on a line. In this app it is ALWAYS a manual page break.
 * We detect it ourselves (not via marked) because Markdown turns `text` directly
 * followed by `---` into a Setext heading — so marked would never emit an `hr`
 * there and the page break would be silently lost.
 */
function isPageBreakLine(line: string): boolean {
  const compact = line.trim().replace(/[ \t]/g, '')
  return /^(-{3,}|\*{3,}|_{3,})$/.test(compact)
}

/** Lex + render one segment (no page-break lines inside) into content blocks. */
function lexSegment(segment: string): Block[] {
  const blocks: Block[] = []
  if (!segment.trim()) return blocks

  for (const token of marked.lexer(segment)) {
    if (token.type === 'space') continue

    // A stray hr can still appear (e.g. from `***`); treat as a break too.
    if (token.type === 'hr') {
      blocks.push({ html: '', raw: token.raw ?? '---', kind: 'other', isBreak: true })
      continue
    }

    const raw = 'raw' in token ? (token.raw as string) : ''

    if (token.type === 'paragraph') {
      for (const part of splitParagraph(raw)) {
        const block = renderParagraph(part)
        if (block) blocks.push(block)
      }
      continue
    }

    if (token.type === 'list') {
      const list = token as never as {
        ordered?: boolean
        start?: number | ''
        items?: Array<{ raw?: string }>
      }
      const ordered = Boolean(list.ordered)
      const start = typeof list.start === 'number' ? list.start : 1

      for (const [i, item] of (list.items ?? []).entries()) {
        const parts = listItemLines(item.raw ?? '')
        parts.forEach((part, partIndex) => {
          const block =
            partIndex === 0
              ? renderListItem(part, ordered, start + i, ordered ? `${start + i}. ${part}` : `- ${part}`)
              : renderParagraph(part)
          if (block) blocks.push(block)
        })
      }
      continue
    }

    const parsed = marked.parser([token as never])
    const html = token.type === 'heading' || token.type === 'blockquote' ? markWordBreaks(parsed) : parsed
    if (html.trim()) blocks.push({ html, raw, kind: tokenKind(token.type) })
  }

  return blocks
}

/**
 * Split markdown source into top-level content blocks plus manual page-break
 * markers. We first cut the source on standalone `---`/`***`/`___` lines so a
 * page break works even when it sits directly under text (which Markdown would
 * otherwise parse as a Setext heading). Each segment between breaks is then
 * lexed independently.
 */
export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let buffer: string[] = []
  // Track fenced code blocks so a `---` INSIDE ``` / ~~~ is kept as code, not
  // mistaken for a manual page break (which would split the fence in two and
  // leave an unclosed block that swallows the rest of the document).
  let fence: string | null = null

  const flush = () => {
    blocks.push(...lexSegment(buffer.join('\n')))
    buffer = []
  }

  for (const line of lines) {
    const fenceMatch = line.trim().match(/^(`{3,}|~{3,})/)
    if (fenceMatch) {
      const marker = fenceMatch[1][0]
      if (fence === null) fence = marker
      else if (fence === marker) fence = null
    }

    if (fence === null && isPageBreakLine(line)) {
      flush()
      blocks.push({ html: '', raw: line.trim(), kind: 'other', isBreak: true })
    } else {
      buffer.push(line)
    }
  }
  flush()

  for (const block of blocks) {
    if (block.html) block.html = sanitizeHtml(block.html, markdownHtmlPolicy)
  }
  return blocks
}

const markdownHtmlPolicy: sanitizeHtml.IOptions = {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'input', 's', 'del', 'mark'],
  allowedAttributes: {
    a: ['href', 'title'], img: ['src', 'alt', 'title'],
    span: ['class', 'data-alt', 'data-href', 'aria-hidden', 'style'],
    li: ['class', 'data-done'], ul: ['class'], ol: ['start', 'class'],
    code: ['class'], th: ['align'], td: ['align'], input: ['type', 'checked', 'disabled'],
  },
  allowedClasses: { span: ['img-wrap', 'img-handle'], code: ['language-*'], li: ['task'], ol: ['task-list'], ul: ['task-list'] },
  allowedStyles: { span: { width: [/^\d+px$/] } },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https', 'data', 'blob'] },
  transformTags: {
    input: (_tag, attrs) => ({ tagName: 'input', attribs: { type: 'checkbox', disabled: '', ...(attrs.checked !== undefined ? { checked: '' } : {}) } }),
  },
  allowProtocolRelative: false,
}

/**
 * Write a new pixel width back into the markdown source for the image whose URL
 * is `href`. Rewrites `![alt](href)` / `![alt|old](href)` → `![alt|width](href)`.
 * Matching is by exact URL, which is effectively unique for pasted data URLs.
 * Returns the updated source (unchanged if the image wasn't found).
 */
export function setImageWidth(source: string, href: string, width: number): string {
  // Locate `](href)` then walk back to the opening `![`.
  const needle = `](${href})`
  const closeIdx = source.indexOf(needle)
  if (closeIdx < 0) return source
  const openIdx = source.lastIndexOf('![', closeIdx)
  if (openIdx < 0) return source

  const altRaw = source.slice(openIdx + 2, closeIdx) // between "![" and "]("
  const baseAlt = altRaw.replace(/\|\d+$/, '') // strip any existing width
  const replacement = `![${baseAlt}|${width}](${href})`
  return source.slice(0, openIdx) + replacement + source.slice(closeIdx + needle.length)
}
