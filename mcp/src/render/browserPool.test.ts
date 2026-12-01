// Unit tests for the shared browser pool — runs with fake Browser handles
// (no Chrome launched) so reuse, isolation, crash recovery, config changes and
// idle shutdown are all verified deterministically.

import { describe, expect, test, vi } from 'vitest'
import { browserConfigKey, browserIdleMs, BrowserPool, DEFAULT_BROWSER_IDLE_MS, type BrowserLike } from './browserPool'

interface FakeBrowser extends BrowserLike {
  id: number
  closed: boolean
  disconnect(): void
}

function makeFakeLauncher() {
  let nextId = 1
  const created: FakeBrowser[] = []
  const launch = vi.fn(async (): Promise<FakeBrowser> => {
    let connected = true
    const listeners: Array<() => void> = []
    const browser: FakeBrowser = {
      id: nextId++,
      closed: false,
      isConnected: () => connected,
      close: vi.fn(async () => {
        if (!connected) return
        connected = false
        browser.closed = true
        for (const listener of [...listeners]) listener()
      }),
      on: (_event, listener) => {
        listeners.push(listener)
      },
      disconnect: () => {
        connected = false
        for (const listener of [...listeners]) listener()
      },
    }
    created.push(browser)
    return browser
  })
  return { launch, created }
}

describe('browser pool settings', () => {
  test('reads DINGCARD_BROWSER_IDLE_MS and falls back on missing or invalid values', () => {
    expect(browserIdleMs({})).toBe(DEFAULT_BROWSER_IDLE_MS)
    expect(browserIdleMs({ DINGCARD_BROWSER_IDLE_MS: '0' })).toBe(0)
    expect(browserIdleMs({ DINGCARD_BROWSER_IDLE_MS: '15000' })).toBe(15_000)
    expect(browserIdleMs({ DINGCARD_BROWSER_IDLE_MS: '-5' })).toBe(DEFAULT_BROWSER_IDLE_MS)
    expect(browserIdleMs({ DINGCARD_BROWSER_IDLE_MS: 'abc' })).toBe(DEFAULT_BROWSER_IDLE_MS)
  })

  test('tracks chrome path and container mode in the config key', () => {
    expect(browserConfigKey({})).not.toBe(browserConfigKey({ DINGCARD_CHROME_PATH: '/usr/bin/chromium' }))
    expect(browserConfigKey({})).not.toBe(browserConfigKey({ DINGCARD_IMAGE: '1' }))
    expect(browserConfigKey({ DINGCARD_CHROME_PATH: '  ' })).toBe(browserConfigKey({}))
  })
})

describe('BrowserPool', () => {
  test('reuses one browser across consecutive calls and closes on explicit close()', async () => {
    const { launch, created } = makeFakeLauncher()
    const pool = new BrowserPool(launch, { idleMs: () => 60_000, configKey: () => 'default' })

    const first = await pool.withBrowser(async (b) => b.id)
    const second = await pool.withBrowser(async (b) => b.id)
    expect(first).toBe(1)
    expect(second).toBe(1)
    expect(launch).toHaveBeenCalledTimes(1)
    expect(pool.hasBrowser()).toBe(true)

    await pool.close()
    expect(created[0].closed).toBe(true)
    expect(pool.hasBrowser()).toBe(false)
  })

  test('shares a single launch when two calls start concurrently', async () => {
    let releaseLaunch!: () => void
    const gate = new Promise<void>((resolve) => { releaseLaunch = resolve })
    const { launch } = makeFakeLauncher()
    const slowLaunch = vi.fn(async () => {
      await gate
      return launch()
    })
    const pool = new BrowserPool(slowLaunch, { idleMs: () => 60_000, configKey: () => 'default' })

    const p1 = pool.withBrowser(async (b) => b.id)
    const p2 = pool.withBrowser(async (b) => b.id)
    releaseLaunch()
    const [id1, id2] = await Promise.all([p1, p2])

    expect(id1).toBe(1)
    expect(id2).toBe(1)
    expect(slowLaunch).toHaveBeenCalledTimes(1)
    await pool.close()
  })

  test('closes immediately after each call when idleMs is 0', async () => {
    const { launch, created } = makeFakeLauncher()
    const pool = new BrowserPool(launch, { idleMs: () => 0, configKey: () => 'default' })

    const first = await pool.withBrowser(async (b) => b.id)
    expect(created[0].closed).toBe(true)
    expect(pool.hasBrowser()).toBe(false)

    const second = await pool.withBrowser(async (b) => b.id)
    expect(first).toBe(1)
    expect(second).toBe(2)
    expect(created[1].closed).toBe(true)
    expect(launch).toHaveBeenCalledTimes(2)
  })

  test('closes after the idle timeout and relaunches cleanly on the next call', async () => {
    vi.useFakeTimers()
    try {
      const { launch, created } = makeFakeLauncher()
      const pool = new BrowserPool(launch, { idleMs: () => 500, configKey: () => 'default' })

      await pool.withBrowser(async (b) => b.id)
      expect(created[0].closed).toBe(false)

      await vi.advanceTimersByTimeAsync(499)
      expect(created[0].closed).toBe(false)

      await vi.advanceTimersByTimeAsync(2)
      expect(created[0].closed).toBe(true)
      expect(pool.hasBrowser()).toBe(false)

      const next = await pool.withBrowser(async (b) => b.id)
      expect(next).toBe(2)
      expect(launch).toHaveBeenCalledTimes(2)
      await pool.close()
    } finally {
      vi.useRealTimers()
    }
  })

  test('recovers automatically when the pooled browser disconnects unexpectedly', async () => {
    const { launch, created } = makeFakeLauncher()
    const pool = new BrowserPool(launch, { idleMs: () => 60_000, configKey: () => 'default' })

    const first = await pool.withBrowser(async (b) => b.id)
    expect(first).toBe(1)

    created[0].disconnect()
    expect(pool.hasBrowser()).toBe(false)

    const second = await pool.withBrowser(async (b) => b.id)
    expect(second).toBe(2)
    expect(launch).toHaveBeenCalledTimes(2)
    await pool.close()
  })

  test('replaces the browser when launch config changes', async () => {
    let key = 'chrome-a'
    const { launch, created } = makeFakeLauncher()
    const pool = new BrowserPool(launch, { idleMs: () => 60_000, configKey: () => key })

    const first = await pool.withBrowser(async (b) => b.id)
    expect(first).toBe(1)

    key = 'chrome-b'
    const second = await pool.withBrowser(async (b) => b.id)
    expect(second).toBe(2)
    expect(created[0].closed).toBe(true)
    expect(launch).toHaveBeenCalledTimes(2)
    await pool.close()
  })

  test('keeps the pool usable after a failing work callback', async () => {
    const { launch } = makeFakeLauncher()
    const pool = new BrowserPool(launch, { idleMs: () => 60_000, configKey: () => 'default' })

    await expect(pool.withBrowser(async () => { throw new Error('boom') })).rejects.toThrow('boom')
    const id = await pool.withBrowser(async (b) => b.id)
    expect(id).toBe(1)
    expect(launch).toHaveBeenCalledTimes(1)
    await pool.close()
  })
})
