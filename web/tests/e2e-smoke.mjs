import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildScrollPositions, createSilentWav } from './e2e-smoke-helpers.mjs'

const require = createRequire(import.meta.url)
const testsDir = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(testsDir, '..')
const baseURL = (process.env.BASE_URL || 'http://127.0.0.1:15173').replace(/\/$/, '')
const adminUser = process.env.E2E_ADMIN_USER || ''
const adminPass = process.env.E2E_ADMIN_PASS || ''
const screenshotDir = path.resolve(process.env.SCREENSHOT_DIR || path.join(testsDir, 'screenshots'))
const suffix = process.env.E2E_SUFFIX || 'local'
const RESPONSIVE_VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 414, height: 896 },
  { width: 768, height: 1024 },
  { width: 1024, height: 900 },
  { width: 1440, height: 1000 },
]
const PUBLIC_AUDIT_ROUTES = [
  { key: 'home', path: '/', ready: '.home-posts .card', label: '首页' },
  { key: 'posts', path: '/posts', ready: '.posts-page', label: '文章列表' },
  { key: 'post-detail', path: null, ready: '.post-detail-page', label: '文章详情' },
  { key: 'moments', path: '/moments', ready: '.moments-page', label: '碎碎念' },
  { key: 'collection', path: '/collection', ready: '.collection-page', label: '在追' },
  { key: 'archive', path: '/archive', ready: '.archive-page', label: '归档' },
  { key: 'tags', path: '/tags', ready: '.tags-page', label: '标签' },
  { key: 'links', path: '/links', ready: '.links-page', label: '友链' },
  { key: 'about', path: '/about', ready: '.about-page', label: '关于' },
  { key: 'search', path: '/search', ready: '.search-page', label: '搜索' },
  { key: 'not-found', path: '/task8-responsive-not-found', ready: '.not-found-page', label: '未找到' },
]
const LOGIN_AUDIT_ROUTES = [
  { key: 'admin-login', path: '/admin/login', ready: '.admin-login', label: '后台登录' },
]
const ADMIN_AUDIT_ROUTES = [
  { key: 'admin-dashboard', path: '/admin', ready: '.dashboard-page', label: '后台数据台' },
  { key: 'admin-posts', path: '/admin/posts', ready: '.posts-admin-page', label: '后台文章' },
  { key: 'admin-post-new', path: '/admin/posts/new', ready: '.post-editor-page', label: '后台新建文章' },
  { key: 'admin-post-edit', path: null, ready: '.post-editor-page', label: '后台编辑文章' },
  { key: 'admin-moments', path: '/admin/moments', ready: '.moments-admin', label: '后台碎碎念' },
  { key: 'admin-collection', path: '/admin/collection', ready: '.collection-admin', label: '后台在追' },
  { key: 'admin-music', path: '/admin/music', ready: '.music-admin', label: '后台音乐' },
  { key: 'admin-media', path: '/admin/media', ready: '.media-admin', label: '后台媒体' },
  { key: 'admin-links', path: '/admin/links', ready: '.links-admin', label: '后台友链' },
  { key: 'admin-comments', path: '/admin/comments', ready: '.comments-admin', label: '后台留言' },
  { key: 'admin-settings', path: '/admin/settings', ready: '.settings-admin', label: '后台设置' },
  { key: 'admin-console', path: '/admin/console', ready: '.console-view', label: '后台控制台' },
]

function loadPlaywright() {
  const roots = [
    process.env.PLAYWRIGHT_NODE_MODULES,
    process.env.NODE_PATH,
    path.join(webRoot, 'node_modules'),
  ].filter(Boolean)

  for (const rootList of roots) {
    for (const root of rootList.split(path.delimiter)) {
      const candidate = path.join(root, 'playwright')
      if (existsSync(candidate)) return require(candidate)
    }
  }
  throw new Error('找不到 Playwright；请设置 PLAYWRIGHT_NODE_MODULES 或 NODE_PATH。')
}

