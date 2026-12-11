// Runs as the disposable rendering UID. Its only job inputs are the document
// and its authorized image bytes, supplied once on stdin.
import { mkdtemp, open, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  MAX_ASSETS, MAX_ASSET_BYTES, MAX_PAGES, MAX_PNG_BYTES, MAX_REQUEST_BYTES, MAX_RESPONSE_BYTES, readBounded,
} from './renderProtocol.js'

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])

function jobInputs(body) {
  const { version, kind, document, uploads } = body
  if (version !== 1 || !['freeform', 'markdown'].includes(kind) || !document || typeof document !== 'object' ||
      !uploads || typeof uploads.prefix !== 'string' || !uploads.prefix.startsWith('/') ||
      !(uploads.origin === null || typeof uploads.origin === 'string') ||
      !Array.isArray(uploads.images) || uploads.images.length > MAX_ASSETS) {
    throw new Error('Invalid render job')
  }
  if (kind === 'freeform' && (!Array.isArray(document.slides) || !document.slides.length || document.slides.length > MAX_PAGES)) {
    throw new Error('Invalid freeform page count')
  }
  const images = new Map()
  let total = 0
  for (const image of uploads.images) {
    if (typeof image.path !== 'string' || !image.path.startsWith(uploads.prefix) ||
        images.has(image.path) || !IMAGE_TYPES.has(image.type) || typeof image.data !== 'string') {
      throw new Error('Invalid render asset')
    }
    const bytes = Buffer.from(image.data, 'base64')
    total += bytes.length
    if (!bytes.length || total > MAX_ASSET_BYTES || bytes.toString('base64') !== image.data) throw new Error('Invalid render asset')
    images.set(image.path, { type: image.type, body: bytes })
  }
  return { kind, document, uploads: {
    origin: uploads.origin,
    prefix: uploads.prefix,
    async read(pathname) { return images.get(pathname) ?? null },
  } }
}

export async function renderJob(body, directory, renderLib) {
  const { kind, document, uploads } = jobInputs(body)
  const options = { outputDir: directory, serverRender: { uploads }, maxPages: MAX_PAGES, format: 'png' }
  const result = kind === 'markdown'
    ? await renderLib.renderMarkdownDocument(document, options)
    : await renderLib.renderDocument(document, options)
  if (!result.ok || !result.files.length || result.files.length > MAX_PAGES) throw new Error('Render did not finish')
  let total = 0
  const pages = []
  for (const file of result.files) {
    if (path.dirname(path.resolve(file.path)) !== directory) throw new Error('Unexpected render file')
    const handle = await open(file.path, 'r')
    try {
      const stat = await handle.stat()
      if (!stat.isFile() || stat.size === 0 || total + stat.size > MAX_PNG_BYTES) throw new Error('Invalid render output size')
      const bytes = await readBounded(handle.createReadStream({ autoClose: false }), MAX_PNG_BYTES - total)
      total += bytes.length
      pages.push(bytes.toString('base64'))
    } finally {
      await handle.close()
    }
  }
  return { version: 1, ok: true, pages }
}

async function main() {
  if (process.env.DINGCARD_IMAGE === '1' &&
      (process.getuid() !== 65534 || process.getgid() !== 65534 || process.getgroups().some(group => group !== 65534))) {
    throw new Error('Render UID is not isolated')
  }
  const directory = await mkdtemp(path.join(tmpdir(), 'dingcard-job-'))
  process.env.HOME = directory
  process.env.TMPDIR = directory
  try {
    const input = await readBounded(process.stdin, MAX_REQUEST_BYTES)
    const lib = await import('../../mcp/dist/render.mjs')
    try {
      const result = JSON.stringify(await renderJob(JSON.parse(input.toString('utf8')), directory, lib))
      if (Buffer.byteLength(result) > MAX_RESPONSE_BYTES) throw new Error('Invalid render output size')
      process.stdout.write(result)
    } finally {
      await lib.closeSharedBrowser()
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(() => { process.exitCode = 1 })
}
