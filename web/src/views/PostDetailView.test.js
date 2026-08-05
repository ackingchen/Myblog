import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import PostDetailView from './PostDetailView.vue'

const mainCss = readFileSync(resolve(process.cwd(), 'src/styles/main.css'), 'utf8')

vi.mock('@/api', () => ({
  api: {
    post: vi.fn(),
    comments: vi.fn(),
    addComment: vi.fn(),
    react: vi.fn(),
  },
}))

const EmptyRoute = defineComponent({ template: '<p>target</p>' })
const wrappers = []

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function relatedPost(overrides = {}) {
  return {
    id: 7,
    slug: 'related-note',
    title: '相关手记',
    category: '随笔',
    createdAt: '2026-07-20T08:00:00Z',
    tags: [],
    readingTime: 2,
    views: 8,
    snippet: '延伸阅读',
    ...overrides,
  }
}

function response(slug = 'post-a', title = '蓝金长文') {
  return {
    post: {
      id: 1,
      slug,
      title,
      subtitle: '把思考慢慢铺开',
      excerpt: '文章摘要',
      content: [
        '## 第一节',
        '',
        '正文段落。',
        '',
        '### 深入',
        '',
        '![结构图](https://example.com/diagram.png)',
        '',
        '```js',
        'const light = "blue"',
        '```',
      ].join('\n'),
      cover: 'https://example.com/cover.jpg',
      category: '技术',
      tags: [{ id: 3, name: 'Vue' }],
      reactions: { '👏': 1, '❤️': 2, '🤯': 0, '🔥': 3, '🤔': 0 },
      wordCount: 1280,
      readingTime: 6,
      views: 42,
      createdAt: '2026-07-28T08:00:00Z',
      updatedAt: '2026-07-28T09:00:00Z',
    },
    related: [relatedPost()],
    prev: { slug: 'previous-note', title: '上一篇手记' },
    next: { slug: 'next-note', title: '下一篇手记' },
  }
}

async function mountAt(location, { settle = true, warnHandler } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/post/:slug', name: 'post', component: PostDetailView },
      { path: '/posts', name: 'posts', component: EmptyRoute },
    ],
  })
  await router.push(location)
  await router.isReady()
  const wrapper = mount(PostDetailView, {
    global: {
      plugins: [pinia, router],
      ...(warnHandler ? { config: { warnHandler } } : {}),
    },
  })
  wrappers.push(wrapper)
  if (settle) await flushPromises()
  return { wrapper, router }
}

beforeEach(() => {
  vi.clearAllMocks()
  api.post.mockResolvedValue(response())
  api.comments.mockResolvedValue([])
  api.addComment.mockResolvedValue({})
  api.react.mockResolvedValue({ '👏': 1, '❤️': 2, '🤯': 0, '🔥': 3, '🤔': 0 })
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
  })
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PostDetailView', () => {
  it('keeps the global article shell clipped and heading anchors clear of the fixed header', () => {
    expect(mainCss).toMatch(/\.post-detail-page\s*\{[^}]*overflow-x:\s*clip/s)
    expect(mainCss).toMatch(/\.post-detail-page\s+:where\(pre,\s*table,\s*img\)\s*\{[^}]*max-width:\s*100%/s)
    expect(mainCss).toMatch(/\.post-detail-page\s+\[id\]\s*\{[^}]*scroll-margin-top:/s)
  })

  it('renders the article, toc, metadata, neighbours, related posts and safe media attributes', async () => {
    const { wrapper } = await mountAt('/post/post-a')

    expect(api.post).toHaveBeenCalledWith('post-a')
    expect(wrapper.get('article h1').text()).toBe('蓝金长文')
    expect(wrapper.get('.markdown-body h2').attributes('id')).toBe('第一节')
    expect(wrapper.findAll('a[href="#第一节"]').length).toBeGreaterThan(0)
    expect(wrapper.text()).toContain('1,280 字')
    expect(wrapper.text()).toContain('6 分钟')
    expect(wrapper.text()).toContain('42 次阅读')

    const cover = wrapper.get('[data-post-cover] img')
    expect(cover.attributes()).toMatchObject({
      alt: '',
      loading: 'eager',
      decoding: 'async',
      fetchpriority: 'high',
    })
    const bodyImage = wrapper.get('.markdown-body img[alt="结构图"]')
    expect(bodyImage.attributes()).toMatchObject({ loading: 'lazy', decoding: 'async' })
    expect(wrapper.get('.markdown-copy').attributes('type')).toBe('button')

    expect(wrapper.get('a[href="/post/previous-note"]').text()).toContain('上一篇手记')
    expect(wrapper.get('a[href="/post/next-note"]').text()).toContain('下一篇手记')
    expect(wrapper.text()).toContain('相关阅读')
    expect(wrapper.text()).toContain('相关手记')
  })

  it('credits the artist for an API fallback cover', async () => {
    const fallbackResponse = response()
    fallbackResponse.post.cover = 'https://cdn.example/fallback.webp'
    fallbackResponse.post.coverAttribution = {
      artist: 'Artist',
      url: 'https://artist.example/work',
    }
    api.post.mockResolvedValue(fallbackResponse)

    const { wrapper } = await mountAt('/post/post-a')

    const credit = wrapper.get('[data-cover-credit]')
    expect(credit.text()).toContain('Artist')
    expect(credit.get('a').attributes()).toMatchObject({
      href: 'https://artist.example/work',
      target: '_blank',
      rel: 'noopener noreferrer',
    })
  })

  it('does not pass fallthrough classes to the fragment-root PageState component', async () => {
    const warnHandler = vi.fn()

    await mountAt('/post/post-a', { warnHandler })

    expect(warnHandler).not.toHaveBeenCalled()
  })

  it('reloads a changed slug and ignores the older response that finishes last', async () => {
    const oldRequest = deferred()
    const newRequest = deferred()
    api.post.mockImplementation((slug) => (slug === 'old' ? oldRequest.promise : newRequest.promise))
    const { wrapper, router } = await mountAt('/post/old', { settle: false })
    await Promise.resolve()

    await router.push('/post/new')
    await nextTick()
    newRequest.resolve(response('new', '新文章'))
    await flushPromises()
    oldRequest.resolve(response('old', '过期文章'))
    await flushPromises()

    expect(api.post.mock.calls.map(([slug]) => slug)).toEqual(['old', 'new'])
    expect(wrapper.get('h1').text()).toBe('新文章')
    expect(wrapper.text()).not.toContain('过期文章')
  })

  it('shows a request error and lets the reader retry the same slug', async () => {
    const missing = Object.assign(new Error('文章不存在'), { status: 404 })
    api.post.mockRejectedValueOnce(missing).mockResolvedValueOnce(response())
    const { wrapper } = await mountAt('/post/post-a')

    expect(wrapper.get('.post-detail__container [role="alert"]').text()).toContain('文章不存在')
    await wrapper.get('.post-detail__container [role="alert"] button').trigger('click')
    await flushPromises()

    expect(api.post).toHaveBeenCalledTimes(2)
    expect(wrapper.get('h1').text()).toBe('蓝金长文')
  })

  it('reports a clipboard failure without losing the code block', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    })
    const { wrapper } = await mountAt('/post/post-a')

    await wrapper.get('.markdown-copy').trigger('click')
    await flushPromises()

    expect(wrapper.get('.markdown-copy-feedback[role="alert"]').text()).toContain('复制失败')
    expect(wrapper.get('.markdown-body pre code').text()).toContain('const light')
  })
})
