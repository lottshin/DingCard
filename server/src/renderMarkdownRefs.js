// Markdown parsing runs off the API event loop. The child receives source and
// same-origin reference names only; it never needs image bytes or credentials.
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { normalizeManagedImagePath } from './imageRefs.js'
import { MAX_ASSETS } from './renderProtocol.js'

export const MAX_PATH_BYTES = 64 * 1024
const PARSE_TIMEOUT_MS = 5_000

export function managedRenderPath(value, origin, publicPath) {
  if (typeof value !== 'string' || !value || /^\s*(?:data|blob):/i.test(value)) return null
  try {
    // The offline renderer resolves document URLs relative to /render.html.
    const base = origin || 'http://dingcard.invalid'
    if (!origin && /^\s*(?:[\w+.-]+:|\/\/)/.test(value)) return null
    const url = new URL(value, base)
    return url.origin === base && ['http:', 'https:'].includes(url.protocol)
      ? normalizeManagedImagePath(url.pathname, publicPath) : null
  } catch {
    return null
  }
}

async function parseImagePaths({ source, refs, origin, publicPath }) {
  const [{ Marked }, { default: sanitizeHtml }] = await Promise.all([import('marked'), import('sanitize-html')])
  const paths = new Set()
  let pathBytes = 0
  const parser = new Marked({ gfm: true, breaks: true, renderer: {
    image(href) {
      // Substitute only canonical managed paths. Inline image data or a
      // repeated large mapping never expands into the preflight HTML.
      const resolved = href.startsWith('img:') ? refs[href] : href
      if (typeof resolved !== 'string' || resolved.trim().startsWith('//')) return ''
      const path = managedRenderPath(resolved, origin, publicPath)
      return path ? '<img src="' + path.replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '">' : ''
    },
  } })
  sanitizeHtml(parser.parse(source), {
    allowedTags: ['img'], allowedAttributes: { img: ['src'] },
    allowedSchemesByTag: { img: ['http', 'https', 'data', 'blob'] },
    allowProtocolRelative: false,
    exclusiveFilter(frame) {
      if (frame.tag === 'img') {
        const path = managedRenderPath(frame.attribs.src, origin, publicPath)
        if (path && !paths.has(path)) {
          pathBytes += Buffer.byteLength(path)
          if (paths.size === MAX_ASSETS || pathBytes > MAX_PATH_BYTES) throw new RangeError('Asset limit')
          paths.add(path)
        }
      }
      return true
    },
  })
  return [...paths]
}

if (!isMainThread && workerData?.task === 'render-markdown-refs') {
  try {
    parentPort.postMessage({ paths: await parseImagePaths(workerData) })
  } catch (error) {
    parentPort.postMessage({ error: error instanceof RangeError ? 'limit' : 'invalid' })
  }
}

export async function markdownImagePaths(document, origin, publicPath, signal) {
  if (!/[!<]/.test(document.source)) return []
  signal.throwIfAborted()
  // A reference can resolve to inline data, another site's URL or a managed
  // path. Send only the mapping relevant to this worker's ownership preflight.
  const refs = Object.create(null)
  if (document.source.includes('img:') && document.images && typeof document.images === 'object') {
    for (const [key, value] of Object.entries(document.images)) {
      if (!key.startsWith('img:') || typeof value !== 'string' || value.trimStart().startsWith('//')) continue
      const path = managedRenderPath(value, origin, publicPath)
      if (path) refs[key] = path
    }
  }
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { task: 'render-markdown-refs', source: document.source, refs, origin, publicPath },
    env: {}, execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
  })
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(PARSE_TIMEOUT_MS)])
  let onAbort
  try {
    return await new Promise((resolve, reject) => {
      onAbort = () => reject(deadline.reason)
      deadline.addEventListener('abort', onAbort, { once: true })
      worker.once('error', reject)
      worker.once('exit', () => reject(new Error('Markdown preflight exited')))
      worker.once('message', message => {
        if (message.error === 'limit') return reject(new RangeError('Asset limit'))
        if (!Array.isArray(message.paths) || message.paths.length > MAX_ASSETS) return reject(new Error('Invalid Markdown preflight'))
        resolve(message.paths)
      })
      if (deadline.aborted) onAbort()
    })
  } finally {
    deadline.removeEventListener('abort', onAbort)
    await worker.terminate()
  }
}