const { chromium } = loadPlaywright()
mkdirSync(screenshotDir, { recursive: true })

async function goto(page, pathname, readySelector) {
  const response = await page.goto(`${baseURL}${pathname}`, { waitUntil: 'domcontentloaded' })
  assert(response, `没有收到 ${pathname} 的文档响应`)
  assert(response.status() < 400, `${pathname} 返回 HTTP ${response.status()}`)
  if (readySelector) await page.locator(readySelector).first().waitFor({ state: 'visible' })
}

async function auditViewport(page, label) {
  const legalOccluderSelector = [
    'label',
    '.player',
    '.dock',
    '.playlist',
    '#admin-sidebar',
    '.nav',
  ].join(',')
  const result = await page.evaluate(({ legalOccluderSelector }) => {
    const visible = (element) => {
      if (element.closest('[hidden], [aria-hidden="true"], [inert]')) return false
      const style = getComputedStyle(element)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
        && rect.bottom > 0 && rect.right > 0
        && rect.top < innerHeight && rect.left < innerWidth
    }
    const describe = (element) => ({
      tag: element.tagName.toLowerCase(),
      id: element.id || '',
      className: String(element.className || '').slice(0, 100),
      text: String(element.getAttribute('aria-label') || element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90),
    })

    const controlSelector = [
      'button',
      'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])',
      'select',
      'textarea',
      'a.btn',
      'a.tool',
      'a.nav-item',
      '[role="button"]',
      '[data-action]',
    ].join(',')
    const controls = [...document.querySelectorAll(controlSelector)]
    const smallTargets = controls
      .filter(visible)
      .map((element) => ({ element, rect: element.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width < 43.5 || rect.height < 43.5)
      .map(({ element, rect }) => ({ ...describe(element), width: rect.width, height: rect.height }))

    const clippedControls = [...document.querySelectorAll('button, a.btn, a.tool, a.nav-item, .chip, [role="button"]')]
      .filter(visible)
      .filter((element) => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1)
      .map((element) => ({
        ...describe(element),
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
      }))

    const occludedControls = controls
      .filter(visible)
      .map((element) => {
        const rect = element.getBoundingClientRect()
        const centerX = rect.left + rect.width / 2
        const centerY = rect.top + rect.height / 2
        if (centerX < 0 || centerX >= innerWidth || centerY < 0 || centerY >= innerHeight) return null
        const topElement = document.elementFromPoint(centerX, centerY)
        if (topElement && (topElement === element || element.contains(topElement))) return null
        if (topElement?.matches(legalOccluderSelector) && topElement.contains(element)) return null
        return {
          ...describe(element),
          centerX,
          centerY,
          covering: topElement ? describe(topElement) : null,
        }
      })
      .filter(Boolean)

    const scrollWidth = Math.max(
      document.documentElement.scrollWidth,
      document.body?.scrollWidth || 0,
    )
    return { innerWidth, scrollWidth, smallTargets, clippedControls, occludedControls }
  }, { legalOccluderSelector })

  assert(result.scrollWidth <= result.innerWidth + 1,
    `${label} 横向溢出：scrollWidth=${result.scrollWidth}, innerWidth=${result.innerWidth}`)
  assert.deepEqual(result.smallTargets, [], `${label} 存在小于 44px 的可见控件：${JSON.stringify(result.smallTargets.slice(0, 8))}`)
  assert.deepEqual(result.clippedControls, [], `${label} 存在文字横向裁剪控件：${JSON.stringify(result.clippedControls.slice(0, 8))}`)
  assert.deepEqual(result.occludedControls, [], `${label} 存在中心点被遮挡的控件：${JSON.stringify(result.occludedControls.slice(0, 8))}`)
  return result
}

async function auditFullPage(page, label) {
  const originalScrollY = await page.evaluate(() => window.scrollY)
  try {
    const metrics = await page.evaluate(() => ({
      scrollHeight: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0),
      viewportHeight: window.innerHeight,
    }))
    const positions = buildScrollPositions(metrics.scrollHeight, metrics.viewportHeight)
    const results = []
    for (const scrollY of positions) {
      await page.evaluate((top) => window.scrollTo(0, top), scrollY)
      await page.waitForFunction((top) => (
        Math.abs(window.scrollY - top) <= 1
        || window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
      ), scrollY)
      results.push(await auditViewport(page, `${label} @ ${scrollY}px`))
    }
    return results
  } finally {
    await page.evaluate((top) => window.scrollTo(0, top), originalScrollY)
    await page.waitForFunction((top) => Math.abs(window.scrollY - top) <= 1, originalScrollY)
  }
}

async function auditRouteMatrix(page, routes, checks) {
  const matrixDeadline = Date.now() + Math.max(60_000, routes.length * RESPONSIVE_VIEWPORTS.length * 8_000)
  for (const viewport of RESPONSIVE_VIEWPORTS) {
    await page.setViewportSize(viewport)
    for (const route of routes) {
      assert(Date.now() < matrixDeadline, `响应式审计超出有界运行时间：${route.key} ${viewport.width}px`)
      await goto(page, route.path, route.ready)
      await page.waitForLoadState('networkidle')
      const label = `${route.label} ${viewport.width}px`
      await auditFullPage(page, label)
      await page.screenshot({
        path: path.join(screenshotDir, `responsive-${route.key}-${viewport.width}.png`),
        fullPage: true,
      })
      checks.push(`响应式 ${route.key} ${viewport.width}px`)
    }
  }
}

async function assertEditorControlsReachable(page) {
  const controls = [
    ['标题', '[data-field="title"]'],
    ['正文', '[data-field="content"]'],
    ['标签', '[data-field="tags"]'],
    ['栏目', '[data-field="category"]'],
    ['摘要', '[data-field="excerpt"]'],
    ['封面地址', '[data-field="cover"]'],
    ['链接别名', '[data-field="slug"]'],
    ['当前状态', '[data-field="status"]'],
    ['置顶文章', '#post-pinned'],
    ['保存草稿', '[data-action="save-draft"]'],
    ['发布文章', '[data-action="publish-post"]'],
  ]

  for (const [label, selector] of controls) {
    const control = page.locator(selector).first()
    await control.waitFor({ state: 'visible' })
    await control.scrollIntoViewIfNeeded()
    const reachability = await control.evaluate(async (element) => {
      // The app's smooth document scrolling can leave controls under the sticky save bar during the hit test.
      const root = document.documentElement
      const previousScrollBehavior = root.style.scrollBehavior
      root.style.scrollBehavior = 'auto'
      try {
        element.scrollIntoView({ block: 'center', inline: 'nearest' })
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const rect = element.getBoundingClientRect()
        const centerX = rect.left + rect.width / 2
        const centerY = rect.top + rect.height / 2
        const inViewport = centerX >= 0 && centerX < innerWidth && centerY >= 0 && centerY < innerHeight
        const topElement = inViewport ? document.elementFromPoint(centerX, centerY) : null
        const coveringEditorActions = topElement?.closest('.post-editor-actions')
        return {
          inViewport,
          hit: Boolean(topElement && (topElement === element || element.contains(topElement))),
          coveredByActions: Boolean(coveringEditorActions && !coveringEditorActions.contains(element)),
          centerX,
          centerY,
          topElement: topElement ? {
            tag: topElement.tagName.toLowerCase(),
            id: topElement.id || '',
            className: String(topElement.className || '').slice(0, 100),
          } : null,
        }
      } finally {
        root.style.scrollBehavior = previousScrollBehavior
      }
    })
    assert.equal(reachability.inViewport, true, `编辑器${label}中心点不在视口内：${JSON.stringify(reachability)}`)
    assert.equal(reachability.coveredByActions, false, `编辑器${label}被操作栏遮挡：${JSON.stringify(reachability)}`)
    assert.equal(reachability.hit, true, `编辑器${label}中心点不可点击：${JSON.stringify(reachability)}`)
  }
}

async function run() {
  assert(adminUser, '缺少 E2E_ADMIN_USER')
  assert(adminPass, '缺少 E2E_ADMIN_PASS')

  const runtimeFailures = []
  const checks = []
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const deterministicAudio = createSilentWav()
  await context.route('**/*', async (route) => {
    const request = route.request()
    if (request.resourceType() === 'media') {
      await route.fulfill({
        status: 200,
        contentType: 'audio/wav',
        headers: { 'cache-control': 'no-store' },
        body: deterministicAudio,
      })
      return
    }
    await route.continue()
  })
  await context.route('**/api/external/hitokoto', (route) => route.fulfill({
    status: 200,
    json: {
      hitokoto: 'E2E 确定性一言：每次滚动都要看见真实页面。',
      from: 'Playwright fixture',
      fallback: false,
    },
  }))
  await context.route('**/api/external/bangumi**', (route) => route.fulfill({
    status: 200,
    json: {
      items: [{
        bangumiId: 20260728,
        title: 'E2E 确定性番剧',
        subtitle: 'Playwright fixture',
        cover: '',
        summary: '由浏览器 route 提供，不依赖外网。',
        airDate: '2026-07-28',
        score: 9.8,
        link: 'https://example.test/e2e-bangumi',
      }],
    },
  }))
  await context.route('**/api/music/playlist', (route) => route.fulfill({
    status: 200,
    json: {
      id: '18144070114',
      name: 'E2E 固定歌单',
      cover: '',
      trackCount: 2,
      tracks: [
        { id: '1001', title: 'E2E 海风', artist: 'Playwright', album: 'Fixture', duration: 180 },
        { id: '1002', title: 'E2E 夜航', artist: 'Playwright', album: 'Fixture', duration: 200 },
      ],
    },
  }))
  await context.route('**/api/music/songs/*/url', (route) => route.fulfill({
    status: 200,
    json: { url: 'https://media.example.test/fixed-playlist.wav' },
  }))
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)

  page.on('pageerror', (error) => runtimeFailures.push(`pageerror: ${error.stack || error.message}`))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const location = message.location()?.url || ''
    runtimeFailures.push(`console error: ${message.text()} @ ${location || page.url()}`)
  })
  page.on('requestfailed', (request) => {
    runtimeFailures.push(`request failed: ${request.method()} ${request.url()} (${request.failure()?.errorText || 'unknown'})`)
  })
  page.on('response', (response) => {
    if (response.status() < 400) return
    runtimeFailures.push(`HTTP ${response.status()}: ${response.url()}`)
  })

  try {
    await goto(page, '/', '#home-title')
    await page.locator('.home-posts .card').first().waitFor({ state: 'visible' })
    await page.locator('.home-quote blockquote').waitFor({ state: 'visible' })
    assert.match(await page.locator('.home-quote blockquote').innerText(), /E2E 确定性一言/, '首页未消费确定性一言响应')
    assert.equal(await page.locator('.player').count(), 0, '尚未播放时固定播放器不应遮住首页内容')
    const articleHref = await page.locator('a[href^="/post/"]').first().getAttribute('href')
    assert(articleHref, '首页没有可进入的文章链接')
    checks.push('首页')

    await goto(page, articleHref, '.post-detail__header h1')
    assert((await page.locator('h1').first().innerText()).trim(), '文章详情标题为空')
    checks.push('文章详情')

    await goto(page, '/search', '#public-search')
    await page.locator('#public-search').fill('Vue')
    await Promise.all([
      page.waitForURL((url) => url.pathname === '/search' && url.searchParams.get('q') === 'Vue'),
      page.getByRole('button', { name: '搜索', exact: true }).click(),
    ])
    await page.locator('.search-results .card').first().waitFor({ state: 'visible' })
    checks.push('搜索')

    await goto(page, '/collection', '.collection-page')
    await page.locator('.collection-grid').first().waitFor({ state: 'visible' })
    assert(await page.locator('.collection-grid > *').count(), '收藏页没有种子条目')
    checks.push('收藏')

		const publicAuditRoutes = PUBLIC_AUDIT_ROUTES.map((route) => (
			route.key === 'post-detail' ? { ...route, path: articleHref } : route
		))
		await auditRouteMatrix(page, publicAuditRoutes, checks)

    await page.setViewportSize({ width: 375, height: 812 })
    await goto(page, '/', '#home-title')
    const publicMenu = page.getByRole('button', { name: '菜单' })
    await publicMenu.click()
    assert.equal(await publicMenu.getAttribute('aria-expanded'), 'true', '前台移动菜单未设置 aria-expanded=true')
    await page.locator('.nav.open a[href="/collection"]').click()
    await page.waitForURL((url) => url.pathname === '/collection')
    checks.push('前台响应式导航')

    await page.setViewportSize({ width: 375, height: 812 })
    await goto(page, '/', '[data-home-music-panel]')
    const firstHomeTrack = page.locator('.home-music-panel__track').first()
    const firstTrackTitle = (await firstHomeTrack.locator('strong').innerText()).trim()
    const firstHomeTrackPlay = firstHomeTrack.getByRole('button', { name: /^播放 / })
    await firstHomeTrackPlay.waitFor({ state: 'visible' })
    await firstHomeTrackPlay.click()
    await page.locator('.player').waitFor({ state: 'visible' })
    assert.equal((await page.locator('.player .title').innerText()).trim(), firstTrackTitle, '播放器当前曲名未同步')
    await page.locator('.player .ctl.main[title="暂停"]').waitFor({ state: 'visible' })
    await page.locator('.player .ctl.main').waitFor({ state: 'visible' })
    await page.locator('.player [role="slider"][aria-label="播放进度"]').waitFor({ state: 'visible' })

    await Promise.all([
      page.waitForURL((url) => url.pathname === '/'),
      page.locator('a.brand[href="/"]').click(),
    ])
    await page.locator('#home-title').waitFor({ state: 'visible' })
    await page.locator('.player').waitFor({ state: 'visible' })
    await page.locator('.player-safe-area').waitFor({ state: 'visible' })
    await auditFullPage(page, '播放器 engaged 首页 375px')
    checks.push('音乐真实播放与跨页播放器')

		await auditRouteMatrix(page, LOGIN_AUDIT_ROUTES, checks)
    await page.setViewportSize({ width: 375, height: 812 })
    await goto(page, '/admin', 'input[name="username"]')
    assert(new URL(page.url()).pathname === '/admin/login', '未登录访问后台没有跳到登录页')
    await page.locator('input[name="username"]').fill(adminUser)
    await page.locator('input[name="password"]').fill(adminPass)
    await Promise.all([
      page.waitForURL((url) => url.pathname === '/admin'),
      page.getByRole('button', { name: '进入后台' }).click(),
    ])
    await page.getByRole('heading', { name: '编辑部仪表盘', exact: true }).waitFor({ state: 'visible' })
    checks.push('登录与 Dashboard')

		await goto(page, '/admin/posts', '.posts-admin-page')
		const firstPostEditHref = await page.locator('a[href^="/admin/posts/"][href$="/edit"]').first().getAttribute('href')
		assert(firstPostEditHref, '后台文章列表没有可审计的编辑链接')
		const adminAuditRoutes = ADMIN_AUDIT_ROUTES.map((route) => (
			route.key === 'admin-post-edit' ? { ...route, path: firstPostEditHref } : route
		))
		await auditRouteMatrix(page, adminAuditRoutes, checks)
		await page.setViewportSize({ width: 375, height: 812 })
		await goto(page, '/admin', '.dashboard-page')

    const drawerToggle = page.locator('[data-action="toggle-admin-drawer"]')
    await drawerToggle.click()
    const drawer = page.locator('#admin-sidebar')
    await drawer.waitFor({ state: 'visible' })
    assert.equal(await drawer.getAttribute('role'), 'dialog', '移动后台抽屉缺少 dialog role')
    assert.equal(await drawer.getAttribute('aria-modal'), 'true', '移动后台抽屉缺少 aria-modal=true')
    assert(await drawer.evaluate((element) => element.contains(document.activeElement)), '打开后台抽屉后焦点未进入抽屉')
    assert(await page.locator('#admin-main').evaluate((element) => element.hasAttribute('inert')), '抽屉打开时主内容未 inert')
    await page.keyboard.press('Escape')
    assert.equal(await drawerToggle.getAttribute('aria-expanded'), 'false', 'Escape 未关闭后台抽屉')
    assert(await drawerToggle.evaluate((element) => element === document.activeElement), 'Escape 关闭后焦点未回到菜单按钮')
    await page.locator('.admin-drawer-backdrop').waitFor({ state: 'detached' })
    await auditFullPage(page, '移动 Dashboard 375px')
    checks.push('后台移动抽屉')

		await page.setViewportSize({ width: 1440, height: 1000 })
    await goto(page, '/admin/collection', '[data-form="collection"]')
    const bangumiQuery = page.locator('#bangumi-query')
    await bangumiQuery.fill('确定性番剧')
    const bangumiResult = page.locator('[data-bangumi-id="20260728"]')
    await bangumiResult.waitFor({ state: 'visible' })
    assert.match(await bangumiResult.innerText(), /E2E 确定性番剧/, '在追编辑台未消费确定性 Bangumi 响应')
    await bangumiResult.click()
    assert.equal(await page.locator('[data-form="collection"] [name="title"]').inputValue(), 'E2E 确定性番剧')
    checks.push('外部端点确定性响应')

    await goto(page, '/admin/posts', '.posts-admin-page, .posts-admin')
    await page.getByRole('link', { name: '新建文章', exact: true }).first().waitFor({ state: 'visible' })
    checks.push('文章列表')

    await goto(page, '/admin/posts/new', '[data-field="title"]')
    const draftTitle = `E2E 草稿 ${suffix}`
    await page.locator('[data-field="title"]').fill(draftTitle)
    await page.locator('[data-field="content"]').fill('# E2E 预览\n\n这是隔离数据库中的浏览器回归草稿。')
    await page.locator('[data-field="tags"]').fill('E2E, Playwright')
    await page.locator('[data-field="category"]').fill('测试')
    await page.locator('[data-editor-preview]').getByText('这是隔离数据库中的浏览器回归草稿。').waitFor({ state: 'visible' })
    await auditFullPage(page, '桌面编辑器 1440px')
    await assertEditorControlsReachable(page)
    await page.screenshot({ path: path.join(screenshotDir, 'admin-editor-1440.png'), fullPage: true })
    await page.locator('.post-editor-check').scrollIntoViewIfNeeded()
    const editorOverlap = await page.evaluate(() => {
      const actions = document.querySelector('.post-editor-actions')?.getBoundingClientRect()
      const lastControlElement = document.querySelector('.post-editor-check')
      const lastControl = lastControlElement?.getBoundingClientRect()
      if (!actions || !lastControl || !lastControlElement) return { overlap: true, reason: 'missing editor geometry' }
      const overlap = Math.min(actions.bottom, lastControl.bottom) - Math.max(actions.top, lastControl.top)
      const centerX = lastControl.left + lastControl.width / 2
      const centerY = lastControl.top + lastControl.height / 2
      const topElement = document.elementFromPoint(centerX, centerY)
      return {
        overlap: overlap > 1 || !lastControlElement.contains(topElement),
        actions,
        lastControl,
        topElement: topElement?.className || topElement?.tagName || '',
      }
    })
    assert.equal(editorOverlap.overlap, false, `编辑器滚动到底时操作栏遮住最后控件：${JSON.stringify(editorOverlap)}`)
    await page.screenshot({ path: path.join(screenshotDir, 'admin-editor-bottom-1440.png') })
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/admin/posts') && response.request().method() === 'POST' && response.ok()),
      page.locator('[data-action="save-draft"]').click(),
    ])
    await page.waitForURL(/\/admin\/posts\/\d+\/edit$/)
    await page.locator('[data-field="subtitle"]').fill('已通过编辑页更新')
    await Promise.all([
      page.waitForResponse((response) => /\/api\/admin\/posts\/\d+$/.test(new URL(response.url()).pathname) && response.request().method() === 'PUT' && response.ok()),
      page.locator('[data-action="save-draft"]').click(),
    ])
    await page.getByText('内容已同步', { exact: true }).waitFor({ state: 'visible' })
    checks.push('新建与编辑草稿')

    await goto(page, '/admin/media', '[data-input="media-file"]')
    const heroPath = path.join(webRoot, 'src', 'assets', 'hero.png')
    assert(existsSync(heroPath), `媒体冒烟文件不存在：${heroPath}`)
    await page.locator('[data-input="media-file"]').setInputFiles(heroPath)
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/admin/media') && response.request().method() === 'POST' && response.ok()),
      page.locator('[data-action="upload-media"]').click(),
    ])
    const mediaCard = page.locator('.media-card').filter({ hasText: 'hero.png' }).first()
    await mediaCard.waitFor({ state: 'visible' })
    const mediaPreview = mediaCard.locator('.media-card__preview img')
    await mediaPreview.waitFor({ state: 'visible' })
    await mediaPreview.scrollIntoViewIfNeeded()
    await mediaPreview.evaluate((image) => image.decode())
    await mediaCard.locator('[data-action="request-delete-media"]').click()
    await Promise.all([
      page.waitForResponse((response) => /\/api\/admin\/media\/\d+$/.test(new URL(response.url()).pathname) && response.request().method() === 'DELETE' && response.ok()),
      page.locator('[data-action="confirm-delete-media"]').click(),
    ])
    await mediaCard.waitFor({ state: 'detached' })
    checks.push('媒体上传与删除')

    await goto(page, '/admin/settings', 'form[data-form="settings"]')
    const subtitleInput = page.locator('[name="site_subtitle"]')
    const originalSubtitle = await subtitleInput.inputValue()
    await subtitleInput.fill(`${originalSubtitle} · E2E`)
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/admin/settings') && response.request().method() === 'PUT' && response.ok()),
      page.locator('[data-action="save-settings"]').click(),
    ])
    await subtitleInput.fill(originalSubtitle)
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/admin/settings') && response.request().method() === 'PUT' && response.ok()),
      page.locator('[data-action="save-settings"]').click(),
    ])
    checks.push('设置读取与保存')

    await Promise.all([
      page.waitForURL((url) => url.pathname === '/admin/login'),
      page.locator('[data-action="logout"]').click(),
    ])
    assert.equal(await page.evaluate(() => localStorage.getItem('buchuo.token')), null, '退出登录后 token 仍存在')
    checks.push('退出登录')

    assert.deepEqual(runtimeFailures, [], `浏览器运行时失败：\n${runtimeFailures.join('\n')}`)
    console.log(JSON.stringify({ ok: true, checks, screenshots: screenshotDir }, null, 2))
  } catch (error) {
    await page.screenshot({ path: path.join(screenshotDir, 'failure.png'), fullPage: true }).catch(() => undefined)
    if (runtimeFailures.length) error.message += `\n运行时失败：\n${runtimeFailures.join('\n')}`
    throw error
  } finally {
    await context.close()
    await browser.close()
  }
}

run().catch((error) => {
  console.error(error.stack || error)
  process.exitCode = 1
})
