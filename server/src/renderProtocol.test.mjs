import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { decodePages, readBounded } from './renderProtocol.js'

const signature = Buffer.from('89504e470d0a1a0a', 'hex')

function chunk(name, data = Buffer.alloc(0)) {
  const output = Buffer.alloc(data.length + 12)
  output.writeUInt32BE(data.length)
  output.write(name, 4, 'ascii')
  data.copy(output, 8)
  output.writeUInt32BE(crc32(output.subarray(4, -4)), output.length - 4)
  return output
}

function raster({ width = 2, height = 1, rows = Buffer.alloc(9), metadata = [], idat = deflateSync(rows) } = {}) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  return Buffer.concat([signature, chunk('IHDR', header), ...metadata, chunk('IDAT', idat), chunk('IEND')])
}

function result(...buffers) {
  return { version: 1, ok: true, pages: buffers.map(bytes => bytes.toString('base64')) }
}

test('bounded reads accept an exact-size stream and reject excess even without a length header', async () => {
  assert.equal((await readBounded(Readable.from(['ab', 'cd']), 4)).toString(), 'abcd')
  await assert.rejects(readBounded(Readable.from(['ab', 'cd']), 3))
})

test('the renderer result contains only complete raster pages with ancillary metadata removed', async () => {
  const clean = raster()
  const tagged = raster({ metadata: [chunk('tEXt', Buffer.from('title\0example'))] })
  assert.deepEqual(await decodePages(Buffer.from(JSON.stringify(result(tagged, clean)))), [clean, clean])
})

test('unsupported messages, truncated output and unexpected sizes never become pages', async () => {
  const png = raster()
  const damaged = Buffer.from(png)
  damaged[damaged.length - 1] ^= 1
  for (const message of [
    { version: 2, ok: true, pages: [] }, { version: 1, ok: false }, result(),
    { version: 1, ok: true, pages: ['/tmp/image.png'] },
    result(png, png.subarray(0, -1)), result(damaged), result(Buffer.concat([png, Buffer.alloc(1)])),
    result(raster({ width: 4097 })), result(raster({ rows: Buffer.alloc(10) })),
    result(raster({ rows: Buffer.alloc(8) })), result(raster({ rows: Buffer.alloc(9, 5) })),
    result(raster({ idat: Buffer.concat([deflateSync(Buffer.alloc(9)), Buffer.from('tail')]) })),
  ]) await assert.rejects(decodePages(Buffer.from(JSON.stringify(message))))
})
