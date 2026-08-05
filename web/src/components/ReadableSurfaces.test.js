import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import PageHeroSource from './PageHero.vue?raw'
import SectionHeadingSource from './SectionHeading.vue?raw'
import ArchiveViewSource from '@/views/ArchiveView.vue?raw'
import AboutViewSource from '@/views/AboutView.vue?raw'
import LinksViewSource from '@/views/LinksView.vue?raw'
import MomentsViewSource from '@/views/MomentsView.vue?raw'
import NotFoundViewSource from '@/views/NotFoundView.vue?raw'
import PostDetailViewSource from '@/views/PostDetailView.vue?raw'
import PostsViewSource from '@/views/PostsView.vue?raw'
import SearchViewSource from '@/views/SearchView.vue?raw'
import TagsViewSource from '@/views/TagsView.vue?raw'
import HomeMusicPanelSource from './HomeMusicPanel.vue?raw'
import TrackRowSource from './TrackRow.vue?raw'

const mainStyles = readFileSync(resolve(process.cwd(), 'src/styles/main.css'), 'utf8')

describe('wallpaper reading surfaces', () => {
  it('keeps shared title components free of frosted panels while retaining the archive reading surface', () => {
    expect(mainStyles).toMatch(/\.reading-surface\s*\{[\s\S]*?background:\s*var\(--reading-surface-strong\)[\s\S]*?backdrop-filter/s)
    expect(PageHeroSource).not.toMatch(/\.page-hero::before\s*\{/)
    expect(SectionHeadingSource).not.toMatch(/\.section-heading::before\s*\{/)
    expect(PageHeroSource).not.toMatch(/text-shadow:/)
    expect(SectionHeadingSource).not.toMatch(/text-shadow:/)
    expect(ArchiveViewSource).toContain('class="archive-page__content reading-surface"')
  })

  it('puts text that can sit directly over the wallpaper on a reading surface', () => {
    expect(AboutViewSource).toContain('class="about-page__metric-grid reading-surface"')
    expect(MomentsViewSource).toContain('class="moments-page__edition reading-surface"')
    expect(MomentsViewSource).toMatch(/\.moments-timeline__number\s*\{[\s\S]*?background:\s*var\(--reading-surface\)/s)
    expect(PostsViewSource).toContain('class="posts-page__caption reading-surface"')
    expect(SearchViewSource).toContain('class="search-page__summary reading-surface"')
    expect(PostDetailViewSource).toContain('class="post-detail__article reading-surface"')
    expect(PostDetailViewSource).toContain('class="post-detail__section-heading reading-surface"')
  })

  it('anchors desktop moment numbers to a stable timeline track', () => {
    expect(MomentsViewSource).toContain('class="moments-timeline__entry"')
    expect(MomentsViewSource).toContain('class="moments-timeline__card"')
    expect(MomentsViewSource).toMatch(/\.moments-timeline__entry\s*\{\s*display:\s*grid;[\s\S]*?grid-template-columns:\s*3rem minmax\(0,\s*1fr\)/s)
    expect(MomentsViewSource).toMatch(/\.moments-timeline__number\s*\{\s*grid-column:\s*1;[\s\S]*?justify-self:\s*end;/s)
    expect(MomentsViewSource).toMatch(/\.moments-timeline__entry:nth-child\(even\)\s+\.moments-timeline__card\s*\{\s*transform:\s*translateX\(2\.5rem\);/s)
    expect(MomentsViewSource).not.toMatch(/\.moments-timeline__entry:nth-child\(even\)\s+\.moments-timeline__card\s*\{[\s\S]*?margin-left:/s)
    expect(MomentsViewSource).not.toMatch(/\.moments-timeline__entry:nth-child\(3n\)\s+\.moments-timeline__card\s*\{[\s\S]*?margin-right:/s)
  })

  it('uses the darker accent token for supporting text on public reading surfaces', () => {
    const accentTextSources = [
      LinksViewSource,
      MomentsViewSource,
      HomeMusicPanelSource,
      NotFoundViewSource,
      SearchViewSource,
      TagsViewSource,
      TrackRowSource,
    ]

    accentTextSources.forEach((source) => {
      expect(source).not.toMatch(/color:\s*var\(--gold-500\)/)
    })
  })
})
