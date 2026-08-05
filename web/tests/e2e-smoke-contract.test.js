// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const smokePath = resolve(process.cwd(), 'tests/e2e-smoke.mjs')
const helperPath = resolve(process.cwd(), 'tests/e2e-smoke-helpers.mjs')
const smokeSource = readFileSync(smokePath, 'utf8')
const backTopSource = readFileSync(resolve(process.cwd(), 'src/components/BackTop.vue'), 'utf8')
const postEditorSource = readFileSync(resolve(process.cwd(), 'src/views/admin/PostEditor.vue'), 'utf8')

describe('Playwright smoke coverage contract', () => {
  it('walks every page viewport and checks controls for clipping, size and occlusion', async () => {
    expect(existsSync(helperPath), '缺少可单测的整页滚动位置生成器').toBe(true)
    if (!existsSync(helperPath)) return

    const { buildScrollPositions } = await import(pathToFileURL(helperPath).href)
    expect(buildScrollPositions(900, 1000)).toEqual([0])
    expect(buildScrollPositions(2500, 1000)).toEqual([0, 750, 1500])
    expect(buildScrollPositions(3201, 1000)).toEqual([0, 750, 1500, 2201])

    expect(smokeSource).toContain('async function auditFullPage')
    expect(smokeSource).toContain('document.elementFromPoint')
    expect(smokeSource).toContain('legalOccluderSelector')
		expect(smokeSource).toContain('const RESPONSIVE_VIEWPORTS = [')
		for (const width of [375, 414, 768, 1024, 1440]) {
			expect(smokeSource).toContain(`width: ${width},`)
		}

		for (const routeKey of [
			'home', 'posts', 'post-detail', 'moments', 'collection', 'archive',
			'tags', 'links', 'about', 'search', 'not-found', 'admin-login', 'admin-dashboard',
			'admin-posts', 'admin-post-new', 'admin-post-edit', 'admin-moments',
			'admin-collection', 'admin-music', 'admin-media', 'admin-links',
			'admin-comments', 'admin-settings', 'admin-console',
		]) {
			expect(smokeSource).toContain(`key: '${routeKey}'`)
		}

		const matrixSource = smokeSource.slice(
			smokeSource.indexOf('async function auditRouteMatrix'),
			smokeSource.indexOf('async function assertEditorControlsReachable'),
		)
		expect(matrixSource).toContain('for (const viewport of RESPONSIVE_VIEWPORTS)')
		expect(matrixSource).toContain('for (const route of routes)')
		expect(matrixSource).toContain('await auditFullPage(page, label)')
		expect(matrixSource).toContain('await page.screenshot')
		expect(matrixSource).toContain('responsive-${route.key}-${viewport.width}.png')
		expect(matrixSource).not.toContain('.click(')
		expect(smokeSource).toContain('await auditRouteMatrix(page, publicAuditRoutes, checks)')
		expect(smokeSource).toContain('await auditRouteMatrix(page, LOGIN_AUDIT_ROUTES, checks)')
		expect(smokeSource).toContain('await auditRouteMatrix(page, adminAuditRoutes, checks)')

		const drawerCloseFlow = smokeSource.slice(
			smokeSource.indexOf("await page.keyboard.press('Escape')"),
      smokeSource.indexOf("await auditFullPage(page, '移动 Dashboard 375px')"),
    )
    expect(drawerCloseFlow).toContain("page.locator('.admin-drawer-backdrop').waitFor({ state: 'detached' })")
  })

  it('keeps the generic occlusion audit strict and gives the editor actions a non-overlapping sticky rail', () => {
    const auditSource = smokeSource.slice(
      smokeSource.indexOf('async function auditViewport'),
      smokeSource.indexOf('async function auditFullPage'),
    )
    const legalSelectorSource = auditSource.slice(
      auditSource.indexOf('const legalOccluderSelector'),
      auditSource.indexOf("].join(',')") + "].join(',')".length,
    )
    expect(legalSelectorSource).not.toContain("'.post-editor-actions'")
    expect(auditSource).not.toContain('post-editor-actions')
    expect(auditSource).not.toContain('post-editor-form')
    expect(auditSource).not.toContain('coveringEditorActions')

    const baseActionsSource = postEditorSource.slice(
      postEditorSource.indexOf('.post-editor-actions {'),
      postEditorSource.indexOf('.post-editor-actions p'),
    )
    expect(baseActionsSource).not.toContain('position: sticky')
    expect(baseActionsSource).not.toContain('bottom:')

    const stickyRailSource = postEditorSource.slice(
      postEditorSource.indexOf('@media (min-width: 80rem)'),
    )
    expect(stickyRailSource).toMatch(/\.post-editor-form\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(12rem,\s*14rem\)/)
    expect(stickyRailSource).toMatch(/\.post-editor-error,\s*\.post-editor-workspace,\s*\.post-editor-settings\s*\{\s*grid-column:\s*1;\s*\}/)
    expect(stickyRailSource).toMatch(/\.post-editor-actions\s*\{[\s\S]*?grid-column:\s*2;[\s\S]*?position:\s*sticky;[\s\S]*?top:\s*1rem;/)

    const reachabilitySource = smokeSource.slice(
      smokeSource.indexOf('async function assertEditorControlsReachable'),
      smokeSource.indexOf('async function run'),
    )
    expect(reachabilitySource).toContain('scrollIntoViewIfNeeded')
    expect(reachabilitySource).toContain("element.scrollIntoView({ block: 'center', inline: 'nearest' })")
    expect(reachabilitySource).toContain('requestAnimationFrame')
    expect(reachabilitySource).toContain('document.elementFromPoint')
    for (const selector of [
      '[data-field="title"]',
      '[data-field="content"]',
      '[data-field="tags"]',
      '[data-field="category"]',
      '[data-field="excerpt"]',
      '[data-field="cover"]',
      '[data-field="slug"]',
      '[data-field="status"]',
      '#post-pinned',
      '[data-action="save-draft"]',
      '[data-action="publish-post"]',
    ]) {
      expect(reachabilitySource).toContain(selector)
    }

    const editorFlow = smokeSource.slice(
      smokeSource.indexOf("await goto(page, '/admin/posts/new'"),
      smokeSource.indexOf("checks.push('新建与编辑草稿')"),
    )
    expect(editorFlow).toContain('await assertEditorControlsReachable(page)')
  })

  it('keeps instant scrolling active through the editor hit test and restores it in finally', () => {
    const reachabilitySource = smokeSource.slice(
      smokeSource.indexOf('async function assertEditorControlsReachable'),
      smokeSource.indexOf('async function run'),
    )
    const tryIndex = reachabilitySource.indexOf('try {')
    const scrollIndex = reachabilitySource.indexOf("element.scrollIntoView({ block: 'center', inline: 'nearest' })")
    const rafIndex = reachabilitySource.indexOf('requestAnimationFrame')
    const hitTestIndex = reachabilitySource.indexOf('document.elementFromPoint')
    const finallyIndex = reachabilitySource.indexOf('} finally {')
    const restoreIndex = reachabilitySource.indexOf('root.style.scrollBehavior = previousScrollBehavior')

    expect(tryIndex).toBeGreaterThanOrEqual(0)
    expect(scrollIndex).toBeGreaterThan(tryIndex)
    expect(rafIndex).toBeGreaterThan(scrollIndex)
    expect(hitTestIndex).toBeGreaterThan(rafIndex)
    expect(finallyIndex).toBeGreaterThan(hitTestIndex)
    expect(restoreIndex).toBeGreaterThan(finallyIndex)
  })

  it('plays deterministic audio and keeps the engaged player safe after navigation', async () => {
    const helpers = await import(pathToFileURL(helperPath).href)
    expect(typeof helpers.createSilentWav).toBe('function')
    if (typeof helpers.createSilentWav !== 'function') return

    const wav = helpers.createSilentWav()
    expect(Buffer.isBuffer(wav)).toBe(true)
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF')
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE')
    expect(wav.length).toBeGreaterThan(44)

    expect(smokeSource).toContain("request.resourceType() === 'media'")
    expect(smokeSource).toContain('await firstHomeTrackPlay.click()')
    expect(smokeSource).toContain("page.locator('.player .title')")
    expect(smokeSource).toContain("page.locator('.player .ctl.main')")
    expect(smokeSource).toContain("page.locator('.player-safe-area')")
    expect(smokeSource).toContain("await auditFullPage(page, '播放器 engaged 首页 375px')")

    const musicFlow = smokeSource.slice(
      smokeSource.indexOf('await firstHomeTrackPlay.click()'),
      smokeSource.indexOf("checks.push('音乐真实播放与跨页播放器')"),
    )
    expect(musicFlow).not.toContain("await goto(page, '/', '#home-title')")
    expect(musicFlow).toContain("page.locator('a.brand[href=\"/\"]')")
  })

  it('stubs external endpoints and never suppresses browser failures by URL', () => {
    expect(smokeSource).not.toContain('isAllowedExternalFailure')
    expect(smokeSource).toContain("context.route('**/api/external/hitokoto'")
    expect(smokeSource).toContain("context.route('**/api/external/bangumi**'")
    expect(smokeSource).toContain("await goto(page, '/admin/collection'")
    expect(smokeSource).toContain("page.locator('#bangumi-query')")
    expect(smokeSource).toContain("page.locator('[data-bangumi-id=\"20260728\"]')")
    expect(smokeSource).not.toMatch(/runtimeFailures[^\n]*isAllowedExternalFailure/)
  })

  it('waits for the uploaded media preview to finish before requesting deletion', () => {
    const mediaFlow = smokeSource.slice(
      smokeSource.indexOf("await goto(page, '/admin/media'"),
      smokeSource.indexOf("checks.push('媒体上传与删除')"),
    )
    const previewIndex = mediaFlow.indexOf("mediaCard.locator('.media-card__preview img')")
    const decodeIndex = mediaFlow.indexOf('image.decode()')
    const deleteIndex = mediaFlow.indexOf("mediaCard.locator('[data-action=\"request-delete-media\"]')")

    expect(previewIndex).toBeGreaterThanOrEqual(0)
    expect(decodeIndex).toBeGreaterThan(previewIndex)
    expect(deleteIndex).toBeGreaterThan(decodeIndex)
  })

  it('keeps the fixed back-to-top control at least 44px wide and tall', () => {
    const size = backTopSource.match(/\.back-top\s*\{[\s\S]*?width:\s*([\d.]+)rem;\s*height:\s*([\d.]+)rem;/)
    expect(size, '无法读取 back-top 的 rem 尺寸').not.toBeNull()
    expect(Number(size?.[1])).toBeGreaterThanOrEqual(2.75)
    expect(Number(size?.[2])).toBeGreaterThanOrEqual(2.75)
  })
})
