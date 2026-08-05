const POST_FIELDS = [
  'title',
  'subtitle',
  'excerpt',
  'content',
  'cover',
  'category',
  'slug',
]

function textValue(value) {
  return value == null ? '' : String(value)
}

export function parsePostTags(value) {
  const seen = new Set()

  return textValue(value)
    .split(/[,，#\r\n]+/u)
    .map((tag) => tag.trim())
    .filter((tag) => {
      if (!tag || seen.has(tag)) return false
      seen.add(tag)
      return true
    })
}

export function normalizePostStatus(status) {
  return status === 'draft' ? 'draft' : 'published'
}

export function buildPostPayload(form = {}, status = form.status) {
  const payload = Object.fromEntries(
    POST_FIELDS.map((field) => [field, textValue(form[field])]),
  )

  return {
    ...payload,
    status: normalizePostStatus(status),
    pinned: Boolean(form.pinned),
    tags: parsePostTags(form.tags),
  }
}

export function createSaveShortcutHandler(save, isPending = () => false) {
  return (event) => {
    const modifier = event?.ctrlKey || event?.metaKey
    const isSaveKey = String(event?.key || '').toLocaleLowerCase() === 's'
    if (!modifier || event?.altKey || !isSaveKey) return undefined

    event.preventDefault()
    if (isPending()) return undefined
    return save()
  }
}

export function createPendingSaver(save) {
  let pending = null

  return (...args) => {
    if (pending) return pending

    let result
    try {
      result = save(...args)
    } catch (error) {
      return Promise.reject(error)
    }

    let current
    current = Promise.resolve(result).finally(() => {
      if (pending === current) pending = null
    })
    pending = current
    return current
  }
}
