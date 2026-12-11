import type { BrowserContext } from 'playwright-core'

export interface OfflineRenderPolicy {
  uploads?: {
    origin: string | null
    prefix: string
    read: (pathname: string) => Promise<{ type: string; body: Buffer } | null>
  }
}

/** Fulfill the offline browser's GETs from the job's static server or an owner-checked upload. */
export async function installOfflineRoutes(context: BrowserContext, port: number, { uploads }: OfflineRenderPolicy) {
  const origin = `http://127.0.0.1:${port}`
  // Only image/fetch requests may reach the virtual uploads origin. Its bytes come from
  // the callback below; neither Chromium nor Node makes a connection to that origin.
  let unavailableImage = false
  const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http: https:; font-src 'self' data: blob:; connect-src 'self' data: blob: http: https:; base-uri 'none'; form-action 'none'; frame-src 'none'"

  await context.routeWebSocket(/.*/, socket => socket.close())
  await context.route(/.*/, async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() !== 'GET') return route.abort()
    try {
      if (uploads && (url.origin === origin || url.origin === uploads.origin) && url.pathname.startsWith(uploads.prefix)) {
        const image = await uploads.read(url.pathname)
        if (!image) {
          unavailableImage = true
          return route.fulfill({ status: 404, body: '' })
        }
        return route.fulfill({ status: 200, body: image.body, headers: {
          'content-type': image.type, 'x-content-type-options': 'nosniff',
          'access-control-allow-origin': origin, 'content-security-policy': "default-src 'none'; sandbox",
        } })
      }
      if (url.origin !== origin) {
        if (request.resourceType() === 'image') unavailableImage = true
        return route.abort()
      }
      const asset = await fetch(url, { redirect: 'error' })
      await route.fulfill({ status: asset.status, body: Buffer.from(await asset.arrayBuffer()), headers: {
        'content-type': asset.headers.get('content-type') || 'application/octet-stream',
        'content-security-policy': csp, 'x-content-type-options': 'nosniff',
      } })
    } catch {
      if (request.resourceType() === 'image') unavailableImage = true
      await route.abort().catch(() => undefined)
    }
  })
  return () => {
    if (unavailableImage) throw new Error('在线渲染只能使用内嵌、内置或当前账号有权读取的图片')
  }
}
