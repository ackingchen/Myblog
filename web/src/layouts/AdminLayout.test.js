import { flushPromises, mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineComponent, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter, onBeforeRouteLeave } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdminLayout from './AdminLayout.vue'

const adminLayoutSource = readFileSync(resolve(process.cwd(), 'src/layouts/AdminLayout.vue'), 'utf8')

const auth = vi.hoisted(() => ({
  user: { username: 'admin', nickname: '蓝金编辑' },
  logout: vi.fn(),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => auth,
}))

const EmptyRoute = defineComponent({ template: '<p data-child-route>子页面</p>' })
const wrappers = []

function deferred() {
  let resolve
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

async function mountLayout(location = '/admin', postsComponent = EmptyRoute) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/admin',
        component: AdminLayout,
        children: [
          { path: '', name: 'admin-dashboard', component: EmptyRoute },
          { path: 'posts', name: 'admin-posts', component: postsComponent },
          { path: 'moments', name: 'admin-moments', component: EmptyRoute },
          { path: 'collection', name: 'admin-collection', component: EmptyRoute },
          { path: 'music', name: 'admin-music', component: EmptyRoute },
          { path: 'media', name: 'admin-media', component: EmptyRoute },
          { path: 'links', name: 'admin-links', component: EmptyRoute },
          { path: 'comments', name: 'admin-comments', component: EmptyRoute },
          { path: 'settings', name: 'admin-settings', component: EmptyRoute },
          { path: 'console', name: 'admin-console', component: EmptyRoute },
        ],
      },
      { path: '/admin/login', name: 'login', component: EmptyRoute },
    ],
  })
  await router.push(location)
  await router.isReady()
  const wrapper = mount(defineComponent({ template: '<RouterView />' }), {
    attachTo: document.body,
    global: { plugins: [router] },
  })
  wrappers.push(wrapper)
  return { wrapper, router }
}

beforeEach(() => {
  auth.user = { username: 'admin', nickname: '蓝金编辑' }
  auth.logout.mockReset()
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })))
  document.body.innerHTML = ''
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('AdminLayout', () => {
  it('keeps the decorative wallpaper visible behind the admin glass surfaces', () => {
    const rule = adminLayoutSource.match(/\.admin-shell\s*\{([^}]*)\}/s)?.[1] || ''

    expect(rule).not.toMatch(/background:/)
  })

  it('keeps the clickable mobile brand at least 2.75rem high and vertically centred', () => {
    const rule = adminLayoutSource.match(/\.admin-mobile-brand\s*\{([^}]*)\}/s)?.[1] || ''

    expect(rule).toMatch(/min-height:\s*2\.75rem/)
    expect(rule).toMatch(/display:\s*inline-flex/)
    expect(rule).toMatch(/align-items:\s*center/)
  })

  it('renders every admin destination, the current user and a skip target', async () => {
    const { wrapper } = await mountLayout()

    expect(wrapper.get('a[href="#admin-main"]').text()).toContain('跳到主内容')
    expect(wrapper.get('#admin-main').attributes('tabindex')).toBe('-1')
    expect(wrapper.text()).toContain('蓝金编辑')

    for (const label of [
      '仪表盘', '文章', '动态', '在追', '音乐', '媒体', '友链', '留言', '设置', '控制台',
    ]) {
      expect(wrapper.get('nav').text()).toContain(label)
    }
  })

  it('opens an accessible drawer and closes it on Escape, backdrop and navigation', async () => {
    const { wrapper, router } = await mountLayout()
    const toggle = wrapper.get('[data-action="toggle-admin-drawer"]')

    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    await nextTick()

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(document.body.classList.contains('admin-drawer-open')).toBe(true)
    expect(document.activeElement).toBe(wrapper.get('nav a').element)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle.element)

    await toggle.trigger('click')
    await wrapper.get('[data-action="close-admin-drawer"]').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')

    await toggle.trigger('click')
    await wrapper.get('a[href="/admin/posts"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  it('treats the open mobile drawer as a modal and restores background semantics when closed', async () => {
    const { wrapper } = await mountLayout()
    const sidebar = wrapper.get('#admin-sidebar')
    const mobileBar = wrapper.get('.admin-mobile-bar')
    const main = wrapper.get('#admin-main')

    expect(sidebar.attributes('role')).toBeUndefined()
    expect(sidebar.attributes('aria-modal')).toBeUndefined()
    expect(mobileBar.attributes('inert')).toBeUndefined()
    expect(main.attributes('inert')).toBeUndefined()

    await wrapper.get('[data-action="toggle-admin-drawer"]').trigger('click')
    await nextTick()
    expect(sidebar.attributes('role')).toBe('dialog')
    expect(sidebar.attributes('aria-modal')).toBe('true')
    expect(mobileBar.attributes()).toHaveProperty('inert')
    expect(main.attributes()).toHaveProperty('inert')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    expect(sidebar.attributes('role')).toBeUndefined()
    expect(sidebar.attributes('aria-modal')).toBeUndefined()
    expect(mobileBar.attributes('inert')).toBeUndefined()
    expect(main.attributes('inert')).toBeUndefined()
  })

  it('keeps the desktop sidebar non-modal', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })))
    const { wrapper } = await mountLayout()
    await nextTick()

    expect(wrapper.get('#admin-sidebar').attributes('role')).toBeUndefined()
    expect(wrapper.get('#admin-sidebar').attributes('aria-modal')).toBeUndefined()
    expect(wrapper.get('.admin-mobile-bar').attributes('inert')).toBeUndefined()
    expect(wrapper.get('#admin-main').attributes('inert')).toBeUndefined()
  })

  it('moves focus to the main content after mobile drawer navigation completes', async () => {
    const { wrapper, router } = await mountLayout()

    await wrapper.get('[data-action="toggle-admin-drawer"]').trigger('click')
    await wrapper.get('a[href="/admin/posts"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')
    expect(document.activeElement).toBe(wrapper.get('#admin-main').element)
  })

  it('logs out through the auth store and replaces history with the login route', async () => {
    const { wrapper, router } = await mountLayout('/admin/posts')

    await wrapper.get('[data-action="logout"]').trigger('click')
    await flushPromises()

    expect(auth.logout).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.name).toBe('login')
  })

  it('keeps authentication when a dirty child aborts logout navigation, then clears it after success', async () => {
    const allowLeave = ref(false)
    const GuardedRoute = defineComponent({
      setup() {
        onBeforeRouteLeave(() => allowLeave.value)
      },
      template: '<p>有未保存内容</p>',
    })
    const { wrapper, router } = await mountLayout('/admin/posts', GuardedRoute)

    await wrapper.get('[data-action="logout"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')
    expect(auth.logout).not.toHaveBeenCalled()

    allowLeave.value = true
    await wrapper.get('[data-action="logout"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('login')
    expect(auth.logout).toHaveBeenCalledOnce()
  })

  it('coalesces repeated logout clicks while child navigation is pending', async () => {
    const navigation = deferred()
    const guard = vi.fn(() => navigation.promise)
    const GuardedRoute = defineComponent({
      setup() {
        onBeforeRouteLeave(guard)
      },
      template: '<p>等待离开</p>',
    })
    const { wrapper, router } = await mountLayout('/admin/posts', GuardedRoute)

    await wrapper.get('[data-action="logout"]').trigger('click')
    await wrapper.get('[data-action="logout"]').trigger('click')
    expect(guard).toHaveBeenCalledOnce()
    expect(auth.logout).not.toHaveBeenCalled()

    navigation.resolve(true)
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('login')
    expect(auth.logout).toHaveBeenCalledOnce()
  })
})
