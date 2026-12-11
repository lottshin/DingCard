import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { renderJob } from './renderJob.js'

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')

function job() {
  return { version: 1, kind: 'freeform', document: { slides: [{}] }, uploads: {
    origin: 'https://cards.example', prefix: '/images/', images: [
      { path: '/images/owned.png', type: 'image/png', data: png.toString('base64') },
    ],
  } }
}

test('render child supplies only its declared image bytes and returns page bytes', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dc-job-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const result = await renderJob(job(), directory, {
    async renderDocument(_document, options) {
      assert.deepEqual(await options.serverRender.uploads.read('/images/owned.png'), { type: 'image/png', body: png })
      assert.equal(await options.serverRender.uploads.read('/images/unrelated.png'), null)
      const filePath = path.join(options.outputDir, 'page.png')
      await writeFile(filePath, png)
      return { ok: true, files: [{ path: filePath }] }
    },
  })
  assert.deepEqual(result, { version: 1, ok: true, pages: [png.toString('base64')] })
})

test('render child checks the job envelope before launching a browser', async () => {
  const invalid = job()
  invalid.uploads.images[0].data = 'invalid base64'
  await assert.rejects(renderJob(invalid, '/tmp', null), /Invalid render asset/)
  await assert.rejects(renderJob({ ...job(), version: 2 }, '/tmp', null), /Invalid render job/)
})
