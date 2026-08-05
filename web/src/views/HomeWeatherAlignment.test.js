import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = readFileSync(resolve(process.cwd(), 'src/views/HomeView.vue'), 'utf8')

describe('home weather alignment', () => {
  it('aligns the visible weather location with the hero eyebrow on desktop', () => {
    expect(source).toMatch(/@media\s*\(min-width:\s*48rem\)\s*\{[\s\S]*?\.home-hero__weather\s*\{[\s\S]*?padding-top:\s*calc\(2\.5rem\s*-\s*\.15rem\);/)
  })
})
