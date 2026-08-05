import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { api } from '@/api'
import { parseTimedLyrics } from '@/utils/lyrics'

const LS = {
  volume: 'buchuo.player.volume',
  mode: 'buchuo.player.mode',
}
const PLAYER_MODES = Object.freeze(['list', 'single', 'shuffle'])

/**
 * 全局音乐播放器。
 *
 * 关键点：<audio> 元素只创建一次并挂在 store 上，不放进任何组件里——
 * 否则路由一切换组件被卸载，音乐就断了。
 */
export const usePlayerStore = defineStore('player', () => {
  const tracks = ref([])
  const playlist = ref(null)
  const tracksLoading = ref(false)
  const tracksError = ref('')
  const lyrics = ref([])
  const lyricsLoading = ref(false)
  const lyricsError = ref('')
  const index = ref(0)
  const engaged = ref(false)
  const playing = ref(false)
  const loading = ref(false)
  const currentTime = ref(0)
  const duration = ref(0)
  const volume = ref(0.7)
  const muted = ref(false)
  const mode = ref('list')   // list | single | shuffle
  const expanded = ref(false)
  const error = ref('')

  /** @type {HTMLAudioElement | null} */
  let audio = null
  let tracksRequest = null
  let loadedTrackID = ''
  let sourceRequestVersion = 0
  let lyricRequestVersion = 0
  const lyricCache = new Map()

  const current = computed(() => tracks.value[index.value] || null)
  const progress = computed(() =>
    duration.value > 0 ? (currentTime.value / duration.value) * 100 : 0
  )

  function ensureAudio() {
    if (audio) return audio
    audio = new Audio()
    audio.preload = 'metadata'
    audio.volume = volume.value

    audio.addEventListener('loadstart', () => { loading.value = true })
    audio.addEventListener('canplay', () => { loading.value = false })
    audio.addEventListener('loadedmetadata', () => {
      duration.value = Number.isFinite(audio.duration) ? audio.duration : 0
    })
    audio.addEventListener('timeupdate', () => { currentTime.value = audio.currentTime })
    audio.addEventListener('play', () => { playing.value = true; error.value = '' })
    audio.addEventListener('pause', () => { playing.value = false })
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', () => {
      loading.value = false
      playing.value = false
      error.value = '这首放不出来，可能是地址失效或格式不支持'
    })
    return audio
  }

  async function loadTracks(force = false) {
    if (tracks.value.length && !force) return tracks.value
    if (tracksRequest) return tracksRequest

    tracksRequest = (async () => {
      tracksLoading.value = true
      tracksError.value = ''
      try {
        const response = await api.musicPlaylist()
        playlist.value = {
          id: response?.id || '',
          name: response?.name || '公开歌单',
          cover: response?.cover || '',
          trackCount: Number(response?.trackCount) || 0,
        }
        tracks.value = Array.isArray(response?.tracks) ? response.tracks : []
        if (index.value >= tracks.value.length) index.value = 0
      } catch (e) {
        console.warn('[player] 加载曲目失败：', e.message)
        if (!tracks.value.length) playlist.value = null
        tracksError.value = e.message || '曲目加载失败'
      } finally {
        tracksLoading.value = false
        tracksRequest = null
      }
      return tracks.value
    })()

    return tracksRequest
  }

  function resetLyrics() {
    lyricRequestVersion += 1
    lyrics.value = []
    lyricsLoading.value = false
    lyricsError.value = ''
  }

  async function loadLyrics(trackID) {
    const id = String(trackID)
    const requestVersion = ++lyricRequestVersion
    lyricsError.value = ''

    if (lyricCache.has(id)) {
      const cached = lyricCache.get(id)
      lyrics.value = cached
      lyricsLoading.value = false
      return cached
    }

    lyricsLoading.value = true
    try {
      const response = await api.musicLyrics(id)
      const parsed = parseTimedLyrics(response?.lyrics || '')
      lyricCache.set(id, parsed)
      if (requestVersion !== lyricRequestVersion || String(current.value?.id) !== id) return []
      lyrics.value = parsed
      return parsed
    } catch (e) {
      if (requestVersion !== lyricRequestVersion || String(current.value?.id) !== id) return []
      lyrics.value = []
      lyricsError.value = e.message || '歌词暂时不可用'
      return []
    } finally {
      if (requestVersion === lyricRequestVersion) lyricsLoading.value = false
    }
  }

  async function loadSrc(autoplay = true) {
    const t = current.value
    if (!t) return false
    const el = ensureAudio()
    const requestVersion = ++sourceRequestVersion
    loadedTrackID = ''
    el.pause()
    currentTime.value = 0
    duration.value = 0
    error.value = ''
    loading.value = true
    resetLyrics()

    try {
      const source = await api.musicSource(t.id)
      if (requestVersion !== sourceRequestVersion || current.value?.id !== t.id) return false
      if (!source?.url) throw new Error('这首歌暂时无法播放')

      el.src = source.url
      el.load()
      loadedTrackID = String(t.id)
      void loadLyrics(t.id)
      if (autoplay) await startPlayback(t)
      return true
    } catch (e) {
      if (requestVersion !== sourceRequestVersion || current.value?.id !== t.id) return false
      loading.value = false
      playing.value = false
      error.value = e.message || '这首歌暂时无法播放'
      return false
    }
  }

  async function startPlayback(t) {
    const el = ensureAudio()
    try {
      await el.play()
    } catch (e) {
      // 浏览器的自动播放策略要求先有用户交互，这里如实提示
      if (e.name === 'NotAllowedError') error.value = '浏览器拦住了自动播放，点一下播放键就好'
      else error.value = '播放失败：' + e.message
      playing.value = false
    }
  }

  async function play() {
    const t = current.value
    if (!t) return
    engaged.value = true
    const el = ensureAudio()
    if (loadedTrackID !== String(t.id) || !el.src) {
      await loadSrc(true)
      return
    }
    await startPlayback(t)
  }

  function pause() { audio?.pause() }
  function toggle() { playing.value ? pause() : play() }

  async function playAt(i) {
    await loadTracks()
    if (i < 0 || i >= tracks.value.length) return
    engaged.value = true
    index.value = i
    return loadSrc(true)
  }

  function next(auto = false) {
    if (!tracks.value.length) return
    engaged.value = true
    if (mode.value === 'shuffle') {
      // 只有一首时随机没有意义，避免死循环
      if (tracks.value.length > 1) {
        let n = index.value
        while (n === index.value) n = Math.floor(Math.random() * tracks.value.length)
        index.value = n
      }
    } else if (mode.value === 'single' && auto) {
      // 单曲循环：自动结束时重头再来，手动点下一首仍然切歌
      if (audio) { audio.currentTime = 0; play() }
      return
    } else {
      index.value = (index.value + 1) % tracks.value.length
    }
    return loadSrc(true)
  }

  function prev() {
    if (!tracks.value.length) return
    engaged.value = true
    index.value = (index.value - 1 + tracks.value.length) % tracks.value.length
    return loadSrc(true)
  }

  function onEnded() { next(true) }

  function seek(ratio) {
    if (!audio || !duration.value) return
    audio.currentTime = Math.max(0, Math.min(1, ratio)) * duration.value
  }

  function setVolume(v) {
    volume.value = Math.max(0, Math.min(1, v))
    if (audio) audio.volume = volume.value
    if (volume.value > 0) muted.value = false
    try { localStorage.setItem(LS.volume, String(volume.value)) } catch { /* 忽略 */ }
  }

  function toggleMute() {
    muted.value = !muted.value
    if (audio) audio.muted = muted.value
  }

  function cycleMode() {
    mode.value = PLAYER_MODES[(PLAYER_MODES.indexOf(mode.value) + 1) % PLAYER_MODES.length]
    try { localStorage.setItem(LS.mode, mode.value) } catch { /* 忽略 */ }
  }

  function restore() {
    try {
      const v = localStorage.getItem(LS.volume)
      if (v !== null && v.trim() !== '') {
        const restoredVolume = Number(v)
        if (Number.isFinite(restoredVolume)) {
          volume.value = Math.max(0, Math.min(1, restoredVolume))
        }
      }
      const m = localStorage.getItem(LS.mode)
      if (PLAYER_MODES.includes(m)) mode.value = m
    } catch { /* 忽略 */ }
  }

  watch(volume, (v) => { if (audio) audio.volume = v })

  return {
    tracks, playlist, tracksLoading, tracksError, lyrics, lyricsLoading, lyricsError, index, engaged, playing, loading, currentTime, duration, volume, muted,
    mode, expanded, error, current, progress,
    loadTracks, play, pause, toggle, playAt, next, prev, seek,
    setVolume, toggleMute, cycleMode, restore,
  }
})
