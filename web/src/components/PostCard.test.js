import { mount, RouterLinkStub } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PostCard from './PostCard.vue'

const basePost = {
  slug: 'safe-post',
  title: '安全片段',
  category: '测试',
  createdAt: '2026-07-27 08:05:09',
  tags: [],
  readingTime: 2,
  views: 10,
}

function mountCard(options = {}) {
  return mount(PostCard, {
    props: { post: basePost },
    global: { stubs: { RouterLink: RouterLinkStub } },
    ...options,
  })
}

function stubMotionMedia({ finePointer = true, reducedMotion = false } = {}) {
  vi.stubGlobal('matchMedia', vi.fn((query) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : finePointer,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PostCard', () => {
  it('renders script-like snippets strictly as text', () => {
    const snippet = '<script>alert("owned")</script>'
    const wrapper = mountCard({
      props: { post: { ...basePost, snippet } },
    })
    const excerpt = wrapper.get('.excerpt')

    expect(excerpt.text()).toBe(snippet)
    expect(excerpt.element.childElementCount).toBe(0)
    expect(excerpt.html()).toContain('&lt;script&gt;')
  })

  it('allows callers to provide a safe structured excerpt slot', () => {
    const wrapper = mountCard({
      slots: {
        excerpt: '<span><mark>安全</mark>分段</span>',
      },
    })

    expect(wrapper.get('.excerpt').text()).toBe('安全分段')
    expect(wrapper.get('.excerpt mark').text()).toBe('安全')
  })

  it('keeps the cover decorative without hiding the pinned status', () => {
    const wrapper = mountCard({
      props: { post: { ...basePost, cover: '/cover.jpg', pinned: true } },
    })
    const cover = wrapper.get('.cover')
    const pin = wrapper.get('.pin')

    expect(cover.element.tagName).toBe('DIV')
    expect(cover.attributes('aria-hidden')).toBeUndefined()
    expect(cover.find('img').attributes('alt')).toBe('')
    expect(pin.text()).toBe('置顶')
    expect(pin.element.closest('[aria-hidden="true"]')).toBeNull()
  })

  it('shows a linked artist credit for an API fallback cover', () => {
    const wrapper = mountCard({
      props: {
        post: {
          ...basePost,
          cover: 'https://cdn.example/fallback.webp',
          coverAttribution: { artist: 'Artist', url: 'https://artist.example/work' },
        },
      },
    })

    const credit = wrapper.get('[data-cover-credit]')
    expect(credit.text()).toContain('Artist')
    expect(credit.get('a').attributes()).toMatchObject({
      href: 'https://artist.example/work',
      target: '_blank',
      rel: 'noopener noreferrer',
    })
  })

  it('tilts toward the pointer and returns to rest when the pointer leaves', async () => {
    stubMotionMedia()
    const wrapper = mountCard({ props: { post: basePost, tilted: true } })
    const card = wrapper.get('.card')
    card.element.getBoundingClientRect = () => ({
      left: 100,
      top: 50,
      width: 200,
      height: 100,
      right: 300,
      bottom: 150,
      x: 100,
      y: 50,
      toJSON: () => ({}),
    })

    await card.trigger('pointermove', { clientX: 250, clientY: 75, pointerType: 'mouse' })

    expect(card.classes()).toContain('is-tilted')
    expect(card.attributes('style')).toContain('rotateX(4deg)')
    expect(card.attributes('style')).toContain('rotateY(4deg)')
    expect(card.attributes('style')).toContain('scale3d(1.025, 1.025, 1.025)')

    await card.trigger('pointerleave', { pointerType: 'mouse' })

    expect(card.attributes('style')).toContain('rotateX(0deg)')
    expect(card.attributes('style')).toContain('rotateY(0deg)')
    expect(card.attributes('style')).toContain('scale3d(1, 1, 1)')
  })

  it.each([
    { label: '触摸指针', media: { finePointer: false }, pointerType: 'touch' },
    { label: '减少动态效果', media: { reducedMotion: true }, pointerType: 'mouse' },
  ])('在$label环境中保持平面', async ({ media, pointerType }) => {
    stubMotionMedia(media)
    const wrapper = mountCard({ props: { post: basePost, tilted: true } })
    const card = wrapper.get('.card')
    card.element.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 200,
      height: 100,
      right: 200,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    await card.trigger('pointermove', { clientX: 200, clientY: 0, pointerType })

    const style = card.attributes('style') || ''
    expect(style).toContain('rotateX(0deg)')
    expect(style).toContain('rotateY(0deg)')
    expect(style).not.toContain('scale3d(1.025, 1.025, 1.025)')
  })
})
