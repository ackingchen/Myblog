import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
const announcementSource = readFileSync(resolve(root, 'src/components/HomeAnnouncement.vue'), 'utf8')
const musicPanelSource = readFileSync(resolve(root, 'src/components/HomeMusicPanel.vue'), 'utf8')

describe('home hero glass transparency', () => {
  it('uses the same softer glass background as the quote card for both hero panels', () => {
    const softerGlassBackground = /background:\s*var\(--glass-bg-2\);/

    expect(announcementSource).toMatch(softerGlassBackground)
    expect(musicPanelSource).toMatch(softerGlassBackground)
  })
})
