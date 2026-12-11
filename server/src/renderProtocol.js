// The renderer may be compromised. No paths, image names or ownership information
// from its response are used by the API. Limits apply before allocating or persisting.
import { Readable } from 'node:stream'
import { crc32, createInflate } from 'node:zlib'

const MiB = 1024 * 1024
export const MAX_REQUEST_BYTES = 56 * MiB
export const MAX_RESPONSE_BYTES = 72 * MiB
export const MAX_ASSET_BYTES = 32 * MiB
export const MAX_ASSETS = 128
export const MAX_PAGES = 50
export const MAX_PNG_BYTES = 48 * MiB
export const DEFAULT_RENDER_SOCKET = '/run/dingcard-render/worker.sock'

const SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex')
const MAX_SIDE = 4096 // maximum freeform canvas side; Markdown platforms also fit
const MAX_JOB_PIXELS = 128 * 1024 * 1024
const MAX_CHUNKS = 8192

export async function readBounded(stream, limit) {
  let length = 0
  const parts = []
  let slab = Buffer.alloc(0)
  let used = 0
  for await (const chunk of stream) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    if (length + bytes.length > limit) throw new Error('Render message exceeds size limit')
    // Bound both the byte count and the number of retained Buffer objects, even
    // if a failed worker dribbles its reply one byte at a time.
    for (let offset = 0; offset < bytes.length;) {
      if (used === slab.length) {
        if (used) parts.push(slab)
        slab = Buffer.allocUnsafe(Math.min(64 * 1024, limit - length))
        used = 0
      }
      const copied = bytes.copy(slab, used, offset)
      offset += copied
      used += copied
      length += copied
    }
  }
  if (used) parts.push(slab.subarray(0, used))
  return parts.length === 1 ? parts[0] : Buffer.concat(parts, length)
}

function invalid() {
  throw new Error('Invalid renderer response')
}

// Accept only the non-interlaced 8-bit RGB/RGBA raster produced by Chromium.
// Keep just the header, raster data and terminator. Ancillary chunks (including
// text, compressed metadata and color profiles) never reach the image store.
function parsePng(bytes, pixelBudget) {
  if (!bytes.subarray(0, 8).equals(SIGNATURE)) invalid()
  const chunks = [SIGNATURE]
  const compressed = []
  let width, height, channels
  let offset = SIGNATURE.length
  let ended = false
  let closedData = false
  let chunkCount = 0
  while (offset < bytes.length) {
    if (++chunkCount > MAX_CHUNKS || offset + 12 > bytes.length) invalid()
    const length = bytes.readUInt32BE(offset)
    const end = offset + 12 + length
    if (end > bytes.length) invalid()
    const type = bytes.toString('latin1', offset + 4, offset + 8)
    const data = bytes.subarray(offset + 8, end - 4)
    if (crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) invalid()
    if (chunkCount === 1 && type !== 'IHDR') invalid()
    if (compressed.length && type !== 'IDAT') closedData = true
    if (type === 'IHDR') {
      if (chunkCount !== 1 || length !== 13 || data[8] !== 8 || (data[9] !== 2 && data[9] !== 6)
        || data[10] !== 0 || data[11] !== 0 || data[12] !== 0) invalid()
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      channels = data[9] === 6 ? 4 : 3
      if (!width || !height || width > MAX_SIDE || height > MAX_SIDE || width * height > pixelBudget) invalid()
    } else if (type === 'IDAT') {
      if (closedData) invalid()
      compressed.push(data)
    } else if (type === 'IEND') {
      if (length || end !== bytes.length || !compressed.length) invalid()
      ended = true
    } else {
      if (!/^[a-z][A-Za-z][A-Z][A-Za-z]$/.test(type)) invalid()
      offset = end
      continue
    }
    chunks.push(bytes.subarray(offset, end))
    offset = end
  }
  if (!ended) invalid()
  return { chunks, compressed, width, height, channels }
}

async function validateScanlines({ compressed, width, height, channels }) {
  const stride = 1 + width * channels
  const expected = stride * height
  let count = 0
  const inflater = createInflate()
  const input = Readable.from(compressed)
  input.pipe(inflater)
  try {
    for await (const block of inflater) {
      if (count + block.length > expected) invalid()
      for (let pos = (stride - count % stride) % stride; pos < block.length; pos += stride) {
        if (block[pos] > 4) invalid()
      }
      count += block.length
    }
    if (count !== expected || inflater.bytesWritten !== compressed.reduce((sum, part) => sum + part.length, 0)) invalid()
  } finally {
    input.destroy()
    inflater.destroy()
  }
}

// Parse the single successful v1 wire representation emitted by the child.
// JSON.parse on arbitrary worker output could allocate millions of objects
// before the page and pixel limits get a chance to reject the message.
const PREFIX = Buffer.from('{"version":1,"ok":true,"pages":[')

export async function decodePages(wire) {
  if (!Buffer.isBuffer(wire) || wire.length > MAX_RESPONSE_BYTES || !wire.subarray(0, PREFIX.length).equals(PREFIX)) invalid()
  const pages = []
  let remaining = MAX_PNG_BYTES
  let pixels = MAX_JOB_PIXELS
  let offset = PREFIX.length
  for (;;) {
    if (pages.length >= MAX_PAGES || wire[offset++] !== 0x22) invalid()
    const end = wire.indexOf(0x22, offset)
    if (end <= offset || end - offset > 4 * Math.ceil(remaining / 3)) invalid()
    const value = wire.toString('latin1', offset, end)
    const bytes = Buffer.from(value, 'base64')
    if (bytes.length > remaining || bytes.toString('base64') !== value) invalid()
    const page = parsePng(bytes, pixels)
    await validateScanlines(page)
    pages.push(Buffer.concat(page.chunks))
    remaining -= bytes.length
    pixels -= page.width * page.height
    offset = end + 1
    if (wire[offset] !== 0x2c) break
    offset++
  }
  if (offset + 2 !== wire.length || wire[offset] !== 0x5d || wire[offset + 1] !== 0x7d) invalid()
  return pages
}
