// Shared headless browser pool for MCP checks, renders and HTML imports.
//
// Launching Chrome takes ~0.5–1.5 s per call, and check_document(fix: true)
// followed by render_document used to start three browsers in a row. Keeping
// one browser warm between calls — with a fresh BrowserContext per call for
// full isolation — cuts repeated work while closing itself after an idle spell
// (default 60 s, or 0 to close right away).

export const DEFAULT_BROWSER_IDLE_MS = 60_000

/** Minimal Playwright Browser shape needed by the pool (easy to fake in unit tests). */
export interface BrowserLike {
  isConnected(): boolean
  close(): Promise<void>
  on(event: 'disconnected', listener: () => void): unknown
}

/** Idle lifetime before the shared browser closes: DINGCARD_BROWSER_IDLE_MS (ms; 0 disables reuse), else 60 s. */
export function browserIdleMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.DINGCARD_BROWSER_IDLE_MS?.trim()
  if (!raw) return DEFAULT_BROWSER_IDLE_MS
  if (!/^\d+$/.test(raw)) return DEFAULT_BROWSER_IDLE_MS
  const parsed = Number(raw)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : DEFAULT_BROWSER_IDLE_MS
}

/** Launch settings that require a fresh browser when they change between calls. */
export function browserConfigKey(env: NodeJS.ProcessEnv = process.env): string {
  return `${env.DINGCARD_CHROME_PATH?.trim() ?? ''}\0${env.DINGCARD_IMAGE === '1' ? '1' : '0'}`
}

export interface BrowserPoolOptions {
  idleMs?: () => number
  configKey?: () => string
}

export class BrowserPool<T extends BrowserLike> {
  private browser: T | null = null
  private browserKey: string | null = null
  private launching: { key: string; promise: Promise<T> } | null = null
  private closing: Promise<void> | null = null
  private inUse = 0
  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private readonly idleMs: () => number
  private readonly configKey: () => string

  constructor(
    private readonly launch: () => Promise<T>,
    options: BrowserPoolOptions = {},
  ) {
    this.idleMs = options.idleMs ?? (() => browserIdleMs())
    this.configKey = options.configKey ?? (() => browserConfigKey())
  }

  /** Run `work` with a connected browser, keeping it warm until idle unless idleMs is 0. */
  async withBrowser<R>(work: (browser: T) => Promise<R>): Promise<R> {
    this.clearIdleTimer()
    this.inUse += 1
    let acquired: { browser: T; pooled: boolean } | null = null
    try {
      acquired = await this.acquire()
      return await work(acquired.browser)
    } finally {
      await this.release(acquired)
    }
  }

  /** Close the pooled browser (if any) and cancel any idle timer. */
  async close(): Promise<void> {
    this.clearIdleTimer()
    const pendingLaunch = this.launching
    if (pendingLaunch) {
      await pendingLaunch.promise.catch(() => undefined)
    }
    const target = this.browser
    this.browser = null
    this.browserKey = null
    if (!target) {
      if (this.closing) await this.closing
      return
    }
    const closing = target.close().catch(() => undefined)
    this.closing = closing
    try {
      await closing
    } finally {
      if (this.closing === closing) this.closing = null
    }
  }

  /** Whether a connected browser is currently held in the pool. */
  hasBrowser(): boolean {
    return this.browser !== null && this.browser.isConnected()
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer)
      this.idleTimer = null
    }
  }

  private async acquire(): Promise<{ browser: T; pooled: boolean }> {
    if (this.closing) await this.closing
    const key = this.configKey()

    if (this.browser) {
      if (!this.browser.isConnected()) {
        this.browser = null
        this.browserKey = null
      } else if (this.browserKey === key) {
        return { browser: this.browser, pooled: true }
      } else if (this.inUse === 1) {
        // Only caller: replace the browser whose launch settings changed.
        const stale = this.browser
        this.browser = null
        this.browserKey = null
        await stale.close().catch(() => undefined)
      } else {
        // Another call is still using the old browser: run this call on an isolated instance.
        return { browser: await this.launch(), pooled: false }
      }
    }

    if (this.launching) {
      if (this.launching.key === key) {
        const shared = await this.launching.promise
        if (shared.isConnected()) return { browser: shared, pooled: true }
      } else {
        return { browser: await this.launch(), pooled: false }
      }
    }

    const promise = this.launch()
    const entry = { key, promise }
    this.launching = entry
    try {
      const created = await promise
      created.on('disconnected', () => {
        if (this.browser === created) {
          this.browser = null
          this.browserKey = null
          this.clearIdleTimer()
        }
      })
      this.browser = created
      this.browserKey = key
      return { browser: created, pooled: true }
    } finally {
      if (this.launching === entry) this.launching = null
    }
  }

  private async release(acquired: { browser: T; pooled: boolean } | null): Promise<void> {
    if (acquired && !acquired.pooled) {
      await acquired.browser.close().catch(() => undefined)
    }
    this.inUse = Math.max(0, this.inUse - 1)
    if (this.inUse > 0) return

    if (this.browser && !this.browser.isConnected()) {
      this.browser = null
      this.browserKey = null
      return
    }
    if (!this.browser) return

    const idle = this.idleMs()
    if (idle <= 0) {
      await this.close()
      return
    }
    this.clearIdleTimer()
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null
      if (this.inUse === 0) void this.close()
    }, idle)
    this.idleTimer.unref?.()
  }
}
