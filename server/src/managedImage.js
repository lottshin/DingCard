import { constants } from 'node:fs'
import { open } from 'node:fs/promises'
import path from 'node:path'
import { diskPathFor } from './imageGc.js'

const types = new Map([['.jpg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp']])
const NOT_FOUND_CODES = new Set(['ENOENT', 'ELOOP', 'ENOTDIR', 'EISDIR', 'EMLINK'])

export async function sendManagedImage(reply, imagePath, config) {
  reply.header('Cache-Control', 'private, no-store')
  reply.header('X-Content-Type-Options', 'nosniff')
  reply.header('Content-Security-Policy', "default-src 'none'; sandbox")
  const file = diskPathFor(imagePath, config.uploadsDir, config.uploadsPublicPath)
  const type = file && types.get(path.extname(file))
  if (!type) return reply.code(404).send()
  let handle
  try {
    handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = await handle.stat()
    if (!stat.isFile()) {
      await handle.close()
      return reply.code(404).send()
    }
    const stream = handle.createReadStream()
    handle = null
    return reply.type(type).send(stream)
  } catch (error) {
    if (handle) await handle.close().catch(() => {})
    if (NOT_FOUND_CODES.has(error.code)) return reply.code(404).send()
    throw error
  }
}
