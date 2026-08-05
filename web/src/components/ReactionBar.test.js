import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { reactionStorageKey } from '@/utils/reactions'
import ReactionBar from './ReactionBar.vue'

vi.mock('@/api', () => ({ api: { react: vi.fn() } }))

const wrappers = []
const baseCounts = { '👏': 1, '❤️': 2, '🤯': 3, '🔥': 4, '🤔': 5 }

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: vi.fn((key) => values.get(key) ?? null),
    setItem: vi.fn((key, value) => values.set(key, String(value))),
    value: (key) => values.get(key),
  }
}

function mountBar(storage = memoryStorage()) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(ReactionBar, {
    props: { slug: 'post-a', counts: baseCounts, storage },
    global: { plugins: [pinia] },
  })
  wrappers.push(wrapper)
  return { wrapper, storage }
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
})

describe('ReactionBar', () => {
  it('blocks a reaction already stored for this post', async () => {
    const storage = memoryStorage({
      [reactionStorageKey('post-a')]: JSON.stringify({ '🔥': true }),
    })
    const { wrapper } = mountBar(storage)

    await wrapper.get('button[data-kind="🔥"]').trigger('click')

    expect(api.react).not.toHaveBeenCalled()
    expect(wrapper.get('[aria-live="polite"]').text()).toContain('已经表过态')
  })

  it('prevents a second click while the same reaction is pending', async () => {
    const request = deferred()
    api.react.mockReturnValue(request.promise)
    const { wrapper } = mountBar()
    const button = wrapper.get('button[data-kind="👏"]')

    await button.trigger('click')
    await button.trigger('click')

    expect(button.attributes('disabled')).toBeDefined()
    expect(api.react).toHaveBeenCalledTimes(1)
    request.resolve({ ...baseCounts, '👏': 2 })
    await flushPromises()
  })

  it('serializes different reaction kinds for the same post', async () => {
    const firstRequest = deferred()
    const secondRequest = deferred()
    api.react.mockImplementation((_slug, kind) => (
      kind === '👏' ? firstRequest.promise : secondRequest.promise
    ))
    const { wrapper } = mountBar()
    const clap = wrapper.get('button[data-kind="👏"]')
    const fire = wrapper.get('button[data-kind="🔥"]')

    await clap.trigger('click')
    expect(fire.attributes('disabled')).toBeDefined()
    await fire.trigger('click')

    expect(api.react).toHaveBeenCalledTimes(1)
    expect(api.react).toHaveBeenCalledWith('post-a', '👏')
    firstRequest.resolve({ ...baseCounts, '👏': 2 })
    await flushPromises()
  })

  it('keeps pending state isolated when the component changes to another slug', async () => {
    const firstRequest = deferred()
    const secondRequest = deferred()
    api.react.mockImplementation((slug) => (
      slug === 'post-a' ? firstRequest.promise : secondRequest.promise
    ))
    const { wrapper } = mountBar()

    await wrapper.get('button[data-kind="👏"]').trigger('click')
    await wrapper.setProps({ slug: 'post-b' })
    const nextPostButton = wrapper.get('button[data-kind="🔥"]')
    expect(nextPostButton.attributes('disabled')).toBeUndefined()
    await nextPostButton.trigger('click')

    expect(api.react).toHaveBeenNthCalledWith(1, 'post-a', '👏')
    expect(api.react).toHaveBeenNthCalledWith(2, 'post-b', '🔥')
    firstRequest.resolve({ ...baseCounts, '👏': 2 })
    secondRequest.resolve({ ...baseCounts, '🔥': 5 })
    await flushPromises()
  })

  it('does not change counts or storage after a failed request', async () => {
    api.react.mockRejectedValue(new Error('提交失败'))
    const { wrapper, storage } = mountBar()

    await wrapper.get('button[data-kind="🤯"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('button[data-kind="🤯"] [data-count]').text()).toBe('3')
    expect(storage.setItem).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('提交失败')
  })

  it('adopts the complete server counts and persists only the successful kind', async () => {
    const serverCounts = { '👏': 9, '❤️': 8, '🤯': 7, '🔥': 6, '🤔': 5 }
    api.react.mockResolvedValue(serverCounts)
    const { wrapper, storage } = mountBar()

    await wrapper.get('button[data-kind="❤️"]').trigger('click')
    await flushPromises()

    expect(api.react).toHaveBeenCalledWith('post-a', '❤️')
    for (const [kind, count] of Object.entries(serverCounts)) {
      expect(wrapper.get(`button[data-kind="${kind}"] [data-count]`).text()).toBe(String(count))
    }
    expect(JSON.parse(storage.value(reactionStorageKey('post-a')))).toEqual({ '❤️': true })
    expect(wrapper.get('button[data-kind="❤️"]').attributes('aria-pressed')).toBe('true')
  })
})
