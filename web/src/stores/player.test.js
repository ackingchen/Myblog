import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { usePlayerStore } from './player'

let store
let audio

vi.mock('@/api', () => ({
  api: {
    musicPlaylist: vi.fn(),
    musicSource: vi.fn(),
    musicLyrics: vi.fn(),
    playTrack: vi.fn(),
    tracks: vi.fn(),
  },
}))

class StubAudio {
  constructor() {
    this.currentTime = 0
    this.duration = 180
    this.listeners = new Map()
    this.muted = false
    this.preload = ''
    this.src = ''
    this.volume = 1
  }

  addEventListener(name, listener) {
    this.listeners.set(name, listener)
  }

  emit(name) {
    this.listeners.get(name)?.()
  }

  async play() {
    this.emit('play')
  }

  pause() {
    this.emit('pause')
  }

  load() {}
}

function deferred() {
  let resolve
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

describe('player store persistence restore', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.stubGlobal('Audio', class extends StubAudio {
      constructor() {
        super()
        audio = this
      }
    })
    setActivePinia(createPinia())
    store = usePlayerStore()
  })

  afterEach(() => {
    store.$dispose()
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it.each([
    ['not-a-number', 0.7],
    ['2', 1],
    ['-1', 0],
  ])('restores a safe volume from persisted value %s', (persisted, expected) => {
    localStorage.setItem('buchuo.player.volume', persisted)

    store.restore()

    expect(store.volume).toBe(expected)
  })

  it('keeps the default mode when persistence contains an unsupported value', () => {
    localStorage.setItem('buchuo.player.mode', 'repeat-everything')

    store.restore()

    expect(store.mode).toBe('list')
  })

  it('restores valid persisted player preferences', () => {
    localStorage.setItem('buchuo.player.volume', '0.35')
    localStorage.setItem('buchuo.player.mode', 'shuffle')

    store.restore()

    expect(store.volume).toBe(0.35)
    expect(store.mode).toBe('shuffle')
  })

  it('loads the fixed playlist and resolves a trusted audio URL before playing', async () => {
    api.musicPlaylist.mockResolvedValue({
      id: '18144070114',
      name: '八月夜航',
      cover: 'https://img.example.com/playlist.jpg',
      trackCount: 1,
      tracks: [{ id: '1001', title: '海风', artist: '青空', album: '八月', duration: 183 }],
    })
    api.musicSource.mockResolvedValue({ url: 'https://media.example.com/1001.mp3' })

    await store.loadTracks()
    await store.playAt(0)

    expect(api.musicPlaylist).toHaveBeenCalledTimes(1)
    expect(store.playlist.name).toBe('八月夜航')
    expect(api.musicSource).toHaveBeenCalledWith('1001')
    expect(audio.src).toBe('https://media.example.com/1001.mp3')
  })

  it('loads timed lyrics without delaying the selected track', async () => {
    api.musicPlaylist.mockResolvedValue({
      id: '18144070114',
      name: '八月夜航',
      tracks: [{ id: '1001', title: '海风', artist: '青空' }],
    })
    api.musicSource.mockResolvedValue({ url: 'https://media.example.com/1001.mp3' })
    api.musicLyrics.mockResolvedValue({ lyrics: '[00:01.00]第一句\n[00:02.50]第二句' })

    await store.loadTracks()
    await store.playAt(0)
    await flushPromises()

    expect(audio.src).toBe('https://media.example.com/1001.mp3')
    expect(api.musicLyrics).toHaveBeenCalledWith('1001')
    expect(store.lyrics).toEqual([
      { time: 1, text: '第一句' },
      { time: 2.5, text: '第二句' },
    ])
  })

  it('ignores lyrics that arrive after the listener has selected another song', async () => {
    const firstLyrics = deferred()
    const secondLyrics = deferred()
    api.musicPlaylist.mockResolvedValue({
      id: '18144070114',
      name: '八月夜航',
      tracks: [
        { id: '1001', title: '旧曲', artist: '青空' },
        { id: '1002', title: '新曲', artist: '夏日' },
      ],
    })
    api.musicSource.mockResolvedValue({ url: 'https://media.example.com/source.mp3' })
    api.musicLyrics.mockImplementation((id) => id === '1001' ? firstLyrics.promise : secondLyrics.promise)

    await store.loadTracks()
    await store.playAt(0)
    await flushPromises()
    await store.playAt(1)
    await flushPromises()

    secondLyrics.resolve({ lyrics: '[00:01.00]新歌词' })
    await flushPromises()
    firstLyrics.resolve({ lyrics: '[00:01.00]旧歌词' })
    await flushPromises()

    expect(store.lyrics).toEqual([{ time: 1, text: '新歌词' }])
  })

  it('ignores an old audio URL response after the listener chooses another song', async () => {
    const firstSource = deferred()
    const secondSource = deferred()
    api.musicPlaylist.mockResolvedValue({
      id: '18144070114',
      name: '八月夜航',
      tracks: [
        { id: '1001', title: '旧曲', artist: '青空' },
        { id: '1002', title: '新曲', artist: '夏日' },
      ],
    })
    api.musicSource.mockImplementation((id) => id === '1001' ? firstSource.promise : secondSource.promise)

    await store.loadTracks()
    const firstPlayback = store.playAt(0)
    await flushPromises()
    const secondPlayback = store.playAt(1)
    await flushPromises()

    secondSource.resolve({ url: 'https://media.example.com/new.mp3' })
    await secondPlayback
    firstSource.resolve({ url: 'https://media.example.com/old.mp3' })
    await firstPlayback

    expect(audio.src).toBe('https://media.example.com/new.mp3')
  })
})
