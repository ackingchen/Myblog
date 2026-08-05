import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { api, adminApi } from '@/api'
import { useNoticesStore } from '@/stores/notices'
import { usePlayerStore } from '@/stores/player'
import { useSiteStore } from '@/stores/site'
import MediaPicker from '@/components/admin/MediaPicker.vue'
import CollectionAdmin from './CollectionAdmin.vue'
import CommentsAdmin from './CommentsAdmin.vue'
import ConsoleView from './ConsoleView.vue'
import LinksAdmin from './LinksAdmin.vue'
import MediaAdmin from './MediaAdmin.vue'
import MomentsAdmin from './MomentsAdmin.vue'
import MusicAdmin from './MusicAdmin.vue'
import SettingsAdmin from './SettingsAdmin.vue'

vi.mock('@/api', () => ({
  api: {
    moments: vi.fn(),
    collection: vi.fn(),
    links: vi.fn(),
    tracks: vi.fn(),
    musicPlaylist: vi.fn(),
    bangumi: vi.fn(),
  },
  adminApi: {
    comments: vi.fn(),
    deleteComment: vi.fn(),
    createMoment: vi.fn(),
    deleteMoment: vi.fn(),
    createCollection: vi.fn(),
    updateCollection: vi.fn(),
    deleteCollection: vi.fn(),
    createLink: vi.fn(),
    updateLink: vi.fn(),
    deleteLink: vi.fn(),
    createTrack: vi.fn(),
    updateTrack: vi.fn(),
    deleteTrack: vi.fn(),
    musicSession: vi.fn(),
    createMusicQRCode: vi.fn(),
    musicQRCodeStatus: vi.fn(),
    removeMusicSession: vi.fn(),
    media: vi.fn(),
    upload: vi.fn(),
    deleteMedia: vi.fn(),
    settings: vi.fn(),
    updateSettings: vi.fn(),
    changePassword: vi.fn(),
    console: vi.fn(),
    consoleAction: vi.fn(),
  },
}))

const wrappers = []
const stores = []

function deferred() {
  let resolvePromise
  let rejectPromise
  const promise = new Promise((resolve, reject) => {
    resolvePromise = resolve
    rejectPromise = reject
  })
  return { promise, resolve: resolvePromise, reject: rejectPromise }
}

function moment(overrides = {}) {
  return {
    id: 1,
    content: '旧日蓝色便签',
    mood: '晴',
    location: '书房',
    images: ['/uploads/old.jpg'],
    createdAt: '2026-07-28T08:00:00+08:00',
    ...overrides,
  }
}

function collectionItem(overrides = {}) {
  return {
    id: 11,
    kind: 'anime',
    title: '蓝色时期',
    subtitle: 'Blue Period',
    cover: '/uploads/blue.webp',
    status: 'watching',
    rating: 8,
    progress: '8/12',
    comment: '仍在追',
    link: 'https://bgm.tv/subject/1',
    bangumiId: 101,
    pinned: false,
    sort: 2,
    ...overrides,
  }
}

function collectionResponse(items = [collectionItem()], overrides = {}) {
  return {
    items,
    summary: { total: items.length, byKind: { anime: items.length } },
    stats: { total: items.length, done: 0, watching: items.length, rated: items.length, avgRating: 8 },
    kinds: { anime: '番剧', manga: '漫画', game: '游戏', book: '书' },
    statuses: { watching: '在看', done: '看完了', planned: '想看', dropped: '弃了' },
    ...overrides,
  }
}

function track(overrides = {}) {
  return {
    id: 21,
    title: 'Blue Hour',
    artist: 'Aki',
    album: 'Rain Notes',
    cover: '/uploads/blue-hour.webp',
    src: '/uploads/blue-hour.flac',
    duration: 201,
    sort: 3,
    plays: 18,
    ...overrides,
  }
}

function friendLink(overrides = {}) {
  return {
    id: 31,
    name: '海边编辑部',
    url: 'https://friend.example/',
    avatar: '/uploads/friend.webp',
    note: '交换夏日来信',
    sort: 5,
    ...overrides,
  }
}

function media(overrides = {}) {
  return {
    id: 41,
    filename: 'poster.webp',
    original: '夏日海报.webp',
    mime: 'image/webp',
    bytes: 1536,
    url: '/uploads/poster.webp',
    createdAt: '2026-07-28T09:00:00+08:00',
    ...overrides,
  }
}

function comment(overrides = {}) {
  return {
    id: 51,
    postId: 7,
    author: '小蓝',
    website: 'https://reader.example',
    content: '这篇写得真好。',
    parentId: null,
    createdAt: '2026-07-28T10:00:00+08:00',
    post: { title: '蓝金笔记', slug: 'blue-note' },
    ...overrides,
  }
}

function consoleData(overrides = {}) {
  return {
    runtime: {
      go: 'go1.25.0',
      os: 'windows/amd64',
      goroutines: 12,
      allocMB: 18,
      sysMB: 42,
      uptime: 3723,
    },
    database: {
      name: 'blog',
      version: 'MySQL 8.4',
      totalBytes: 1536,
      openConns: 3,
      inUse: 1,
      idle: 2,
      tables: [{ name: 'posts', rows: 12, bytes: 1024 }],
    },
    ...overrides,
  }
}

function resetMocks() {
  for (const mock of [...Object.values(api), ...Object.values(adminApi)]) mock.mockReset()

  api.moments.mockResolvedValue({ items: [moment()], total: 1, page: 1, size: 10 })
  api.collection.mockResolvedValue({
    items: [collectionItem()],
    summary: { total: 1, byKind: { anime: 1 } },
    stats: { total: 1, done: 0, watching: 1, rated: 1, avgRating: 8 },
    kinds: { anime: '番剧', manga: '漫画', game: '游戏', book: '书' },
    statuses: { watching: '在看', done: '看完了', planned: '想看', dropped: '弃了' },
  })
  api.links.mockResolvedValue([friendLink()])
  api.tracks.mockResolvedValue([track()])
  api.musicPlaylist.mockResolvedValue({
    id: '18144070114',
    name: '八月夜航',
    cover: '/uploads/playlist.webp',
    trackCount: 2,
    tracks: [
      { id: '1001', title: '海风', artist: '青空', album: '八月', duration: 183, cover: '/uploads/song.webp' },
      { id: '1002', title: '夜航', artist: '灯塔', album: '八月', duration: 205, cover: '' },
    ],
  })
  api.bangumi.mockResolvedValue({ items: [] })
  adminApi.comments.mockResolvedValue([
    comment(),
    comment({ id: 52, author: '回复者', content: '同感。', parentId: 51 }),
  ])
  adminApi.media.mockResolvedValue({
    items: [
      media(),
      media({ id: 42, filename: 'theme.mp3', original: '主题曲.mp3', mime: 'audio/mpeg', url: '/uploads/theme.mp3' }),
      media({ id: 43, filename: 'notes.bin', original: 'notes.bin', mime: 'application/octet-stream', url: '/uploads/notes.bin' }),
    ],
    totalBytes: 4608,
  })
  adminApi.settings.mockResolvedValue({
    site_title: '不辍',
    site_subtitle: 'A PERSONAL JOURNAL',
    site_description: '一个人的杂志',
    author_name: '不辍',
    author_bio: '白天写代码，晚上写字。',
    footer_note: 'Vue + Go',
    mascot_hint: '欢迎回来',
    icp: '',
    site_banner: '/uploads/banner.webp',
    author_avatar: '/uploads/avatar.webp',
    mascot_image: '',
    default_cover: '',
  })
  adminApi.console.mockResolvedValue(consoleData())

  adminApi.createMoment.mockResolvedValue(moment({ id: 2, content: '新便签' }))
  adminApi.deleteMoment.mockResolvedValue({ message: '已删除' })
  adminApi.createCollection.mockResolvedValue(collectionItem({ id: 12, title: '新条目' }))
  adminApi.updateCollection.mockResolvedValue(collectionItem({ title: '更新条目' }))
  adminApi.deleteCollection.mockResolvedValue({ message: '已删除' })
  adminApi.createTrack.mockResolvedValue(track({ id: 22, title: '新曲目' }))
  adminApi.updateTrack.mockResolvedValue(track({ title: '更新曲目' }))
  adminApi.deleteTrack.mockResolvedValue({ message: '已删除' })
  adminApi.musicSession.mockResolvedValue({ connected: false })
  adminApi.createLink.mockResolvedValue(friendLink({ id: 32, name: '新友链' }))
  adminApi.updateLink.mockResolvedValue(friendLink({ name: '更新友链' }))
  adminApi.deleteLink.mockResolvedValue({ message: '已删除' })
  adminApi.deleteComment.mockResolvedValue({ message: '已删除' })
  adminApi.upload.mockResolvedValue(media({ id: 44, original: '新海报.webp', filename: 'new.webp', url: '/uploads/new.webp' }))
  adminApi.deleteMedia.mockResolvedValue({ message: '已删除' })
  adminApi.updateSettings.mockResolvedValue({ site_title: '不辍·夏刊' })
  adminApi.changePassword.mockResolvedValue({ message: '密码已修改' })
  adminApi.consoleAction.mockResolvedValue({ message: '维护完成' })
}

