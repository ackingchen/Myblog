import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from '@/api'

/** 站点设置与主题：全站共享，只在首次进入时拉一次。 */
export const useSiteStore = defineStore('site', () => {
  const settings = ref({})
  const stats = ref({})
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref(null)
  const settingsError = ref(null)
  const statsError = ref(null)
  const theme = ref('light')
  let inFlight = null

  const title = computed(() => settings.value.site_title || '不辍')
  const subtitle = computed(() => settings.value.site_subtitle || 'A PERSONAL JOURNAL')

  function failureMessage(label, reason) {
    const message = reason instanceof Error ? reason.message : String(reason || '请求失败')
    return `${label}：${message}`
  }

  function load({ force = false } = {}) {
    if (inFlight) return inFlight
    if (loaded.value && !force) {
      return Promise.resolve({ settings: settings.value, stats: stats.value })
    }

    loading.value = true
    error.value = null
    settingsError.value = null
    statsError.value = null
    const settingsRequest = Promise.resolve().then(() => api.settings())
    const statsRequest = Promise.resolve().then(() => api.stats())

    const request = Promise.allSettled([settingsRequest, statsRequest])
      .then(([settingsResult, statsResult]) => {
        if (settingsResult.status === 'fulfilled') {
          settings.value = settingsResult.value || {}
        } else {
          settingsError.value = failureMessage('站点设置加载失败', settingsResult.reason)
        }

        if (statsResult.status === 'fulfilled') {
          stats.value = statsResult.value || {}
        } else {
          statsError.value = failureMessage('站点统计加载失败', statsResult.reason)
        }

        const failures = [settingsError.value, statsError.value].filter(Boolean)
        error.value = failures.length ? failures.join('；') : null
        loaded.value = true
        return { settings: settings.value, stats: stats.value }
      })
      .finally(() => {
        loading.value = false
        if (inFlight === request) inFlight = null
      })

    inFlight = request
    return request
  }

  const reload = () => load({ force: true })

  function applyTheme(next) {
    theme.value = next
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('buchuo.theme', next) } catch { /* 忽略 */ }
  }

  function initTheme() {
    let saved = null
    try { saved = localStorage.getItem('buchuo.theme') } catch { /* 忽略 */ }
    applyTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  }

  const toggleTheme = () => applyTheme(theme.value === 'dark' ? 'light' : 'dark')

  return {
    settings,
    stats,
    loaded,
    loading,
    error,
    settingsError,
    statsError,
    theme,
    title,
    subtitle,
    load,
    reload,
    initTheme,
    toggleTheme,
  }
})
