import { formatBytes } from './format'

const COLLECTION_KINDS = new Set(['anime', 'manga', 'game', 'book'])
const COLLECTION_STATUSES = new Set(['watching', 'done', 'planned', 'dropped'])
const TEXT_SETTING_KEYS = [
  'site_title',
  'site_subtitle',
  'site_description',
  'author_name',
  'author_bio',
  'footer_note',
  'mascot_hint',
  'icp',
  'home_notice_title',
  'home_notice_content',
]
const IMAGE_SETTING_KEYS = [
  'site_banner',
  'author_avatar',
  'mascot_image',
  'default_cover',
]
const TEXT_SETTINGS = new Set(TEXT_SETTING_KEYS)
const IMAGE_SETTINGS = new Set(IMAGE_SETTING_KEYS)
const MEDIA_KIND_LABELS = {
  image: '图片',
  audio: '音频',
  other: '其他',
}
const LINK_URL_ERROR = '友链地址必须是有效的 http:// 或 https:// 链接'

function text(value) {
  return String(value ?? '').trim()
}

function integer(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.trunc(number) : 0
}

export function normalizeCollectionRating(value) {
  return Math.min(10, Math.max(0, integer(value)))
}

export function buildCollectionPayload(form = {}) {
  return {
    kind: COLLECTION_KINDS.has(form.kind) ? form.kind : 'anime',
    title: text(form.title),
    subtitle: text(form.subtitle),
    cover: text(form.cover),
    status: COLLECTION_STATUSES.has(form.status) ? form.status : 'watching',
    rating: normalizeCollectionRating(form.rating),
    progress: text(form.progress),
    comment: text(form.comment),
    link: text(form.link),
    bangumiId: integer(form.bangumiId),
    pinned: Boolean(form.pinned),
    sort: integer(form.sort),
  }
}

export function parseMomentImages(value) {
  const seen = new Set()
  const images = []

  for (const part of String(value ?? '').split(/[\n,，]/)) {
    const image = part.trim()
    if (!image || seen.has(image)) continue
    seen.add(image)
    images.push(image)
    if (images.length === 9) break
  }

  return images
}

export function parseTrackDuration(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0
  }

  const source = String(value ?? '').trim()
  if (!source) return 0
  if (!source.includes(':')) {
    const seconds = Number(source)
    return Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 0
  }

  const parts = source.split(':')
  if (![2, 3].includes(parts.length) || parts.some((part) => !/^\d+$/.test(part))) return 0
  const numbers = parts.map(Number)

  if (parts.length === 2) {
    const [minutes, seconds] = numbers
    return seconds < 60 ? minutes * 60 + seconds : 0
  }

  const [hours, minutes, seconds] = numbers
  return minutes < 60 && seconds < 60 ? hours * 3600 + minutes * 60 + seconds : 0
}

export function buildTrackPayload(form = {}) {
  return {
    title: text(form.title),
    artist: text(form.artist),
    album: text(form.album),
    cover: text(form.cover),
    src: text(form.src),
    duration: parseTrackDuration(form.duration),
    sort: integer(form.sort),
  }
}

export function validateHttpUrl(value) {
  const source = text(value)
  try {
    const url = new URL(source)
    if (!['http:', 'https:'].includes(url.protocol)) throw new TypeError('unsupported protocol')
    return { valid: true, value: url.toString(), error: '' }
  } catch {
    return { valid: false, value: '', error: LINK_URL_ERROR }
  }
}

export function buildLinkPayload(form = {}) {
  const url = validateHttpUrl(form.url)
  if (!url.valid) return { valid: false, error: url.error, payload: null }

  return {
    valid: true,
    error: '',
    payload: {
      name: text(form.name),
      url: url.value,
      avatar: text(form.avatar),
      note: text(form.note),
      sort: integer(form.sort),
    },
  }
}

export function classifySettingKey(key) {
  if (TEXT_SETTINGS.has(key)) return 'text'
  if (IMAGE_SETTINGS.has(key)) return 'image'
  return null
}

export function buildSettingsPayload(settings = {}) {
  const payload = {}
  for (const key of [...TEXT_SETTING_KEYS, ...IMAGE_SETTING_KEYS]) {
    if (Object.hasOwn(settings, key)) payload[key] = String(settings[key] ?? '')
  }
  return payload
}

export function classifyMediaMime(value) {
  const mime = String(value ?? '').trim().toLowerCase().split(';', 1)[0]
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('audio/')) return 'audio'
  return 'other'
}

export function mediaDisplayData(item = {}) {
  const mime = String(item.mime ?? '').trim().toLowerCase().split(';', 1)[0]
  const kind = classifyMediaMime(mime)
  return {
    id: item.id,
    filename: String(item.filename ?? ''),
    original: String(item.original ?? ''),
    mime,
    kind,
    kindLabel: MEDIA_KIND_LABELS[kind],
    sizeLabel: formatBytes(item.bytes),
    url: String(item.url ?? ''),
    createdAt: item.createdAt,
  }
}