function mountModule(component, options = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const wrapper = mount(component, {
    attachTo: document.body,
    ...options,
    global: {
      plugins: [pinia],
      ...(options.global || {}),
    },
  })
  const notices = useNoticesStore()
  const site = useSiteStore()
  wrappers.push(wrapper)
  stores.push(notices)
  return { wrapper, notices, site }
}

async function mountReady(component, options) {
  const result = mountModule(component, options)
  await flushPromises()
  return result
}

function modalAction(action) {
  return document.body.querySelector(`[data-action="${action}"]`)
}

async function chooseFiles(wrapper, selector, files) {
  const input = wrapper.get(selector)
  Object.defineProperty(input.element, 'files', { configurable: true, value: files })
  await input.trigger('change')
}

beforeEach(() => {
  document.body.innerHTML = ''
  resetMocks()
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  stores.splice(0).forEach((store) => {
    store.clear()
    store.$dispose()
  })
  document.body.innerHTML = ''
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('MomentsAdmin', () => {
  it('presents published moments as compact information rows', async () => {
    const { wrapper } = await mountReady(MomentsAdmin)

    const table = wrapper.get('[data-moments-table]')
    expect(table.element.tagName).toBe('TABLE')
    expect(table.attributes('aria-label')).toContain('动态')
    expect(wrapper.find('.moment-grid').exists()).toBe(false)

    const row = wrapper.get('[data-moment-id="1"]')
    expect(row.text()).toContain('旧日蓝色便签')
    expect(row.text()).toContain('晴')
    expect(row.text()).toContain('书房')
    expect(row.text()).toContain('1 张')
    expect(row.get('[data-action="request-delete-moment"]').attributes('aria-label')).toContain('删除')
  })

  it('creates from a later page by switching to page 1 and publishing only its authoritative reload', async () => {
    api.moments.mockResolvedValueOnce({ items: [moment()], total: 11, page: 1, size: 10 })
    const { wrapper } = await mountReady(MomentsAdmin)
    api.moments.mockResolvedValueOnce({ items: [moment({ id: 11, content: '第二页旧便签' })], total: 11, page: 2, size: 10 })
    await wrapper.get('[aria-label="第 2 页"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-moment-id="11"]').text()).toContain('第二页旧便签')

    const createRequest = deferred()
    adminApi.createMoment.mockReturnValueOnce(createRequest.promise)
    api.moments.mockResolvedValueOnce({
      items: [moment({ id: 99, content: '服务器第一页的新便签' }), moment()],
      total: 12,
      page: 1,
      size: 10,
    })
    await wrapper.get('[name="content"]').setValue('请求中的新便签')
    await wrapper.get('[data-form="moment"]').trigger('submit')

    expect(wrapper.get('[aria-label="第 1 页"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-moment-id="11"] [data-action="request-delete-moment"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button').find((button) => button.text() === '刷新').attributes('disabled')).toBeDefined()

    createRequest.resolve(moment({ id: 98, content: '不能直接插入第二页的 mutation 响应' }))
    await flushPromises()

    expect(api.moments).toHaveBeenCalledTimes(3)
    expect(api.moments).toHaveBeenLastCalledWith({ page: 1, size: 10 })
    expect(wrapper.get('[data-moment-id="99"]').text()).toContain('服务器第一页的新便签')
    expect(wrapper.find('[data-moment-id="11"]').exists()).toBe(false)
  })

  it('clamps to the previous page before reloading after deleting its last item', async () => {
    api.moments.mockResolvedValueOnce({ items: [moment()], total: 11, page: 1, size: 10 })
    const { wrapper } = await mountReady(MomentsAdmin)
    api.moments.mockResolvedValueOnce({ items: [moment({ id: 11, content: '第二页唯一便签' })], total: 11, page: 2, size: 10 })
    await wrapper.get('[aria-label="第 2 页"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-moment-id="11"] [data-action="request-delete-moment"]').trigger('click')
    await nextTick()
    const deleteRequest = deferred()
    adminApi.deleteMoment.mockReturnValueOnce(deleteRequest.promise)
    api.moments.mockResolvedValueOnce({ items: [moment({ content: '第一页权威结果' })], total: 10, page: 1, size: 10 })
    modalAction('confirm-delete-moment').click()
    deleteRequest.resolve({ message: '已删除' })
    await flushPromises()

    expect(api.moments).toHaveBeenCalledTimes(3)
    expect(api.moments).toHaveBeenLastCalledWith({ page: 1, size: 10 })
    expect(wrapper.get('[data-moment-id="1"]').text()).toContain('第一页权威结果')
    expect(wrapper.find('[data-moment-id="11"]').exists()).toBe(false)
  })

  it('guards create/delete mutations, reports failures, and changes the list only after success', async () => {
    const createRequest = deferred()
    adminApi.createMoment.mockReturnValueOnce(createRequest.promise)
    const { wrapper, notices } = await mountReady(MomentsAdmin)

    await wrapper.get('[data-form="moment"] [name="content"]').setValue(' 夏日的新便签 ')
    await wrapper.get('[data-form="moment"] [name="mood"]').setValue('雨')
    await wrapper.get('[data-form="moment"] [name="location"]').setValue('窗边')
    await wrapper.get('[data-form="moment"] [name="images"]').setValue('/a.jpg，/b.jpg\n/a.jpg')
    await wrapper.get('[data-form="moment"]').trigger('submit')
    await wrapper.get('[data-form="moment"]').trigger('submit')

    expect(adminApi.createMoment).toHaveBeenCalledTimes(1)
    expect(adminApi.createMoment).toHaveBeenCalledWith({
      content: '夏日的新便签', mood: '雨', location: '窗边', images: ['/a.jpg', '/b.jpg'],
    })
    expect(wrapper.get('[data-action="save-moment"]').attributes('disabled')).toBeDefined()

    createRequest.reject(new Error('发布暂时失败'))
    await flushPromises()
    expect(wrapper.get('[name="content"]').element.value).toContain('夏日的新便签')
    expect(notices.notices.some((item) => item.type === 'error' && item.message.includes('发布暂时失败'))).toBe(true)

    const createdMoment = moment({ id: 2, content: '夏日的新便签', images: ['/a.jpg', '/b.jpg'] })
    adminApi.createMoment.mockResolvedValueOnce(createdMoment)
    api.moments.mockResolvedValueOnce({ items: [createdMoment, moment()], total: 2, page: 1, size: 10 })
    await wrapper.get('[data-form="moment"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-moment-id="2"]').text()).toContain('夏日的新便签')
    expect(wrapper.get('[name="content"]').element.value).toBe('')
    expect(notices.notices.some((item) => item.type === 'success' && item.message.includes('发布'))).toBe(true)

    await wrapper.get('[data-moment-id="1"] [data-action="request-delete-moment"]').trigger('click')
    await nextTick()
    expect(document.body.querySelector('[role="dialog"]').textContent).toContain('旧日蓝色便签')
    const deleteRequest = deferred()
    adminApi.deleteMoment.mockReturnValueOnce(deleteRequest.promise)
    modalAction('confirm-delete-moment').click()
    modalAction('confirm-delete-moment').click()
    await nextTick()
    expect(adminApi.deleteMoment).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-moment-id="1"]').exists()).toBe(true)
    expect(document.body.querySelector('button[aria-label="关闭对话框"]').disabled).toBe(true)

    deleteRequest.reject(new Error('删除碎碎念失败'))
    await flushPromises()
    expect(wrapper.find('[data-moment-id="1"]').exists()).toBe(true)
    expect(notices.notices.some((item) => item.message.includes('删除碎碎念失败'))).toBe(true)

    adminApi.deleteMoment.mockResolvedValueOnce({ message: '已删除' })
    api.moments.mockResolvedValueOnce({ items: [createdMoment], total: 1, page: 1, size: 10 })
    modalAction('confirm-delete-moment').click()
    await flushPromises()
    expect(wrapper.find('[data-moment-id="1"]').exists()).toBe(false)
  })
})

