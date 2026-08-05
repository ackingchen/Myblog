// @vitest-environment node

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../vite.config'
import vitestConfig from '../vitest.config'
import e2eConfig from './vite.e2e.config'

describe('Vite 8 configuration', () => {
  it('keeps production output in the Go public directory without custom Rolldown groups', () => {
    expect(viteConfig.build.rollupOptions).toBeUndefined()
    expect(viteConfig.build.outDir).toBe('../server/public')
    expect(viteConfig.build.emptyOutDir).toBe(true)
    expect(viteConfig.build.rolldownOptions).toBeUndefined()
  })

  it('reuses the Vite configuration in Vitest and declares the supported Node range', () => {
    const packageJson = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'))

    expect(vitestConfig.server.port).toBe(viteConfig.server.port)
    expect(vitestConfig.resolve.alias).toEqual(viteConfig.resolve.alias)
    expect(packageJson.engines.node).toBe('^20.19.0 || >=22.12.0')
		expect(packageJson.scripts.prebuild).toBe('node scripts/clean-public.mjs')
  })

	it('uses Chinese blog metadata in the HTML scaffold', () => {
		const indexSource = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')

		expect(indexSource).toMatch(/<html\s+lang=["']zh-CN["']/)
		expect(indexSource).toContain('<title>不辍 | 个人博客</title>')
	})

  it('isolates browser QA on the dedicated frontend and backend ports', () => {
    expect(viteConfig.server.port).toBe(5173)
    expect(viteConfig.server.proxy['/api'].target).toBe('http://127.0.0.1:8090')
    expect(viteConfig.server.proxy['/uploads'].target).toBe('http://127.0.0.1:8090')

    expect(e2eConfig.server.host).toBe('127.0.0.1')
    expect(e2eConfig.server.port).toBe(15173)
    expect(e2eConfig.server.strictPort).toBe(true)
    expect(e2eConfig.cacheDir).toBe('node_modules/.vite-e2e')
    expect(e2eConfig.optimizeDeps.include).toEqual(expect.arrayContaining([
      'markdown-it',
      'highlight.js/lib/core',
      'highlight.js/lib/languages/javascript',
      'highlight.js/lib/languages/json',
      'highlight.js/lib/languages/markdown',
    ]))
    expect(e2eConfig.server.proxy['/api'].target).toBe('http://127.0.0.1:18090')
    expect(e2eConfig.server.proxy['/uploads'].target).toBe('http://127.0.0.1:18090')
  })

  it('loads Highlight.js core with explicit grammars instead of bundling every language', () => {
    const markdownSource = readFileSync(resolve(process.cwd(), 'src/utils/markdown.js'), 'utf8')

    expect(markdownSource).toContain("from 'highlight.js/lib/core'")
    expect(markdownSource).not.toMatch(/from ['"]highlight\.js['"]/)
    for (const language of ['javascript', 'typescript', 'json', 'xml', 'css', 'bash', 'go', 'sql', 'python']) {
      expect(markdownSource).toContain(`registerLanguage('${language}'`)
    }
  })
})
