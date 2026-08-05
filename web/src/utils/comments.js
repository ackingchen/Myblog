export const COMMENT_LIMITS = Object.freeze({
  author: 40,
  website: 500,
  content: 2000,
})

function trimmed(value) {
  return String(value ?? '').trim()
}

function characterCount(value) {
  return Array.from(value).length
}

export function buildCommentPayload(input = {}) {
  const payload = {
    author: trimmed(input.author),
    website: trimmed(input.website),
    content: trimmed(input.content),
  }

  if (Number.isInteger(input.parentId) && input.parentId > 0) {
    payload.parentId = input.parentId
  }

  return payload
}

export function safeWebsiteHref(value) {
  const website = trimmed(value)
  if (!website || characterCount(website) > COMMENT_LIMITS.website) return ''

  try {
    const url = new URL(website)
    return ['http:', 'https:'].includes(url.protocol) ? website : ''
  } catch {
    return ''
  }
}

export function validateCommentPayload(payload = {}) {
  const errors = {}
  const author = trimmed(payload.author)
  const content = trimmed(payload.content)
  const website = trimmed(payload.website)

  if (!author) {
    errors.author = '请填写称呼。'
  } else if (characterCount(author) > COMMENT_LIMITS.author) {
    errors.author = `称呼不能超过 ${COMMENT_LIMITS.author} 个字。`
  }

  if (!content) {
    errors.content = '请填写留言内容。'
  } else if (characterCount(content) > COMMENT_LIMITS.content) {
    errors.content = `留言不能超过 ${COMMENT_LIMITS.content} 个字。`
  }

  if (website && !safeWebsiteHref(website)) {
    errors.website = `网站必须是完整的 http(s) 链接，且不超过 ${COMMENT_LIMITS.website} 个字。`
  }

  return errors
}
