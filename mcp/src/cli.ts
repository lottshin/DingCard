// dingcard CLI — lightweight command-line wrapper over DingCard's template
// composer, layout checker, and headless renderer for scripts, CI pipelines,
// and shell-based AI agents.

import { readFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { version as packageVersion } from '../package.json'
import { validateDocument } from './core/document'
import { expandPath, writeDocumentFile } from './core/documents'
import { embedLocalHtmlImages, embedLocalImages, embedLocalImageSource } from './core/localImages'
import { createDocumentFromOutline } from './core/outline'
import { composePoster, type PosterContent } from './core/poster'
import { instantiateTemplate, templateCards, templateDetails } from './core/templates'
import { checkDocument } from './render/check'
import { closeSharedBrowser, cutoutImage, importHtml, renderDocument, renderMarkdownDocument, type RenderOptions } from './render/renderer'

export interface CliIo {
  stdout: (line: string) => void
  stderr: (line: string) => void
  cwd: () => string
}

const DEFAULT_IO: CliIo = {
  stdout: (line) => process.stdout.write(`${line}\n`),
  stderr: (line) => process.stderr.write(`${line}\n`),
  cwd: () => process.cwd(),
}

const HELP_TEXT = `dingcard v${packageVersion} — DingCard CLI for posters, social cards, slide decks, and Markdown long reads.

Usage:
  dingcard templates [--kind deck|poster] [--format <fmt>] [--q <query>] [--id <id>...] [--json]
  dingcard outline <file.md> --template <id> [--out <dir>] [--save <doc.json>] [render options]
  dingcard poster --template <id> --title <text> [poster fields] [--out <dir>] [--save <doc.json>] [render options]
  dingcard html <file.html> [--width 1080] [--height 1440] [--out <dir>] [--save <doc.json>] [render options]
  dingcard markdown <file.md> [--template <id>] [--platform rednote|weibo|twitter] --out <dir> [--name <base>] [--json]
  dingcard check <doc.json> [--fix] [--write] [--json]
  dingcard render <doc.json> --out <dir> [render options]
  dingcard cutout <image> --out <out.png> [--mode auto|solid|ai] [--model hd|general|portrait] [--tolerance 36] [--outline 0] [--outline-color #ffffff] [--no-trim] [--json]

Poster fields:
  --subtitle <text>  --body <text>  --recipient <text>  --cta <text>
  --tag <text>       --brand <text> --image <path|url>  --detail <line> (repeatable)

Render options:
  --out <dir>        Output directory (PNG by default)
  --name <base>      Output filename prefix (default "dingcard")
  --format <fmt>     png (default) | jpeg | pdf
  --scale <1|2>      Pixel scale (default 1)
  --long             Stitch all pages into one tall image (png/jpeg)
  --grid             Slice square pages into 3x3 grid tiles (png/jpeg)
  --no-check         Skip automatic check_document(fix: true) before rendering
  --json             Print machine-readable JSON output

Examples:
  dingcard templates --kind poster --format xhs
  dingcard poster --template quote-card-freeform --title "Ship small, ship often" --out ./out
  dingcard outline ./notes.md --template editorial-freeform --out ./out --format pdf
  dingcard markdown ./article.md --template column-markdown --platform rednote --out ./out
`

function parseScale(raw: string | undefined): 1 | 2 {
  if (raw === undefined || raw === '1') return 1
  if (raw === '2') return 2
  throw new Error(`Invalid --scale "${raw}": expected 1 or 2`)
}

function parseFormat(raw: string | undefined): RenderOptions['format'] {
  if (raw === undefined || raw === 'png') return 'png'
  if (raw === 'jpeg' || raw === 'jpg') return 'jpeg'
  if (raw === 'pdf') return 'pdf'
  throw new Error(`Invalid --format "${raw}": expected png, jpeg, or pdf`)
}

function parsePositiveInt(raw: string | undefined, flag: string): number | undefined {
  if (raw === undefined) return undefined
  if (!/^\d+$/.test(raw)) throw new Error(`Invalid ${flag} "${raw}": expected a positive integer`)
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`Invalid ${flag} "${raw}": expected a positive integer`)
  return value
}

function printResult(io: CliIo, asJson: boolean, payload: unknown, humanLines: string[]): void {
  if (asJson) {
    io.stdout(JSON.stringify(payload, null, 2))
    return
  }
  for (const line of humanLines) io.stdout(line)
}