describe('CollectionAdmin', () => {
  it('locks the edit session and lets only the post-mutation authoritative GET publish', async () => {
    api.collection.mockResolvedValueOnce({
      items: [collectionItem(), collectionItem({ id: 12, title: '第二条目', sort: 1 })],
      summary: { total: 2 },
      stats: { total: 2, watching: 2, avgRating: 7.5 },
      kinds: { anime: '番剧' },
      statuses: { watching: '在看' },
    })
    const { wrapper } = await mountReady(CollectionAdmin)
    await wrapper.get('[data-collection-id="11"] [data-action="edit-collection"]').trigger('click')
    await wrapper.get('[data-form="collection"] [name="title"]').setValue('正在保存的第一条目')

    const oldRefresh = deferred()
    const authoritative = deferred()
    api.collection.mockReturnValueOnce(oldRefresh.promise).mockReturnValueOnce(authoritative.promise)
    const refreshButton = wrapper.findAll('button').find((button) => button.text() === '刷新')

    const updateRequest = deferred()
    adminApi.updateCollection.mockReturnValueOnce(updateRequest.promise)
    await wrapper.get('[data-form="collection"]').trigger('submit')

    const editSecond = wrapper.get('[data-collection-id="12"] [data-action="edit-collection"]')
    expect(editSecond.attributes('disabled')).toBeDefined()
    expect(refreshButton.attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-collection-id="12"] [data-action="request-delete-collection"]').attributes('disabled')).toBeDefined()
    await editSecond.trigger('click')
    expect(wrapper.get('[data-form="collection"] [name="title"]').element.value).toBe('正在保存的第一条目')
    expect(adminApi.updateCollection).toHaveBeenCalledWith(11, expect.objectContaining({ title: '正在保存的第一条目' }))

    void wrapper.vm.reloadCollection()
    await nextTick()
    updateRequest.resolve(collectionItem({ title: '不能直接发布的 mutation 响应' }))
    await flushPromises()
    expect(api.collection).toHaveBeenCalledTimes(3)

    oldRefresh.resolve({
      items: [collectionItem({ title: '过时刷新结果' })],
      summary: { total: 1 },
      stats: { total: 1, watching: 1, avgRating: 1 },
      kinds: { anime: '番剧' },
      statuses: { watching: '在看' },
    })
    await flushPromises()
    expect(wrapper.text()).not.toContain('过时刷新结果')

    authoritative.resolve({
      items: [
        collectionItem({ id: 12, title: '服务器排序第一', sort: 20 }),
        collectionItem({ title: '服务器规范化后的第一条目', sort: 10, rating: 9 }),
      ],
      summary: { total: 2 },
      stats: { total: 2, watching: 0, avgRating: 9.5 },
      kinds: { anime: '番剧' },
      statuses: { watching: '在看' },
    })
    await flushPromises()

    expect(wrapper.findAll('[data-collection-id]').map((item) => item.attributes('data-collection-id'))).toEqual(['12', '11'])
    expect(wrapper.get('[data-collection-id="11"]').text()).toContain('服务器规范化后的第一条目')
    expect(wrapper.text()).toContain('9.5')
    expect(wrapper.get('[data-form="collection"] [name="title"]').element.value).toBe('')
  })

  it('does not reload, reset, or notify when a pending mutation resolves after unmount', async () => {
    const updateRequest = deferred()
    adminApi.updateCollection.mockReturnValueOnce(updateRequest.promise)
    const { wrapper, notices } = await mountReady(CollectionAdmin)
    await wrapper.get('[data-collection-id="11"] [data-action="edit-collection"]').trigger('click')
    await wrapper.get('[data-form="collection"] [name="title"]').setValue('卸载前的编辑内容')
    await wrapper.get('[data-form="collection"]').trigger('submit')

    wrapper.unmount()
    updateRequest.resolve(collectionItem({ title: '迟到响应' }))
    await flushPromises()

    expect(api.collection).toHaveBeenCalledTimes(1)
    expect(notices.notices).toHaveLength(0)
  })

  it('guards create, update and delete mutations and preserves rows on failed requests', async () => {
    const createRequest = deferred()
    adminApi.createCollection.mockReturnValueOnce(createRequest.promise)
    const { wrapper, notices } = await mountReady(CollectionAdmin)

    await wrapper.get('[data-form="collection"] [name="title"]').setValue('新条目')
    await wrapper.get('[data-form="collection"]').trigger('submit')
    await wrapper.get('[data-form="collection"]').trigger('submit')
    expect(adminApi.createCollection).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-action="save-collection"]').attributes('disabled')).toBeDefined()

    createRequest.reject(new Error('创建条目失败'))
    await flushPromises()
    expect(wrapper.find('[data-collection-id="12"]').exists()).toBe(false)
    expect(notices.notices.some((item) => item.message.includes('创建条目失败'))).toBe(true)

    const createdCollection = collectionItem({ id: 12, title: '新条目' })
    adminApi.createCollection.mockResolvedValueOnce(createdCollection)
    api.collection.mockResolvedValueOnce(collectionResponse([createdCollection, collectionItem()]))
    await wrapper.get('[data-form="collection"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-collection-id="12"]').text()).toContain('新条目')

    await wrapper.get('[data-collection-id="11"] [data-action="edit-collection"]').trigger('click')
    await wrapper.get('[data-form="collection"] [name="title"]').setValue('改名失败时不替换')
    const updateRequest = deferred()
    adminApi.updateCollection.mockReturnValueOnce(updateRequest.promise)
    await wrapper.get('[data-form="collection"]').trigger('submit')
    await wrapper.get('[data-form="collection"]').trigger('submit')
    expect(adminApi.updateCollection).toHaveBeenCalledTimes(1)
    updateRequest.reject(new Error('更新条目失败'))
    await flushPromises()
    expect(wrapper.get('[data-collection-id="11"]').text()).toContain('蓝色时期')

    const updatedCollection = collectionItem({ title: '更新后的蓝色时期' })
    adminApi.updateCollection.mockResolvedValueOnce(updatedCollection)
    api.collection.mockResolvedValueOnce(collectionResponse([updatedCollection, createdCollection]))
    await wrapper.get('[data-form="collection"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-collection-id="11"]').text()).toContain('更新后的蓝色时期')

    await wrapper.get('[data-collection-id="11"] [data-action="request-delete-collection"]').trigger('click')
    await nextTick()
    const deleteRequest = deferred()
    adminApi.deleteCollection.mockReturnValueOnce(deleteRequest.promise)
    modalAction('confirm-delete-collection').click()
    modalAction('confirm-delete-collection').click()
    expect(adminApi.deleteCollection).toHaveBeenCalledTimes(1)
    deleteRequest.reject(new Error('删除条目失败'))
    await flushPromises()
    expect(wrapper.find('[data-collection-id="11"]').exists()).toBe(true)

    adminApi.deleteCollection.mockResolvedValueOnce({ message: '已删除' })
    api.collection.mockResolvedValueOnce(collectionResponse([createdCollection]))
    modalAction('confirm-delete-collection').click()
    await flushPromises()
    expect(wrapper.find('[data-collection-id="11"]').exists()).toBe(false)
  })

  it('debounces Bangumi input, skips short queries, invalidates old responses and applies a result', async () => {
    vi.useFakeTimers()
    const first = deferred()
    const second = deferred()
    api.bangumi.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const { wrapper } = await mountReady(CollectionAdmin)
    const query = wrapper.get('[name="bangumi-query"]')

    await query.setValue('蓝')
    vi.advanceTimersByTime(500)
    await flushPromises()
    expect(api.bangumi).not.toHaveBeenCalled()

    await query.setValue('蓝色')
    vi.advanceTimersByTime(399)
    expect(api.bangumi).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(api.bangumi).toHaveBeenCalledWith('蓝色', 'anime')

    await query.setValue('夏日')
    vi.advanceTimersByTime(400)
    await flushPromises()
    expect(api.bangumi).toHaveBeenCalledTimes(2)

    second.resolve({ items: [{
      bangumiId: 202,
      title: '夏日重现',
      subtitle: 'Summer Time Rendering',
      cover: 'https://img.example/summer.webp',
      summary: '潮声中的悬疑故事',
      airDate: '2022-04-15',
      score: 8.2,
      link: 'https://bgm.tv/subject/202',
    }] })
    await flushPromises()
    first.resolve({ items: [{ bangumiId: 101, title: '过时的蓝色结果' }] })
    await flushPromises()

    expect(wrapper.text()).toContain('夏日重现')
    expect(wrapper.text()).not.toContain('过时的蓝色结果')
    await wrapper.get('[data-bangumi-id="202"]').trigger('click')
    expect(wrapper.get('[data-form="collection"] [name="title"]').element.value).toBe('夏日重现')
    expect(wrapper.get('[data-form="collection"] [name="subtitle"]').element.value).toBe('Summer Time Rendering')
    expect(wrapper.get('[data-form="collection"] [name="cover"]').element.value).toBe('https://img.example/summer.webp')
    expect(wrapper.get('[data-form="collection"] [name="comment"]').element.value).toBe('潮声中的悬疑故事')
    expect(wrapper.get('[data-form="collection"] [name="link"]').element.value).toBe('https://bgm.tv/subject/202')
    expect(wrapper.get('[data-form="collection"] [name="bangumiId"]').element.value).toBe('202')
  })
})

