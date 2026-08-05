import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, weatherApi } from '@/api'
import { useSiteStore } from '@/stores/site'
import AboutView from './AboutView.vue'
import ArchiveView from './ArchiveView.vue'
import HomeView from './HomeView.vue'
import NotFoundView from './NotFoundView.vue'
import PostsView from './PostsView.vue'
import SearchView from './SearchView.vue'

vi.mock('@/api', () => ({
  api: {
    archive: vi.fn(),
    collection: vi.fn(),
    hitokoto: vi.fn(),
    links: vi.fn(),
    musicPlaylist: vi.fn(),
    musicSource: vi.fn(),
    moments: vi.fn(),
    playTrack: vi.fn(() => Promise.resolve()),
    posts: vi.fn(),
    randomPost: vi.fn(),
    settings: vi.fn(),
    stats: vi.fn(),
    tags: vi.fn(),
    tracks: vi.fn(),
  },
  weatherApi: {
    ganzhou: vi.fn(),
  },
}))

const EmptyRoute = defineComponent({ template: '<p>route target</p>' })

function makeRouter(path, component, extraRoutes = []) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: EmptyRoute },
      { path, name: path.slice(1) || 'page', component },
      { path: '/post/:slug', name: 'post', component: EmptyRoute },
      ...extraRoutes,
    ],
  })
  return router
}

async function mountAt(component, path, location, extraRoutes = []) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = makeRouter(path, component, extraRoutes)
  await router.push(location)
  await router.isReady()
  const wrapper = mount(component, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return { wrapper, router, pinia }
}

async function mountWithReplaceSpy(component, path, location) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = makeRouter(path, component)
  await router.push(location)
  await router.isReady()
  const replace = vi.spyOn(router, 'replace')
  const wrapper = mount(component, { global: { plugins: [pinia, router] } })
  await flushPromises()
  await nextTick()
  await flushPromises()
  return { wrapper, router, pinia, replace }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

async function mountWhileSiteLoadIsInFlight(component, path, location) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const site = useSiteStore()
  const layoutLoad = site.load()
  const router = makeRouter(path, component)
  await router.push(location)
  await router.isReady()
  const wrapper = mount(component, { global: { plugins: [pinia, router] } })
  await Promise.resolve()
  return { wrapper, router, pinia, site, layoutLoad }
}