function printError(io: CliIo, asJson: boolean, message: string): number {
  if (asJson) io.stdout(JSON.stringify({ ok: false, error: message }))
  else io.stderr(`Error: ${message}`)
  return 1
}

async function cmdTemplates(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    options: {
      kind: { type: 'string' },
      format: { type: 'string' },
      q: { type: 'string' },
      id: { type: 'string', multiple: true },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const ids = parsed.values.id
  if (ids && ids.length > 0) {
    const details = templateDetails(ids)
    printResult(io, asJson, details, [
      ...details.templates.map((t) => `${t.id}  [${t.kind}, ${t.format.id} ${t.format.width}x${t.format.height}]  ${t.title} — ${t.description}`),
      ...(details.unknown.length > 0 ? [`Unknown ids: ${details.unknown.join(', ')}`] : []),
    ])
    return details.unknown.length > 0 && details.templates.length === 0 ? 1 : 0
  }
  const kind = parsed.values.kind
  if (kind !== undefined && kind !== 'deck' && kind !== 'poster') {
    return printError(io, asJson, `Invalid --kind "${kind}": expected deck or poster`)
  }
  const cards = templateCards({ kind, format: parsed.values.format, q: parsed.values.q })
  printResult(io, asJson, { templates: cards }, cards.map((t) => `${t.id.padEnd(32)} ${t.kind.padEnd(7)} ${t.format.padEnd(14)} ${t.title}`))
  return 0
}

async function finalizeFreeform(
  document: unknown,
  opts: {
    out?: string
    save?: string
    name?: string
    format: RenderOptions['format']
    scale: 1 | 2
    long: boolean
    grid: boolean
    noCheck: boolean
    asJson: boolean
    summary?: unknown
    notes?: unknown
  },
  io: CliIo,
): Promise<number> {
  let current = document
  let checkSummary: unknown = undefined

  if (opts.out && !opts.noCheck) {
    const checked = await checkDocument(current, { fix: true })
    if (!checked.ok) return printError(io, opts.asJson, checked.error)
    if (checked.document) current = checked.document
    checkSummary = {
      issueCount: checked.summary.issueCount,
      byKind: checked.summary.byKind,
      fixed: checked.fixed?.length ?? 0,
      snapped: checked.snapped?.length ?? 0,
    }
  }

  let savedPath: string | undefined
  if (opts.save) {
    const validated = validateDocument(current)
    if (!validated.ok) return printError(io, opts.asJson, validated.error)
    const written = await writeDocumentFile(validated.document, expandPath(opts.save, io.cwd()))
    savedPath = written.path
  }

  if (!opts.out) {
    if (!savedPath) return printError(io, opts.asJson, 'Provide --out <dir> to render or --save <doc.json> to write the document')
    printResult(io, opts.asJson, { ok: true, path: savedPath, ...(opts.summary ? { summary: opts.summary } : {}), ...(opts.notes ? { notes: opts.notes } : {}) }, [
      `Saved document: ${savedPath}`,
    ])
    return 0
  }

  const rendered = await renderDocument(current, {
    outputDir: expandPath(opts.out, io.cwd()),
    baseName: opts.name,
    format: opts.format,
    scale: opts.scale,
    long: opts.long,
    grid: opts.grid,
  })
  if (!rendered.ok) return printError(io, opts.asJson, rendered.error)

  const payload = {
    ok: true,
    files: rendered.files,
    ...(savedPath ? { saved: savedPath } : {}),
    ...(checkSummary ? { check: checkSummary } : {}),
    ...(opts.summary ? { summary: opts.summary } : {}),
    ...(opts.notes ? { notes: opts.notes } : {}),
    ...(rendered.fonts ? { fonts: rendered.fonts } : {}),
  }
  printResult(io, opts.asJson, payload, [
    ...(savedPath ? [`Saved document: ${savedPath}`] : []),
    ...rendered.files.map((file) => `Rendered: ${file.path} (${file.width}x${file.height}, ${file.bytes} B)`),
    ...(rendered.fonts ? [`Note: ${rendered.fonts.note}`] : []),
  ])
  return 0
}

async function cmdOutline(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      template: { type: 'string', short: 't' },
      out: { type: 'string', short: 'o' },
      save: { type: 'string' },
      name: { type: 'string' },
      format: { type: 'string' },
      scale: { type: 'string' },
      long: { type: 'boolean', default: false },
      grid: { type: 'boolean', default: false },
      'no-check': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const fileArg = parsed.positionals[0]
  if (!fileArg) return printError(io, asJson, 'Missing outline Markdown file path')
  const templateId = parsed.values.template
  if (!templateId) return printError(io, asJson, 'Missing required --template <id>')

  const filePath = expandPath(fileArg, io.cwd())
  const outline = await readFile(filePath, 'utf8')
  const composed = createDocumentFromOutline(outline, templateId)
  if (!composed.ok) return printError(io, asJson, composed.error)

  return finalizeFreeform(composed.document, {
    out: parsed.values.out,
    save: parsed.values.save,
    name: parsed.values.name ?? path.basename(filePath, path.extname(filePath)),
    format: parseFormat(parsed.values.format),
    scale: parseScale(parsed.values.scale),
    long: Boolean(parsed.values.long),
    grid: Boolean(parsed.values.grid),
    noCheck: Boolean(parsed.values['no-check']),
    asJson,
    summary: composed.summary,
  }, io)
}

async function cmdPoster(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    options: {
      template: { type: 'string', short: 't' },
      title: { type: 'string' },
      subtitle: { type: 'string' },
      body: { type: 'string' },
      recipient: { type: 'string' },
      detail: { type: 'string', multiple: true },
      cta: { type: 'string' },
      tag: { type: 'string' },
      brand: { type: 'string' },
      image: { type: 'string' },
      out: { type: 'string', short: 'o' },
      save: { type: 'string' },
      name: { type: 'string' },
      format: { type: 'string' },
      scale: { type: 'string' },
      long: { type: 'boolean', default: false },
      grid: { type: 'boolean', default: false },
      'no-check': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const templateId = parsed.values.template
  const title = parsed.values.title
  if (!templateId) return printError(io, asJson, 'Missing required --template <id>')
  if (!title) return printError(io, asJson, 'Missing required --title <text>')

  const content: PosterContent = {
    title,
    ...(parsed.values.subtitle ? { subtitle: parsed.values.subtitle } : {}),
    ...(parsed.values.body ? { body: parsed.values.body } : {}),
    ...(parsed.values.recipient ? { recipient: parsed.values.recipient } : {}),
    ...(parsed.values.detail && parsed.values.detail.length > 0 ? { details: parsed.values.detail } : {}),
    ...(parsed.values.cta ? { cta: parsed.values.cta } : {}),
    ...(parsed.values.tag ? { tag: parsed.values.tag } : {}),
    ...(parsed.values.brand ? { brand: parsed.values.brand } : {}),
    ...(parsed.values.image ? { image: parsed.values.image } : {}),
  }

  const composed = composePoster(templateId, content)
  if (!composed.ok) return printError(io, asJson, composed.error)
  const embedded = await embedLocalImages(composed.document, io.cwd())
  if (!embedded.ok) return printError(io, asJson, embedded.error)

  return finalizeFreeform(embedded.document, {
    out: parsed.values.out,
    save: parsed.values.save,
    name: parsed.values.name ?? templateId,
    format: parseFormat(parsed.values.format),
    scale: parseScale(parsed.values.scale),
    long: Boolean(parsed.values.long),
    grid: Boolean(parsed.values.grid),
    noCheck: Boolean(parsed.values['no-check']),
    asJson,
    summary: composed.summary,
  }, io)
}

async function cmdHtml(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      width: { type: 'string' },
      height: { type: 'string' },
      out: { type: 'string', short: 'o' },
      save: { type: 'string' },
      name: { type: 'string' },
      format: { type: 'string' },
      scale: { type: 'string' },
      long: { type: 'boolean', default: false },
      grid: { type: 'boolean', default: false },
      'no-check': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const fileArg = parsed.positionals[0]
  if (!fileArg) return printError(io, asJson, 'Missing HTML file path')

  const filePath = expandPath(fileArg, io.cwd())
  const source = await readFile(filePath, 'utf8')
  const embedded = await embedLocalHtmlImages(source, path.dirname(filePath))
  const imported = await importHtml(embedded.html, {
    width: parsePositiveInt(parsed.values.width, '--width'),
    height: parsePositiveInt(parsed.values.height, '--height'),
  })
  if (!imported.ok) return printError(io, asJson, imported.error)

  return finalizeFreeform(imported.document, {
    out: parsed.values.out,
    save: parsed.values.save,
    name: parsed.values.name ?? path.basename(filePath, path.extname(filePath)),
    format: parseFormat(parsed.values.format),
    scale: parseScale(parsed.values.scale),
    long: Boolean(parsed.values.long),
    grid: Boolean(parsed.values.grid),
    noCheck: Boolean(parsed.values['no-check']),
    asJson,
    notes: imported.notes,
  }, io)
}

async function cmdMarkdown(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      template: { type: 'string', short: 't', default: 'column-markdown' },
      platform: { type: 'string', default: 'rednote' },
      out: { type: 'string', short: 'o' },
      name: { type: 'string' },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const fileArg = parsed.positionals[0]
  if (!fileArg) return printError(io, asJson, 'Missing Markdown file path')
  if (!parsed.values.out) return printError(io, asJson, 'Missing required --out <dir>')
  const platform = parsed.values.platform
  if (platform !== 'rednote' && platform !== 'weibo' && platform !== 'twitter') {
    return printError(io, asJson, `Invalid --platform "${platform}": expected rednote, weibo, or twitter`)
  }

  const instance = instantiateTemplate(parsed.values.template ?? 'column-markdown')
  if (instance.workspace !== 'markdown') {
    return printError(io, asJson, `Template "${parsed.values.template}" is not a Markdown template (pick an id ending in -markdown)`)
  }
  const filePath = expandPath(fileArg, io.cwd())
  const source = await readFile(filePath, 'utf8')
  const envelope = { ...instance.document, source, platformId: platform }
  const rendered = await renderMarkdownDocument(envelope, {
    outputDir: expandPath(parsed.values.out, io.cwd()),
    baseName: parsed.values.name ?? path.basename(filePath, path.extname(filePath)),
  })
  if (!rendered.ok) return printError(io, asJson, rendered.error)

  printResult(io, asJson, { ok: true, files: rendered.files, ...(rendered.fonts ? { fonts: rendered.fonts } : {}) }, [
    ...rendered.files.map((file) => `Rendered: ${file.path} (${file.width}x${file.height}, ${file.bytes} B)`),
    ...(rendered.fonts ? [`Note: ${rendered.fonts.note}`] : []),
  ])
  return 0
}

async function cmdCheck(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      fix: { type: 'boolean', default: false },
      write: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const fileArg = parsed.positionals[0]
  if (!fileArg) return printError(io, asJson, 'Missing document JSON path')

  const filePath = expandPath(fileArg, io.cwd())
  const raw = JSON.parse(await readFile(filePath, 'utf8')) as unknown
  const validated = validateDocument(raw)
  if (!validated.ok) return printError(io, asJson, validated.error)
  const embedded = await embedLocalImages(validated.document, path.dirname(filePath))
  if (!embedded.ok) return printError(io, asJson, embedded.error)

  const checked = await checkDocument(embedded.document, { fix: Boolean(parsed.values.fix) })
  if (!checked.ok) return printError(io, asJson, checked.error)

  if (parsed.values.write && checked.document) {
    await writeDocumentFile(checked.document, filePath)
  }

  const { document: _doc, ...summary } = checked
  printResult(io, asJson, summary, [
    `Checked ${checked.summary.slideCount} page(s): ${checked.summary.issueCount} issue(s)`,
    ...checked.issues.map((issue) => `  [p${issue.page}] ${issue.kind}${issue.node ? ` (${issue.node})` : ''}: ${issue.message}`),
  ])
  return checked.summary.issueCount > 0 ? 2 : 0
}

async function cmdRender(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      name: { type: 'string' },
      format: { type: 'string' },
      scale: { type: 'string' },
      long: { type: 'boolean', default: false },
      grid: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const fileArg = parsed.positionals[0]
  if (!fileArg) return printError(io, asJson, 'Missing document JSON path')
  if (!parsed.values.out) return printError(io, asJson, 'Missing required --out <dir>')

  const filePath = expandPath(fileArg, io.cwd())
  const raw = JSON.parse(await readFile(filePath, 'utf8')) as unknown
  const validated = validateDocument(raw)
  if (!validated.ok) return printError(io, asJson, validated.error)
  const embedded = await embedLocalImages(validated.document, path.dirname(filePath))
  if (!embedded.ok) return printError(io, asJson, embedded.error)

  return finalizeFreeform(embedded.document, {
    out: parsed.values.out,
    name: parsed.values.name ?? path.basename(filePath, path.extname(filePath)),
    format: parseFormat(parsed.values.format),
    scale: parseScale(parsed.values.scale),
    long: Boolean(parsed.values.long),
    grid: Boolean(parsed.values.grid),
    noCheck: true,
    asJson,
  }, io)
}

async function cmdCutout(args: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      mode: { type: 'string', default: 'auto' },
      model: { type: 'string', default: 'hd' },
      tolerance: { type: 'string' },
      outline: { type: 'string' },
      'outline-color': { type: 'string', default: '#ffffff' },
      'no-trim': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
  const asJson = Boolean(parsed.values.json)
  const input = parsed.positionals[0]
  if (!input) return printError(io, asJson, 'Missing source image path or URL. Usage: dingcard cutout <image> --out <out.png>')
  if (!parsed.values.out) return printError(io, asJson, 'Missing --out <out.png>')

  const mode = parsed.values.mode
  if (mode !== 'auto' && mode !== 'solid' && mode !== 'ai') {
    return printError(io, asJson, `Invalid --mode "${mode}": expected auto, solid, or ai`)
  }
  const model = parsed.values.model
  if (model !== 'hd' && model !== 'general' && model !== 'portrait') {
    return printError(io, asJson, `Invalid --model "${model}": expected hd, general, or portrait`)
  }
  const tolerance = parsed.values.tolerance !== undefined ? Number(parsed.values.tolerance) : undefined
  if (tolerance !== undefined && (!Number.isFinite(tolerance) || tolerance < 4 || tolerance > 140)) {
    return printError(io, asJson, `Invalid --tolerance "${parsed.values.tolerance}": expected 4–140`)
  }
  const outlineWidth = parsed.values.outline !== undefined ? Number(parsed.values.outline) : 0
  if (!Number.isFinite(outlineWidth) || outlineWidth < 0 || outlineWidth > 64) {
    return printError(io, asJson, `Invalid --outline "${parsed.values.outline}": expected 0–64`)
  }

  const embedded = await embedLocalImageSource(input, io.cwd())
  if (!embedded.ok) return printError(io, asJson, embedded.error)
  const outputPath = expandPath(parsed.values.out, io.cwd())
  const result = await cutoutImage({
    src: embedded.src,
    mode,
    model,
    tolerance,
    trim: !parsed.values['no-trim'],
    outlineWidth: Math.round(outlineWidth),
    outlineColor: parsed.values['outline-color'],
    outputPath,
  })
  if (!result.ok) return printError(io, asJson, result.error)
  const summary = {
    ok: true,
    path: result.path,
    bytes: result.bytes,
    width: result.width,
    height: result.height,
    modeUsed: result.modeUsed,
    ...(result.modelUsed ? { modelUsed: result.modelUsed } : {}),
    trimmed: result.trimmed,
    hasTransparency: result.hasTransparency,
  }
  printResult(io, asJson, summary, [
    `Cutout written (${result.modeUsed}${result.modelUsed ? `/${result.modelUsed}` : ''}, ${result.width}x${result.height}, ${result.bytes} bytes):`,
    `  ${result.path}`,
  ])
  return 0
}

export async function runCli(argv: string[], io: CliIo = DEFAULT_IO): Promise<number> {
  const [command, ...rest] = argv
  if (!command || command === '-h' || command === '--help' || command === 'help') {
    io.stdout(HELP_TEXT.trimEnd())
    return 0
  }
  if (command === '-v' || command === '--version') {
    io.stdout(packageVersion)
    return 0
  }
  try {
    switch (command) {
      case 'templates':
        return await cmdTemplates(rest, io)
      case 'outline':
        return await cmdOutline(rest, io)
      case 'poster':
        return await cmdPoster(rest, io)
      case 'html':
        return await cmdHtml(rest, io)
      case 'markdown':
        return await cmdMarkdown(rest, io)
      case 'check':
        return await cmdCheck(rest, io)
      case 'render':
        return await cmdRender(rest, io)
      case 'cutout':
        return await cmdCutout(rest, io)
      default:
        return printError(io, rest.includes('--json'), `Unknown command "${command}". Run "dingcard --help" for usage.`)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return printError(io, rest.includes('--json'), message)
  } finally {
    await closeSharedBrowser()
  }
}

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
  runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code
  }).catch((error) => {
    console.error('[dingcard] Fatal error:', error)
    process.exitCode = 1
  })
}
