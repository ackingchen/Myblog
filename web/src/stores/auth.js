import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { adminApi, tokenStore } from '@/api'

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const token = ref(tokenStore.get())
  const checking = ref(false)

  const isLoggedIn = computed(() => !!token.value && !!user.value)

  async function login(username, password) {
    const res = await adminApi.login(username, password)
    token.value = res.token
    tokenStore.set(res.token)
    user.value = res.user
    return res.user
  }

  /** 刷新页面后用本地 token 换回用户信息；失败就当作未登录。 */
  async function restore() {
    if (!token.value || user.value || checking.value) return
    checking.value = true
    try {
      user.value = await adminApi.me()
    } catch {
      logout()
    } finally {
      checking.value = false
    }
  }

  function logout() {
    token.value = ''
    user.value = null
    tokenStore.set('')
  }

  return { user, token, isLoggedIn, checking, login, restore, logout }
})
