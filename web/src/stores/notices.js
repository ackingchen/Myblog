import { defineStore } from 'pinia'
import { onScopeDispose, ref } from 'vue'

const DEFAULT_DURATION = 4000
const ERROR_DURATION = 0

export const useNoticesStore = defineStore('notices', () => {
  const notices = ref([])
  const timers = new Map()
  let nextNoticeId = 0

  function clearTimer(timer) {
    if (timer?.handle) clearTimeout(timer.handle)
  }

  function remove(id) {
    clearTimer(timers.get(id))
    timers.delete(id)
    notices.value = notices.value.filter((notice) => notice.id !== id)
  }

  function schedule(id, remaining, pauseCount = 0) {
    const duration = Math.max(0, Number(remaining) || 0)
    if (duration === 0) {
      remove(id)
      return
    }

    const timer = {
      deadline: Date.now() + duration,
      handle: setTimeout(() => remove(id), duration),
      pauseCount,
      remaining: duration,
    }
    timers.set(id, timer)
  }

  function add(type, message, duration) {
    const text = String(message ?? '').trim()
    if (!text) return null

    const fallbackDuration = type === 'error' ? ERROR_DURATION : DEFAULT_DURATION
    const requestedDuration = duration === undefined ? fallbackDuration : Number(duration)
    const lifetime = Number.isFinite(requestedDuration) && requestedDuration > 0
      ? requestedDuration
      : 0
    const id = ++nextNoticeId

    notices.value.push({ id, type, message: text })
    if (lifetime > 0) schedule(id, lifetime)
    return id
  }

  function success(message, duration) {
    return add('success', message, duration)
  }

  function error(message, duration) {
    return add('error', message, duration)
  }

  function info(message, duration) {
    return add('info', message, duration)
  }

  function pause(id) {
    const timer = timers.get(id)
    if (!timer) return

    timer.pauseCount += 1
    if (timer.pauseCount > 1) return

    timer.remaining = Math.max(0, timer.deadline - Date.now())
    clearTimer(timer)
    timer.handle = null
  }

  function resume(id) {
    const timer = timers.get(id)
    if (!timer || timer.pauseCount === 0) return

    timer.pauseCount -= 1
    if (timer.pauseCount > 0) return

    schedule(id, timer.remaining)
  }

  function clear() {
    timers.forEach(clearTimer)
    timers.clear()
    notices.value = []
  }

  onScopeDispose(clear)

  return { notices, success, error, info, pause, resume, remove, clear }
})
