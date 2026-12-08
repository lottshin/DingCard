// The template review sheet: every built-in template laid out as drawn, its
// pages checked and drawn to PNG, and a contact sheet of the lot — what a
// reviewer opens to see a new batch before it ships.
//
// Run it inside mcp/ with `npm run sheet:templates` (a built dist/ and system
// Chrome are needed); it writes one PNG per page into mcp/eval-out/templates/
// and report.json + sheet.html beside them. Not part of the test suite: the
// registry is reviewed by eye, not asserted.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, test } from 'vitest'
import { TEMPLATE_REGISTRY } from '../../../src/templates/registry'
import type { FreeformDocument } from '../../../src/freeform/types'
import { checkDocument } from '../render/check'
import { closeSharedBrowser, renderDocument } from '../render/renderer'

afterAll(async () => {
  await closeSharedBrowser()
})

/** Only the series named in DINGCARD_SHEET_SERIES (comma separated), or every freeform one. */
function wanted(series: string): boolean {
  const only = process.env.DINGCARD_SHEET_SERIES?.split(',').map((entry) => entry.trim()).filter(Boolean)
  return !only || only.includes(series)
}

interface SheetRow {
  id: string
  series: string
  title: string
  format: string
  pages: number
  issues: Array<{ kind: string; page: number; node: string | null; message: string }>
  files: string[]
  fonts?: string
}

/** Issues a template is allowed to show as drawn: its own sample copy is the design. */
const EXPECTED_AS_DRAWN = new Set(['sample-text'])

test('templates: check every built-in template and draw its pages', { timeout: 30 * 60_000 }, async () => {
  const root = path.resolve(__dirname, '../../eval-out/templates')
  mkdirSync(root, { recursive: true })
  // Rows already drawn by an earlier run stay, so a batch can be rendered on its own.
  const reportPath = path.join(root, 'report.json')
  const earlier: SheetRow[] = existsSync(reportPath)
    ? (JSON.parse(readFileSync(reportPath, 'utf8')) as { rows: SheetRow[] }).rows
    : []
  const rows: SheetRow[] = earlier.filter((row) => !wanted(row.series))
  for (const template of TEMPLATE_REGISTRY) {
    if (!wanted(template.series)) continue
    if (template.workspace === 'freeform') {
      const document: FreeformDocument = template.createFreeform!()
      const checked = await checkDocument(document)
      const issues: SheetRow['issues'] = checked.ok
        ? checked.issues
          .filter((issue) => !EXPECTED_AS_DRAWN.has(issue.kind))
          .map((issue) => ({ kind: issue.kind, page: issue.page, node: issue.node, message: issue.message }))
        : [{ kind: 'invalid', page: 0, node: null, message: checked.error }]
      const outDir = path.join(root, template.id)
      rmSync(outDir, { recursive: true, force: true })
      const rendered = await renderDocument(document, { outputDir: outDir, format: 'png', scale: 1 })
      const files = rendered.ok ? rendered.files.map((file) => path.relative(root, file.path)) : []
      if (!rendered.ok) issues.push({ kind: 'render', page: 0, node: null, message: rendered.error })
      rows.push({
        id: template.id,
        series: template.series,
        title: template.title,
        format: template.format,
        pages: document.slides.length,
        issues,
        files,
        ...(checked.ok && checked.fonts ? { fonts: JSON.stringify(checked.fonts) } : {}),
      })
      continue
    }
    rows.push({
      id: template.id,
      series: template.series,
      title: template.title,
      format: template.format,
      pages: template.pageCount,
      issues: [],
      files: [],
    })
  }

  const order = TEMPLATE_REGISTRY.map((template) => template.id)
  rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  writeFileSync(reportPath, `${JSON.stringify({ generated: new Date().toISOString(), rows }, null, 2)}\n`)
  const flagged = rows.filter((row) => row.issues.length > 0)
  const lines = [
    `# ${rows.length} 套模板的成图与体检`,
    '',
    `有问题的模板：${flagged.length} / ${rows.length}`,
    '',
    ...flagged.flatMap((row) => [
      `## ${row.series} · ${row.title}`,
      ...row.issues.map((issue) => `- p${issue.page} ${issue.kind}${issue.node ? ` (${issue.node})` : ''}: ${issue.message}`),
      '',
    ]),
  ]
  writeFileSync(path.join(root, 'sheet.md'), `${lines.join('\n')}\n`)
  // eslint-disable-next-line no-console
  console.log(`\n${rows.length} templates drawn, ${flagged.length} flagged → ${root}\n`)
  for (const row of flagged) {
    // eslint-disable-next-line no-console
    console.log(`${row.series}: ${row.issues.map((issue) => `${issue.kind}@p${issue.page}`).join(', ')}`)
  }
})
