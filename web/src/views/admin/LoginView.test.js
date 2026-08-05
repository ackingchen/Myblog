import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LoginView from './LoginView.vue'

const auth = vi.hoisted(() => ({
  isLoggedIn: false,
  login: vi.fn(),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => auth,
}))

const EmptyRoute = defineComponent({ template: '<p data-target-route>后台页面</p>' })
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

async function mountLogin(location = '/admin/login') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/admin/login', name: 'login', component: LoginView },
      { path: '/admin', name: 'admin-dashboard', component: EmptyRoute },
      { path: '/admin/posts', name: 'admin-posts', component: EmptyRoute },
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
  auth.isLoggedIn = false
  auth.login.mockReset()
  auth.login.mockResolvedValue({ username: 'admin' })
  localStorage.clear()
  document.body.innerHTML = ''
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('LoginView', () => {
  it('uses labelled autocomplete fields and keeps the submit action pending', async () => {
    const loginRequest = deferred()
    auth.login.mockReturnValue(loginRequest.promise)
    const { wrapper } = await mountLogin()

    const username = wrapper.get('input[name="username"]')
    const password = wrapper.get('input[name="password"]')
    expect(wrapper.get(`label[for="${username.attributes('id')}"]`).text()).toContain('用户名')
    expect(wrapper.get(`label[for="${password.attributes('id')}"]`).text()).toContain('密码')
    expect(username.attributes('autocomplete')).toBe('username')
    expect(password.attributes()).toMatchObject({ type: 'password', autocomplete: 'current-password' })

    await username.setValue('editor')
    await password.setValue('not-a-log-entry')
    await wrapper.get('form').trigger('submit')

    expect(auth.login).toHaveBeenCalledWith('editor', 'not-a-log-entry')
    expect(wrapper.get('button[type="submit"]').attributes()).toHaveProperty('disabled')
    expect(wrapper.get('[role="status"]').text()).toContain('正在验证')

    loginRequest.resolve({ username: 'editor' })
    await flushPromises()
  })

  it('honours only a local admin redirect after a successful login', async () => {
    const { wrapper, router } = await mountLogin('/admin/login?redirect=%2Fadmin%2Fposts%3Fpage%3D2')
    const log = vi.spyOn(console, 'log')

    await wrapper.get('input[name="username"]').setValue('admin')
    await wrapper.get('input[name="password"]').setValue('secret-value')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/admin/posts?page=2')
    expect(router.currentRoute.value.fullPath).not.toContain('secret-value')
    expect([...Array(localStorage.length)].map((_, index) => localStorage.key(index)))
      .not.toContain('password')
    expect(Object.values(localStorage)).not.toContain('secret-value')
    expect(log).not.toHaveBeenCalled()
  })

  it.each([
    '//evil.example/steal',
    'https://evil.example/admin',
    '/posts',
  ])('falls back to /admin for an unsafe redirect: %s', async (redirect) => {
    const { wrapper, router } = await mountLogin({
      path: '/admin/login',
      query: { redirect },
    })

    await wrapper.get('input[name="username"]').setValue('admin')
    await wrapper.get('input[name="password"]').setValue('secret')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/admin')
  })

  it('shows a generic login failure without exposing backend account details', async () => {
    auth.login.mockRejectedValue(new Error('用户 admin 不存在'))
    const { wrapper } = await mountLogin()

    await wrapper.get('input[name="username"]').setValue('admin')
    await wrapper.get('input[name="password"]').setValue('wrong-password')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('登录失败')
    expect(alert.text()).not.toContain('用户 admin 不存在')
    expect(wrapper.get('button[type="submit"]').attributes()).not.toHaveProperty('disabled')
  })

  it('redirects an already authenticated visitor without showing the form', async () => {
    auth.isLoggedIn = true
    const { router } = await mountLogin('/admin/login?redirect=%2Fadmin%2Fposts')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe('/admin/posts')
    expect(auth.login).not.toHaveBeenCalled()
  })
})
