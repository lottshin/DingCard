import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import Fastify from 'fastify'

import { sendManagedImage } from './managedImage.js'

async function createApp(t, uploadsDir) {
  const app = Fastify()
  const config = { uploadsDir, uploadsPublicPath: '/uploads' }
  app.get('/img/:name', (req, reply) => sendManagedImage(reply, `/uploads/${req.params.name}`, config))
  await app.ready()
  t.after(() => app.close())
  return app
}

test('sendManagedImage serves regular managed images with sandbox headers and rejects symlinks/directories', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dingcard-managed-img-'))
  t.after(() => rm(dir, { recursive: true, force: true }))

  const uploadsDir = path.join(dir, 'uploads')
  await mkdir(uploadsDir)
  const payload = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  await writeFile(path.join(uploadsDir, 'ok.png'), payload)

  const outsideSecret = path.join(dir, 'secret.png')
  await writeFile(outsideSecret, Buffer.from('secret-bytes'))
  await symlink(outsideSecret, path.join(uploadsDir, 'link.png'))
  await mkdir(path.join(uploadsDir, 'dir.png'))

  const app = await createApp(t, uploadsDir)

  const ok = await app.inject({ method: 'GET', url: '/img/ok.png' })
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.headers['content-type'], 'image/png')
  assert.equal(ok.headers['cache-control'], 'private, no-store')
  assert.equal(ok.headers['x-content-type-options'], 'nosniff')
  assert.equal(ok.headers['content-security-policy'], "default-src 'none'; sandbox")
  assert.deepEqual(ok.rawPayload, payload)

  const sym = await app.inject({ method: 'GET', url: '/img/link.png' })
  assert.equal(sym.statusCode, 404)

  const dirRes = await app.inject({ method: 'GET', url: '/img/dir.png' })
  assert.equal(dirRes.statusCode, 404)

  const missing = await app.inject({ method: 'GET', url: '/img/missing.png' })
  assert.equal(missing.statusCode, 404)
})