describe('MusicAdmin', () => {
  it('switches the public playlist from a shared NetEase playlist link', async () => {
    adminApi.updateSettings.mockResolvedValueOnce({ music_playlist_id: '987654321' })
    const { wrapper, notices } = await mountReady(MusicAdmin)
    api.musicPlaylist.mockResolvedValue({
      id: '987654321',
      name: '通勤收藏',
      cover: '/uploads/commute.webp',
      trackCount: 1,
      tracks: [{ id: '9001', title: '早班车', artist: 'City Lights', album: 'Morning', duration: 196 }],
    })

    expect(wrapper.get('[data-current-playlist]').text()).toContain('八月夜航')
    await wrapper.get('[name="playlist"]').setValue('https://music.163.com/playlist?id=987654321&userid=1')
    await wrapper.get('[data-form="playlist"]').trigger('submit')
    await flushPromises()

    expect(adminApi.updateSettings).toHaveBeenCalledWith({ music_playlist_id: '987654321' })
    expect(api.musicPlaylist).toHaveBeenCalledTimes(3)
    expect(wrapper.get('[data-current-playlist]').text()).toContain('通勤收藏')
    expect(wrapper.get('[data-playlist-track-id="9001"]').text()).toContain('早班车')
    expect(usePlayerStore().playlist.name).toBe('通勤收藏')
    expect(notices.notices.some((item) => item.type === 'success' && item.message.includes('歌单'))).toBe(true)
  })

  it('reloads the public playlist after create, update, and delete mutations', async () => {
    const createRequest = deferred()
    adminApi.createTrack.mockReturnValueOnce(createRequest.promise)
    const { wrapper } = await mountReady(MusicAdmin)
    await wrapper.get('[name="title"]').setValue('提交的新曲目')
    await wrapper.get('[name="src"]').setValue('/uploads/submitted.flac')
    api.tracks.mockResolvedValueOnce([track(), track({ id: 22, title: '服务器创建曲目' })])
    await wrapper.get('[data-form="track"]').trigger('submit')

    expect(wrapper.get('[data-track-id="21"] [data-action="edit-track"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-track-id="21"] [data-action="request-delete-track"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button').find((button) => button.text() === '刷新').attributes('disabled')).toBeDefined()
    createRequest.resolve(track({ id: 22, title: 'mutation 创建响应' }))
    await flushPromises()
    expect(api.tracks).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-track-id="22"]').text()).toContain('服务器创建曲目')

    await wrapper.get('[data-track-id="21"] [data-action="edit-track"]').trigger('click')
    await wrapper.get('[name="title"]').setValue('提交的更新曲目')
    adminApi.updateTrack.mockResolvedValueOnce(track({ title: 'mutation 更新响应' }))
    api.tracks.mockResolvedValueOnce([track({ title: '服务器更新曲目' }), track({ id: 22, title: '服务器创建曲目' })])
    await wrapper.get('[data-form="track"]').trigger('submit')
    await flushPromises()
    expect(api.tracks).toHaveBeenCalledTimes(3)
    expect(wrapper.get('[data-track-id="21"]').text()).toContain('服务器更新曲目')

    await wrapper.get('[data-track-id="21"] [data-action="request-delete-track"]').trigger('click')
    await nextTick()
    api.tracks.mockResolvedValueOnce([track({ id: 22, title: '删除后的服务器列表' })])
    modalAction('confirm-delete-track').click()
    await flushPromises()
    expect(api.tracks).toHaveBeenCalledTimes(4)
    expect(wrapper.find('[data-track-id="21"]').exists()).toBe(false)
    expect(wrapper.get('[data-track-id="22"]').text()).toContain('删除后的服务器列表')
  })

  it('guards create, update and delete mutations and parses duration through the form helper', async () => {
    const createRequest = deferred()
    adminApi.createTrack.mockReturnValueOnce(createRequest.promise)
    const { wrapper, notices } = await mountReady(MusicAdmin)

    await wrapper.get('[data-form="track"] [name="title"]').setValue('新曲目')
    await wrapper.get('[data-form="track"] [name="src"]').setValue('/uploads/new.flac')
    await wrapper.get('[data-form="track"] [name="duration"]').setValue('02:05')
    await wrapper.get('[data-form="track"]').trigger('submit')
    await wrapper.get('[data-form="track"]').trigger('submit')
    expect(adminApi.createTrack).toHaveBeenCalledTimes(1)
    expect(adminApi.createTrack.mock.calls[0][0]).toMatchObject({ title: '新曲目', duration: 125 })
    createRequest.reject(new Error('新增曲目失败'))
    await flushPromises()
    expect(wrapper.find('[data-track-id="22"]').exists()).toBe(false)
    expect(notices.notices.some((item) => item.message.includes('新增曲目失败'))).toBe(true)

    const createdTrack = track({ id: 22, title: '新曲目', duration: 125 })
    adminApi.createTrack.mockResolvedValueOnce(createdTrack)
    api.tracks.mockResolvedValueOnce([createdTrack, track()])
    await wrapper.get('[data-form="track"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-track-id="22"]').text()).toContain('新曲目')

    await wrapper.get('[data-track-id="21"] [data-action="edit-track"]').trigger('click')
    await wrapper.get('[data-form="track"] [name="title"]').setValue('更新曲目')
    const updateRequest = deferred()
    adminApi.updateTrack.mockReturnValueOnce(updateRequest.promise)
    await wrapper.get('[data-form="track"]').trigger('submit')
    await wrapper.get('[data-form="track"]').trigger('submit')
    expect(adminApi.updateTrack).toHaveBeenCalledTimes(1)
    updateRequest.reject(new Error('更新曲目失败'))
    await flushPromises()
    expect(wrapper.get('[data-track-id="21"]').text()).toContain('Blue Hour')

    const updatedTrack = track({ title: '更新曲目' })
    adminApi.updateTrack.mockResolvedValueOnce(updatedTrack)
    api.tracks.mockResolvedValueOnce([updatedTrack, createdTrack])
    await wrapper.get('[data-form="track"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-track-id="21"]').text()).toContain('更新曲目')

    await wrapper.get('[data-track-id="21"] [data-action="request-delete-track"]').trigger('click')
    await nextTick()
    const deleteRequest = deferred()
    adminApi.deleteTrack.mockReturnValueOnce(deleteRequest.promise)
    modalAction('confirm-delete-track').click()
    modalAction('confirm-delete-track').click()
    expect(adminApi.deleteTrack).toHaveBeenCalledTimes(1)
    deleteRequest.reject(new Error('删除曲目失败'))
    await flushPromises()
    expect(wrapper.find('[data-track-id="21"]').exists()).toBe(true)

    adminApi.deleteTrack.mockResolvedValueOnce({ message: '已删除' })
    api.tracks.mockResolvedValueOnce([createdTrack])
    modalAction('confirm-delete-track').click()
    await flushPromises()
    expect(wrapper.find('[data-track-id="21"]').exists()).toBe(false)
  })
})

