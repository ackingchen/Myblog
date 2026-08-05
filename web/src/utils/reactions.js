export const REACTION_KINDS = Object.freeze(['👏', '❤️', '🤯', '🔥', '🤔'])

export function reactionStorageKey(postSlug) {
  return `buchuo.reacted:${String(postSlug ?? '')}`
}

function readReactionRecord(postSlug, storage) {
  if (!storage || !String(postSlug ?? '')) return {}

  try {
    const parsed = JSON.parse(storage.getItem(reactionStorageKey(postSlug)) || '{}')
    if (Array.isArray(parsed)) {
      return Object.fromEntries(parsed.filter((kind) => REACTION_KINDS.includes(kind)).map((kind) => [kind, true]))
    }
    if (!parsed || typeof parsed !== 'object') return {}
    return Object.fromEntries(
      REACTION_KINDS.filter((kind) => parsed[kind] === true).map((kind) => [kind, true]),
    )
  } catch {
    return {}
  }
}

export function getReactedKinds(postSlug, storage) {
  const record = readReactionRecord(postSlug, storage)
  return REACTION_KINDS.filter((kind) => record[kind])
}

export function canReact(postSlug, kind, storage) {
  if (!String(postSlug ?? '') || !REACTION_KINDS.includes(kind)) return false
  return !readReactionRecord(postSlug, storage)[kind]
}

export function markReacted(postSlug, kind, storage) {
  if (!storage || !String(postSlug ?? '') || !REACTION_KINDS.includes(kind)) return false

  const next = { ...readReactionRecord(postSlug, storage), [kind]: true }
  try {
    storage.setItem(reactionStorageKey(postSlug), JSON.stringify(next))
    return true
  } catch {
    return false
  }
}
