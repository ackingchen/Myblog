import { describe, expect, it, vi } from 'vitest'
import {
  buildPostPayload,
  createPendingSaver,
  createSaveShortcutHandler,
  normalizePostStatus,
  parsePostTags,
} from './postEditor'

function deferred() {
  let resolve
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

describe('postEditor utilities', () => {
  it('splits tags on western commas, Chinese commas, line breaks and hashes', () => {
    expect(parsePostTags('Vue, Vite，Pinia\n#Markdown#随笔')).toEqual([
      'Vue',
      'Vite',
      'Pinia',
      'Markdown',
      '随笔',
    ])
  })

  it('trims tags and removes duplicates while preserving the first-seen order', () => {
    expect(parsePostTags('  Vue  , Pinia,Vue，  随笔 \nPinia')).toEqual([
      'Vue',
      'Pinia',
      '随笔',
    ])
  })

  it('builds the complete post payload and parses its tags', () => {
    expect(buildPostPayload({
      title: '蓝金笔记',
      subtitle: '副标题',
      excerpt: '摘要',
      content: '# 正文',
      cover: '/uploads/cover.webp',
      category: '技术',
      status: 'draft',
      slug: 'blue-gold-note',
      pinned: true,
      tags: 'Vue，Vite',
      ignored: '不应进入 payload',
    })).toEqual({
      title: '蓝金笔记',
      subtitle: '副标题',
      excerpt: '摘要',
      content: '# 正文',
      cover: '/uploads/cover.webp',
      category: '技术',
      status: 'draft',
      slug: 'blue-gold-note',
      pinned: true,
      tags: ['Vue', 'Vite'],
    })
  })

  it('allows only draft and published statuses', () => {
    expect(normalizePostStatus('draft')).toBe('draft')
    expect(normalizePostStatus('published')).toBe('published')
    expect(normalizePostStatus('scheduled')).toBe('published')
    expect(buildPostPayload({ status: 'private' }).status).toBe('published')
  })

  it('keeps an empty title empty so the API can apply its own fallback', () => {
    expect(buildPostPayload({ title: '', status: 'draft' }).title).toBe('')
  })

  it.each([
    { ctrlKey: true, metaKey: false, label: 'Ctrl' },
    { ctrlKey: false, metaKey: true, label: 'Command' },
  ])('prevents the browser action and saves for $label+S', ({ ctrlKey, metaKey }) => {
    const save = vi.fn()
    const handler = createSaveShortcutHandler(save)
    const event = {
      key: 'S',
      ctrlKey,
      metaKey,
      altKey: false,
      preventDefault: vi.fn(),
    }

    handler(event)

    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(save).toHaveBeenCalledOnce()
  })

  it.each([
    { key: 's', ctrlKey: false, metaKey: false, altKey: false },
    { key: 's', ctrlKey: false, metaKey: false, altKey: true },
    { key: 'x', ctrlKey: true, metaKey: false, altKey: false },
    { key: 's', ctrlKey: true, metaKey: false, altKey: true },
  ])('ignores ordinary, Alt-modified and non-S shortcuts: %o', (eventValues) => {
    const save = vi.fn()
    const handler = createSaveShortcutHandler(save)
    const event = { ...eventValues, preventDefault: vi.fn() }

    handler(event)

    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('coalesces repeated saves while pending and accepts another save afterwards', async () => {
    const firstRequest = deferred()
    const save = vi.fn().mockReturnValueOnce(firstRequest.promise).mockResolvedValueOnce('second')
    const guardedSave = createPendingSaver(save)

    const first = guardedSave('draft')
    const duplicate = guardedSave('published')

    expect(duplicate).toBe(first)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('draft')

    firstRequest.resolve('first')
    await first
    await guardedSave('published')

    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('published')
  })
})
