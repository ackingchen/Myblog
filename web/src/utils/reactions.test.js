import { describe, expect, it, vi } from 'vitest'
import {
  canReact,
  getReactedKinds,
  markReacted,
  reactionStorageKey,
} from './reactions'

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: vi.fn((key) => values.get(key) ?? null),
    setItem: vi.fn((key, value) => values.set(key, String(value))),
  }
}

describe('reaction utilities', () => {
  it('tolerates damaged storage and leaves a valid reaction available', () => {
    const storage = memoryStorage({ [reactionStorageKey('post-a')]: '{broken' })

    expect(getReactedKinds('post-a', storage)).toEqual([])
    expect(canReact('post-a', '🔥', storage)).toBe(true)
  })

  it('detects a reaction already recorded for the same post and kind', () => {
    const storage = memoryStorage({
      [reactionStorageKey('post-a')]: JSON.stringify({ '🔥': true }),
    })

    expect(canReact('post-a', '🔥', storage)).toBe(false)
    expect(canReact('post-a', '❤️', storage)).toBe(true)
    expect(canReact('post-b', '🔥', storage)).toBe(true)
  })

  it('marks a kind only when the caller explicitly records a successful response', () => {
    const storage = memoryStorage()

    expect(canReact('post-a', '👏', storage)).toBe(true)
    expect(storage.setItem).not.toHaveBeenCalled()

    expect(markReacted('post-a', '👏', storage)).toBe(true)
    expect(canReact('post-a', '👏', storage)).toBe(false)
    expect(storage.setItem).toHaveBeenCalledTimes(1)
  })

  it('does not throw or claim persistence when storage rejects a write', () => {
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => { throw new Error('denied') }),
    }

    expect(markReacted('post-a', '🤯', storage)).toBe(false)
    expect(canReact('post-a', '🤯', storage)).toBe(true)
  })
})
