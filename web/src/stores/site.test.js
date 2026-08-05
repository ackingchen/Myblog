import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { useSiteStore } from './site'

vi.mock('@/api', () => ({
  api: {
    settings: vi.fn(),
    stats: vi.fn(),
  },
}))

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function createStore() {
  setActivePinia(createPinia())
  return useSiteStore()
}

describe('site store', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shares a concurrent load instead of issuing duplicate settings and stats requests', async () => {
    const settingsRequest = deferred()
    const statsRequest = deferred()
    api.settings.mockReturnValue(settingsRequest.promise)
    api.stats.mockReturnValue(statsRequest.promise)
    const store = createStore()

    const first = store.load()
    const second = store.load()
    settingsRequest.resolve({ site_title: '同一份设置' })
    statsRequest.resolve({ posts: 5 })
    await Promise.all([first, second])

    expect(api.settings).toHaveBeenCalledTimes(1)
    expect(api.stats).toHaveBeenCalledTimes(1)
    expect(store.settings).toEqual({ site_title: '同一份设置' })
    expect(store.stats).toEqual({ posts: 5 })
  })

  it('exposes loading and errors while preserving successful partial data', async () => {
    api.settings.mockRejectedValue(new Error('站点设置离线'))
    api.stats.mockResolvedValue({ posts: 8 })
    const store = createStore()

    const pending = store.load()
    expect(store.loading).toBe(true)
    await pending

    expect(store.loading).toBe(false)
    expect(store.loaded).toBe(true)
    expect(store.settings).toEqual({})
    expect(store.stats).toEqual({ posts: 8 })
    expect(store.error).toContain('站点设置离线')
    expect(store.settingsError).toContain('站点设置离线')
    expect(store.statsError).toBeNull()
    expect(store.title).toBe('不辍')
  })

  it('force-retries after failure, clears the error and refreshes both resources', async () => {
    api.settings
      .mockRejectedValueOnce(new Error('配置暂时不可用'))
      .mockResolvedValueOnce({ site_title: '重试后的刊名', site_subtitle: 'RECOVERED' })
    api.stats
      .mockRejectedValueOnce(new Error('统计暂时不可用'))
      .mockResolvedValueOnce({ posts: 12, views: 99 })
    const store = createStore()

    await store.load()
    expect(store.error).toContain('配置暂时不可用')
    expect(store.settingsError).toContain('配置暂时不可用')
    expect(store.statsError).toContain('统计暂时不可用')

    await store.reload()

    expect(api.settings).toHaveBeenCalledTimes(2)
    expect(api.stats).toHaveBeenCalledTimes(2)
    expect(store.error).toBeNull()
    expect(store.settingsError).toBeNull()
    expect(store.statsError).toBeNull()
    expect(store.settings).toMatchObject({ site_title: '重试后的刊名' })
    expect(store.stats).toEqual({ posts: 12, views: 99 })
    expect(store.title).toBe('重试后的刊名')
  })
})
