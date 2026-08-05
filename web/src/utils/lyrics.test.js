import { describe, expect, it } from 'vitest'
import { parseTimedLyrics } from './lyrics'

describe('parseTimedLyrics', () => {
  it('normalizes, expands, and sorts timed LRC lines', () => {
    const lyrics = parseTimedLyrics([
      '[ar:歌手]',
      '[00:03.00][00:04.00]第二句',
      '[00:01.50]第一句',
      '[01:02.7]第三句',
      '[00:00.00]',
    ].join('\n'))

    expect(lyrics).toEqual([
      { time: 1.5, text: '第一句' },
      { time: 3, text: '第二句' },
      { time: 4, text: '第二句' },
      { time: 62.7, text: '第三句' },
    ])
  })
})
