import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adminApi } from '@/api'
import { useNoticesStore } from '@/stores/notices'
import PostsAdmin from './PostsAdmin.vue'

vi.mock('@/api', () => ({
  adminApi: {
    posts: vi.fn(),
    deletePost: vi.fn(),
  },
}))

const EmptyRoute = defineComponent({ template: '<p>目标页</p>' })
const wrappers = []

function post(overrides = {}) {
  return {
    id: 1,
    title: '蓝金笔记',
    slug: 'blue-note',
    category: '技术',
    status: 'published',
    pinned: true,
    views: 128,
    createdAt: '2026-07-28T08:00:00+08:00',
    ...overrides,
  }
}

function pageResult(items = [post(), post({ id: 2, title: '草稿手记', status: 'draft', pinned: false })], total = items.length) {
  return { items, total, page: 1, size: 10 }
}

async function mountPosts() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admin/posts', name: 'admin-posts', component: PostsAdmin },
      { path: '/admin/posts/new', name: 'admin-post-new', component: EmptyRoute },
      { path: '/admin/posts/:id/edit', name: 'admin-post-edit', component: EmptyRoute },
    ],
  })
  await router.push('/admin/posts')
  await router.isReady()
  const wrapper = mount(PostsAdmin, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  wrappers.push(wrapper)
  await flushPromises()
  return { wrapper, router, notices: useNoticesStore() }
}

function dialogButton(action) {
  return document.body.querySelector(`[data-action="${action}"]`)
}

beforeEach(() => {
  document.body.innerHTML = ''
  adminApi.posts.mockReset()
  adminApi.deletePost.mockReset()
  adminApi.posts.mockResolvedValue(pageResult())
  adminApi.deletePost.mockResolvedValue({ message: '已删除' })
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
})

describe('PostsAdmin', () => {
  it('loads a responsive admin table with status, pin, views and edit/create links', async () => {
    const { wrapper } = await mountPosts()

    expect(adminApi.posts).toHaveBeenCalledWith({ page: 1, size: 10 })
    expect(wrapper.get('a[href="/admin/posts/new"]').text()).toContain('新建文章')
    expect(wrapper.get('[data-post-id="1"]').text()).toContain('蓝金笔记')
    expect(wrapper.get('[data-post-id="1"]').text()).toContain('置顶')
    expect(wrapper.get('[data-post-id="1"]').text()).toContain('已发布')
    expect(wrapper.get('[data-post-id="1"]').text()).toContain('128')
    expect(wrapper.get('a[href="/admin/posts/1/edit"]').text()).toContain('编辑')
    expect(wrapper.get('[data-post-id="2"]').text()).toContain('草稿')
    expect(wrapper.get('table').classes()).toContain('admin-data-table')
  })

  it('requires an accessible confirmation and removes the post only after deletion succeeds', async () => {
    const { wrapper, notices } = await mountPosts()

    await wrapper.get('[data-post-id="1"] [data-action="request-delete-post"]').trigger('click')
    await nextTick()

    const dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog.textContent).toContain('删除《蓝金笔记》')
    expect(adminApi.deletePost).not.toHaveBeenCalled()

    dialogButton('confirm-delete-post').click()
    await flushPromises()

    expect(adminApi.deletePost).toHaveBeenCalledWith(1)
    expect(wrapper.find('[data-post-id="1"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('共 1 篇文章')
    expect(notices.notices.some((notice) => notice.type === 'success' && notice.message.includes('已删除'))).toBe(true)
  })

  it('keeps the row and reports an error when deletion fails', async () => {
    adminApi.deletePost.mockRejectedValue(new Error('删除失败，请重试'))
    const { wrapper, notices } = await mountPosts()

    await wrapper.get('[data-post-id="1"] [data-action="request-delete-post"]').trigger('click')
    await nextTick()
    dialogButton('confirm-delete-post').click()
    await flushPromises()

    expect(wrapper.find('[data-post-id="1"]').exists()).toBe(true)
    expect(notices.notices.some((notice) => notice.type === 'error' && notice.message.includes('删除失败'))).toBe(true)
  })

  it('shows request errors, retries, and then renders a safe empty state', async () => {
    adminApi.posts
      .mockRejectedValueOnce(new Error('文章列表加载失败'))
      .mockResolvedValueOnce(pageResult([], 0))
    const { wrapper } = await mountPosts()

    expect(wrapper.get('[role="alert"]').text()).toContain('文章列表加载失败')
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()

    expect(adminApi.posts).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('还没有文章')
    expect(wrapper.get('a[href="/admin/posts/new"]').exists()).toBe(true)
  })

  it('loads another page through the shared pagination bar', async () => {
    adminApi.posts
      .mockResolvedValueOnce(pageResult([post()], 21))
      .mockResolvedValueOnce({ items: [post({ id: 11, title: '第二页文章' })], total: 21, page: 2, size: 10 })
    const { wrapper } = await mountPosts()

    await wrapper.get('button[aria-label="第 2 页"]').trigger('click')
    await flushPromises()

    expect(adminApi.posts).toHaveBeenLastCalledWith({ page: 2, size: 10 })
    expect(wrapper.text()).toContain('第二页文章')
  })
})