function post(overrides = {}) {
  return {
    id: 1,
    slug: 'safe-post',
    title: '安全文章',
    excerpt: '摘要',
    snippet: '摘要',
    category: '随笔',
    tags: [],
    createdAt: '2026-07-27 10:00:00',
    readingTime: 3,
    views: 12,
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  api.archive.mockResolvedValue([])
  api.collection.mockResolvedValue({
    items: [], summary: { total: 0 }, stats: { total: 0 }, kinds: [], statuses: [],
  })
  api.hitokoto.mockResolvedValue({ hitokoto: '', from: '' })
  api.moments.mockResolvedValue({ items: [], total: 0, page: 1, size: 3 })
  api.posts.mockResolvedValue({ items: [], total: 0, page: 1, size: 9 })
  api.settings.mockResolvedValue({})
  api.stats.mockResolvedValue({})
  api.tags.mockResolvedValue({
    tags: [{ name: 'Vue', count: 2 }],
    categories: [{ name: '随笔', count: 3 }],
  })
  api.musicPlaylist.mockResolvedValue({ id: '18144070114', name: '八月夜航', tracks: [] })
  api.musicSource.mockResolvedValue({ url: '' })
  weatherApi.ganzhou.mockResolvedValue({
    current: {
      apparent_temperature: 27.8,
      relative_humidity_2m: 76,
      temperature_2m: 28.4,
      weather_code: 2,
      wind_speed_10m: 10.8,
    },
    daily: {
      precipitation_probability_max: [30],
      temperature_2m_max: [31.2],
      temperature_2m_min: [25.6],
    },
  })
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('PostsView', () => {
  it('只在文章列表为文章卡片开启倾斜动效', async () => {
    api.posts.mockResolvedValue({ items: [post()], total: 1, page: 1, size: 9 })
    const { wrapper } = await mountAt(PostsView, '/posts', '/posts')

    expect(wrapper.get('.posts-grid .card').classes()).toContain('is-tilted')
  })

  it('reads filters from the route and resets page when a filter changes', async () => {
    api.posts.mockResolvedValue({ items: [post()], total: 30, page: 3, size: 9 })
    const { wrapper, router } = await mountAt(PostsView, '/posts', '/posts?page=3&category=%E9%9A%8F%E7%AC%94')

    expect(api.posts).toHaveBeenCalledWith({ page: 3, size: 9, category: '随笔' })
    await wrapper.get('button[data-tag="Vue"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query).toMatchObject({ page: '1', tag: 'Vue', category: '随笔' })
    expect(api.posts).toHaveBeenLastCalledWith({ page: 1, size: 9, tag: 'Vue', category: '随笔' })
  })

  it('replaces an out-of-range page and loads the final valid page', async () => {
    api.posts.mockImplementation(({ page, size }) => Promise.resolve(page === 2
      ? { items: [post({ title: '最后一页的文章' })], total: 10, page, size }
      : { items: [], total: 10, page, size }))

    const { wrapper, router, replace } = await mountWithReplaceSpy(PostsView, '/posts', '/posts?page=99')

    expect(replace).toHaveBeenCalledWith({ name: 'posts', query: { page: '2' } })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.query.page).toBe('2')
    expect(api.posts).toHaveBeenNthCalledWith(1, { page: 99, size: 9 })
    expect(api.posts).toHaveBeenNthCalledWith(2, { page: 2, size: 9 })
    expect(api.posts).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('最后一页的文章')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('2')
  })
})

describe('SearchView', () => {
  it('guides an empty search without requesting posts', async () => {
    const { wrapper } = await mountAt(SearchView, '/search', '/search')

    expect(wrapper.text()).toContain('输入关键词')
    expect(api.posts).not.toHaveBeenCalled()
  })

  it('renders malicious-looking result text as highlighted text nodes only', async () => {
    api.posts.mockResolvedValue({
      items: [post({
        title: '前<script>alert(1)</script>后',
        snippet: '摘要 <img src=x onerror=alert(2)> script',
      })],
      total: 1,
      page: 1,
      size: 9,
      mode: 'fulltext',
    })
    const { wrapper } = await mountAt(SearchView, '/search', '/search?q=script')

    expect(wrapper.find('script').exists()).toBe(false)
    expect(wrapper.find('[onerror]').exists()).toBe(false)
    expect(wrapper.get('.title').text()).toContain('<script>alert(1)</script>')
    expect(wrapper.findAll('mark').map((node) => node.text().toLowerCase())).toContain('script')
    expect(wrapper.text()).toContain('全文检索')
  })

  it('replaces an out-of-range result page and loads the final valid page', async () => {
    api.posts.mockImplementation(({ page, size, q }) => Promise.resolve(page === 2
      ? { items: [post({ title: 'Vue 最后一页', snippet: 'Vue 收尾' })], total: 10, page, size, mode: 'fulltext' }
      : { items: [], total: 10, page, size, mode: 'fulltext' }))

    const { wrapper, router, replace } = await mountWithReplaceSpy(
      SearchView,
      '/search',
      '/search?q=Vue&page=99',
    )

    expect(replace).toHaveBeenCalledWith({ name: 'search', query: { q: 'Vue', page: '2' } })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.query).toMatchObject({ q: 'Vue', page: '2' })
    expect(api.posts).toHaveBeenNthCalledWith(1, { page: 99, size: 9, q: 'Vue' })
    expect(api.posts).toHaveBeenNthCalledWith(2, { page: 2, size: 9, q: 'Vue' })
    expect(api.posts).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Vue 最后一页')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('2')
  })

  it('normalizes an empty result set to page one without looping', async () => {
    api.posts.mockImplementation(({ page, size }) => Promise.resolve({
      items: [], total: 0, page, size, mode: 'fulltext',
    }))

    const { router, replace } = await mountWithReplaceSpy(
      SearchView,
      '/search',
      '/search?q=missing&page=99',
    )

    expect(replace).toHaveBeenCalledWith({ name: 'search', query: { q: 'missing', page: '1' } })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.query.page).toBe('1')
    expect(api.posts).toHaveBeenNthCalledWith(1, { page: 99, size: 9, q: 'missing' })
    expect(api.posts).toHaveBeenNthCalledWith(2, { page: 1, size: 9, q: 'missing' })
    expect(api.posts).toHaveBeenCalledTimes(2)
  })
})

