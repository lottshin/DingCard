// Fastify application assembly, kept separate from process startup so tests and
// other runtimes can construct the complete server without opening a port.

import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import rateLimit from '@fastify/rate-limit'
import { sendManagedImage } from './managedImage.js'
import { requireScope } from './tokenGuards.js'
import Fastify from 'fastify'
import fs from 'node:fs/promises'

import { config as defaultConfig } from './config.js'
import { registerAdmin } from './adminStats.js'
import { createDatabase } from './db.js'
import { reclaimExpiredImages } from './imageGc.js'
import authPlugin from './plugins/auth.js'
import assetRoutes from './routes/assets.js'
import authRoutes from './routes/auth.js'
import deckRoutes from './routes/decks.js'
import draftRoutes from './routes/drafts.js'
import imageRoutes from './routes/images.js'
import shareRoutes from './routes/shares.js'
import stockRoutes from './routes/stock.js'
import tokenRoutes from './routes/tokens.js'
import { registerSharePage } from './sharePage.js'
import { registerStaticSite } from './staticSite.js'
import { createUserAssetLock } from './userAssetLock.js'

export async function buildApp({
  config: appConfig = defaultConfig,
  stmts: injectedStmts,
} = {}) {
  const app = Fastify({
    logger: appConfig.dev
      ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }
      : true,
    bodyLimit: appConfig.maxUploadBytes,
  })

  let ownedDb
  let appStmts = injectedStmts

  try {
    if (appStmts === undefined) {
      const database = createDatabase(appConfig)
      ownedDb = database.db
      appStmts = database.stmts
      app.addHook('onClose', async () => {
        ownedDb.close()
      })
    }

    const assetLock = createUserAssetLock()
    const reclaimImages = (userId) => reclaimExpiredImages(
      {
        listDraftDocuments: (ownerId) => appStmts.listDraftDocuments.all(ownerId),
        listAssetPaths: (ownerId) => appStmts.listAssetPaths.all(ownerId),
        listSharePaths: (ownerId) => appStmts.listSharePaths.all(ownerId),
        listImages: (ownerId) => appStmts.listImages.all(ownerId),
        removeFile: fs.unlink,
        deleteImage: (imageId, ownerId) => appStmts.deleteImage.run(imageId, ownerId),
        uploadsDir: appConfig.uploadsDir,
        uploadsPublicPath: appConfig.uploadsPublicPath,
        logger: app.log,
      },
      userId,
      Date.now(),
    )

    if (appConfig.corsOrigins.length > 0) {
      // @fastify/cors 11 lets only GET, HEAD and POST through unless told
      // otherwise; the API also takes PATCH and DELETE.
      await app.register(cors, {
        origin: appConfig.corsOrigins,
        credentials: true,
        methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'],
      })
    }

    await app.register(multipart, {
      limits: { fileSize: appConfig.maxUploadBytes, files: 1 },
    })
    // Basic global rate limit; auth routes get a tighter cap below.
    await app.register(rateLimit, { max: appConfig.rateLimitMax, timeWindow: '1 minute' })
    await app.register(authPlugin, { config: appConfig, stmts: appStmts })

    app.get(`${appConfig.uploadsPublicPath}/:filename`, async (request, reply) => {
      let owner
      if (request.headers.authorization) {
        await app.authenticate(request, reply)
        if (reply.sent) return reply
        await requireScope('images')(request, reply)
        if (reply.sent) return reply
        owner = request.user.sub
      } else {
        const token = /(?:^|;\s*)dingcard_images=([^;]+)/.exec(request.headers.cookie || '')?.[1]
        try {
          const claims = app.jwt.verify(token)
          if (claims.aud === 'dingcard-images') owner = claims.sub
        } catch { /* Missing or expired image cookie. */ }
      }
      if (!owner) return reply.code(401).header('Cache-Control', 'private, no-store').send()
      const imagePath = `${appConfig.uploadsPublicPath}/${request.params.filename}`
      if (!appStmts.imageByUserPath.get(owner, imagePath)) return reply.code(404).send()
      return sendManagedImage(reply, imagePath, appConfig)
    })

    app.get('/api/health', async () => ({ ok: true }))

    await app.register(
      async (scoped) => {
        await scoped.register(rateLimit, { max: appConfig.authRateLimitMax, timeWindow: '1 minute' })
        await scoped.register(authRoutes, {
          prefix: '/api/auth',
          config: appConfig,
          stmts: appStmts,
        })
      },
    )

    await app.register(draftRoutes, {
      prefix: '/api/drafts',
      assetLock,
      stmts: appStmts,
      reclaimImages,
    })
    await app.register(imageRoutes, {
      prefix: '/api/images',
      assetLock,
      config: appConfig,
      stmts: appStmts,
      reclaimImages,
    })

    await app.register(stockRoutes, {
      prefix: '/api/stock',
      assetLock,
      config: appConfig,
      stmts: appStmts,
      reclaimImages,
    })

    await app.register(assetRoutes, {
      prefix: '/api/assets',
      assetLock,
      config: appConfig,
      stmts: appStmts,
      reclaimImages,
    })

    await app.register(shareRoutes, {
      prefix: '/api/shares',
      assetLock,
      config: appConfig,
      stmts: appStmts,
      reclaimImages,
    })

    await app.register(deckRoutes, {
      prefix: '/api/decks',
      assetLock,
      config: appConfig,
      stmts: appStmts,
      reclaimImages,
    })

    await app.register(tokenRoutes, {
      prefix: '/api/tokens',
      stmts: appStmts,
    })

    // The public share page and the operator dashboard are real routes (not
    // SPA content), registered before the static site's not-found fallback
    // serves index.html. The dashboard only exists when DINGCARD_ADMIN_TOKEN
    // is set.
    registerSharePage(app, { stmts: appStmts, config: appConfig })
    registerAdmin(app, { adminToken: appConfig.adminToken, stmts: appStmts })

    await registerStaticSite(app, {
      webRoot: appConfig.webRoot,
      uploadsPublicPath: appConfig.uploadsPublicPath,
      required: appConfig.imageRuntime,
    })

    return app
  } catch (error) {
    try {
      await app.close()
    } catch (closeError) {
      app.log.error({ err: closeError }, 'failed to close app after assembly error')
    }
    throw error
  }
}
