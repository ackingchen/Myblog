import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import CommentThread from './CommentThread.vue'

vi.mock('@/api', () => ({
  api: {
    comments: vi.fn(),
    addComment: vi.fn(),
  },
}))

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

function mountThread(props = { slug: 'post-a' }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(CommentThread, {
    props,
    global: { plugins: [pinia] },
  })
  wrappers.push(wrapper)
  return wrapper
}

function comment(overrides = {}) {
  return {
    id: 1,
    author: '蓝金读者',
    website: '',
    content: '第一条留言',
    createdAt: '2026-07-28T08:00:00Z',
    replies: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  api.comments.mockResolvedValue([])
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
})

describe('CommentThread', () => {
  it('shows loading and then an empty state for a post without comments', async () => {
    const request = deferred()
    api.comments.mockReturnValue(request.promise)
    const wrapper = mountThread()

    expect(wrapper.get('[role="status"]').text()).toContain('正在加载留言')
    request.resolve([])
    await flushPromises()

    expect(api.comments).toHaveBeenCalledWith('post-a')
    expect(wrapper.text()).toContain('还没有留言')
  })

  it('renders two-level replies as text and protects safe author links', async () => {
    api.comments.mockResolvedValue([
      comment({
        author: '<img src=x onerror=alert(1)>',
        website: 'javascript:alert(1)',
        content: '<script>alert(2)</script>\n第二行',
        replies: [comment({
          id: 2,
          parentId: 1,
          author: '回复者',
          website: 'https://example.com/profile',
          content: '安全回复',
        })],
      }),
    ])
    const wrapper = mountThread()
    await flushPromises()

    expect(wrapper.find('script').exists()).toBe(false)
    expect(wrapper.find('[onerror]').exists()).toBe(false)
    expect(wrapper.get('[data-comment-id="1"] .comment-thread__body').text()).toContain('<script>alert(2)</script>')
    expect(wrapper.find('[data-comment-id="1"] .comment-thread__author[href]').exists()).toBe(false)
    const reply = wrapper.get('[data-comment-id="2"]')
    expect(reply.classes()).toContain('comment-thread__item--reply')
    const safeAuthor = reply.get('a.comment-thread__author')
    expect(safeAuthor.attributes()).toMatchObject({
      href: 'https://example.com/profile',
      target: '_blank',
      rel: 'noopener nofollow noreferrer',
    })
  })

  it('blocks an invalid form before making a request', async () => {
    const wrapper = mountThread()
    await flushPromises()

    await wrapper.get('form').trigger('submit')

    expect(api.addComment).not.toHaveBeenCalled()
    expect(wrapper.get('[data-field-error="author"]').text()).not.toBe('')
    expect(wrapper.get('[data-field-error="content"]').text()).not.toBe('')
  })

  it('submits a trimmed reply payload and inserts the successful reply', async () => {
    api.comments.mockResolvedValue([comment()])
    api.addComment.mockResolvedValue(comment({
      id: 3,
      parentId: 1,
      author: '回复者',
      content: '你好',
    }))
    const wrapper = mountThread()
    await flushPromises()

    await wrapper.get('[data-reply-to="1"]').trigger('click')
    await wrapper.get('input[name="author"]').setValue('  回复者  ')
    await wrapper.get('input[name="website"]').setValue('  ')
    await wrapper.get('textarea[name="content"]').setValue('  你好  ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.addComment).toHaveBeenCalledWith('post-a', {
      author: '回复者',
      website: '',
      content: '你好',
      parentId: 1,
    })
    expect(wrapper.get('[data-comment-id="3"]').classes()).toContain('comment-thread__item--reply')
    expect(wrapper.get('[role="status"][aria-live="polite"]').text()).toContain('留言已发表')
  })

  it('keeps a successful mutation when an older comments request resolves later', async () => {
    const initialRequest = deferred()
    api.comments.mockReturnValue(initialRequest.promise)
    api.addComment.mockResolvedValue(comment({
      id: 9,
      author: '新读者',
      content: '刚发表的留言',
    }))
    const wrapper = mountThread()

    await wrapper.get('input[name="author"]').setValue('新读者')
    await wrapper.get('textarea[name="content"]').setValue('刚发表的留言')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.addComment).toHaveBeenCalledTimes(1)

    initialRequest.resolve([comment({ id: 1, content: '请求发出时的旧留言' })])
    await flushPromises()

    expect(wrapper.get('[data-comment-id="9"]').text()).toContain('刚发表的留言')
  })

  it('keeps form content and reports a failed submission without mutating the list', async () => {
    api.comments.mockResolvedValue([comment()])
    api.addComment.mockRejectedValue(new Error('网络不通'))
    const wrapper = mountThread()
    await flushPromises()

    await wrapper.get('input[name="author"]').setValue('读者')
    await wrapper.get('textarea[name="content"]').setValue('请保留这句话')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.findAll('[data-comment-id]')).toHaveLength(1)
    expect(wrapper.get('textarea[name="content"]').element.value).toBe('请保留这句话')
    expect(wrapper.get('[role="alert"]').text()).toContain('网络不通')
  })
})
