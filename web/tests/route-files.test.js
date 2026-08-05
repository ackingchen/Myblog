// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const routerSource = readFileSync(new URL('../src/router/index.js', import.meta.url), 'utf8')

describe('route component contract', () => {
  it('installs the global pending-mutation navigation guard before admin navigation', () => {
    expect(routerSource).toContain("import { guardPendingMutationNavigation } from '@/composables/useRequest'")
    expect(routerSource).toContain('router.beforeEach(guardPendingMutationNavigation)')
  })

  it('keeps every aliased lazy route import backed by a source file', () => {
    const imports = [...routerSource.matchAll(/import\(['"]@\/([^'"]+)['"]\)/g)]
      .map((match) => match[1])

    expect(imports.length, 'No aliased lazy route imports were found').toBeGreaterThan(0)

    const missing = [...new Set(imports)]
      .filter((relativePath) => !existsSync(fileURLToPath(new URL(`../src/${relativePath}`, import.meta.url))))
      .sort()

    expect(missing, `Missing route components:\n${missing.join('\n')}`).toEqual([])
  })

  it('does not publish a standalone music page now that the homepage owns playback', () => {
    expect(routerSource).not.toContain("name: 'music'")
    expect(routerSource).not.toContain('MusicView.vue')
    expect(existsSync(resolve(process.cwd(), 'src/views/MusicView.vue'))).toBe(false)
  })
})
