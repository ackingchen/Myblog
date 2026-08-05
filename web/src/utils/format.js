import dayjs from 'dayjs'

const numberFormatter = new Intl.NumberFormat('zh-CN', {
  maximumFractionDigits: 2,
})

export function formatDate(value, fallback = '—') {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return fallback
  }
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY.MM.DD') : fallback
}

export function formatDateTime(value, fallback = '—') {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return fallback
  }
  const date = dayjs(value)
  return date.isValid() ? date.format('YYYY.MM.DD HH:mm') : fallback
}

export function formatNumber(value, fallback = '—') {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return fallback
  }

  const number = Number(value)
  return Number.isFinite(number) ? numberFormatter.format(number) : fallback
}

export function formatBytes(value, fallback = '—') {
  const bytes = Number(value)
  if (!Number.isFinite(bytes) || bytes < 0) return fallback
  if (bytes === 0) return '0 B'

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const amount = bytes / (1024 ** unitIndex)
  const precision = amount >= 100 ? 0 : amount >= 10 ? 1 : 2

  return `${Number(amount.toFixed(precision))} ${units[unitIndex]}`
}

export function formatDuration(value) {
  const number = Number(value)
  const seconds = Number.isFinite(number) && number > 0 ? Math.floor(number) : 0
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
  }

  return `${minutes}:${String(remainder).padStart(2, '0')}`
}

function foldForSearch(value, includeOffsets = false) {
  let folded = ''
  const offsets = []
  let sourceOffset = 0

  for (const character of value) {
    const start = sourceOffset
    sourceOffset += character.length
    const part = character
      .normalize('NFKD')
      .toLocaleLowerCase()
      .replace(/\p{Mark}/gu, '')

    folded += part
    if (includeOffsets) {
      for (let index = 0; index < part.length; index += 1) {
        offsets.push({ start, end: sourceOffset })
      }
    }
  }

  return { folded, offsets }
}

export function highlightSegments(value, query) {
  const source = String(value ?? '')
  const needle = String(query ?? '')
  if (!source) return []
  if (!needle) return [{ text: source, highlighted: false }]

  const { folded: sourceFolded, offsets } = foldForSearch(source, true)
  const { folded: needleFolded } = foldForSearch(needle)
  if (!needleFolded) return [{ text: source, highlighted: false }]

  const segments = []
  let sourceCursor = 0
  let searchCursor = 0
  let matchIndex = sourceFolded.indexOf(needleFolded, searchCursor)

  while (matchIndex !== -1) {
    const matchStart = offsets[matchIndex]?.start
    const matchEnd = offsets[matchIndex + needleFolded.length - 1]?.end

    if (matchStart === undefined || matchEnd === undefined || matchStart < sourceCursor) {
      searchCursor = matchIndex + 1
      matchIndex = sourceFolded.indexOf(needleFolded, searchCursor)
      continue
    }

    if (matchStart > sourceCursor) {
      segments.push({ text: source.slice(sourceCursor, matchStart), highlighted: false })
    }
    segments.push({ text: source.slice(matchStart, matchEnd), highlighted: true })
    sourceCursor = matchEnd
    searchCursor = matchIndex + needleFolded.length
    matchIndex = sourceFolded.indexOf(needleFolded, searchCursor)
  }

  if (sourceCursor < source.length) {
    segments.push({ text: source.slice(sourceCursor), highlighted: false })
  }

  return segments.length ? segments : [{ text: source, highlighted: false }]
}
