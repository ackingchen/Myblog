import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNoticesStore } from '@/stores/notices'
import NoticeStack from './NoticeStack.vue'

describe('NoticeStack', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('uses one live region and a descriptive close label', () => {
    const store = useNoticesStore()
    store.error('保存失败', 0)
    const wrapper = mount(NoticeStack)
    const liveRegions = wrapper.findAll('[aria-live], [role="status"], [role="alert"]')
    const closeButton = wrapper.get('button')

    expect(liveRegions).toHaveLength(1)
    expect(liveRegions[0].classes()).toContain('notice-stack')
    expect(wrapper.get('.notice').attributes('role')).toBeUndefined()
    expect(closeButton.attributes('aria-label')).toContain('保存失败')
  })

  it('pauses expiry while hovered or focused and resumes afterward', async () => {
    const store = useNoticesStore()
    store.success('保存成功', 1000)
    const wrapper = mount(NoticeStack)
    const notice = wrapper.get('.notice')

    await notice.trigger('mouseenter')
    vi.advanceTimersByTime(1200)
    expect(store.notices).toHaveLength(1)

    await notice.trigger('mouseleave')
    vi.advanceTimersByTime(400)
    await notice.trigger('focusin')
    vi.advanceTimersByTime(1200)
    expect(store.notices).toHaveLength(1)

    await notice.trigger('focusout')
    vi.advanceTimersByTime(599)
    expect(store.notices).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(store.notices).toHaveLength(0)
  })
})