describe('LinksAdmin', () => {
  it('reloads the public links after create, update, and delete mutations', async () => {
    const createRequest = deferred()
    adminApi.createLink.mockReturnValueOnce(createRequest.promise)
    const { wrapper } = await mountReady(LinksAdmin)
    await wrapper.get('[name="name"]').setValue('提交的新友链')
    await wrapper.get('[name="url"]').setValue('https://submitted.example')
    api.links.mockResolvedValueOnce([friendLink(), friendLink({ id: 32, name: '服务器创建友链' })])
    await wrapper.get('[data-form="link"]').trigger('submit')

    expect(wrapper.get('[data-link-id="31"] [data-action="edit-link"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-link-id="31"] [data-action="request-delete-link"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button').find((button) => button.text() === '刷新').attributes('disabled')).toBeDefined()
    createRequest.resolve(friendLink({ id: 32, name: 'mutation 创建响应' }))
    await flushPromises()
    expect(api.links).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-link-id="32"]').text()).toContain('服务器创建友链')

    await wrapper.get('[data-link-id="31"] [data-action="edit-link"]').trigger('click')
    await wrapper.get('[name="name"]').setValue('提交的更新友链')
    adminApi.updateLink.mockResolvedValueOnce(friendLink({ name: 'mutation 更新响应' }))
    api.links.mockResolvedValueOnce([friendLink({ name: '服务器更新友链' }), friendLink({ id: 32, name: '服务器创建友链' })])
    await wrapper.get('[data-form="link"]').trigger('submit')
    await flushPromises()
    expect(api.links).toHaveBeenCalledTimes(3)
    expect(wrapper.get('[data-link-id="31"]').text()).toContain('服务器更新友链')

    await wrapper.get('[data-link-id="31"] [data-action="request-delete-link"]').trigger('click')
    await nextTick()
    api.links.mockResolvedValueOnce([friendLink({ id: 32, name: '删除后的服务器友链' })])
    modalAction('confirm-delete-link').click()
    await flushPromises()
    expect(api.links).toHaveBeenCalledTimes(4)
    expect(wrapper.find('[data-link-id="31"]').exists()).toBe(false)
    expect(wrapper.get('[data-link-id="32"]').text()).toContain('删除后的服务器友链')
  })

  it('blocks invalid URLs and guards create, update and delete mutations', async () => {
    const { wrapper, notices } = await mountReady(LinksAdmin)
    await wrapper.get('[data-form="link"] [name="name"]').setValue('危险地址')
    await wrapper.get('[data-form="link"] [name="url"]').setValue('javascript:alert(1)')
    await wrapper.get('[data-form="link"]').trigger('submit')
    expect(adminApi.createLink).not.toHaveBeenCalled()
    expect(wrapper.get('[data-form-error="link-url"]').text()).toContain('http:// 或 https://')

    await wrapper.get('[data-form="link"] [name="url"]').setValue('https://new.example')
    const createRequest = deferred()
    adminApi.createLink.mockReturnValueOnce(createRequest.promise)
    await wrapper.get('[data-form="link"]').trigger('submit')
    await wrapper.get('[data-form="link"]').trigger('submit')
    expect(adminApi.createLink).toHaveBeenCalledTimes(1)
    createRequest.reject(new Error('新增友链失败'))
    await flushPromises()
    expect(wrapper.find('[data-link-id="32"]').exists()).toBe(false)
    expect(notices.notices.some((item) => item.message.includes('新增友链失败'))).toBe(true)

    const createdLink = friendLink({ id: 32, name: '危险地址', url: 'https://new.example/' })
    adminApi.createLink.mockResolvedValueOnce(createdLink)
    api.links.mockResolvedValueOnce([createdLink, friendLink()])
    await wrapper.get('[data-form="link"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-link-id="32"]').text()).toContain('危险地址')

    await wrapper.get('[data-link-id="31"] [data-action="edit-link"]').trigger('click')
    await wrapper.get('[data-form="link"] [name="name"]').setValue('更新友链')
    const updateRequest = deferred()
    adminApi.updateLink.mockReturnValueOnce(updateRequest.promise)
    await wrapper.get('[data-form="link"]').trigger('submit')
    await wrapper.get('[data-form="link"]').trigger('submit')
    expect(adminApi.updateLink).toHaveBeenCalledTimes(1)
    updateRequest.reject(new Error('更新友链失败'))
    await flushPromises()
    expect(wrapper.get('[data-link-id="31"]').text()).toContain('海边编辑部')

    const updatedLink = friendLink({ name: '更新友链' })
    adminApi.updateLink.mockResolvedValueOnce(updatedLink)
    api.links.mockResolvedValueOnce([updatedLink, createdLink])
    await wrapper.get('[data-form="link"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-link-id="31"]').text()).toContain('更新友链')

    await wrapper.get('[data-link-id="31"] [data-action="request-delete-link"]').trigger('click')
    await nextTick()
    const deleteRequest = deferred()
    adminApi.deleteLink.mockReturnValueOnce(deleteRequest.promise)
    modalAction('confirm-delete-link').click()
    modalAction('confirm-delete-link').click()
    expect(adminApi.deleteLink).toHaveBeenCalledTimes(1)
    deleteRequest.reject(new Error('删除友链失败'))
    await flushPromises()
    expect(wrapper.find('[data-link-id="31"]').exists()).toBe(true)

    adminApi.deleteLink.mockResolvedValueOnce({ message: '已删除' })
    api.links.mockResolvedValueOnce([createdLink])
    modalAction('confirm-delete-link').click()
    await flushPromises()
    expect(wrapper.find('[data-link-id="31"]').exists()).toBe(false)
  })
})

describe('CommentsAdmin', () => {
  it('warns about all descendants and reloads the authoritative comment list after deletion', async () => {
    adminApi.comments.mockResolvedValueOnce([
      comment(),
      comment({ id: 52, parentId: 51, content: '子回复' }),
      comment({ id: 53, parentId: 52, content: '孙回复' }),
      comment({ id: 54, parentId: null, content: '保留的留言' }),
    ])
    const deleteRequest = deferred()
    adminApi.deleteComment.mockReturnValueOnce(deleteRequest.promise)
    const { wrapper } = await mountReady(CommentsAdmin)
    await wrapper.get('[data-comment-id="51"] [data-action="request-delete-comment"]').trigger('click')
    await nextTick()
    expect(document.body.querySelector('[role="dialog"]').textContent).toContain('该留言及其所有后代回复')

    adminApi.comments.mockResolvedValueOnce([comment({ id: 54, parentId: null, content: '服务器保留的留言' })])
    modalAction('confirm-delete-comment').click()
    await nextTick()
    expect(wrapper.get('[data-comment-id="54"] [data-action="request-delete-comment"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button').find((button) => button.text() === '刷新留言').attributes('disabled')).toBeDefined()
    deleteRequest.resolve({ message: '已删除' })
    await flushPromises()

    expect(adminApi.comments).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-comment-id="51"]').exists()).toBe(false)
    expect(wrapper.find('[data-comment-id="52"]').exists()).toBe(false)
    expect(wrapper.find('[data-comment-id="53"]').exists()).toBe(false)
    expect(wrapper.get('[data-comment-id="54"]').text()).toContain('服务器保留的留言')
  })

  it('links to the post, warns for top-level replies, and guards deletion without optimistic removal', async () => {
    const { wrapper, notices } = await mountReady(CommentsAdmin)
    expect(wrapper.get('[data-comment-id="51"] a[href="/post/blue-note"]').text()).toContain('蓝金笔记')
    expect(wrapper.get('[data-comment-id="51"]').text()).toContain('小蓝')
    expect(wrapper.get('[data-comment-id="52"]').text()).toContain('回复')

    await wrapper.get('[data-comment-id="51"] [data-action="request-delete-comment"]').trigger('click')
    await nextTick()
    expect(document.body.querySelector('[role="dialog"]').textContent).toContain('该留言及其所有后代回复')
    const deleteRequest = deferred()
    adminApi.deleteComment.mockReturnValueOnce(deleteRequest.promise)
    modalAction('confirm-delete-comment').click()
    modalAction('confirm-delete-comment').click()
    expect(adminApi.deleteComment).toHaveBeenCalledTimes(1)
    deleteRequest.reject(new Error('删除评论失败'))
    await flushPromises()
    expect(wrapper.find('[data-comment-id="51"]').exists()).toBe(true)
    expect(notices.notices.some((item) => item.message.includes('删除评论失败'))).toBe(true)

    adminApi.deleteComment.mockResolvedValueOnce({ message: '已删除' })
    adminApi.comments.mockResolvedValueOnce([])
    modalAction('confirm-delete-comment').click()
    await flushPromises()
    expect(wrapper.find('[data-comment-id="51"]').exists()).toBe(false)
    expect(wrapper.find('[data-comment-id="52"]').exists()).toBe(false)
  })
})

