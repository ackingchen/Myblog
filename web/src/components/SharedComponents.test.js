import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import MarkdownBody from './MarkdownBody.vue'
import NoticeStack from './NoticeStack.vue'
import PageHero from './PageHero.vue'
import PageState from './PageState.vue'
import { useNoticesStore } from '@/stores/notices'

describe('shared components', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('renders page hero content and actions', () => {
    const wrapper = mount(PageHero, {
      props: { eyebrow: 'ARCHIVE', title: '归档', description: '沿时间回望。' },
      slots: { actions: '<button>筛选</button>' },
    })

    expect(wrapper.get('h1').text()).toBe('归档')
    expect(wrapper.text()).toContain('沿时间回望。')
    expect(wrapper.get('button').text()).toBe('筛选')
  })

  it('prioritizes loading, error and empty page states', async () => {
    const wrapper = mount(PageState, {
      props: { loading: true, error: '网络错误', empty: true },
    })
    expect(wrapper.get('[role="status"]').text()).toContain('加载中')

    await wrapper.setProps({ loading: false })
    expect(wrapper.get('[role="alert"]').text()).toContain('网络错误')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)

    await wrapper.setProps({ error: null })
    expect(wrapper.text()).toContain('暂时没有内容')
  })

  it('renders sanitized markdown through the dedicated HTML boundary', () => {
    const wrapper = mount(MarkdownBody, {
      props: { source: '**正文**\n\n<script>alert(1)</script>' },
    })

    expect(wrapper.get('strong').text()).toBe('正文')
    expect(wrapper.find('script').exists()).toBe(false)
    expect(wrapper.text()).toContain('<script>alert(1)</script>')
  })

  it('shows and removes notices from the shared stack', async () => {
    const store = useNoticesStore()
    store.success('保存成功', 0)
    const wrapper = mount(NoticeStack)

    expect(wrapper.get('.notice-stack').text()).toContain('保存成功')
    await wrapper.get('button[aria-label*="保存成功"]').trigger('click')
    expect(store.notices).toHaveLength(0)
  })
})