describe('NotFoundView', () => {
  it('navigates to a random post when one is returned', async () => {
    api.randomPost.mockResolvedValue({ slug: 'surprise' })
    const { wrapper, router } = await mountAt(NotFoundView, '/missing', '/missing')

    await wrapper.get('button[data-action="random-post"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/post/surprise')
  })

  it('keeps the page useful and shows an error when random selection fails', async () => {
    api.randomPost.mockRejectedValue(new Error('暂无文章'))
    const { wrapper } = await mountAt(NotFoundView, '/missing', '/missing')

    await wrapper.get('button[data-action="random-post"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('暂无文章')
    expect(wrapper.get('a[href="/"]').text()).toContain('返回首页')
  })
})

describe('HomeView', () => {
  it('places an unframed Ganzhou weather overlay in the hero space before the announcement', async () => {
    const { wrapper } = await mountAt(HomeView, '/home-weather', '/home-weather')

    const hero = wrapper.get('.home-hero')
    const copy = hero.get('.home-hero__copy')
    const weather = hero.get('.home-hero__weather')
    const announcement = hero.get('.home-hero__announcement')
    const panel = weather.get('[data-home-weather-panel]')

    expect(weather.element.previousElementSibling).toBe(copy.element)
    expect(weather.element.nextElementSibling).toBe(announcement.element)
    expect(panel.attributes('data-weather-surface')).toBe('none')
    expect(panel.classes()).not.toContain('glass')
    expect(panel.classes()).not.toContain('glass-soft')
    expect(panel.get('[data-weather-city]').text()).toBe('赣州')
    expect(panel.find('.home-weather-panel__refresh').exists()).toBe(false)
    expect(panel.get('[data-weather-temperature]').text()).toBe('28°')
    expect(panel.get('[data-weather-condition]').text()).toBe('多云')
  })

  it('loads Ganzhou weather on startup and polls again every thirty minutes', async () => {
    vi.useFakeTimers()
    let wrapper

    try {
      ({ wrapper } = await mountAt(HomeView, '/home-weather-polling', '/home-weather-polling'))
      expect(weatherApi.ganzhou).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
      await flushPromises()

      expect(weatherApi.ganzhou).toHaveBeenCalledTimes(2)
    } finally {
      wrapper?.unmount()
      vi.useRealTimers()
    }
  })

  it('keeps the Ganzhou weather space useful when the weather service is unavailable', async () => {
    weatherApi.ganzhou.mockRejectedValue(new Error('天气服务暂时不可用'))
    const { wrapper } = await mountAt(HomeView, '/home-weather-error', '/home-weather-error')

    const panel = wrapper.get('[data-home-weather-panel]')
    expect(panel.get('[data-weather-city]').text()).toBe('赣州')
    expect(panel.get('[role="alert"]').text()).toContain('天气服务暂时不可用')
    expect(panel.get('button[data-action="retry-weather"]').attributes('title')).toBe('重新获取天气')
  })

  it('places the managed announcement after the weather panel and before the music column', async () => {
    api.settings.mockResolvedValue({
      home_notice_title: '维护通知',
      home_notice_content: '今晚 22:00 至 23:00 更新站点。',
    })
    const { wrapper } = await mountAt(HomeView, '/home-announcement', '/home-announcement')

    const hero = wrapper.get('.home-hero')
    const weather = hero.get('.home-hero__weather')
    const announcement = hero.get('.home-hero__announcement')
    const announcementPanel = announcement.get('[data-home-announcement]')
    const musicColumn = hero.get('.home-hero__aside')

    expect(announcement.get('[data-home-announcement-title]').text()).toBe('维护通知')
    expect(announcement.get('[data-home-announcement-content]').text()).toBe('今晚 22:00 至 23:00 更新站点。')
    expect(announcementPanel.classes()).toContain('home-announcement--top-aligned')
    expect(weather.element.previousElementSibling).toBe(hero.get('.home-hero__copy').element)
    expect(announcement.element.previousElementSibling).toBe(weather.element)
    expect(announcement.element.nextElementSibling).toBe(musicColumn.element)
    expect(musicColumn.find('[data-home-announcement]').exists()).toBe(false)
    expect(musicColumn.get('[data-home-music-panel]').exists()).toBe(true)
  })

  it('keeps a useful fallback announcement when no announcement settings exist', async () => {
    const { wrapper } = await mountAt(HomeView, '/home-announcement-fallback', '/home-announcement-fallback')

    expect(wrapper.get('[data-home-announcement-title]').text()).toBe('公告')
    expect(wrapper.get('[data-home-announcement-content]').text()).toContain('新的文章与小站动态')
  })

  it('uses the homepage hero panel as the public music entry point', async () => {
    api.musicPlaylist.mockResolvedValue({
      id: '18144070114',
      name: '八月夜航',
      tracks: [{ id: '1001', title: '海风', artist: '青空' }],
    })
    const { wrapper } = await mountAt(HomeView, '/home-music', '/home-music')

    expect(wrapper.get('[data-home-music-panel]').attributes('aria-label')).toBe('八月夜航')
    expect(wrapper.text()).toContain('海风')
  })

  it('places the technology stack cloud before the final call to action', async () => {
    const { wrapper } = await mountAt(HomeView, '/home-stack', '/home-stack')

    const stack = wrapper.get('[data-tech-stack]')
    expect(stack.text()).toContain('我的技术栈')
    expect(stack.text()).toContain('都会一点但是会的不多喵')
    expect(stack.findAll('[data-tech-icon]')).toHaveLength(18)
    expect(stack.get('[data-tech-icon="vue"]').attributes('aria-label')).toBe('Vue')
    expect(stack.get('[data-tech-icon="nodejs"]').attributes('aria-label')).toBe('Node.js')
    expect(stack.get('[data-tech-icon="visual-studio-code"]').attributes('aria-label')).toBe('Visual Studio Code')
    expect(wrapper.html().indexOf('data-tech-stack')).toBeLessThan(wrapper.html().indexOf('home-cta'))
  })

  it('keeps successful editorial sections visible when one API request fails', async () => {
    api.posts.mockRejectedValue(new Error('文章暂时离线'))
    api.stats.mockResolvedValue({ posts: 8, views: 2048, words: 68000, moments: 4 })
    api.moments.mockResolvedValue({
      items: [{ id: 2, content: '今天的风很蓝。', mood: '开心', createdAt: '2026-07-27 12:00:00', images: [] }],
      total: 1,
      page: 1,
      size: 3,
    })
    api.collection.mockResolvedValue({
      items: [{ id: 3, title: '正在追的故事', kind: 'anime', status: 'watching', progress: '3/12' }],
      summary: { total: 1 },
      stats: { total: 1, watching: 1 },
      kinds: [],
      statuses: [],
    })
    api.hitokoto.mockResolvedValue({ hitokoto: '一日一字，一字一光。', from: '测试' })
    const { wrapper } = await mountAt(HomeView, '/home-preview', '/home-preview')
    await nextTick()

    expect(wrapper.text()).toContain('文章暂时离线')
    expect(wrapper.text()).toContain('2,048')
    expect(wrapper.text()).toContain('今天的风很蓝')
    expect(wrapper.text()).toContain('正在追的故事')
    expect(wrapper.text()).toContain('一日一字')
  })

  it('shows a settings error without hiding independent sections and retries the site resources', async () => {
    const settingsRequest = deferred()
    const statsRequest = deferred()
    api.settings.mockReturnValue(settingsRequest.promise)
    api.stats.mockReturnValue(statsRequest.promise)
    api.posts.mockResolvedValue({ items: [post({ title: '独立文章仍然可见' })], total: 1, page: 1, size: 5 })
    api.hitokoto.mockResolvedValue({ hitokoto: '独立的一句话仍然可见。', from: '测试' })
    const { wrapper, site, layoutLoad } = await mountWhileSiteLoadIsInFlight(
      HomeView,
      '/home-settings',
      '/home-settings',
    )

    expect(api.stats).toHaveBeenCalledTimes(1)
    settingsRequest.reject(new Error('站点设置暂时离线'))
    statsRequest.resolve({ posts: 8, views: 2048, words: 68000, moments: 4 })
    await layoutLoad
    await flushPromises()

    expect(wrapper.get('[data-site-settings-error]').attributes('role')).toBe('alert')
    expect(wrapper.text()).toContain('站点设置暂时离线')
    expect(wrapper.text()).toContain('独立文章仍然可见')
    expect(wrapper.text()).toContain('独立的一句话仍然可见')
    expect(wrapper.text()).toContain('2,048')
    const settingsCalls = api.settings.mock.calls.length
    const statsCalls = api.stats.mock.calls.length
    api.settings.mockResolvedValue({ site_title: '重试后的首页', site_description: '设置已经恢复。' })
    api.stats.mockResolvedValue({ posts: 9, views: 4096, words: 72000, moments: 5 })

    await wrapper.get('button[data-action="retry-site-settings"]').trigger('click')
    await flushPromises()

    expect(api.settings).toHaveBeenCalledTimes(settingsCalls + 1)
    expect(api.stats).toHaveBeenCalledTimes(statsCalls + 1)
    expect(site.error).toBeNull()
    expect(wrapper.find('[data-site-settings-error]').exists()).toBe(false)
    expect(wrapper.text()).toContain('重试后的首页')
  })
})

describe('AboutView', () => {
  it('keeps the about content visible while settings retry recovers author details', async () => {
    const settingsRequest = deferred()
    const statsRequest = deferred()
    api.settings.mockReturnValue(settingsRequest.promise)
    api.stats.mockReturnValue(statsRequest.promise)
    const { wrapper, site, layoutLoad } = await mountWhileSiteLoadIsInFlight(
      AboutView,
      '/about-preview',
      '/about-preview',
    )

    expect(api.stats).toHaveBeenCalledTimes(1)
    settingsRequest.reject(new Error('作者资料加载失败'))
    statsRequest.resolve({ posts: 3, views: 88, words: 1200, tags: 4, moments: 2, tracks: 1 })
    await layoutLoad
    await flushPromises()

    expect(wrapper.get('[data-site-settings-error]').attributes('role')).toBe('alert')
    expect(wrapper.text()).toContain('作者资料加载失败')
    expect(wrapper.text()).toContain('为什么还要有一个自己的站')
    expect(wrapper.text()).toContain('88')
    const settingsCalls = api.settings.mock.calls.length
    const statsCalls = api.stats.mock.calls.length
    api.settings.mockResolvedValue({ author_name: '恢复后的作者', author_bio: '资料重新加载成功。' })
    api.stats.mockResolvedValue({ posts: 4, views: 99, words: 1500, tags: 5, moments: 3, tracks: 2 })

    await wrapper.get('button[data-action="retry-site-settings"]').trigger('click')
    await flushPromises()

    expect(api.settings).toHaveBeenCalledTimes(settingsCalls + 1)
    expect(api.stats).toHaveBeenCalledTimes(statsCalls + 1)
    expect(site.error).toBeNull()
    expect(wrapper.text()).toContain('恢复后的作者')
    expect(wrapper.text()).toContain('资料重新加载成功')
  })
})

describe('ArchiveView', () => {
  it('renders backend month-day archive values without a fabricated year', async () => {
    api.archive.mockResolvedValue([{
      year: 2026,
      items: [{ slug: 'summer-note', title: '盛夏手记', date: '07-26', category: '随笔' }],
    }])
    const { wrapper } = await mountAt(ArchiveView, '/archive-preview', '/archive-preview')

    expect(wrapper.get('time').text()).toBe('07.26')
    expect(wrapper.get('time').attributes('datetime')).toBe('07-26')
  })
})
