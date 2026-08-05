import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = readFileSync(resolve(process.cwd(), 'src/components/HomeWeatherPanel.vue'), 'utf8')

describe('HomeWeatherPanel visual hierarchy', () => {
  it('keeps the condition and daily range together while giving weather details readable type', () => {
    expect(source).toContain('home-weather-panel__condition-row')
    expect(source).toMatch(/\.home-weather-panel__details dt\s*\{[\s\S]*?font-size:\s*\.875rem/)
    expect(source).toMatch(/\.home-weather-panel__details dd\s*\{[\s\S]*?font-size:\s*1rem/)
  })

  it('uses deep blue copy in light mode and white copy in dark mode', () => {
    expect(source).toMatch(/--weather-ink:\s*#083b77;/)
    expect(source).toMatch(/html\[data-theme="dark"\]\s+\.home-weather-panel\s*\{[\s\S]*?--weather-ink:\s*#f8fbff;/)
  })

  it('keeps weather typography free of glow effects', () => {
    expect(source).not.toMatch(/text-shadow\s*:/)
    expect(source).not.toContain('--weather-shadow')
  })
})
