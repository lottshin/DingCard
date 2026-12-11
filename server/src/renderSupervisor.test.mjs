import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { request } from 'node:http'
import path from 'node:path'
import { test } from 'node:test'
import { MAX_REQUEST_BYTES } from './renderProtocol.js'
import { startRenderSupervisor } from './renderSupervisor.js'

async function fixture(t, options) {
  // Short socket paths also work on macOS.
  const dir = await mkdtemp('/tmp/dc-socket-')
  const socketPath = path.join(dir, 'worker.sock')
  const supervisor = await startRenderSupervisor({ socketPath, ...options })
  t.after(async () => {
    supervisor.stop()
    await rm(dir, { recursive: true, force: true })
  })
  return { ...supervisor, socketPath }
}

function post(socketPath, { body = '{}', length = Buffer.byteLength(body) } = {}) {
  return request({
    socketPath, method: 'POST', path: '/v1/render', agent: false,
    headers: { 'content-type': 'application/json', 'content-length': length },
  }).end(body)
}

async function response(req) {
  const [res] = await once(req, 'response')
  const chunks = []
  for await (const chunk of res) chunks.push(chunk)
  return { status: res.statusCode, body: Buffer.concat(chunks).toString() }
}

test('a supervisor accepts one job and does not expose child diagnostics', async t => {
  let calls = 0
  const { completed, socketPath } = await fixture(t, { execute: async (input) => {
    assert.deepEqual(JSON.parse(input), {})
    calls++
    throw new Error('sensitive fixture marker')
  } })
  assert.equal((await stat(socketPath)).mode & 0o777, 0o660)
  const first = await response(post(socketPath))
  assert.equal(first.status, 503)
  assert.deepEqual(JSON.parse(first.body), { version: 1, ok: false })
  await completed
  await assert.rejects(response(post(socketPath)), { code: 'ENOENT' })
  assert.equal(calls, 1)
})

test('supervisor rejects an oversized request before launching the child', async t => {
  let calls = 0
  const { socketPath, completed } = await fixture(t, { execute: async () => { calls++ } })
  const result = await response(post(socketPath, { length: MAX_REQUEST_BYTES + 1 }))
  assert.equal(result.status, 400)
  await completed
  assert.equal(calls, 0)
})

test('deadline and client disconnect abort an active job with no reusable listener', async t => {
  for (const cause of ['timeout', 'disconnect']) {
    await t.test(cause, async t => {
      let announce
      const entered = new Promise(resolve => { announce = resolve })
      let abortSeen = false
      const { socketPath, completed } = await fixture(t, {
        deadlineMs: cause === 'timeout' ? 150 : 5_000,
        execute: (_input, signal) => new Promise((_, reject) => {
          announce()
          signal.addEventListener('abort', () => {
            abortSeen = true
            reject(new Error('job stopped'))
          }, { once: true })
        }),
      })
      const req = post(socketPath)
      const requestEnded = response(req).catch(() => undefined)
      await entered
      if (cause === 'disconnect') req.destroy()
      await completed
      await requestEnded
      assert.equal(abortSeen, true)
      await assert.rejects(response(post(socketPath)), { code: 'ENOENT' })
    })
  }
})
