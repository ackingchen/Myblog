import { describe, expect, it } from 'vitest'
import { highlightSegments } from './format'
import * as publicPages from './publicPages'
const {
  collectionKindLabel,
  collectionStatusLabel,
  normalizeCollectionQuery,
  normalizePostsQuery,
  pageCount,
  safeExternalUrl,
} = publicPages

describe('public page utilities', () => {
  it('normalizes public list query values without leaking arrays or invalid pages', () => {
    expect(normalizePostsQuery({
      page: ['4', '9'],
      tag: [' Vue ', 'ignored'],
      category: ' 随笔 ',
      q: '  liquid glass  ',
    })).toEqual({ page: 4, tag: 'Vue', category: '随笔', q: 'liquid glass' })

    expect(normalizePostsQuery({ page: '-2', tag: null, category: 12, q: '' })).toEqual({
      page: 1,
      tag: '',
      category: '12',
      q: '',
    })
  })

  it('normalizes collection filters against server-provided options', () => {
    const options = {
      kinds: [{ value: 'anime', label: '动画' }, 'book'],
      statuses: [{ value: 'watching', label: '进行中' }, 'done'],
    }

    expect(normalizeCollectionQuery({ kind: ['anime'], status: 'watching' }, options)).toEqual({
      kind: 'anime',
      status: 'watching',
    })
    expect(normalizeCollectionQuery({ kind: 'game', status: 'paused' }, options)).toEqual({
      kind: '',
      status: '',
    })
  })

  it('computes page totals defensively', () => {
    expect(pageCount(0, 9)).toBe(1)
    expect(pageCount(19, 9)).toBe(3)
    expect(pageCount('20', '10')).toBe(2)
    expect(pageCount(Number.POSITIVE_INFINITY, 10)).toBe(1)
  })

  it('uses known collection labels and readable fallbacks', () => {
    expect(collectionKindLabel('anime')).toBe('动画')
    expect(collectionKindLabel('tabletop-rpg')).toBe('tabletop-rpg')
    expect(collectionKindLabel('')).toBe('其他')
    expect(collectionStatusLabel('watching')).toBe('进行中')
    expect(collectionStatusLabel('abandoned')).toBe('abandoned')
    expect(collectionStatusLabel(null)).toBe('未设置')
  })

  it('keeps search highlighting as safe text segments', () => {
    expect(highlightSegments('前<script>alert(1)</script>后', 'script')).toEqual([
      { text: '前<', highlighted: false },
      { text: 'script', highlighted: true },
      { text: '>alert(1)</', highlighted: false },
      { text: 'script', highlighted: true },
      { text: '>后', highlighted: false },
    ])
  })

  it('allows only explicit http links for external cards', () => {
    expect(safeExternalUrl(' https://example.com/path ')).toBe('https://example.com/path')
    expect(safeExternalUrl('http://example.com')).toBe('http://example.com/')
    expect(safeExternalUrl('javascript:alert(1)')).toBe('')
    expect(safeExternalUrl('//example.com')).toBe('')
    expect(safeExternalUrl('/about')).toBe('')
  })

  it('formats archive month-day values without inventing a year', () => {
    expect(publicPages.formatArchiveDate?.('07-26')).toBe('07.26')
  })

  it('falls back for malformed archive dates', () => {
    expect(publicPages.formatArchiveDate?.('13-40')).toBe('—')
    expect(publicPages.formatArchiveDate?.('not-a-date', '日期未知')).toBe('日期未知')
    expect(publicPages.formatArchiveDate?.(null)).toBe('—')
  })
})
