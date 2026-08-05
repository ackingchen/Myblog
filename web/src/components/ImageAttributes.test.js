import { describe, expect, it } from 'vitest'
import AboutViewSource from '@/views/AboutView.vue?raw'
import HomeMusicPanelSource from './HomeMusicPanel.vue?raw'
import MusicPlayerSource from './MusicPlayer.vue?raw'

function firstTag(source, pattern) {
  const match = source.match(pattern)
  expect(match, `missing image tag matching ${pattern}`).not.toBeNull()
  return match?.[0] || ''
}

describe('public image loading contracts', () => {
  it('prioritizes the homepage music artwork as an explicit LCP candidate', () => {
    const tag = firstTag(HomeMusicPanelSource, /<img\s+v-if="cover"[\s\S]*?>/)

    expect(tag).toContain('loading="eager"')
    expect(tag).toContain('fetchpriority="high"')
    expect(tag).toContain('decoding="async"')
  })

  it('lazy-loads the about portrait', () => {
    const portrait = firstTag(AboutViewSource, /<img[\s\S]*?:alt="`\$\{authorName\} 的头像`"[\s\S]*?>/)

    expect(portrait).toContain('loading="lazy"')
    expect(portrait).toContain('decoding="async"')
  })

  it('lazy-loads and asynchronously decodes the current music cover', () => {
    const cover = firstTag(MusicPlayerSource, /<img\s+v-if="player\.current\?\.cover"[\s\S]*?>/)

    expect(cover).toContain('loading="lazy"')
    expect(cover).toContain('decoding="async"')
  })
})
