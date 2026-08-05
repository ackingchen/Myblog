import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatDate,
  formatDateTime,
  formatDuration,
  formatNumber,
  highlightSegments,
} from './format'

describe('format utilities', () => {
  it('formats dates and date-times consistently', () => {
    expect(formatDate('2026-07-27 08:05:09')).toBe('2026.07.27')
    expect(formatDateTime('2026-07-27 08:05:09')).toBe('2026.07.27 08:05')
    expect(formatDate('not-a-date')).toBe('—')
    expect(formatDate(undefined)).toBe('—')
  })

  it('formats finite numbers with readable grouping', () => {
    expect(formatNumber(12345.6)).toBe('12,345.6')
    expect(formatNumber('2048')).toBe('2,048')
    expect(formatNumber(null)).toBe('—')
  })

  it('formats byte sizes using binary units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(1024 ** 2)).toBe('1 MB')
    expect(formatBytes(-1)).toBe('—')
  })

  it('formats media durations with an optional hour field', () => {
    expect(formatDuration(65.9)).toBe('1:05')
    expect(formatDuration(3661)).toBe('1:01:01')
    expect(formatDuration(Number.NaN)).toBe('0:00')
  })

  it('returns safe text segments for case-insensitive highlighting', () => {
    expect(highlightSegments('前<script>alert</script>后', 'SCRIPT')).toEqual([
      { text: '前<', highlighted: false },
      { text: 'script', highlighted: true },
      { text: '>alert</', highlighted: false },
      { text: 'script', highlighted: true },
      { text: '>后', highlighted: false },
    ])
  })

  it('treats regular-expression characters as plain search text', () => {
    expect(highlightSegments('C++ / C+', 'C++')).toEqual([
      { text: 'C++', highlighted: true },
      { text: ' / C+', highlighted: false },
    ])
    expect(highlightSegments('<b>plain text</b>', '')).toEqual([
      { text: '<b>plain text</b>', highlighted: false },
    ])
  })

  it('keeps source indexes correct when Unicode case folding changes length', () => {
    expect(highlightSegments('İstanbul', 'STAN')).toEqual([
      { text: 'İ', highlighted: false },
      { text: 'stan', highlighted: true },
      { text: 'bul', highlighted: false },
    ])
  })
})
