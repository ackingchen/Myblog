import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlayerStore } from '@/stores/player'
import HomeMusicPanel from './HomeMusicPanel.vue'

describe('HomeMusicPanel', () => {
  let pinia
  let player

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    player = usePlayerStore()
    player.playlist = {
      id: '18144070114',
      name: '八月夜航',
      cover: 'https://img.example.com/playlist.jpg',
      trackCount: 1,
    }
    player.tracks = [{
      id: '1001',
      title: '海风',
      artist: '青空',
      album: '八月',
      cover: 'https://img.example.com/track.jpg',
      duration: 183,
    }]
  })

  it('starts playback from the compact player controls', async () => {
    const toggle = vi.spyOn(player, 'toggle').mockResolvedValue()
    const wrapper = mount(HomeMusicPanel, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(wrapper.get('[data-home-music-panel]').attributes('aria-label')).toBe('八月夜航')
    expect(wrapper.get('[data-home-music-player]').text()).toContain('海风')
    await wrapper.get('[data-home-music-toggle]').trigger('click')

    expect(toggle).toHaveBeenCalledOnce()
  })

  it('shows the current lyric in a compact player without a track list', async () => {
    player.currentTime = 3.2
    player.lyrics = [
      { time: 1, text: '上一句' },
      { time: 3, text: '当前句' },
      { time: 5, text: '下一句' },
    ]
    vi.spyOn(player, 'loadTracks').mockResolvedValue(player.tracks)

    const wrapper = mount(HomeMusicPanel, { global: { plugins: [pinia] } })
    await flushPromises()

    expect(wrapper.get('[data-home-music-lyric]').text()).toBe('当前句')
    expect(wrapper.get('[data-home-music-transport]').exists()).toBe(true)
    expect(wrapper.find('ol').exists()).toBe(false)
  })
})
