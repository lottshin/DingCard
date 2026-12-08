// Offline unit tests for the dingcard CLI (no browser launched).

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, test } from 'vitest'
import { runCli, type CliIo } from './cli'

function captureIo(cwd = process.cwd()) {
  const stdout: string[] = []
  const stderr: string[] = []
  const io: CliIo = {
    stdout: (line) => stdout.push(line),
    stderr: (line) => stderr.push(line),
    cwd: () => cwd,
  }
  return { io, stdout, stderr }
}

describe('dingcard CLI', () => {
  test('prints help and version', async () => {
    const help = captureIo()
    expect(await runCli(['--help'], help.io)).toBe(0)
    expect(help.stdout.join('\n')).toContain('dingcard templates')
    expect(help.stdout.join('\n')).toContain('dingcard poster')

    const ver = captureIo()
    expect(await runCli(['--version'], ver.io)).toBe(0)
    expect(ver.stdout[0]).toMatch(/^\d+\.\d+\.\d+/)
  })

  test('lists and filters templates in JSON and human formats', async () => {
    const listed = captureIo()
    expect(await runCli(['templates', '--kind', 'deck', '--json'], listed.io)).toBe(0)
    const parsed = JSON.parse(listed.stdout.join('\n')) as { templates: Array<{ id: string; kind: string }> }
    expect(parsed.templates.length).toBeGreaterThanOrEqual(8)
    expect(parsed.templates.every((t) => t.kind === 'deck')).toBe(true)

    const details = captureIo()
    expect(await runCli(['templates', '--id', 'editorial-freeform', '--json'], details.io)).toBe(0)
    const detailJson = JSON.parse(details.stdout.join('\n')) as { templates: Array<{ id: string; capacity?: unknown }> }
    expect(detailJson.templates[0].id).toBe('editorial-freeform')
    expect(detailJson.templates[0].capacity).toBeDefined()
  })

  test('composes a poster or outline offline into a saved JSON document without launching Chrome', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dingcard-cli-'))
    const posterDoc = path.join(dir, 'poster.json')
    const posterIo = captureIo(dir)
    const posterCode = await runCli([
      'poster',
      '--template', 'quote-card-freeform',
      '--title', 'Ship small, ship often',
      '--brand', 'DingCard',
      '--save', posterDoc,
      '--json',
    ], posterIo.io)
    expect(posterCode).toBe(0)
    const posterResult = JSON.parse(posterIo.stdout.join('\n')) as { ok: boolean; path: string }
    expect(posterResult.ok).toBe(true)
    const savedPoster = JSON.parse(readFileSync(posterDoc, 'utf8')) as { documentVersion: number; slides: unknown[] }
    expect(savedPoster.documentVersion).toBe(44)
    expect(savedPoster.slides).toHaveLength(1)

    const outlinePath = path.join(dir, 'deck.md')
    writeFileSync(outlinePath, '# Launch Recap\nQ4 highlights\n\n## Key Wins\n- Speed: Browser reuse cuts cold starts\n- Reach: English default README\n')
    const deckDoc = path.join(dir, 'deck.json')
    const outlineIo = captureIo(dir)
    const outlineCode = await runCli([
      'outline', outlinePath,
      '--template', 'editorial-freeform',
      '--save', deckDoc,
      '--json',
    ], outlineIo.io)
    expect(outlineCode).toBe(0)
    const savedDeck = JSON.parse(readFileSync(deckDoc, 'utf8')) as { slides: unknown[] }
    expect(savedDeck.slides).toHaveLength(2)
  })

  test('rejects unknown commands and invalid flags with non-zero exit codes', async () => {
    const unknown = captureIo()
    expect(await runCli(['bogus', '--json'], unknown.io)).toBe(1)
    expect(JSON.parse(unknown.stdout.join('\n'))).toMatchObject({ ok: false })

    const missingTitle = captureIo()
    expect(await runCli(['poster', '--template', 'quote-card-freeform', '--json'], missingTitle.io)).toBe(1)
    expect(JSON.parse(missingTitle.stdout.join('\n')).error).toContain('--title')

    const badFormat = captureIo()
    expect(await runCli(['poster', '--template', 'quote-card-freeform', '--title', 'Hi', '--format', 'bmp', '--json'], badFormat.io)).toBe(1)
    expect(JSON.parse(badFormat.stdout.join('\n')).error).toContain('--format')

    const missingCutoutOut = captureIo()
    expect(await runCli(['cutout', 'photo.png', '--json'], missingCutoutOut.io)).toBe(1)
    expect(JSON.parse(missingCutoutOut.stdout.join('\n')).error).toContain('--out')

    const badCutoutMode = captureIo()
    expect(await runCli(['cutout', 'photo.png', '--out', 'cut.png', '--mode', 'magic', '--json'], badCutoutMode.io)).toBe(1)
    expect(JSON.parse(badCutoutMode.stdout.join('\n')).error).toContain('--mode')
  })
})