describe('MediaAdmin', () => {
  it('reloads authoritative media totals and rows after upload and delete', async () => {
    adminApi.media.mockResolvedValueOnce({ items: [media()], totalBytes: 1536 })
    const uploadRequest = deferred()
    adminApi.upload.mockReturnValueOnce(uploadRequest.promise)
    const { wrapper } = await mountReady(MediaAdmin)
    const uploadFile = new File(['server must measure this'], 'submitted.webp', { type: 'image/webp' })
    await chooseFiles(wrapper, '[data-input="media-file"]', [uploadFile])
    adminApi.media.mockResolvedValueOnce({
      items: [media({ id: 44, original: '服务器规范化海报.webp', filename: 'server.webp', bytes: 512 }), media()],
      totalBytes: 2048,
    })
    await wrapper.get('[data-action="upload-media"]').trigger('click')

    expect(wrapper.findAll('button').find((button) => button.text() === '刷新媒体库').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-media-id="41"] [data-action="request-delete-media"]').attributes('disabled')).toBeDefined()
    uploadRequest.resolve(media({ id: 44, original: 'mutation 响应.webp', bytes: 999999 }))
    await flushPromises()

    expect(adminApi.media).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('2 KB')
    expect(wrapper.get('[data-media-id="44"]').text()).toContain('服务器规范化海报.webp')

    await wrapper.get('[data-media-id="44"] [data-action="request-delete-media"]').trigger('click')
    await nextTick()
    adminApi.media.mockResolvedValueOnce({ items: [media()], totalBytes: 1536 })
    modalAction('confirm-delete-media').click()
    await flushPromises()

    expect(adminApi.media).toHaveBeenCalledTimes(3)
    expect(wrapper.find('[data-media-id="44"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('1.5 KB')
  })

  it('accepts supported audio extensions with common MIME aliases or an empty browser MIME', async () => {
    const { wrapper } = await mountReady(MediaAdmin)
    const supportedFiles = [
      new File(['audio'], 'voice.m4a', { type: 'audio/x-m4a' }),
      new File(['audio'], 'voice.m4a', { type: 'audio/m4a' }),
      new File(['audio'], 'voice.m4a'),
      new File(['audio'], 'song.mp3', { type: 'audio/mp3' }),
      new File(['audio'], 'song.mp3'),
      new File(['audio'], 'recording.ogg', { type: 'application/ogg' }),
      new File(['audio'], 'recording.ogg'),
      new File(['audio'], 'archive.flac', { type: 'audio/x-flac' }),
      new File(['audio'], 'archive.flac'),
    ]

    for (const file of supportedFiles) {
      await chooseFiles(wrapper, '[data-input="media-file"]', [file])
      expect(wrapper.find('[data-upload-error]').exists()).toBe(false)
      expect(wrapper.get('.upload-selection').text()).toContain(file.name)
    }

    await chooseFiles(wrapper, '[data-input="media-file"]', [new File(['svg'], 'unsafe.svg', { type: 'image/svg+xml' })])
    expect(wrapper.get('[data-upload-error]').text()).toContain('图片或音频')
    await chooseFiles(wrapper, '[data-input="media-file"]', [new File(['data'], 'archive.zip')])
    expect(wrapper.get('[data-upload-error]').text()).toContain('图片或音频')
  })

  it('keeps the uploading file stable while input and drop selection are locked', async () => {
    const uploadA = deferred()
    adminApi.upload.mockReturnValueOnce(uploadA.promise)
    const { wrapper, notices } = await mountReady(MediaAdmin)
    const fileA = new File(['first'], 'first.webp', { type: 'image/webp' })
    const fileB = new File(['second'], 'second.webp', { type: 'image/webp' })

    await chooseFiles(wrapper, '[data-input="media-file"]', [fileA])
    await wrapper.get('[data-action="upload-media"]').trigger('click')
    expect(wrapper.get('[data-input="media-file"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-dropzone="media"]').attributes('aria-disabled')).toBe('true')

    await chooseFiles(wrapper, '[data-input="media-file"]', [fileB])
    await wrapper.get('[data-dropzone="media"]').trigger('drop', { dataTransfer: { files: [fileB] } })
    expect(wrapper.get('.upload-selection').text()).toContain('first.webp')
    expect(wrapper.text()).not.toContain('second.webp')

    uploadA.resolve(media({ id: 44, original: 'first.webp', filename: 'first.webp', url: '/uploads/first.webp' }))
    await flushPromises()
    expect(wrapper.find('.upload-selection').exists()).toBe(false)

    const failedUpload = deferred()
    adminApi.upload.mockReturnValueOnce(failedUpload.promise)
    await chooseFiles(wrapper, '[data-input="media-file"]', [fileA])
    await wrapper.get('[data-action="upload-media"]').trigger('click')
    await wrapper.get('[data-dropzone="media"]').trigger('drop', { dataTransfer: { files: [fileB] } })
    failedUpload.reject(new Error('first.webp 上传失败'))
    await flushPromises()

    expect(wrapper.get('.upload-selection').text()).toContain('first.webp')
    expect(wrapper.text()).not.toContain('second.webp')
    expect(wrapper.get('[data-upload-error]').text()).toContain('first.webp 上传失败')
    expect(notices.notices.some((item) => item.message.includes('first.webp 上传失败'))).toBe(true)
  })

  it('renders safe previews and guards upload progress/failure/duplicate submit and deletion', async () => {
    const { wrapper, notices } = await mountReady(MediaAdmin)
    expect(wrapper.get('[data-media-id="41"] img').attributes('src')).toBe('/uploads/poster.webp')
    expect(wrapper.get('[data-media-id="42"] audio').attributes('src')).toBe('/uploads/theme.mp3')
    expect(wrapper.get('[data-media-id="43"]').text()).toContain('其他')
    expect(wrapper.text()).toContain('4.5 KB')

    const oversized = new File(['x'], 'too-large.png', { type: 'image/png' })
    Object.defineProperty(oversized, 'size', { configurable: true, value: 20 * 1024 * 1024 + 1 })
    await chooseFiles(wrapper, '[data-input="media-file"]', [oversized])
    expect(wrapper.get('[data-upload-error]').text()).toContain('20 MB')
    expect(adminApi.upload).not.toHaveBeenCalled()

    const unsupported = new File(['x'], 'unsafe.svg', { type: 'image/svg+xml' })
    await chooseFiles(wrapper, '[data-input="media-file"]', [unsupported])
    expect(wrapper.get('[data-upload-error]').text()).toContain('图片或音频')

    const uploadFile = new File(['safe'], 'new.webp', { type: 'image/webp' })
    await wrapper.get('[data-dropzone="media"]').trigger('drop', { dataTransfer: { files: [uploadFile] } })
    expect(wrapper.text()).toContain('new.webp')
    const uploadRequest = deferred()
    let reportProgress
    adminApi.upload.mockImplementationOnce((file, onProgress) => {
      reportProgress = onProgress
      return uploadRequest.promise
    })
    await wrapper.get('[data-action="upload-media"]').trigger('click')
    await wrapper.get('[data-action="upload-media"]').trigger('click')
    expect(adminApi.upload).toHaveBeenCalledTimes(1)
    reportProgress(47)
    await nextTick()
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('47')

    uploadRequest.reject(new Error('上传连接中断'))
    await flushPromises()
    expect(wrapper.find('[data-media-id="44"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('new.webp')
    expect(notices.notices.some((item) => item.message.includes('上传连接中断'))).toBe(true)

    const uploadedMedia = media({ id: 44, original: 'new.webp', filename: 'new.webp', url: '/uploads/new.webp' })
    adminApi.upload.mockResolvedValueOnce(uploadedMedia)
    adminApi.media.mockResolvedValueOnce({
      items: [uploadedMedia, media(), media({ id: 42, filename: 'theme.mp3', original: '主题曲.mp3', mime: 'audio/mpeg', url: '/uploads/theme.mp3' }), media({ id: 43, filename: 'notes.bin', original: 'notes.bin', mime: 'application/octet-stream', url: '/uploads/notes.bin' })],
      totalBytes: 6144,
    })
    await wrapper.get('[data-action="upload-media"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-media-id="44"]').text()).toContain('new.webp')
    expect(wrapper.find('.upload-selection').exists()).toBe(false)

    await wrapper.get('[data-media-id="41"] [data-action="request-delete-media"]').trigger('click')
    await nextTick()
    const deleteRequest = deferred()
    adminApi.deleteMedia.mockReturnValueOnce(deleteRequest.promise)
    modalAction('confirm-delete-media').click()
    modalAction('confirm-delete-media').click()
    expect(adminApi.deleteMedia).toHaveBeenCalledTimes(1)
    deleteRequest.reject(new Error('媒体删除失败'))
    await flushPromises()
    expect(wrapper.find('[data-media-id="41"]').exists()).toBe(true)

    adminApi.deleteMedia.mockResolvedValueOnce({ message: '已删除' })
    adminApi.media.mockResolvedValueOnce({
      items: [uploadedMedia, media({ id: 42, filename: 'theme.mp3', original: '主题曲.mp3', mime: 'audio/mpeg', url: '/uploads/theme.mp3' }), media({ id: 43, filename: 'notes.bin', original: 'notes.bin', mime: 'application/octet-stream', url: '/uploads/notes.bin' })],
      totalBytes: 4608,
    })
    modalAction('confirm-delete-media').click()
    await flushPromises()
    expect(wrapper.find('[data-media-id="41"]').exists()).toBe(false)
  })

  it('offers a selectable-text fallback when Clipboard API is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    const { wrapper } = await mountReady(MediaAdmin)

    await wrapper.get('[data-media-id="41"] [data-action="copy-media-url"]').trigger('click')
    expect(wrapper.get('[data-copy-fallback] input').element.value).toBe('/uploads/poster.webp')
    expect(wrapper.get('[data-copy-fallback]').text()).toContain('手动复制')
  })
})

describe('MediaPicker', () => {
  it('shows only images, ignores stale library responses, emits the chosen URL and closes', async () => {
    const first = deferred()
    const second = deferred()
    adminApi.media.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const { wrapper } = mountModule(MediaPicker, { props: { modelValue: '/uploads/current.webp' } })

    await wrapper.get('[data-action="open-media-picker"]').trigger('click')
    await nextTick()
    expect(document.body.querySelector('[role="status"]').textContent).toContain('媒体库')
    document.body.querySelector('[data-action="refresh-media-picker"]').click()
    await nextTick()
    expect(adminApi.media).toHaveBeenCalledTimes(2)

    second.resolve({
      items: [media({ id: 71, original: '最新图片.webp', url: '/uploads/latest.webp' }), media({ id: 72, mime: 'audio/mpeg' })],
      totalBytes: 2,
    })
    await flushPromises()
    first.resolve({ items: [media({ id: 70, original: '过时图片.webp', url: '/uploads/stale.webp' })], totalBytes: 1 })
    await flushPromises()

    expect(document.body.textContent).toContain('最新图片.webp')
    expect(document.body.textContent).not.toContain('过时图片.webp')
    expect(document.body.querySelectorAll('[data-action="choose-media-image"]')).toHaveLength(1)
    document.body.querySelector('[data-action="choose-media-image"]').click()
    await nextTick()
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['/uploads/latest.webp'])
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it('keeps manual URL input usable and exposes error, retry and empty states', async () => {
    adminApi.media.mockRejectedValueOnce(new Error('媒体库暂时不可用')).mockResolvedValueOnce({ items: [], totalBytes: 0 })
    const { wrapper } = mountModule(MediaPicker, { props: { modelValue: '' } })
    await wrapper.get('[data-input="media-url"]').setValue(' https://img.example/manual.webp ')
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual(['https://img.example/manual.webp'])

    await wrapper.get('[data-action="open-media-picker"]').trigger('click')
    await flushPromises()
    expect(document.body.querySelector('[role="alert"]').textContent).toContain('媒体库暂时不可用')
    document.body.querySelector('[data-action="retry-media-picker"]').click()
    await flushPromises()
    expect(document.body.textContent).toContain('没有可选择的图片')
  })
})

describe('SettingsAdmin', () => {
  it('refreshes shared public settings after saving an announcement', async () => {
    const { wrapper, site } = await mountReady(SettingsAdmin)
    adminApi.updateSettings.mockResolvedValueOnce({
      home_notice_title: '维护通知',
      home_notice_content: '今晚 22:00 至 23:00 更新站点。',
    })

    await wrapper.get('[name="home_notice_title"]').setValue('维护通知')
    await wrapper.get('[name="home_notice_content"]').setValue('今晚 22:00 至 23:00 更新站点。')
    await wrapper.get('[data-form="settings"]').trigger('submit')
    await flushPromises()

    expect(site.settings).toMatchObject({
      home_notice_title: '维护通知',
      home_notice_content: '今晚 22:00 至 23:00 更新站点。',
    })
  })

  it('exposes announcement title and content as managed settings', async () => {
    const { wrapper } = await mountReady(SettingsAdmin)

    expect(wrapper.get('label[for="setting-home_notice_title"]').text()).toBe('公告标题')
    expect(wrapper.get('label[for="setting-home_notice_content"]').text()).toBe('公告内容')
    await wrapper.get('[name="home_notice_title"]').setValue('维护通知')
    await wrapper.get('[name="home_notice_content"]').setValue('今晚 22:00 至 23:00 更新站点。')
    await wrapper.get('[data-form="settings"]').trigger('submit')
    await flushPromises()

    expect(adminApi.updateSettings).toHaveBeenCalledWith(expect.objectContaining({
      home_notice_title: '维护通知',
      home_notice_content: '今晚 22:00 至 23:00 更新站点。',
    }))
  })

  it('does not merge settings or notify when a forced unmount happens during save', async () => {
    const saveRequest = deferred()
    adminApi.updateSettings.mockReturnValueOnce(saveRequest.promise)
    const { wrapper, notices } = await mountReady(SettingsAdmin)
    await wrapper.get('[name="site_title"]').setValue('卸载前设置标题')
    await wrapper.get('[data-form="settings"]').trigger('submit')

    wrapper.unmount()
    saveRequest.resolve({ site_title: '迟到的服务器标题' })
    await flushPromises()

    expect(notices.notices).toHaveLength(0)
    expect(wrapper.vm.settings.site_title).toBe('卸载前设置标题')
  })

  it('does not clear passwords or notify when a forced unmount happens during password change', async () => {
    const passwordRequest = deferred()
    adminApi.changePassword.mockReturnValueOnce(passwordRequest.promise)
    const { wrapper, notices } = await mountReady(SettingsAdmin)
    await wrapper.get('[name="currentPassword"]').setValue('old-password')
    await wrapper.get('[name="nextPassword"]').setValue('new-password')
    await wrapper.get('[name="confirmPassword"]').setValue('new-password')
    await wrapper.get('[data-form="password"]').trigger('submit')

    wrapper.unmount()
    passwordRequest.resolve({ message: '密码已修改' })
    await flushPromises()

    expect(notices.notices).toHaveLength(0)
    expect(wrapper.vm.passwords.current).toBe('old-password')
    expect(wrapper.vm.passwords.next).toBe('new-password')
  })

  it('merges server-normalized settings without overwriting fields edited after submit', async () => {
    const saveRequest = deferred()
    adminApi.updateSettings.mockReturnValueOnce(saveRequest.promise)
    const { wrapper } = await mountReady(SettingsAdmin)

    await wrapper.get('[name="site_title"]').setValue('提交时标题')
    await wrapper.get('[data-form="settings"]').trigger('submit')
    expect(adminApi.updateSettings.mock.calls[0][0].site_title).toBe('提交时标题')

    await wrapper.get('[name="site_title"]').setValue('请求期间继续编辑的标题')
    await wrapper.get('[name="author_name"]').setValue('请求期间继续编辑的作者')
    saveRequest.resolve({
      site_title: '服务器规范化标题',
      author_name: '服务器规范化作者',
      site_subtitle: 'SERVER NORMALIZED SUBTITLE',
    })
    await flushPromises()

    expect(wrapper.get('[name="site_title"]').element.value).toBe('请求期间继续编辑的标题')
    expect(wrapper.get('[name="author_name"]').element.value).toBe('请求期间继续编辑的作者')
    expect(wrapper.get('[name="site_subtitle"]').element.value).toBe('SERVER NORMALIZED SUBTITLE')
  })

  it('whitelists settings, isolates save/password pending state, reports failures and clears passwords only on success', async () => {
    const { wrapper, notices } = await mountReady(SettingsAdmin)
    expect(wrapper.get('[name="site_title"]').element.value).toBe('不辍')
    expect(wrapper.findAllComponents(MediaPicker)).toHaveLength(4)

    await wrapper.get('[name="site_title"]').setValue('不辍·夏刊')
    const saveRequest = deferred()
    adminApi.updateSettings.mockReturnValueOnce(saveRequest.promise)
    await wrapper.get('[data-form="settings"]').trigger('submit')
    await wrapper.get('[data-form="settings"]').trigger('submit')
    expect(adminApi.updateSettings).toHaveBeenCalledTimes(1)
    expect(adminApi.updateSettings.mock.calls[0][0]).not.toHaveProperty('unknown')
    expect(wrapper.get('[data-action="change-password"]').attributes('disabled')).toBeUndefined()
    saveRequest.reject(new Error('设置保存失败'))
    await flushPromises()
    expect(wrapper.get('[data-error="settings"]').text()).toContain('设置保存失败')
    expect(wrapper.find('[data-error="password"]').exists()).toBe(false)

    adminApi.updateSettings.mockResolvedValueOnce({ site_title: '不辍·夏刊' })
    await wrapper.get('[data-form="settings"]').trigger('submit')
    await flushPromises()
    expect(notices.notices.some((item) => item.type === 'success' && item.message.includes('设置'))).toBe(true)

    await wrapper.get('[name="currentPassword"]').setValue('old-password')
    await wrapper.get('[name="nextPassword"]').setValue('short')
    await wrapper.get('[name="confirmPassword"]').setValue('short')
    await wrapper.get('[data-form="password"]').trigger('submit')
    expect(adminApi.changePassword).not.toHaveBeenCalled()
    expect(wrapper.get('[data-error="password"]').text()).toContain('至少 8 位')

    await wrapper.get('[name="nextPassword"]').setValue('new-password')
    await wrapper.get('[name="confirmPassword"]').setValue('new-password')
    const passwordRequest = deferred()
    adminApi.changePassword.mockReturnValueOnce(passwordRequest.promise)
    await wrapper.get('[data-form="password"]').trigger('submit')
    await wrapper.get('[data-form="password"]').trigger('submit')
    expect(adminApi.changePassword).toHaveBeenCalledTimes(1)
    expect(adminApi.changePassword).toHaveBeenCalledWith('old-password', 'new-password')
    expect(wrapper.get('[data-action="save-settings"]').attributes('disabled')).toBeUndefined()
    passwordRequest.reject(new Error('当前密码不正确'))
    await flushPromises()
    expect(wrapper.get('[name="currentPassword"]').element.value).toBe('old-password')
    expect(wrapper.get('[data-error="password"]').text()).toContain('当前密码不正确')

    adminApi.changePassword.mockResolvedValueOnce({ message: '密码已修改' })
    await wrapper.get('[data-form="password"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[name="currentPassword"]').element.value).toBe('')
    expect(wrapper.get('[name="nextPassword"]').element.value).toBe('')
    expect(wrapper.get('[name="confirmPassword"]').element.value).toBe('')
  })
})

describe('ConsoleView', () => {
  it('does not publish a maintenance result after a forced unmount', async () => {
    const actionRequest = deferred()
    adminApi.consoleAction.mockReturnValueOnce(actionRequest.promise)
    const { wrapper, notices } = await mountReady(ConsoleView)
    await wrapper.get('[data-console-action="prune"]').trigger('click')
    await nextTick()
    modalAction('confirm-console-action').click()
    await nextTick()

    wrapper.unmount()
    actionRequest.resolve({ message: '迟到的维护完成消息' })
    await flushPromises()

    expect(notices.notices).toHaveLength(0)
    expect(wrapper.vm.actionOpen).toBe(true)
    expect(wrapper.vm.actionTarget.action).toBe('prune')
  })

  it('explains local-only access, formats status, exposes only four confirmed actions and refreshes after success', async () => {
    const { wrapper, notices } = await mountReady(ConsoleView)
    expect(wrapper.text()).toContain('仅服务器本机')
    expect(wrapper.text()).toContain('go1.25.0')
    expect(wrapper.text()).toContain('1:02:03')
    expect(wrapper.text()).toContain('1.5 KB')
    expect(wrapper.text()).toContain('posts')
    expect(wrapper.findAll('[data-console-action]')).toHaveLength(4)
    expect(wrapper.findAll('[data-console-action]').map((node) => node.attributes('data-console-action')))
      .toEqual(['optimize', 'prune', 'tidy', 'reindex'])

    await wrapper.get('[data-console-action="optimize"]').trigger('click')
    await nextTick()
    expect(document.body.querySelector('[role="dialog"]').textContent).toContain('整理数据库表')
    const actionRequest = deferred()
    adminApi.consoleAction.mockReturnValueOnce(actionRequest.promise)
    modalAction('confirm-console-action').click()
    modalAction('confirm-console-action').click()
    expect(adminApi.consoleAction).toHaveBeenCalledTimes(1)
    expect(adminApi.consoleAction).toHaveBeenCalledWith('optimize')
    actionRequest.reject(new Error('维护动作失败'))
    await flushPromises()
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    expect(notices.notices.some((item) => item.message.includes('维护动作失败'))).toBe(true)

    adminApi.consoleAction.mockResolvedValueOnce({ message: '已整理 8 张表' })
    adminApi.console.mockResolvedValueOnce(consoleData({ runtime: { ...consoleData().runtime, goroutines: 9 } }))
    modalAction('confirm-console-action').click()
    await flushPromises()
    expect(adminApi.console).toHaveBeenCalledTimes(2)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.text()).toContain('9')
  })

  it('turns hidden-endpoint and network failures into a local-access explanation without leaking details', async () => {
    const error = new Error('dial tcp 10.0.0.7:3306 secret internal failure')
    error.status = 404
    adminApi.console.mockRejectedValue(error)
    const { wrapper } = await mountReady(ConsoleView)

    expect(wrapper.get('[role="alert"]').text()).toContain('服务器本机')
    expect(wrapper.text()).not.toContain('10.0.0.7')
    expect(wrapper.text()).not.toContain('secret internal failure')
  })

  it.each([
    ['403', Object.assign(new Error('forbidden by proxy 10.0.0.8 secret'), { status: 403 })],
    ['network', new Error('Network Error: ECONNREFUSED 10.0.0.9 internal secret')],
  ])('sanitizes %s console action access failures in both the modal and notice', async (_kind, cause) => {
    adminApi.consoleAction.mockRejectedValue(cause)
    const { wrapper, notices } = await mountReady(ConsoleView)

    await wrapper.get('[data-console-action="reindex"]').trigger('click')
    await nextTick()
    modalAction('confirm-console-action').click()
    await flushPromises()

    const dialogText = document.body.querySelector('[role="dialog"]').textContent
    const noticeText = notices.notices.map((item) => item.message).join(' ')
    expect(dialogText).toContain('仅服务器本机直连可用')
    expect(noticeText).toContain('仅服务器本机直连可用')
    expect(`${dialogText} ${noticeText}`).not.toContain(cause.message)
  })

  it('replaces internal console action errors with a generic server-log message', async () => {
    const cause = new Error('重建索引失败: SQLSTATE 42000 database secret')
    adminApi.consoleAction.mockRejectedValue(cause)
    const { wrapper, notices } = await mountReady(ConsoleView)

    await wrapper.get('[data-console-action="reindex"]').trigger('click')
    await nextTick()
    modalAction('confirm-console-action').click()
    await flushPromises()

    const dialogText = document.body.querySelector('[role="dialog"]').textContent
    const noticeText = notices.notices.map((item) => item.message).join(' ')
    expect(dialogText).toContain('维护动作失败，请在服务器本机检查服务日志或稍后重试')
    expect(noticeText).toContain('维护动作失败，请在服务器本机检查服务日志或稍后重试')
    expect(`${dialogText} ${noticeText}`).not.toContain('SQLSTATE')
    expect(`${dialogText} ${noticeText}`).not.toContain('database secret')
    expect(`${dialogText} ${noticeText}`).not.toContain(cause.message)
  })
})

describe('module request states and source safety', () => {
  it.each([
    ['动态', MomentsAdmin, () => api.moments.mockResolvedValue({ items: [], total: 0, page: 1, size: 10 }), '还没有动态'],
    ['在追', CollectionAdmin, () => api.collection.mockResolvedValue({ items: [], summary: {}, stats: {}, kinds: {}, statuses: {} }), '还没有收藏条目'],
    ['音乐', MusicAdmin, () => api.tracks.mockResolvedValue([]), '还没有曲目'],
    ['友链', LinksAdmin, () => api.links.mockResolvedValue([]), '还没有友链'],
    ['留言', CommentsAdmin, () => adminApi.comments.mockResolvedValue([]), '还没有留言'],
    ['媒体', MediaAdmin, () => adminApi.media.mockResolvedValue({ items: [], totalBytes: 0 }), '媒体库还是空的'],
  ])('%s renders a clear empty state', async (_name, component, arrange, expected) => {
    arrange()
    const { wrapper } = await mountReady(component)
    expect(wrapper.text()).toContain(expected)
  })

  it.each([
    ['动态', MomentsAdmin, () => api.moments.mockRejectedValue(new Error('动态离线'))],
    ['在追', CollectionAdmin, () => api.collection.mockRejectedValue(new Error('收藏离线'))],
    ['音乐', MusicAdmin, () => api.tracks.mockRejectedValue(new Error('曲目离线'))],
    ['友链', LinksAdmin, () => api.links.mockRejectedValue(new Error('友链离线'))],
    ['留言', CommentsAdmin, () => adminApi.comments.mockRejectedValue(new Error('留言离线'))],
    ['媒体', MediaAdmin, () => adminApi.media.mockRejectedValue(new Error('媒体离线'))],
    ['设置', SettingsAdmin, () => adminApi.settings.mockRejectedValue(new Error('设置离线'))],
  ])('%s exposes a retryable load error', async (_name, component, arrange) => {
    arrange()
    const { wrapper } = await mountReady(component)
    expect(wrapper.get('[role="alert"]').text()).toContain('离线')
    expect(wrapper.get('[role="alert"] button').text()).toContain('重试')
  })

  it('keeps module sources on the centralized API, ordinary interpolation and mobile-first breakpoints', () => {
    const files = [
      'MomentsAdmin.vue',
      'CollectionAdmin.vue',
      'MusicAdmin.vue',
      'MediaAdmin.vue',
      'LinksAdmin.vue',
      'CommentsAdmin.vue',
      'SettingsAdmin.vue',
      'ConsoleView.vue',
    ]
    const sources = files.map((file) => readFileSync(resolve(process.cwd(), 'src/views/admin', file), 'utf8'))
    const pickerSource = readFileSync(resolve(process.cwd(), 'src/components/admin/MediaPicker.vue'), 'utf8')

    for (const source of [...sources, pickerSource]) {
      expect(source).not.toMatch(/v-html|\baxios\b|\bfetch\s*\(/)
    }
    expect(sources.join('\n')).toMatch(/@media \(min-width: 48rem\)/)
    expect(sources.join('\n')).toMatch(/@media \(min-width: 64rem\)/)
    expect(pickerSource).toMatch(/@media \(min-width: 48rem\)/)
    expect(pickerSource).not.toMatch(/@media \(min-width: 40rem\)/)
    expect([...sources, pickerSource].join('\n')).toMatch(/2\.75rem/)
  })
})
