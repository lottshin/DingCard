// The API sends a single job over a local Unix socket. A connection that may
// have delivered the request is never retried, even when the response is lost.
import http from 'node:http'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { DEFAULT_RENDER_SOCKET, MAX_REQUEST_BYTES, MAX_RESPONSE_BYTES, decodePages, readBounded } from './renderProtocol.js'

const JOB_TIMEOUT_MS = 150_000
const CONNECT_WINDOW_MS = 20_000

class WorkerStarting extends Error {}

function exchange(request, socketPath, body, signal) {
  return new Promise((resolve, reject) => {
    let connected = false
    const req = request({
      socketPath, path: '/v1/render', method: 'POST', agent: false, signal,
      headers: { 'content-type': 'application/json', 'content-length': body.length, connection: 'close' },
    }, async res => {
      connected = true
      try {
        if (res.statusCode !== 200 || Number(res.headers['content-length']) > MAX_RESPONSE_BYTES) {
          throw new Error('Renderer unavailable')
        }
        resolve(await readBounded(res, MAX_RESPONSE_BYTES))
      } catch (error) {
        reject(error)
      } finally {
        res.destroy()
      }
    })
    req.once('socket', socket => {
      if (!socket.connecting) connected = true
      else socket.once('connect', () => { connected = true })
    })
    req.once('error', error => {
      reject(!connected && ['ENOENT', 'ECONNREFUSED'].includes(error.code) ? new WorkerStarting() : error)
    })
    req.end(body)
  })
}

export async function renderViaSocket(document, kind, uploads, callerSignal, {
  request = http.request, socketPath = process.env.DINGCARD_RENDER_SOCKET || DEFAULT_RENDER_SOCKET,
  connectWindowMs = CONNECT_WINDOW_MS, retryDelayMs = 250,
} = {}) {
  if (!path.isAbsolute(socketPath)) throw new Error('Invalid renderer socket configuration')
  const deadline = AbortSignal.timeout(JOB_TIMEOUT_MS)
  const signal = callerSignal ? AbortSignal.any([deadline, callerSignal]) : deadline
  signal.throwIfAborted()
  const serialized = JSON.stringify({ version: 1, kind, document, uploads })
  if (Buffer.byteLength(serialized) > MAX_REQUEST_BYTES) throw new RangeError('Render request exceeds size limit')
  const body = Buffer.from(serialized)
  const connectUntil = Date.now() + connectWindowMs
  let response
  for (;;) {
    signal.throwIfAborted()
    try {
      response = await exchange(request, socketPath, body, signal)
      break
    } catch (error) {
      if (!(error instanceof WorkerStarting) || Date.now() >= connectUntil) throw error
      await delay(Math.min(retryDelayMs, connectUntil - Date.now()), undefined, { signal })
    }
  }
  const bytes = await decodePages(response)
  signal.throwIfAborted()
  if (kind === 'freeform') {
    if (bytes.length !== document.slides.length) throw new Error('Invalid render page count')
    for (const [i, page] of bytes.entries()) {
      const slide = document.slides[i]
      if ((slide?.width !== undefined && page.readUInt32BE(16) !== Math.round(slide.width)) ||
          (slide?.height !== undefined && page.readUInt32BE(20) !== Math.round(slide.height))) {
        throw new Error('Invalid render page size')
      }
    }
  }
  return { ok: true, pages: bytes.map(bytes => ({ bytes })) }
}
