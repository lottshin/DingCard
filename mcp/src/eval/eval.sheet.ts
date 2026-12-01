// The browser half of the release eval: every brief composes (proved offline
// by eval.test.ts), then check_document counts its issues, what the generator
// left off the page is counted with them, and every page of each result lands
// on one row of a contact sheet — a deck's charts and tables live on its
// inner pages, not its cover. Run it with
// `npm run eval` inside mcp/ (a built dist/ and system Chrome are needed);
// it writes report.json and sheet.html into mcp/eval-out/. CI runs it with
// the render tests, keeps eval-out/ as the run's eval-sheet artefact and
// lists the totals in the job summary.

import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, expect, test } from 'vitest'
import { checkDocument } from '../render/check'
import { closeSharedBrowser, renderPreviews } from '../render/renderer'

afterAll(async () => {
  await closeSharedBrowser()
})
import { composeDeck } from '../core/compose'
import { createDocumentFromOutline } from '../core/outline'
import { composePoster } from '../core/poster'
import type { FreeformDocument } from '../../../src/freeform/types'
import { EVAL_PROMPTS, droppedFrom, type EvalPrompt } from './prompts'

function composeOf(prompt: EvalPrompt): { ok: true; document: FreeformDocument; dropped: string[] } {
  const composed = prompt.kind === 'deck'
    ? composeDeck(prompt.templateId, prompt.content)
    : prompt.kind === 'outline'
      ? createDocumentFromOutline(prompt.outline, prompt.templateId)
      : composePoster(prompt.templateId, prompt.content)
  expect(composed.ok).toBe(true)
  if (!composed.ok) throw new Error(composed.error)
  return { ok: true, document: composed.document, dropped: droppedFrom(composed.summary) }
}

interface SheetRow {
  id: string
  kind: EvalPrompt['kind']
  templateId: string
  pages: number
  issueCount: number
  byKind: Record<string, number>
  /** What the generator left off the page (see droppedFrom). */
  dropped: string[]
  thumbs: string[]
}

/** The totals, then a table of every brief with an issue or dropped copy, as GitHub job-summary Markdown. */
function jobSummary(rows: SheetRow[], totalIssues: number, totalDropped: number): string {
  const cell = (text: string) => text.replace(/\|/g, '\\|')
  const flagged = rows.filter((row) => row.issueCount > 0 || row.dropped.length > 0)
  const lines = [
    '### 评测总表',
    '',
    `${rows.length} 个题目 · 共 ${totalIssues} 个问题（check_document）· 丢了 ${totalDropped} 处内容。缩略图见这次运行的 eval-sheet 产物（sheet.html）。`,
    '',
  ]
  if (flagged.length > 0) {
    lines.push('| 题目 | 页数 | 问题 | 丢掉的内容 |', '| --- | --- | --- | --- |')
    for (const row of flagged) {
      const kinds = Object.entries(row.byKind).map(([kind, count]) => `${kind} ${count}`).join('、')
      lines.push(`| ${row.id} | ${row.pages} | ${kinds || '—'} | ${cell(row.dropped.join('、')) || '—'} |`)
    }
    lines.push('')
  }
  return `${lines.join('\n')}\n`
}

test(
  'eval: check every brief and draw the contact sheet',
  async () => {
    const outDir = path.resolve(__dirname, '../../eval-out')
    mkdirSync(outDir, { recursive: true })
    const rows: SheetRow[] = []
    for (const prompt of EVAL_PROMPTS) {
      const { document, dropped } = composeOf(prompt)
      const checked = await checkDocument(document)
      expect(checked.ok).toBe(true)
      if (!checked.ok) throw new Error(checked.error)
      const previews = await renderPreviews(document)
      expect(previews.length).toBeGreaterThan(0)
      rows.push({
        id: prompt.id,
        kind: prompt.kind,
        templateId: prompt.templateId,
        pages: document.slides.length,
        issueCount: checked.issues.length,
        byKind: Object.fromEntries(Object.entries(checked.summary.byKind)),
        dropped,
        thumbs: previews.map((preview) => preview.dataUrl),
      })
    }
    const totalIssues = rows.reduce((sum, row) => sum + row.issueCount, 0)
    const totalDropped = rows.reduce((sum, row) => sum + row.dropped.length, 0)
    writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), items: rows.map(({ thumbs, ...rest }) => rest), totalIssues, totalDropped }, null, 2)}\n`)
    const tiles = rows.map((row) => `
      <figure class="tile">
        <div class="pages">${row.thumbs.map((thumb, index) => `<img src="${thumb}" alt="${row.id} 第 ${index + 1} 页">`).join('')}</div>
        <figcaption><b>${row.id}</b><span>${row.pages} 页 · ${row.issueCount} 个问题${row.issueCount > 0 ? `（${Object.entries(row.byKind).map(([kind, count]) => `${kind} ${count}`).join('、')}）` : ''}${row.dropped.length > 0 ? ` · 丢了 ${row.dropped.length} 处（${row.dropped.join('、')}）` : ''}</span></figcaption>
      </figure>`).join('')
    writeFileSync(path.join(outDir, 'sheet.html'), `<!doctype html><html><head><meta charset="utf-8"><title>叮卡评测总表</title><style>
      body { font-family: -apple-system, "PingFang SC", sans-serif; margin: 24px; background: #f6f6f7; }
      h1 { font-size: 20px; } .meta { color: #52525b; margin-bottom: 20px; }
      .grid { display: grid; gap: 16px; }
      .tile { margin: 0; background: #fff; border-radius: 12px; padding: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
      .pages { display: flex; gap: 8px; overflow-x: auto; }
      .pages img { height: 240px; flex: none; display: block; border-radius: 8px; }
      .tile figcaption { padding: 6px 4px 2px; display: flex; justify-content: space-between; font-size: 12px; color: #3f3f46; }
      .tile span { color: #71717a; }
    </style></head><body>
      <h1>叮卡评测总表</h1>
      <p class="meta">${rows.length} 个题目 · 共 ${totalIssues} 个问题（check_document）· 丢了 ${totalDropped} 处内容</p>
      <div class="grid">${tiles}</div>
    </body></html>\n`)
    const summaryFile = process.env.GITHUB_STEP_SUMMARY
    if (summaryFile) appendFileSync(summaryFile, jobSummary(rows, totalIssues, totalDropped))
    // The point of the run is the artefacts; the assertion keeps the count honest.
    expect(rows).toHaveLength(EVAL_PROMPTS.length)
  },
  900_000,
)
