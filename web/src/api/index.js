import axios from 'axios'

/**
 * 开发时走 Vite 代理（vite.config.js 里配了 /api → :8090），
 * 生产环境前后端同源，直接用相对路径即可。
 */
const http = axios.create({
  baseURL: '/api',
  timeout: 20000,
})

const weatherHttp = axios.create({
  baseURL: 'https://api.open-meteo.com/v1',
  timeout: 12000,
})

const TOKEN_KEY = 'buchuo.token'

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' }
  },
  set: (v) => {
    try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY) } catch { /* 隐私模式下会抛错 */ }
  },
}

http.interceptors.request.use((cfg) => {
  const t = tokenStore.get()
  if (t) cfg.headers.Authorization = `Bearer ${t}`
  return cfg
})

// 统一把后端的 { error: "..." } 抽成 Error.message，
// 组件里就不用每处都判断 err.response?.data?.error 了
http.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const status = err.response?.status
    const msg = err.response?.data?.error || err.message || '请求失败'
    if (status === 401) {
      tokenStore.set('')
      // 只有在后台页面才跳登录，前台的可选鉴权失败不该打扰访客
      if (location.hash.startsWith('#/admin') || location.pathname.startsWith('/admin')) {
        location.href = '/admin/login'
      }
    }
    const e = new Error(msg)
    e.status = status
    return Promise.reject(e)
  }
)

export default http

/* ---------------- 前台 ---------------- */

export const api = {
  posts: (params) => http.get('/posts', { params }),
  post: (slug) => http.get(`/posts/${encodeURIComponent(slug)}`),
  randomPost: () => http.get('/posts/random'),
  comments: (slug) => http.get(`/posts/${encodeURIComponent(slug)}/comments`),
  addComment: (slug, body) => http.post(`/posts/${encodeURIComponent(slug)}/comments`, body),
  react: (slug, kind) => http.post(`/posts/${encodeURIComponent(slug)}/react`, { kind }),
  tags: () => http.get('/tags'),
  archive: () => http.get('/archive'),
  stats: () => http.get('/stats'),
  moments: (params) => http.get('/moments', { params }),
  collection: (params) => http.get('/collection', { params }),
  links: () => http.get('/links'),
  tracks: () => http.get('/tracks'),
  playTrack: (id) => http.post(`/tracks/${id}/play`),
  musicPlaylist: () => http.get('/music/playlist'),
  musicSource: (id) => http.get(`/music/songs/${encodeURIComponent(id)}/url`),
  musicLyrics: (id) => http.get(`/music/songs/${encodeURIComponent(id)}/lyrics`),
  settings: () => http.get('/settings'),

  hitokoto: () => http.get('/external/hitokoto'),
  bangumi: (q, kind) => http.get('/external/bangumi', { params: { q, kind } }),
}

export const weatherApi = {
  ganzhou: () => weatherHttp.get('/forecast', {
    params: {
      latitude: 25.85,
      longitude: 114.93,
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone: 'Asia/Shanghai',
      forecast_days: 1,
    },
  }).then((response) => response.data),
}

/* ---------------- 后台 ---------------- */

export const adminApi = {
  login: (username, password) => http.post('/auth/login', { username, password }),
  me: () => http.get('/admin/me'),
  changePassword: (current, next) => http.post('/admin/password', { current, next }),
  dashboard: () => http.get('/admin/dashboard'),

  posts: (params) => http.get('/admin/posts', { params }),
  post: (id) => http.get(`/admin/posts/${id}`),
  createPost: (b) => http.post('/admin/posts', b),
  updatePost: (id, b) => http.put(`/admin/posts/${id}`, b),
  deletePost: (id) => http.delete(`/admin/posts/${id}`),

  comments: () => http.get('/admin/comments'),
  deleteComment: (id) => http.delete(`/admin/comments/${id}`),

  createMoment: (b) => http.post('/admin/moments', b),
  deleteMoment: (id) => http.delete(`/admin/moments/${id}`),

  createCollection: (b) => http.post('/admin/collection', b),
  updateCollection: (id, b) => http.put(`/admin/collection/${id}`, b),
  deleteCollection: (id) => http.delete(`/admin/collection/${id}`),

  createLink: (b) => http.post('/admin/links', b),
  updateLink: (id, b) => http.put(`/admin/links/${id}`, b),
  deleteLink: (id) => http.delete(`/admin/links/${id}`),

  createTrack: (b) => http.post('/admin/tracks', b),
  updateTrack: (id, b) => http.put(`/admin/tracks/${id}`, b),
  deleteTrack: (id) => http.delete(`/admin/tracks/${id}`),

  musicSession: () => http.get('/admin/music/session'),
  createMusicQRCode: () => http.post('/admin/music/session/qr'),
  musicQRCodeStatus: () => http.get('/admin/music/session/qr'),
  removeMusicSession: () => http.delete('/admin/music/session'),

  media: () => http.get('/admin/media'),
  upload: (file, onProgress) => {
    const fd = new FormData()
    fd.append('file', file)
    return http.post('/admin/media', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
      },
    })
  },
  deleteMedia: (id) => http.delete(`/admin/media/${id}`),

  settings: () => http.get('/admin/settings'),
  updateSettings: (b) => http.put('/admin/settings', b),

  console: () => http.get('/admin/console'),
  consoleAction: (action) => http.post(`/admin/console/${action}`),
}
