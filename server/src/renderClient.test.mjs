import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import test from 'node:test'
import { renderViaSocket } from './renderClient.js'
import { MAX_RESPONSE_BYTES } from './renderProtocol.js'

const uploads = { origin: null, prefix: '/uploads/', images: [] }
const document = { slides: [{ width: 1, height: 1 }] }
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII='
const result = JSON.stringify({ version: 1, ok: true, pages: [png] })

function response(request, callback, data = result, statusCode = 200, length = Buffer.byteLength(data)) {
  request.emit('socket', Object.assign(new EventEmitter(), { connecting: false }))
  callback(Object.assign(Readable.from([data]), { statusCode, headers: { 'content-length': String(length) } }))
}

function client(actions, calls) {
  return async (doc = document, signal) => renderViaSocket(doc, 'freeform', uploads, signal, {
    socketPath: '/a/private/worker.sock', retryDelayMs: 1, connectWindowMs: 500,
    request(options, callback) {
      const req = new EventEmitter()
      req.end = body => {
        calls.push({ options, body })
        const action = actions[calls.length - 1]
        queueMicrotask(() => action(req, callback))
      }
      return req
    },
  })
}

test('retry waits for the socket only before delivery, then accepts validated PNG bytes', async () => {
  const calls = []
  const run = client([
    req => req.emit('error', Object.assign(new Error('starting'), { code: 'ENOENT' })),
    (req, callback) => response(req, callback),
  ], calls)
  const deck = await run()
  assert.equal(deck.ok, true)
  assert.equal(deck.pages[0].bytes.toString('base64'), png)
  assert.equal(calls.length, 2)
  const { options, body } = calls[1]
  assert.equal(options.socketPath, '/a/private/worker.sock')
  assert.equal(options.path, '/v1/render')
  assert.equal(options.method, 'POST')
  assert.equal(options.agent, false)
  assert.equal(options.headers['content-length'], body.length)
  assert.deepEqual(JSON.parse(body), { version: 1, kind: 'freeform', document, uploads })
})

test('no replay after connect, rejected HTTP status, invalid raster or excessive response', async () => {
  const actions = [
    req => {
      const socket = Object.assign(new EventEmitter(), { connecting: true })
      req.emit('socket', socket)
      socket.emit('connect')
      req.emit('error', Object.assign(new Error('connection lost'), { code: 'ECONNREFUSED' }))
    },
    (req, cb) => response(req, cb, 'worker error details', 503),
    (req, cb) => response(req, cb, '{"version":1,"ok":true,"pages":["invalid"]}'),
    (req, cb) => response(req, cb, result, 200, MAX_RESPONSE_BYTES + 1),
  ]
  for (const action of actions) {
    const calls = []
    await assert.rejects(client([action], calls)())
    assert.equal(calls.length, 1)
  }
})

test('freeform page count and dimensions must match the submitted document', async () => {
  for (const slides of [[{}, {}], [{ width: 3, height: 1 }], [{ width: 1, height: 2 }]]) {
    await assert.rejects(client([(req, cb) => response(req, cb)], [])({ slides }))
  }
})

test('a cancelled caller cannot start or replay the job', async () => {
  const calls = []
  await assert.rejects(client([], calls)(document, AbortSignal.abort()))
  assert.equal(calls.length, 0)
  const controller = new AbortController()
  const run = client([req => {
    controller.abort()
    req.emit('error', Object.assign(new Error('not started'), { code: 'ENOENT' }))
  }], calls)
  await assert.rejects(run(document, controller.signal))
  assert.equal(calls.length, 1)
})
