import { open } from 'node:fs/promises'
import path from 'node:path'
import { diskPathFor } from './imageGc.js'

const types = new Map([['.jpg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp']])

export async function sendManagedImage(reply, imagePath, config) {
  reply.header('Cache-Control', 'private, no-store')
  reply.header('X-Content-Type-Options', 'nosniff')
  reply.header('Content-Security-Policy', "default-src 'none'; sandbox")
  const file = diskPathFor(imagePath, config.uploadsDir, config.uploadsPublicPath)
  const type = file && types.get(path.extname(file))
  if (!type) return reply.code(404).send()
  try {
    const handle = await open(file, 'r')
    return reply.type(type).send(handle.createReadStream())
  } catch (error) {
    if (error.code === 'ENOENT') return reply.code(404).send()
    throw error
  }
}
