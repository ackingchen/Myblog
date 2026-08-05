import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, onUpdated, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ReadingProgress from './ReadingProgress.vue'
import ReadingToc from './ReadingToc.vue'

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ReadingToc', () => {
  it('renders H2/H3 navigation, highlights the observed section and disconnects on unmount', async () => {
    document.body.innerHTML = '<h2 id="start">起笔</h2><h3 id="deep">深入</h3>'
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) {
        this.callback = callback
        this.observe = vi.fn()
        this.disconnect = vi.fn()
        observers.push(this)
      }
    })
    const wrapper = mount(ReadingToc, {
      props: {
        toc: [
          { level: 1, id: 'ignored', text: '文章标题' },
          { level: 2, id: 'start', text: '起笔' },
          { level: 3, id: 'deep', text: '深入' },
        ],
        readingTime: 8,
        progress: 50,
      },
    })

    expect(wrapper.findAll('a[href="#start"]')).toHaveLength(2)
    expect(wrapper.findAll('a[href="#deep"]')).toHaveLength(2)
    expect(wrapper.find('a[href="#ignored"]').exists()).toBe(false)
    expect(wrapper.get('summary').text()).toContain('文章目录')
    expect(wrapper.text()).toContain('还剩约 4 分钟')

    observers[0].callback([{ target: document.getElementById('deep'), isIntersecting: true }])
    await nextTick()
    expect(wrapper.findAll('a[href="#deep"]').every((link) => link.attributes('aria-current') === 'location')).toBe(true)

    wrapper.unmount()
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1)
  })

  it('keeps only the latest observer when toc changes before pending headings mount', async () => {
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) {
        this.callback = callback
        this.observe = vi.fn()
        this.disconnect = vi.fn()
        observers.push(this)
      }
    })
    const Host = defineComponent({
      components: { ReadingToc },
      setup() {
        const show = ref(false)
        const toc = ref([{ level: 2, id: 'old', text: '旧章节' }])
        let switched = false
        onUpdated(() => {
          if (!show.value || switched) return
          switched = true
          document.body.innerHTML = '<h2 id="latest">最新章节</h2>'
          toc.value = [{ level: 2, id: 'latest', text: '最新章节' }]
        })
        return { show, toc }
      },
      template: '<ReadingToc v-if="show" :toc="toc" />',
    })
    const wrapper = mount(Host)

    wrapper.vm.show = true
    await nextTick()
    await nextTick()

    expect(observers).toHaveLength(1)
    expect(observers[0].observe).toHaveBeenCalledTimes(1)
    expect(observers[0].observe).toHaveBeenCalledWith(document.getElementById('latest'))
    wrapper.unmount()
    expect(observers.every((entry) => entry.disconnect.mock.calls.length === 1)).toBe(true)
  })

  it('does not create an observer after unmounting while headings are pending', async () => {
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor() {
        this.observe = vi.fn()
        this.disconnect = vi.fn()
        observers.push(this)
      }
    })
    const wrapper = mount(ReadingToc, {
      props: { toc: [{ level: 2, id: 'late', text: '迟到章节' }] },
    })

    wrapper.unmount()
    document.body.innerHTML = '<h2 id="late">迟到章节</h2>'
    await nextTick()

    expect(observers).toHaveLength(0)
  })

  it('falls back to passive scroll listeners when IntersectionObserver is unavailable', () => {
    document.body.innerHTML = '<h2 id="start">起笔</h2>'
    vi.stubGlobal('IntersectionObserver', undefined)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1)
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const wrapper = mount(ReadingToc, {
      props: { toc: [{ level: 2, id: 'start', text: '起笔' }] },
    })

    expect(add).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true })
    expect(add).toHaveBeenCalledWith('resize', expect.any(Function), { passive: true })
    wrapper.unmount()
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function))
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function))
  })
})

describe('ReadingProgress', () => {
  it('updates inside requestAnimationFrame and removes passive listeners on unmount', async () => {
    const frames = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback)
      return frames.length
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 0 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 500 })
    const target = document.createElement('div')
    Object.defineProperty(target, 'scrollHeight', { configurable: true, value: 1200 })
    target.getBoundingClientRect = () => ({
      top: 100 - window.scrollY,
      bottom: 1300 - window.scrollY,
      height: 1200,
      left: 0,
      right: 0,
      width: 600,
      x: 0,
      y: 100 - window.scrollY,
      toJSON() {},
    })
    document.body.appendChild(target)

    const wrapper = mount(ReadingProgress, { props: { target } })
    frames.shift()?.(0)
    await nextTick()
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('0')

    window.scrollY = 700
    window.dispatchEvent(new Event('scroll'))
    frames.shift()?.(16)
    await nextTick()
    const progress = Number(wrapper.get('[role="progressbar"]').attributes('aria-valuenow'))
    expect(progress).toBeGreaterThan(0)
    expect(progress).toBeLessThanOrEqual(100)
    expect(add).toHaveBeenCalledWith('scroll', expect.any(Function), { passive: true })
    expect(add).toHaveBeenCalledWith('resize', expect.any(Function), { passive: true })

    wrapper.unmount()
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function))
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function))
  })

  it('stays safely at zero without a body target', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0)
      return 1
    })
    const wrapper = mount(ReadingProgress, { props: { target: null } })

    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('0')
    wrapper.unmount()
  })
})
