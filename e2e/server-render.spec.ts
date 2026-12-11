import { expect, test } from '@playwright/test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { instantiateTemplate } from '../mcp/src/core/templates'
import { closeSharedBrowser, renderMarkdownDocument } from '../mcp/src/render/renderer'

test('online renderer exports an offline Markdown card and enforces its page budget', async () => {
  const template = instantiateTemplate('column-markdown')
  if (template.workspace !== 'markdown') throw new Error('Expected a Markdown template')
  const outputDir = await mkdtemp(path.join(tmpdir(), 'dingcard-offline-'))
  let connections = 0
  const upstream = createServer((_req, res) => { connections++; res.writeHead(404).end() })
  await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`
  let uploadReads = 0
  const options = { outputDir, maxPages: 1, serverRender: { uploads: {
    origin, prefix: '/uploads/',
    async read(pathname: string) {
      expect(pathname).toBe('/uploads/owned.png')
      uploadReads++
      return { type: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64') }
    },
  } } }
  try {
    const document = { ...template.document, source: `# 本地渲染\n\n![图片](${origin}/uploads/owned.png)` }
    const rendered = await renderMarkdownDocument(document, options)
    if (!rendered.ok) throw new Error(rendered.error)
    expect(rendered.files).toHaveLength(1)
    expect((await readFile(rendered.files[0].path)).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(uploadReads).toBeGreaterThan(0)
    // The registered media origin can only serve the owner-checked resources above.
    const external = await renderMarkdownDocument({ ...document, source: `![外部图片](${origin}/unavailable.png)` }, options)
    expect(external).toMatchObject({ ok: false })
    expect(connections).toBe(0)
    const tooLong = await renderMarkdownDocument({ ...document, source: '# 一\n\n---\n\n# 二' }, options)
    expect(tooLong).toMatchObject({ ok: false, error: expect.stringContaining('最多渲染 1 页') })
  } finally {
    await new Promise<void>(resolve => upstream.close(() => resolve()))
    await closeSharedBrowser()
    await rm(outputDir, { recursive: true, force: true })
  }
})
