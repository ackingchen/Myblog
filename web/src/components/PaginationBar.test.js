import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PaginationBar from './PaginationBar.vue'

describe('PaginationBar', () => {
  it('hides itself when there is only one page', () => {
    const wrapper = mount(PaginationBar, {
      props: { page: 1, totalPages: 1 },
    })

    expect(wrapper.find('nav').exists()).toBe(false)
  })

  it('disables the previous boundary and emits the next page', async () => {
    const wrapper = mount(PaginationBar, {
      props: { page: 1, totalPages: 3 },
    })
    const previous = wrapper.get('button[aria-label="上一页"]')
    const next = wrapper.get('button[aria-label="下一页"]')

    expect(previous.attributes('disabled')).toBeDefined()
    expect(next.attributes('disabled')).toBeUndefined()
    await next.trigger('click')
    expect(wrapper.emitted('change')).toEqual([[2]])
  })

  it('emits numbered changes and disables the next boundary', async () => {
    const wrapper = mount(PaginationBar, {
      props: { page: 4, totalPages: 4 },
    })

    expect(wrapper.get('button[aria-label="下一页"]').attributes('disabled')).toBeDefined()
    await wrapper.get('button[aria-label="第 2 页"]').trigger('click')
    await wrapper.get('button[aria-label="上一页"]').trigger('click')

    expect(wrapper.emitted('change')).toEqual([[2], [3]])
  })

  it('falls back to page one for non-finite page values', async () => {
    const wrapper = mount(PaginationBar, {
      props: { page: Number.POSITIVE_INFINITY, totalPages: 3 },
    })

    expect(wrapper.get('button[aria-label="第 1 页"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('button[aria-label="上一页"]').attributes('disabled')).toBeDefined()
    await wrapper.get('button[aria-label="下一页"]').trigger('click')
    expect(wrapper.emitted('change')).toEqual([[2]])
  })

  it('treats a non-finite total as a single page without allocating a range', () => {
    const wrapper = mount(PaginationBar, {
      props: { page: 1, totalPages: Number.POSITIVE_INFINITY },
    })

    expect(wrapper.find('nav').exists()).toBe(false)
  })
})
