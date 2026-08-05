import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import AppSource from './App.vue?raw'

const wallpaperPath = resolve(process.cwd(), 'src/assets/miku-summer.jpg')
const videoPath = resolve(process.cwd(), 'src/assets/summer-anime-girl.mp4')
const styles = readFileSync(resolve(process.cwd(), 'src/styles/main.css'), 'utf8')

describe('site wallpaper', () => {
  it('uses the summer video as the fixed aurora backdrop', () => {
    expect(AppSource).toContain('<div class="aurora" aria-hidden="true">')
    expect(AppSource).toMatch(/<video\s+class="aurora__video"[\s\S]*?autoplay[\s\S]*?muted[\s\S]*?loop[\s\S]*?playsinline[\s\S]*?preload="metadata"/)
    expect(AppSource).toContain(':poster="summerPoster"')
    expect(AppSource).toContain('<source :src="summerWallpaper" type="video/mp4" />')
    expect(styles).toMatch(/\.aurora__video\s*\{[\s\S]*?object-fit:\s*cover/)
    expect(styles).toMatch(/\.aurora::before\s*\{[\s\S]*?linear-gradient/)
    expect(existsSync(wallpaperPath)).toBe(true)
    expect(existsSync(videoPath)).toBe(true)
  })
})
