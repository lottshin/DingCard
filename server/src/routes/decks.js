// Deck routes: render a document server-side with the same headless pipeline
// the editor's export and the MCP server use, then put the pages behind a
// share link — content in, link out, no browser needed on the caller.
//
// The caller POSTs a document JSON: a freeform document (what MCP's
// create_document_* tools produce) or a Markdown card envelope (what the
// Markdown workspace and render_markdown use; tell them apart by shape, or
// say it explicitly with `mode: 'markdown-card'` / `'freeform-slide'`).
// The server renders every page to PNG, stores them as managed uploads, and
// creates the share in one request. A disposable worker owns the browser.
// Each render drives a browser, so renders run one at a time per process.

import { randomBytes, randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

import { MAX_PAGES } from '../renderProtocol.js'
import { renderViaSocket } from '../renderClient.js'
import { prepareRenderUploads, RenderInputError } from '../renderUploads.js'
import { config } from '../config.js'
import { requireScope } from '../tokenGuards.js'
import { stmts } from '../db.js'
import { persistImageFile } from '../imagePersistence.js'
import { expiresInHours, insertShare, shareTitle } from './shares.js'

const PNG_MIME = 'image/png'
// A 50-page deck as JSON sits well under this; it only stops abuse.
const MAX_BODY_BYTES = 8 * 1024 * 1024

/** Which pipeline a posted document needs. */
function deckKind(document, mode) {
  if (mode === 'markdown-card') return 'markdown'
  if (mode === 'freeform-slide') return 'freeform'
  if (typeof document === 'object' && document !== null) {
    if (Array.isArray(document.slides)) return 'freeform'
    if (typeof document.source === 'string' && typeof document.platformId === 'string') return 'markdown'
  }
  return null
}

// One browser at a time per process; a burst of requests would otherwise
// launch a browser each.
const MAX_PENDING_RENDERS = 4
const waiting = []
let rendering = false

function startNextRender() {
  if (rendering || !waiting.length) return
  const job = waiting.shift()
  rendering = true
  job.signal.removeEventListener('abort', job.cancel)
  Promise.resolve().then(job.task).then(job.resolve, job.reject).finally(() => {
    rendering = false
    startNextRender()
  })
}

export function renderOneAtATime(signal, task) {
  signal.throwIfAborted()
  if (waiting.length + Number(rendering) >= MAX_PENDING_RENDERS) return null
  return new Promise((resolve, reject) => {
    const job = { signal, task, resolve, reject, cancel }
    function cancel() {
      const position = waiting.indexOf(job)
      if (position >= 0) waiting.splice(position, 1)
      reject(signal.reason)
    }
    signal.addEventListener('abort', job.cancel, { once: true })
    waiting.push(job)
    startNextRender()
  })
}

export default async function deckRoutes(fastify, options = {}) {
  if (typeof options.assetLock?.run !== 'function') {
    throw new TypeError('options.assetLock.run must be a function')
  }
  if (typeof options.reclaimImages !== 'function') {
    throw new TypeError('options.reclaimImages must be a function')
  }

  const routeConfig = options.config ?? config
  const routeStmts = options.stmts ?? stmts
  const now = options.now ?? Date.now
  const createToken = options.createShareToken ?? (() => randomBytes(16).toString('base64url'))
  const renderDeck = options.renderDeck ?? renderViaSocket
  const persist = options.persistImageFile ?? persistImageFile
  const { assetLock, reclaimImages } = options

  fastify.addHook('preHandler', fastify.authenticate)
  // API tokens are scoped; a browser session is never checked here.
  fastify.addHook('preHandler', requireScope('decks'))

  // POST /api/decks  { document, mode?, title?, expiresInHours? }  ->  { images, share }
  fastify.post('/', { bodyLimit: MAX_BODY_BYTES }, async (request, reply) => {
    const body = request.body ?? {}
    const document = body.document
    const mode = typeof body.mode === 'string' ? body.mode : undefined
    const kind = deckKind(document, mode)
    if (kind === null) {
      return reply.code(400).send({
        error: 'document 必须是自由画布文档 JSON（v1–v20，MCP create_document_* 生成的那种）或 Markdown 卡片信封（Markdown 工作台 / render_markdown 用的那种）；不确定时用 mode 明说',
      })
    }
    if (kind === 'freeform') {
      if (!Array.isArray(document?.slides)) {
        return reply.code(400).send({ error: 'mode 指定的是自由画布，但文档没有 slides 页面数组' })
      }
      if (document.slides.length === 0) {
        return reply.code(400).send({ error: '文档没有页面，渲染不出卡片' })
      }
      if (document.slides.length > MAX_PAGES) {
        return reply.code(400).send({ error: `一次最多渲染 ${MAX_PAGES} 页` })
      }
    }
    if (kind === 'markdown') {
      if (typeof document?.source !== 'string') {
        return reply.code(400).send({ error: 'mode 指定的是 Markdown，但文档没有 source 文本' })
      }
      if (document.source.trim() === '') {
        return reply.code(400).send({ error: 'Markdown 文档的 source 不能为空' })
      }
    }
    const title = (typeof body.title === 'string' ? shareTitle(body.title) : null) ?? '叮卡分享'
    const hours = expiresInHours(body.expiresInHours)
    if (!hours) {
      return reply.code(400).send({ error: '有效期必须是 1–720 之间的整数小时' })
    }

    const userId = request.user.sub
    const caller = new AbortController()
    const onClose = () => { if (!reply.raw.writableFinished) caller.abort() }
    reply.raw.once('close', onClose)
    if (reply.raw.destroyed) caller.abort()
    try {
      const pending = renderOneAtATime(caller.signal, async () => {
        let rendered
        try {
          caller.signal.throwIfAborted()
          const uploads = await prepareRenderUploads(document, kind, request, routeConfig, routeStmts, caller.signal)
          caller.signal.throwIfAborted()
          rendered = await renderDeck(document, kind, uploads, caller.signal)
        } catch (error) {
          if (error instanceof RenderInputError) {
            return reply.code(error.status).send({ error: error.message, code: error.code })
          }
          rendered = { ok: false }
        }
        if (!rendered?.ok || !rendered.pages.length || rendered.pages.length > MAX_PAGES) {
          return reply.code(503).send({ error: '渲染未能完成', code: 'DECK_RENDER_FAILED' })
        }

        return assetLock.run(userId, async () => {
          caller.signal.throwIfAborted()
          await reclaimImages(userId)

          // Same storage rules as an upload: quota first, then every page.
          if (routeConfig.userQuotaBytes > 0) {
            const totalBytes = rendered.pages.reduce((sum, page) => sum + page.bytes.length, 0)
            const { total } = routeStmts.userImageBytes.get(userId)
            if (total + totalBytes > routeConfig.userQuotaBytes) {
              return reply.code(413).send({
                error: '图片存储空间已满；系统只回收租约过期且未引用图片，释放空间可能延迟',
                code: 'IMAGE_QUOTA_EXCEEDED',
              })
            }
          }

          const staged = []
          try {
            for (const page of rendered.pages) {
              caller.signal.throwIfAborted()
              const id = randomUUID().replace(/-/g, '')
              const filename = `${id}.png`
              const publicPath = `${routeConfig.uploadsPublicPath}/${filename}`
              const createdAt = now()
              const row = {
                id, user_id: userId, path: publicPath, mime: PNG_MIME, bytes: page.bytes.length,
                created_at: createdAt, lease_expires_at: createdAt + routeConfig.imageLeaseMs,
                diskPath: path.join(routeConfig.uploadsDir, filename),
              }
              await persist({
                writeFile: fs.writeFile, removeFile: fs.unlink,
                insertImage: (image) => routeStmts.insertImage.run(image), logger: fastify.log,
              }, row, page.bytes)
              staged.push(row)
            }

            caller.signal.throwIfAborted()
            const imagePaths = staged.map(row => row.path)
            const share = await insertShare(
              { stmts: routeStmts, now, createToken },
              { userId, title, hours, imagePaths },
            )
            return { images: imagePaths, share }
          } catch (error) {
            for (const row of staged) {
              try {
                await fs.unlink(row.diskPath).catch(err => { if (err.code !== 'ENOENT') throw err })
                routeStmts.deleteImage.run(row.id, userId)
              } catch {
                // Preserve the leased database row so normal GC can retry removal.
                fastify.log.warn({ id: row.id }, 'Unable to roll back a rendered page')
              }
            }
            throw error
          }
        })
      })
      if (!pending) return reply.code(429).header('Retry-After', '5').send({ error: '渲染队列已满，请稍后重试' })
      return await pending
    } finally {
      reply.raw.removeListener('close', onClose)
    }
  })
}
