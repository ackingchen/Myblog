const COLLECTION_KIND_LABELS = Object.freeze({
  anime: '动画',
  manga: '漫画',
  game: '游戏',
  book: '书籍',
})

const COLLECTION_STATUS_LABELS = Object.freeze({
  watching: '进行中',
  done: '已完成',
  planned: '想看',
  dropped: '已搁置',
})

function firstValue(value) {
  return Array.isArray(value) ? value[0] : value
}

function cleanText(value) {
  const first = firstValue(value)
  if (first === null || first === undefined || typeof first === 'boolean') return ''
  return String(first).trim()
}

function positivePage(value) {
  const parsed = Number.parseInt(cleanText(value), 10)
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1
}

function optionValue(option) {
  if (option && typeof option === 'object') {
    return cleanText(option.value ?? option.name ?? option.key)
  }
  return cleanText(option)
}

function allowedValues(options) {
  if (Array.isArray(options)) return new Set(options.map(optionValue).filter(Boolean))
  if (options && typeof options === 'object') return new Set(Object.keys(options))
  return new Set()
}

export function normalizePostsQuery(query = {}) {
  return {
    page: positivePage(query.page),
    tag: cleanText(query.tag),
    category: cleanText(query.category),
    q: cleanText(query.q),
  }
}

export function postsApiParams(query = {}, size = 9, includeSearch = false) {
  const normalized = normalizePostsQuery(query)
  const params = { page: normalized.page, size }
  if (normalized.tag) params.tag = normalized.tag
  if (normalized.category) params.category = normalized.category
  if (includeSearch && normalized.q) params.q = normalized.q
  return params
}

export function normalizeCollectionQuery(query = {}, options = {}) {
  const kind = cleanText(query.kind)
  const status = cleanText(query.status)
  const kinds = allowedValues(options.kinds)
  const statuses = allowedValues(options.statuses)

  return {
    kind: kind && kinds.has(kind) ? kind : '',
    status: status && statuses.has(status) ? status : '',
  }
}

export function pageCount(total, size) {
  const itemCount = Number(total)
  const pageSize = Number(size)
  if (!Number.isFinite(itemCount) || itemCount <= 0) return 1
  if (!Number.isFinite(pageSize) || pageSize <= 0) return 1
  return Math.max(1, Math.ceil(itemCount / pageSize))
}

export function collectionOptionEntries(options, fallback = {}) {
  if (Array.isArray(options)) {
    return options
      .map((option) => {
        const value = optionValue(option)
        if (!value) return null
        const label = option && typeof option === 'object'
          ? cleanText(option.label ?? option.name ?? option.value)
          : cleanText(fallback[value] ?? value)
        return { value, label: label || value }
      })
      .filter(Boolean)
  }

  if (options && typeof options === 'object') {
    return Object.entries(options).map(([value, label]) => ({
      value,
      label: cleanText(label) || cleanText(fallback[value]) || value,
    }))
  }

  return Object.entries(fallback).map(([value, label]) => ({ value, label }))
}

export function collectionKindLabel(value, options) {
  const key = cleanText(value)
  if (!key) return '其他'
  const entry = collectionOptionEntries(options, COLLECTION_KIND_LABELS)
    .find((option) => option.value === key)
  return entry?.label || COLLECTION_KIND_LABELS[key] || key
}

export function collectionStatusLabel(value, options) {
  const key = cleanText(value)
  if (!key) return '未设置'
  const entry = collectionOptionEntries(options, COLLECTION_STATUS_LABELS)
    .find((option) => option.value === key)
  return entry?.label || COLLECTION_STATUS_LABELS[key] || key
}

export function safeExternalUrl(value) {
  const source = cleanText(value)
  if (!source || source.startsWith('//')) return ''

  try {
    const url = new URL(source)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

export function formatArchiveDate(value, fallback = '—') {
  const match = /^(\d{2})-(\d{2})$/.exec(cleanText(value))
  if (!match) return fallback

  const month = Number(match[1])
  const day = Number(match[2])
  const daysInMonth = [0, 31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month]) return fallback

  return `${match[1]}.${match[2]}`
}

export function sumBy(items, key) {
  return (Array.isArray(items) ? items : []).reduce((sum, item) => {
    const value = Number(item?.[key])
    return Number.isFinite(value) ? sum + value : sum
  }, 0)
}

export const collectionDefaults = Object.freeze({
  kinds: COLLECTION_KIND_LABELS,
  statuses: COLLECTION_STATUS_LABELS,
})
