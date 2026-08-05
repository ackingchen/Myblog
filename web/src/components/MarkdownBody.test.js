import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MarkdownBody from './MarkdownBody.vue'

vi.mock('@/stores/notices', () => ({
  useNoticesStore: () => ({ success: vi.fn(), error: vi.fn() }),
}))

const twoBlocks = [
  '```js',
  'const first = 1',
  '```',
  '',
  '```js',
  'const second = 2',
  '```',
].join('\n')

let clipboardDescriptor

beforeEach(() => {
  vi.useFakeTimers()
  clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  document.body.innerHTML = ''
  if (clipboardDescriptor) {
    Object.defineProperty(navigator, 'clipboard', clipboardDescriptor)
  } else {
    delete navigator.clipboard
  }
})

describe('MarkdownBody copy controls', () => {
  it('resets two copied code-block buttons on independent timers', async () => {
    const wrapper = mount(MarkdownBody, { props: { source: twoBlocks }, attachTo: document.body })
    const [first, second] = wrapper.findAll('.markdown-copy')

    await first.trigger('click')
    await flushPromises()
    expect(first.text()).toBe('已复制')

    vi.advanceTimersByTime(500)
    await second.trigger('click')
    await flushPromises()
    expect(second.text()).toBe('已复制')

    vi.advanceTimersByTime(1000)
    expect(first.text()).toBe('复制')
    expect(second.text()).toBe('已复制')

    vi.advanceTimersByTime(500)
    expect(second.text()).toBe('复制')
    wrapper.unmount()
  })

  it('clears every button timer when the source changes or the component unmounts', async () => {
    const wrapper = mount(MarkdownBody, { props: { source: twoBlocks }, attachTo: document.body })
    await wrapper.findAll('.markdown-copy')[0].trigger('click')
    await flushPromises()
    expect(vi.getTimerCount()).toBe(1)

    await wrapper.setProps({ source: '```js\nconst next = 3\n```' })
    expect(vi.getTimerCount()).toBe(0)

    await wrapper.get('.markdown-copy').trigger('click')
    await flushPromises()
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
