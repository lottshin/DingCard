import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { createStaticServer } from './staticServer'
import {
  CutoutAssetCache,
  canonicalCutoutCacheKey,
  createCutoutAssetHandler,
  cutoutRuntimeEnvConfig,
  isCacheableCutoutAssetUrl,
  modelCacheDir,
} from './cutoutCache'

const tempDirs: string[] = []

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true })
  }
})

describe('cutoutCache', () => {
  test('resolves model cache directory from env override or XDG/HOME cache', () => {
    expect(modelCacheDir({ DINGCARD_MODEL_CACHE_DIR: '/tmp/custom-models' })).toBe(path.resolve('/tmp/custom-models'))
    expect(modelCacheDir({ XDG_CACHE_HOME: '/tmp/xdg' })).toBe(path.join('/tmp/xdg', 'dingcard', 'models'))
  })

  test('identifies cacheable ONNX and ORT asset URLs and ignores unrelated requests', () => {
    expect(isCacheableCutoutAssetUrl('https://hf-mirror.com/edgetools/u2netp/resolve/main/u2netp.onnx')).toBe(true)
    expect(isCacheableCutoutAssetUrl('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.min.mjs')).toBe(true)
    expect(isCacheableCutoutAssetUrl('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm')).toBe(true)
    expect(isCacheableCutoutAssetUrl('https://example.com/photo.png')).toBe(false)
    expect(isCacheableCutoutAssetUrl('https://models.internal.local/u2netp.onnx', new Set(['models.internal.local']))).toBe(true)
  })

  test('shares canonical cache keys across mirrors for the same model and ORT version', () => {
    expect(canonicalCutoutCacheKey('https://hf-mirror.com/edgetools/u2netp/resolve/main/u2netp.onnx'))
      .toBe(canonicalCutoutCacheKey('https://huggingface.co/edgetools/u2netp/resolve/main/u2netp.onnx'))
    expect(canonicalCutoutCacheKey('https://hf-mirror.com/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx'))
      .toBe(canonicalCutoutCacheKey('https://huggingface.co/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx'))
    expect(canonicalCutoutCacheKey('https://hf-mirror.com/Xenova/modnet/resolve/main/onnx/model_quantized.onnx'))
      .toBe(canonicalCutoutCacheKey('https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx'))
    expect(canonicalCutoutCacheKey('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.min.mjs'))
      .toBe(canonicalCutoutCacheKey('https://unpkg.com/onnxruntime-web@1.31.1/dist/ort.wasm.min.mjs'))
  })

  test('reads and writes cached assets atomically on disk', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'dingcard-cutout-cache-'))
    tempDirs.push(dir)
    const cache = new CutoutAssetCache(dir)
    expect(await cache.read('model:u2netp.onnx')).toBeNull()
    const payload = Buffer.from([1, 2, 3, 4, 5])
    await cache.write('model:u2netp.onnx', payload)
    expect(await cache.read('model:u2netp.onnx')).toEqual(payload)
  })

  test('parses custom ORT and model URL env overrides', () => {
    expect(cutoutRuntimeEnvConfig({
      DINGCARD_ORT_BASE_URL: 'https://cdn.example.com/ort/',
      DINGCARD_CUTOUT_MODEL_URL: 'https://cdn.example.com/u2netp.onnx',
    })).toEqual({
      ortBaseUrl: 'https://cdn.example.com/ort/',
      modelUrls: { general: ['https://cdn.example.com/u2netp.onnx'] },
    })
  })

  test('streams cached ONNX models and ORT assets over loopback HTTP without CDP limits', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'dingcard-cutout-http-'))
    tempDirs.push(dir)
    const cache = new CutoutAssetCache(dir)
    const fakeModel = Buffer.alloc(120_000, 7)
    const fakeOrt = Buffer.from('export default {}')
    await cache.write('model:birefnet-lite-512-fp16.onnx', fakeModel)
    await cache.write('ort:onnxruntime-web@1.31.1/dist/ort.wasm.min.mjs', fakeOrt)

    const server = await createStaticServer(dir, { handle: createCutoutAssetHandler(cache, {}) })
    try {
      const mRes = await fetch(`http://127.0.0.1:${server.port}/__cutout_model__/hd`)
      expect(mRes.status).toBe(200)
      expect(Buffer.from(await mRes.arrayBuffer())).toEqual(fakeModel)

      const oRes = await fetch(`http://127.0.0.1:${server.port}/__cutout_ort__/ort.wasm.min.mjs`)
      expect(oRes.status).toBe(200)
      expect(await oRes.text()).toBe('export default {}')

      const badRes = await fetch(`http://127.0.0.1:${server.port}/__cutout_ort__/..%2Fsecret.wasm`)
      expect(badRes.status).toBe(400)
    } finally {
      await server.close()
    }
  })
})
