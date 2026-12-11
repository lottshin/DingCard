// Only image-bearing document fields can cause a managed file to be read.
// Never send a directory, a database handle or API credentials to the worker.
import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { managedRenderPath, markdownImagePaths, MAX_PATH_BYTES } from './renderMarkdownRefs.js'
import { requestOrigin } from './routes/images.js'
import { diskPathFor } from './imageGc.js'
import { MAX_ASSETS, MAX_ASSET_BYTES, readBounded } from './renderProtocol.js'

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp'])

export class RenderInputError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}
const tooLarge = () => new RenderInputError(413, 'DECK_IMAGES_TOO_LARGE', '渲染所需的图片超过数量或体积限制')
const unavailable = () => new RenderInputError(403, 'DECK_IMAGE_UNAVAILABLE', '渲染所需的图片不可用')

function freeformImageSources(slides, add) {
  for (const slide of slides) {
    if (slide?.background?.type === 'image') add(slide.background.src)
    const nodes = slide?.nodes ?? slide?.elements
    if (!Array.isArray(nodes)) continue
    const pending = [...nodes]
    while (pending.length) {
      const node = pending.pop()
      if (!node || node.hidden === true) continue
      if (node.type === 'group' && Array.isArray(node.children)) {
        for (const child of node.children) pending.push(child)
      } else if (node.type === 'image') add(node.src)
      else if ((node.type === 'shape' || node.type === 'path') && node.fill?.type === 'image') add(node.fill.src)
      else if (node.type === 'qrcode') add(node.logoSrc)
    }
  }
}

export async function prepareRenderUploads(document, kind, request, config, stmts, signal) {
  const origin = requestOrigin(request)
  const prefix = config.uploadsPublicPath.replace(/\/+$/, '') + '/'
  const paths = new Set()
  let pathBytes = 0
  const add = value => {
    const pathname = managedRenderPath(value, origin, config.uploadsPublicPath)
    if (pathname && !paths.has(pathname)) {
      pathBytes += Buffer.byteLength(pathname)
      if (paths.size === MAX_ASSETS || pathBytes > MAX_PATH_BYTES) throw tooLarge()
      paths.add(pathname)
    }
  }
  if (kind === 'markdown') {
    add(document.profile?.avatarImage)
    try {
      for (const pathname of await markdownImagePaths(document, origin, config.uploadsPublicPath, signal)) add(pathname)
    } catch (error) {
      if (error instanceof RangeError) throw tooLarge()
      throw error
    }
  } else freeformImageSources(document.slides, add)
  if (paths.size && request.user.via === 'token' && !(request.user.scopes ?? []).includes('images')) throw unavailable()
  const images = []
  let remaining = MAX_ASSET_BYTES
  for (const pathname of paths) {
    signal.throwIfAborted()
    const row = stmts.imageByUserPath.get(request.user.sub, pathname)
    const file = row && diskPathFor(pathname, config.uploadsDir, config.uploadsPublicPath)
    if (!file || !imageTypes.has(row.mime)) throw unavailable()
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch(() => { throw unavailable() })
    try {
      const stat = await handle.stat()
      if (!stat.isFile() || !stat.size) throw unavailable()
      if (stat.size > remaining) throw tooLarge()
      const bytes = await readBounded(handle.createReadStream({ autoClose: false, signal }), remaining)
      remaining -= bytes.length
      images.push({ path: pathname, type: row.mime, data: bytes.toString('base64') })
    } finally {
      await handle.close()
    }
  }
  return { origin, prefix, images }
}
