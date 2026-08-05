import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = readFileSync(resolve(process.cwd(), 'src/styles/main.css'), 'utf8')
const lightTheme = styles.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] || ''
const darkTheme = styles.match(/html\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/)?.[1] || ''

function getColorToken(name, theme = lightTheme) {
  return theme.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1]
}

function luminance(hex) {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)

  return channels
    .map((channel) => (channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4))
    .reduce((total, channel, index) => total + channel * [.2126, .7152, .0722][index], 0)
}

function contrastRatio(foreground, background) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return (light + .05) / (dark + .05)
}

describe('light wallpaper typography', () => {
  it('keeps secondary copy and text accents readable over the bright blue backdrop', () => {
    const brightWallpaperBlue = '#b9dcff'

    expect(contrastRatio(getColorToken('--ink-3'), brightWallpaperBlue)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(getColorToken('--blue-600'), brightWallpaperBlue)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(getColorToken('--gold-600'), brightWallpaperBlue)).toBeGreaterThanOrEqual(4.5)
    expect(styles).toMatch(/\.eyebrow\s*\{[\s\S]*?color:\s*var\(--blue-600\)/)
    expect(styles).toMatch(/\.text-gradient\s*\{[\s\S]*?var\(--blue-700\)[\s\S]*?var\(--gold-600\)/)
  })

  it('clips the animated wallpaper at the root so it cannot create horizontal scrolling', () => {
    expect(styles).toMatch(/html\s*\{[^}]*overflow-x:\s*clip/s)
  })

  it('does not turn the body into a scroll container that breaks sticky UI', () => {
    const bodyRules = styles.match(/body\s*\{([\s\S]*?)\n\}/)?.[1] || ''

    expect(bodyRules).not.toMatch(/overflow(?:-x|-y)?:/)
  })

  it('keeps dark-theme secondary copy comfortably readable on translucent reading surfaces', () => {
    expect(contrastRatio(getColorToken('--ink-3', darkTheme), '#0a172c')).toBeGreaterThanOrEqual(5.5)
  })
})
