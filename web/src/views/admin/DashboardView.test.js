import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adminApi } from '@/api'
import DashboardView from './DashboardView.vue'

vi.mock('@/api', () => ({
  adminApi: { dashboard: vi.fn() },
}))

const wrappers = []

function emptyDashboard() {
  return {
    now: '2026-07-28T10:00:00+08:00',
    totals: {},
    today: {},
    week: 0,
    series: [],
    hourly: [],
    top: [],
    recent: [],
    drafts: [],
  }
}

function dashboardResponse() {
  return {
    now: '2026-07-28T10:00:00+08:00',
    totals: {
      posts: 12,
      drafts: 3,
      views: 4096,
      comments: 28,
      tags: 16,
      words: 88000,
      moments: 6,
      collection: 9,
      tracks: 24,
      reactions: 77,
    },
    today: { views: 128 },
    week: 860,
    series: Array.from({ length: 14 }, (_, index) => ({
      day: `2026-07-${String(15 + index).padStart(2, '0')}`,
      views: index * 8,
      comments: index % 3,
      reacts: index % 5,
    })),
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, n: hour % 6 })),
    top: [{ id: 1, slug: 'blue-note', title: '蓝金笔记', views: 900, category: '技术' }],
    recent: [{ id: 2, type: 'comment', title: '蓝金笔记', meta: '新留言', createdAt: '2026-07-28T09:30:00+08:00' }],
    drafts: [{ id: 3, title: '未完成的夏日', updatedAt: '2026-07-28T08:00:00+08:00' }],
  }
}

async function mountDashboard() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(DashboardView, { global: { plugins: [pinia] } })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  adminApi.dashboard.mockReset()
  adminApi.dashboard.mockResolvedValue(dashboardResponse())
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
})

describe('DashboardView', () => {
  it('loads totals, activity lists and two accessible SVG charts', async () => {
    const wrapper = await mountDashboard()

    expect(adminApi.dashboard).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('今日阅读')
    expect(wrapper.text()).toContain('128')
    expect(wrapper.text()).toContain('4,096')
    expect(wrapper.text()).toContain('88,000')
    expect(wrapper.text()).toContain('蓝金笔记')
    expect(wrapper.text()).toContain('未完成的夏日')
    expect(wrapper.text()).toContain('新留言')

    const charts = wrapper.findAll('svg[role="img"]')
    expect(charts).toHaveLength(2)
    expect(charts[0].get('title').text()).toContain('14 天')
    expect(charts[0].find('path[data-series-line]').exists()).toBe(true)
    expect(charts[1].get('title').text()).toContain('24 小时')
    expect(charts[1].findAll('rect[data-series-bar]')).toHaveLength(24)
    expect(wrapper.findAll('[data-chart-summary]')).toHaveLength(2)
  })

  it('renders zero-safe accessible charts and empty panels for an empty response', async () => {
    adminApi.dashboard.mockResolvedValue(emptyDashboard())
    const wrapper = await mountDashboard()

    expect(wrapper.findAll('svg[role="img"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-chart-summary]').map((node) => node.text()).join(' '))
      .toContain('暂无数据')
    expect(wrapper.text()).toContain('还没有最近动态')
    expect(wrapper.text()).toContain('没有待发布草稿')
    expect(wrapper.text()).toContain('暂无热门文章')
  })

  it('shows a request error and retries the dashboard request', async () => {
    adminApi.dashboard
      .mockRejectedValueOnce(new Error('看板暂时不可用'))
      .mockResolvedValueOnce(emptyDashboard())
    const wrapper = await mountDashboard()

    expect(wrapper.get('[role="alert"]').text()).toContain('看板暂时不可用')
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(adminApi.dashboard).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('svg[role="img"]')).toHaveLength(2)
  })
})
