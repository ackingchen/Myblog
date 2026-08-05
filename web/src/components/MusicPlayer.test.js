import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api'
import { usePlayerStore } from '@/stores/player'
import MusicPlayer from './MusicPlayer.vue'

vi.mock('@/api', () => ({
  api: {
    musicPlaylist: vi.fn(),
    musicSource: vi.fn(),
    tracks: vi.fn(),
    playTrack: vi.fn(),
  },
}))

describe('MusicPlayer viewport safety', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    api.tracks.mockResolvedValue([{
      id: 1,
      title: 'Sunrise Drive',
      artist: 'SoundHelix',
      src: 'https://example.com/song.mp3',
    }])
    api.musicPlaylist.mockResolvedValue({
      id: '18144070114',
      name: '八月夜航',
      tracks: [{
        id: '1001',
        title: 'Sunrise Drive',
        artist: 'SoundHelix',
      }],
    })
    api.musicSource.mockResolvedValue({ url: 'https://example.com/song.mp3' })
  })

  it('stays out of the viewport until playback is engaged, then reserves a dock safe area', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(MusicPlayer, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(wrapper.find('.player').exists()).toBe(false)
    expect(wrapper.find('.player-safe-area').exists()).toBe(false)

    const player = usePlayerStore()
    player.engaged = true
    await nextTick()

    expect(wrapper.find('.player').exists()).toBe(true)
    expect(wrapper.find('.player-safe-area').attributes('aria-hidden')).toBe('true')
  })

  it('shows the current synchronized lyric between the playback times', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const player = usePlayerStore()
    player.engaged = true
    player.currentTime = 3.2
    player.lyrics = [
      { time: 1, text: '上一句' },
      { time: 3, text: '当前句' },
      { time: 5, text: '下一句' },
    ]

    const wrapper = mount(MusicPlayer, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(wrapper.get('[data-player-lyric]').text()).toBe('当前句')
  })
})
