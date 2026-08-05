import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import AppHeaderSource from './AppHeader.vue?raw'
import AppHeader from './AppHeader.vue'

const RouteTarget = defineComponent({ template: '<p>route target</p>' })

function makeRouter() {
  const paths = ['/', '/posts', '/moments', '/collection', '/archive', '/links', '/about', '/search', '/admin']
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      ...paths.map((path, index) => ({ path, name: `route-${index}`, component: RouteTarget })),
      { path: '/post/:slug', name: 'post', component: RouteTarget },
    ],
  })
}

describe('AppHeader', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
  })

  it('keeps opened search and mobile navigation outside a clipping container', async () => {
    const router = makeRouter()
    await router.push('/')
    await router.isReady()
    const wrapper = mount(AppHeader, { global: { plugins: [router] } })

    await wrapper.get('button[aria-label="打开搜索"]').trigger('click')
    expect(wrapper.find('.search-pop').exists()).toBe(true)

    await wrapper.get('button[aria-label="菜单"]').trigger('click')
    expect(wrapper.get('.nav').classes()).toContain('open')
    expect(wrapper.get('.bar').classes()).not.toContain('glass-lit')
  })

  it('keeps the blue-gold highlight while making the header bar overflow visible', () => {
    expect(AppHeaderSource).toMatch(/<div class="bar glass">/)
    expect(AppHeaderSource).toMatch(/\.bar\s*\{[\s\S]*?position:\s*relative;[\s\S]*?overflow:\s*visible;/)
    expect(AppHeaderSource).toMatch(/\.bar::before\s*\{[\s\S]*?linear-gradient\(90deg,[\s\S]*?var\(--gold-300\)[\s\S]*?var\(--blue-300\)/)
  })

  it('keeps the open mobile navigation readable over page content', () => {
    const mobileRules = AppHeaderSource.slice(AppHeaderSource.indexOf('@media (max-width: 80rem)'))
    expect(mobileRules).toContain('background: color-mix(in srgb, var(--bg) 96%, transparent);')
  })

  it('reserves desktop headroom so Yuno is not clipped by the viewport', () => {
    expect(AppHeaderSource).toMatch(/\.header\s*\{[\s\S]*?padding:\s*3rem 0 \.8rem;/)

    const mobileRules = AppHeaderSource.slice(AppHeaderSource.indexOf('@media (max-width: 80rem)'))
    expect(mobileRules).toMatch(/\.header\s*\{\s*padding:\s*\.8rem 0;/)
  })

  it('does not expose the removed standalone music page in public navigation', () => {
    expect(AppHeaderSource).not.toContain("to: '/music'")
    expect(AppHeaderSource).not.toContain("label: '音乐'")
  })

  it("uses Yuno's dance animation while the primary navigation is hovered", async () => {
    const router = makeRouter()
    await router.push('/')
    await router.isReady()
    const wrapper = mount(AppHeader, { global: { plugins: [router] } })

    const mascot = wrapper.find('[data-yuno-mascot]')
    expect(mascot.exists()).toBe(true)
    expect(mascot.attributes('aria-hidden')).toBe('true')

    await wrapper.get('.nav').trigger('mouseenter')
    expect(mascot.classes()).toContain('nav-yuno--dance')
  })

  it('moves Yuno toward the tab selected on either side of the active route', async () => {
    const router = makeRouter()
    await router.push('/posts')
    await router.isReady()
    const wrapper = mount(AppHeader, { global: { plugins: [router] } })
    const mascot = wrapper.find('[data-yuno-mascot]')

    expect(mascot.exists()).toBe(true)
    await wrapper.get('a[href="/archive"]').trigger('click')
    expect(mascot.classes()).toContain('nav-yuno--walk-right')

    await router.push('/archive')
    await wrapper.get('a[href="/moments"]').trigger('click')
    expect(mascot.classes()).toContain('nav-yuno--walk-left')
  })
})
