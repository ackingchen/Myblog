import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNoticesStore } from './notices'

function createStore() {
  setActivePinia(createPinia())
  return useNoticesStore()
}

describe('notices store', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('keeps ids and timers isolated per store instance', () => {
    const first = createStore()
    const firstId = first.success('第一处', 1000)
    const second = createStore()
    const secondId = second.success('第二处', 1000)

    expect(firstId).toBe(1)
    expect(secondId).toBe(1)
    expect(vi.getTimerCount()).toBe(2)

    first.$dispose()
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersByTime(1000)
    expect(second.notices).toHaveLength(0)
  })

  it('keeps errors persistent by default while ordinary notices expire', () => {
    const store = createStore()
    store.success('保存成功')
    store.info('同步中')
    store.error('保存失败')

    vi.advanceTimersByTime(60_000)

    expect(store.notices.map((notice) => notice.message)).toEqual(['保存失败'])
  })

  it('pauses and resumes the remaining lifetime', () => {
    const store = createStore()
    const id = store.success('稍后消失', 1000)

    vi.advanceTimersByTime(400)
    store.pause(id)
    vi.advanceTimersByTime(2000)
    expect(store.notices).toHaveLength(1)

    store.resume(id)
    vi.advanceTimersByTime(599)
    expect(store.notices).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(store.notices).toHaveLength(0)
  })

  it('cleans timers when cleared or disposed', () => {
    const store = createStore()
    store.success('一', 1000)
    store.info('二', 2000)
    expect(vi.getTimerCount()).toBe(2)

    store.clear()
    expect(vi.getTimerCount()).toBe(0)

    store.success('三', 1000)
    store.$dispose()
    expect(vi.getTimerCount()).toBe(0)
  })
})
