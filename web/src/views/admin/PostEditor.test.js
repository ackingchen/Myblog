import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adminApi } from '@/api'
import { useNoticesStore } from '@/stores/notices'
import PostEditor from './PostEditor.vue'

vi.mock('@/api', () => ({
  adminApi: {
    post: vi.fn(),
    createPost: vi.fn(),
    updatePost: vi.fn(),
  },
}))

const EmptyRoute = defineComponent({ template: '<p data-post-list>文章列表</p>' })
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

function post(overrides = {}) {
  return {
    id: 7,
    title: '原标题',
    subtitle: '原副标题',
    excerpt: '原摘要',
    content: '## 原正文',
    cover: '/uploads/original.webp',
    category: '随笔',
    status: 'published',
    slug: 'original-note',
    pinned: false,
    tags: [{ id: 1, name: 'Vue' }, { id: 2, name: '写作' }],
    updatedAt: '2026-07-28T08:00:00+08:00',
    ...overrides,
  }
}

async function mountEditor(location = '/admin/posts/new') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admin/posts', name: 'admin-posts', component: EmptyRoute },
      { path: '/admin/posts/new', name: 'admin-post-new', component: PostEditor },
      { path: '/admin/posts/:id/edit', name: 'admin-post-edit', component: PostEditor },
    ],
  })
  await router.push(location)
  await router.isReady()
  const wrapper = mount(defineComponent({ template: '<RouterView />' }), {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  wrappers.push(wrapper)
  await flushPromises()
  return { wrapper, router, notices: useNoticesStore() }
}

async function setField(wrapper, name, value) {
  await wrapper.get(`[data-field="${name}"]`).setValue(value)
}

beforeEach(() => {
  document.body.innerHTML = ''
  vi.stubGlobal('confirm', vi.fn(() => true))
  adminApi.post.mockReset()
  adminApi.createPost.mockReset()
  adminApi.updatePost.mockReset()
  adminApi.post.mockResolvedValue(post())
  adminApi.createPost.mockResolvedValue(post({ id: 19, title: '新文章', slug: 'new-note' }))
  adminApi.updatePost.mockImplementation((_id, payload) => Promise.resolve(post(payload)))
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PostEditor', () => {
  it('creates a published post with the complete form payload and navigates to edit it', async () => {
    const { wrapper, router, notices } = await mountEditor()
    const confirm = vi.spyOn(window, 'confirm')

    expect(adminApi.post).not.toHaveBeenCalled()
    await setField(wrapper, 'title', '新文章')
    await setField(wrapper, 'subtitle', '新副标题')
    await setField(wrapper, 'content', '# 新正文')
    await setField(wrapper, 'tags', 'Vue，Vite\n#Vue')
    await setField(wrapper, 'category', '技术')
    await setField(wrapper, 'excerpt', '新摘要')
    await setField(wrapper, 'cover', '/uploads/new.webp')
    await setField(wrapper, 'slug', 'new-note')
    await wrapper.get('[data-field="pinned"]').setValue(true)

    await wrapper.get('[data-action="publish-post"]').trigger('click')
    await flushPromises()

    expect(adminApi.createPost).toHaveBeenCalledWith({
      title: '新文章',
      subtitle: '新副标题',
      excerpt: '新摘要',
      content: '# 新正文',
      cover: '/uploads/new.webp',
      category: '技术',
      status: 'published',
      slug: 'new-note',
      pinned: true,
      tags: ['Vue', 'Vite'],
    })
    expect(router.currentRoute.value.fullPath).toBe('/admin/posts/19/edit')
    expect(confirm).not.toHaveBeenCalled()
    expect(notices.notices.some((notice) => notice.type === 'success')).toBe(true)
  })

  it('loads an existing post and updates it as a draft', async () => {
    const { wrapper } = await mountEditor('/admin/posts/7/edit')

    expect(adminApi.post).toHaveBeenCalledWith('7')
    expect(wrapper.get('[data-field="title"]').element.value).toBe('原标题')
    expect(wrapper.get('[data-field="tags"]').element.value).toBe('Vue, 写作')

    await setField(wrapper, 'title', '修订后的标题')
    await setField(wrapper, 'tags', 'Vue#Pinia')
    await wrapper.get('[data-action="save-draft"]').trigger('click')
    await flushPromises()

    expect(adminApi.updatePost).toHaveBeenCalledWith('7', {
      title: '修订后的标题',
      subtitle: '原副标题',
      excerpt: '原摘要',
      content: '## 原正文',
      cover: '/uploads/original.webp',
      category: '随笔',
      status: 'draft',
      slug: 'original-note',
      pinned: false,
      tags: ['Vue', 'Pinia'],
    })
    expect(wrapper.get('[data-field="status"]').element.value).toBe('draft')
  })

  it('uses Ctrl/Cmd+S to save the current status and ignores ordinary or Alt+S', async () => {
    const { wrapper } = await mountEditor('/admin/posts/7/edit')
    await setField(wrapper, 'status', 'draft')
    await setField(wrapper, 'content', '## 快捷键保存')

    const shortcut = new KeyboardEvent('keydown', {
      key: 's', ctrlKey: true, bubbles: true, cancelable: true,
    })
    window.dispatchEvent(shortcut)
    await flushPromises()

    expect(shortcut.defaultPrevented).toBe(true)
    expect(adminApi.updatePost).toHaveBeenCalledTimes(1)
    expect(adminApi.updatePost.mock.calls[0][1].status).toBe('draft')
    expect(adminApi.updatePost.mock.calls[0][1].content).toBe('## 快捷键保存')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', bubbles: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', altKey: true, bubbles: true }))
    await nextTick()
    expect(adminApi.updatePost).toHaveBeenCalledTimes(1)
  })

  it('guards repeated button and shortcut saves while one request is pending', async () => {
    const request = deferred()
    adminApi.updatePost.mockReturnValue(request.promise)
    const { wrapper } = await mountEditor('/admin/posts/7/edit')

    await wrapper.get('[data-action="save-draft"]').trigger('click')
    await wrapper.get('[data-action="publish-post"]').trigger('click')
    window.dispatchEvent(new KeyboardEvent('keydown', {
      key: 's', metaKey: true, bubbles: true, cancelable: true,
    }))

    expect(adminApi.updatePost).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-action="save-draft"]').attributes()).toHaveProperty('disabled')
    expect(wrapper.get('[data-action="publish-post"]').attributes()).toHaveProperty('disabled')

    request.resolve(post({ status: 'draft' }))
    await flushPromises()
    expect(wrapper.get('[data-action="save-draft"]').attributes()).not.toHaveProperty('disabled')
  })

  it('ignores a late create response after the editor has left for the post list', async () => {
    const request = deferred()
    adminApi.createPost.mockReturnValue(request.promise)
    const { wrapper, router, notices } = await mountEditor()
    await setField(wrapper, 'title', '离开前的新文章')

    await wrapper.get('[data-action="publish-post"]').trigger('click')
    await wrapper.get('[data-action="leave-editor"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')

    request.resolve(post({ id: 29, title: '晚到的新文章', slug: 'late-create' }))
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')
    expect(notices.notices.some((notice) => notice.type === 'success')).toBe(false)
  })

  it('keeps editor B intact when editor A save resolves after a route switch', async () => {
    const request = deferred()
    adminApi.updatePost.mockReturnValue(request.promise)
    adminApi.post.mockImplementation((id) => Promise.resolve(id === '8'
      ? post({ id: 8, title: 'B 文章', slug: 'post-b' })
      : post({ id: 7, title: 'A 文章', slug: 'post-a' })))
    const { wrapper, router, notices } = await mountEditor('/admin/posts/7/edit')
    await setField(wrapper, 'title', 'A 正在保存')

    await wrapper.get('[data-action="save-draft"]').trigger('click')
    await router.push('/admin/posts/8/edit')
    await flushPromises()
    expect(wrapper.get('[data-field="title"]').element.value).toBe('B 文章')

    request.resolve(post({ id: 7, title: 'A 晚到响应', slug: 'post-a', status: 'draft' }))
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/admin/posts/8/edit')
    expect(wrapper.get('[data-field="title"]').element.value).toBe('B 文章')
    expect(wrapper.get('.post-editor-dirty').text()).toContain('内容已同步')
    expect(notices.notices.some((notice) => notice.type === 'success')).toBe(false)
  })

  it('keeps edited content and reports the error when saving fails', async () => {
    adminApi.updatePost.mockRejectedValue(new Error('保存失败，稍后再试'))
    const { wrapper, notices } = await mountEditor('/admin/posts/7/edit')

    await setField(wrapper, 'content', '不能丢失的正文')
    await wrapper.get('[data-action="save-draft"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-field="content"]').element.value).toBe('不能丢失的正文')
    expect(wrapper.get('[role="alert"]').text()).toContain('保存失败')
    expect(notices.notices.some((notice) => notice.type === 'error')).toBe(true)
  })

  it('renders a safe live Markdown preview', async () => {
    const { wrapper } = await mountEditor()

    await setField(wrapper, 'content', '**可见正文**\n\n<script>alert(1)</script>')
    await nextTick()

    expect(wrapper.get('[data-editor-preview] strong').text()).toBe('可见正文')
    expect(wrapper.find('[data-editor-preview] script').exists()).toBe(false)
    expect(wrapper.get('[data-editor-preview]').text()).toContain('<script>alert(1)</script>')
  })

  it('blocks dirty route and browser exits, then leaves once after explicit confirmation', async () => {
    const { wrapper, router } = await mountEditor('/admin/posts/7/edit')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await setField(wrapper, 'title', '尚未保存')

    const unload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unload)
    expect(unload.defaultPrevented).toBe(true)

    await router.push('/admin/posts')
    expect(router.currentRoute.value.fullPath).toBe('/admin/posts/7/edit')
    expect(confirm).toHaveBeenCalledTimes(1)

    confirm.mockReturnValue(true)
    await wrapper.get('[data-action="leave-editor"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it('updates the saved baseline so a later route leave does not warn', async () => {
    const { wrapper, router } = await mountEditor('/admin/posts/7/edit')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await setField(wrapper, 'title', '已保存标题')

    await wrapper.get('[data-action="save-draft"]').trigger('click')
    await flushPromises()
    await router.push('/admin/posts')

    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')
    expect(confirm).not.toHaveBeenCalled()
  })
})
