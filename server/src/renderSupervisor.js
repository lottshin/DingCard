// One accepted job per process. In Compose this is the container's main process:
// its exit tears down the private PID namespace and tmpfs, including Chromium
// descendants that escaped the child's process group.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmod, lstat, unlink } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createConnection } from 'node:net'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DEFAULT_RENDER_SOCKET, MAX_REQUEST_BYTES, MAX_RESPONSE_BYTES, readBounded } from './renderProtocol.js'

const FAILED = Buffer.from('{"version":1,"ok":false}')
const JOB_SCRIPT = fileURLToPath(new URL('./renderJob.js', import.meta.url))
const CHILD_ID = 65534
const DEADLINE_MS = 150_000

async function prepareSocket(socketPath, inContainer) {
  const directory = await lstat(path.dirname(socketPath))
  if (!directory.isDirectory()) throw new Error('Render socket requires a directory')
  if (inContainer) {
    if (process.getuid() !== 0 || process.getgid() !== 1000 || directory.uid !== 0 ||
        directory.gid !== 1000 || (directory.mode & 0o027) !== 0) {
      throw new Error('Render supervisor requires root:1000 and a protected socket directory')
    }
    // libuv applies gid/uid in the spawned process; remove supplementary groups
    // here too, so neither a host group nor the socket group survives the drop.
    process.setgroups([])
  }
  const entry = await lstat(socketPath).catch(error => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!entry) return
  if (!entry.isSocket()) throw new Error('Render socket path is occupied')
  const probe = createConnection({ path: socketPath })
  try {
    await once(probe, 'connect')
    throw new Error('Another render supervisor is listening')
  } catch (error) {
    if (error.code !== 'ECONNREFUSED') throw error
  } finally {
    probe.destroy()
  }
  await unlink(socketPath)
}

function stopChild(child) {
  // Also clean up normal descendants during a standalone developer test.
  if (child.pid) {
    try { process.kill(-child.pid, 'SIGKILL') } catch (error) {
      if (error.code !== 'ESRCH') throw error
    }
  }
  child.stdin.destroy()
  child.stdout.destroy()
}

async function runChild(body, signal) {
  signal.throwIfAborted()
  const inContainer = process.env.DINGCARD_IMAGE === '1'
  const env = { TMPDIR: '/tmp', HOME: '/tmp', PATH: process.env.PATH, LANG: process.env.LANG || 'C.UTF-8' }
  for (const key of ['DINGCARD_DIST_DIR', 'PLAYWRIGHT_BROWSERS_PATH']) {
    if (process.env[key]) env[key] = process.env[key]
  }
  if (inContainer) env.DINGCARD_IMAGE = '1'
  else if (process.env.DINGCARD_CHROME_PATH) env.DINGCARD_CHROME_PATH = process.env.DINGCARD_CHROME_PATH

  const child = spawn(process.execPath, [JOB_SCRIPT], {
    detached: true,
    cwd: '/tmp',
    env,
    stdio: ['pipe', 'pipe', 'ignore'],
    ...(inContainer ? { uid: CHILD_ID, gid: CHILD_ID } : {}),
  })
  const abort = () => stopChild(child)
  signal.addEventListener('abort', abort, { once: true })
  try {
    const [output, [code]] = await Promise.all([
      readBounded(child.stdout, MAX_RESPONSE_BYTES),
      once(child, 'close'),
      new Promise((resolve, reject) => {
        child.stdin.once('error', reject)
        child.stdin.end(body, resolve)
      }),
    ])
    if (code !== 0 || !output.length) throw new Error('Render child did not finish')
    return output
  } finally {
    signal.removeEventListener('abort', abort)
    stopChild(child)
  }
}

export async function startRenderSupervisor({
  socketPath = process.env.DINGCARD_RENDER_SOCKET || DEFAULT_RENDER_SOCKET,
  deadlineMs = DEADLINE_MS,
  execute = runChild,
} = {}) {
  const inContainer = process.env.DINGCARD_IMAGE === '1'
  await prepareSocket(socketPath, inContainer)
  const lifecycle = new AbortController()
  let resolveCompleted
  const completed = new Promise(resolve => { resolveCompleted = resolve })
  let claimed = false
  function stop() {
    if (lifecycle.signal.aborted) return
    lifecycle.abort()
    server.close()
    server.closeAllConnections()
    resolveCompleted()
  }

  const server = createServer({ headersTimeout: Math.min(10_000, deadlineMs), requestTimeout: deadlineMs }, async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/render') {
      res.writeHead(404, { connection: 'close' }).end()
      return
    }
    if (claimed) {
      res.writeHead(503, { connection: 'close' }).end()
      return
    }
    claimed = true
    server.close()
    const timer = setTimeout(stop, deadlineMs)
    const finished = () => {
      clearTimeout(timer)
      stop()
    }
    res.once('close', finished)
    res.once('finish', finished)
    try {
      const length = Number(req.headers['content-length'])
      if (!Number.isSafeInteger(length) || length <= 0 || length > MAX_REQUEST_BYTES) {
        res.writeHead(400, { connection: 'close' }).end(FAILED)
        return
      }
      const input = await readBounded(req, MAX_REQUEST_BYTES)
      if (input.length !== length) throw new Error('Incomplete render job')
      const output = await execute(input, lifecycle.signal)
      if (!Buffer.isBuffer(output) || output.length > MAX_RESPONSE_BYTES || !output.length) {
        throw new Error('Invalid render child response')
      }
      if (!lifecycle.signal.aborted) {
        res.writeHead(200, { 'content-type': 'application/json', 'content-length': output.length, connection: 'close' }).end(output)
      }
    } catch {
      if (!lifecycle.signal.aborted && !res.headersSent) {
        res.writeHead(503, { 'content-type': 'application/json', connection: 'close' }).end(FAILED)
      }
    }
  })
  // Linux applies the umask at bind(2). Give the API group access from the
  // instant the socket is visible, including while the client retries a restart.
  try {
    const savedMask = process.umask(0o117)
    try {
      server.listen(socketPath)
    } finally {
      process.umask(savedMask)
    }
    await once(server, 'listening')
    await chmod(socketPath, 0o660)
  } catch (error) {
    stop()
    throw error
  }
  return { completed, stop }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const started = Date.now()
  try {
    const { completed, stop } = await startRenderSupervisor()
    process.once('SIGTERM', stop)
    process.once('SIGINT', stop)
    await completed
    if (process.env.DINGCARD_IMAGE === '1') {
      // Docker resets its restart backoff after 10s uptime. While waiting the
      // listener is gone and cannot hand a second job to this instance.
      await delay(Math.max(0, 10_100 - (Date.now() - started)))
    }
    process.exit(0)
  } catch {
    process.stderr.write('Render supervisor could not initialize\n')
    process.exit(1)
  }
}
