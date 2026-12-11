import { expect, test } from '@playwright/test'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { buildApp } from '../server/src/app.js'
import { config } from '../server/src/config.js'

test('two isolated jobs hand back authorized PNGs and a missing worker only disables rendering', async ({ page }) => {
  test.setTimeout(100_000)
  // Keep this short enough for macOS and Linux Unix-domain socket path limits.
  const root = await mkdtemp('/tmp/dc-ipc-')
  const socket = path.join(root, 'worker.sock')
  const previous = process.env.DINGCARD_RENDER_SOCKET
  process.env.DINGCARD_RENDER_SOCKET = socket
  let child: ChildProcess | undefined
  let closed: Promise<unknown[]> | undefined

  async function startWorker() {
    child = spawn(process.execPath, ['server/src/renderSupervisor.js'], {
      env: {
        PATH: process.env.PATH, LANG: process.env.LANG,
        DINGCARD_DIST_DIR: path.resolve('dist'), DINGCARD_RENDER_SOCKET: socket,
      },
      stdio: 'ignore',
    })
    closed = once(child, 'exit')
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw new Error('Worker exited before listening')
      if (await stat(socket).then(s => s.isSocket(), () => false)) return
      await delay(50)
    }
    throw new Error('Worker socket was not ready')
  }

  const app = await buildApp({ config: {
    ...config, dev: false, imageRuntime: false, webRoot: '', dataDir: root,
    dbPath: path.join(root, 'test.db'), uploadsDir: path.join(root, 'uploads'),
    jwtSecret: 'local-render-regression-only', bcryptCost: 4,
  } })
  try {
    const auth = async (username: string) => {
      const r = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { username, password: 'test-only' } })
      expect(r.statusCode).toBe(200)
      return { authorization: 'Bearer ' + r.json().token }
    }
    const alice = await auth('alice')
    const bob = await auth('bob')
    const mark = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 32
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#ed13ab'
      ctx.fillRect(0, 0, 32, 32)
      return canvas.toDataURL().split(',')[1]
    })
    const form = new FormData()
    form.append('file', new Blob([Uint8Array.from(Buffer.from(mark, 'base64'))], { type: 'image/png' }), 'mark.png')
    const req = new Request('http://localhost/', { method: 'POST', body: form })
    const saved = await app.inject({ method: 'POST', url: '/api/images',
      headers: { ...alice, 'content-type': req.headers.get('content-type')! }, payload: Buffer.from(await req.arrayBuffer()) })
    expect(saved.statusCode).toBe(200)
    const image = saved.json().url
    const document = {
      source: '# Example\n\n![mark](img:mark)', images: { 'img:mark': image },
      platformId: 'rednote', themeId: 'light', radius: 18, fontFamily: 'sans-serif',
      profile: { nickname: 'test', handle: '', location: '', avatarColor: '#222', avatarImage: null, verified: false, headerFirstPageOnly: false },
    }
    const submit = (headers: { authorization: string }, doc = document) => app.inject({
      method: 'POST', url: '/api/decks', headers, payload: { document: doc },
    })
    await startWorker()
    const result = await submit(alice)
    expect(result.statusCode, result.body).toBe(200)
    const art = await app.inject({ method: 'GET', url: result.json().share.url + '/images/0' })
    expect(art.statusCode).toBe(200)
    const markPixels = await page.evaluate(async (base64) => {
      const raster = new Image()
      raster.src = 'data:image/png;base64,' + base64
      await raster.decode()
      const canvas = document.createElement('canvas')
      canvas.width = raster.width
      canvas.height = raster.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(raster, 0, 0)
      const pixels = ctx.getImageData(0, 0, raster.width, raster.height).data
      let matches = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === 237 && pixels[i + 1] === 19 && pixels[i + 2] === 171) matches++
      }
      return matches
    }, art.rawPayload.toString('base64'))
    expect(markPixels).toBeGreaterThan(16)
    await closed
    expect(child?.exitCode).toBe(0)

    // The second account may render its own content but cannot use the first account's source.
    expect((await app.inject({ method: 'GET', url: image, headers: bob })).statusCode).toBe(404)
    await startWorker()
    const denied = await submit(bob)
    expect(denied.statusCode).toBe(403)
    const fresh = { ...document, source: '# Bob', images: {} }
    const second = await submit(bob, fresh)
    expect(second.statusCode, second.body).toBe(200)
    expect(second.json().share.url).not.toBe(result.json().share.url)
    await closed
    const unavailable = await submit(bob, fresh)
    expect(unavailable.statusCode).toBe(503)
    const shares = await app.inject({ method: 'GET', url: '/api/shares', headers: bob })
    expect(shares.statusCode).toBe(200)
    expect(shares.json()).toHaveLength(1)
    expect((await app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200)
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
    await closed
    await app.close()
    if (previous === undefined) delete process.env.DINGCARD_RENDER_SOCKET
    else process.env.DINGCARD_RENDER_SOCKET = previous
    await rm(root, { force: true, recursive: true })
  }
})
