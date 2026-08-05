<script setup>
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { Icon } from '@iconify/vue'
import disc3 from '@iconify-icons/lucide/disc-3.js'
import pause from '@iconify-icons/lucide/pause.js'
import play from '@iconify-icons/lucide/play.js'
import repeat1 from '@iconify-icons/lucide/repeat-1.js'
import repeat2 from '@iconify-icons/lucide/repeat-2.js'
import refreshCw from '@iconify-icons/lucide/refresh-cw.js'
import shuffle from '@iconify-icons/lucide/shuffle.js'
import skipBack from '@iconify-icons/lucide/skip-back.js'
import skipForward from '@iconify-icons/lucide/skip-forward.js'
import { usePlayerStore } from '@/stores/player'

const player = usePlayerStore()
const barRef = ref(null)
const { current, currentTime, duration, lyrics, lyricsError, lyricsLoading, mode, playlist, playing, progress, tracks, tracksError, tracksLoading } = storeToRefs(player)

const playlistName = computed(() => playlist.value?.name || '公开歌单')
const cover = computed(() => current.value?.cover || playlist.value?.cover || '')
const activeLyric = computed(() => {
  for (let i = lyrics.value.length - 1; i >= 0; i -= 1) {
    if (lyrics.value[i].time <= currentTime.value) return lyrics.value[i].text
  }
  return ''
})
const lyricText = computed(() => {
  if (activeLyric.value) return activeLyric.value
  if (lyricsLoading.value) return '歌词加载中…'
  if (lyricsError.value) return '歌词暂不可用'
  return ' '
})
const modeIcon = computed(() => ({ list: repeat2, single: repeat1, shuffle }[mode.value] || repeat2))
const modeLabel = computed(() => ({ list: '列表循环', single: '单曲循环', shuffle: '随机播放' }[mode.value] || '列表循环'))
const displayDuration = computed(() => duration.value || Number(current.value?.duration) || 0)
const displayProgress = computed(() => {
  if (duration.value > 0) return progress.value
  if (displayDuration.value > 0) return Math.min(100, (currentTime.value / displayDuration.value) * 100)
  return 0
})

const fmt = (seconds) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

function seekFromEvent(event) {
  const bar = barRef.value
  if (!bar || !duration.value) return
  const rect = bar.getBoundingClientRect()
  player.seek((event.clientX - rect.left) / rect.width)
}

function seekByKey(delta) {
  if (!duration.value) return
  player.seek((currentTime.value + delta) / duration.value)
}

function togglePlayback() {
  if (!current.value && tracks.value.length) return player.playAt(0)
  return player.toggle()
}

function retry() {
  return player.loadTracks(true)
}

onMounted(() => {
  player.loadTracks()
})
</script>

<template>
  <aside class="home-music-panel glass glass-lit" :aria-label="playlistName" data-home-music-panel>
    <div v-if="tracksLoading && !tracks.length" class="home-music-panel__state" role="status">
      <Icon :icon="disc3" aria-hidden="true" class="home-music-panel__loading-icon" />
      <span>正在准备音乐…</span>
    </div>

    <div v-else-if="tracksError && !tracks.length" class="home-music-panel__state home-music-panel__state--error" role="alert">
      <span>{{ tracksError }}</span>
      <button type="button" class="home-music-panel__retry" title="重新加载音乐" @click="retry">
        <Icon :icon="refreshCw" aria-hidden="true" />
        <span>重新加载音乐</span>
      </button>
    </div>

    <div v-else-if="!tracks.length" class="home-music-panel__state">
      <Icon :icon="disc3" aria-hidden="true" />
      <span>暂时没有可播放曲目</span>
    </div>

    <template v-else>
      <div class="home-music-panel__player" data-home-music-player>
        <div class="home-music-panel__artwork" :class="{ 'is-playing': playing }">
          <img v-if="cover" :src="cover" alt="" loading="eager" fetchpriority="high" decoding="async">
          <Icon v-else :icon="disc3" aria-hidden="true" />
        </div>
        <div class="home-music-panel__body">
          <div class="home-music-panel__info">
            <span class="home-music-panel__status">{{ playing ? '正在播放' : 'NOW PLAYING' }}</span>
            <h2>{{ current?.title || tracks[0]?.title }}</h2>
            <p>{{ current?.artist || tracks[0]?.artist || '未知艺人' }}</p>
            <p
              class="home-music-panel__lyric"
              :class="{ 'is-placeholder': !activeLyric }"
              :title="activeLyric || undefined"
              data-home-music-lyric
            >{{ lyricText }}</p>
          </div>

          <div class="home-music-panel__transport" data-home-music-transport aria-label="播放控制">
            <div
              ref="barRef"
              class="home-music-panel__progress"
              role="slider"
              tabindex="0"
              :aria-valuenow="Math.round(displayProgress)"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="播放进度"
              @click="seekFromEvent"
              @keydown.left.prevent="seekByKey(-5)"
              @keydown.right.prevent="seekByKey(5)"
            >
              <div class="home-music-panel__progress-fill" :style="{ width: displayProgress + '%' }"></div>
            </div>
            <div class="home-music-panel__timeline">
              <span>{{ fmt(currentTime) }}</span>
              <span>{{ fmt(displayDuration) }}</span>
            </div>
            <div class="home-music-panel__controls">
              <button type="button" class="home-music-panel__control" :title="modeLabel" :aria-label="modeLabel" @click="player.cycleMode()">
                <Icon :icon="modeIcon" aria-hidden="true" />
              </button>
              <button type="button" class="home-music-panel__control" title="上一首" aria-label="上一首" @click="player.prev()">
                <Icon :icon="skipBack" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="home-music-panel__control home-music-panel__control--primary"
                :title="playing ? '暂停' : '播放'"
                :aria-label="playing ? '暂停' : '播放'"
                data-home-music-toggle
                @click="togglePlayback"
              >
                <Icon :icon="playing ? pause : play" aria-hidden="true" />
              </button>
              <button type="button" class="home-music-panel__control" title="下一首" aria-label="下一首" @click="player.next()">
                <Icon :icon="skipForward" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.home-music-panel {
  align-self: start;
  position: relative;
  display: grid;
  align-content: start;
  gap: .75rem;
  min-height: 13rem;
  padding: .85rem;
  overflow: hidden;
  background: var(--glass-bg-2);
  color: var(--ink);
}
.home-music-panel::before {
  content: '';
  position: absolute;
  inset: .65rem;
  border: 1px solid color-mix(in srgb, var(--gold-300) 48%, transparent);
  border-radius: calc(var(--radius) - .35rem);
  pointer-events: none;
}
.home-music-panel > * { position: relative; z-index: 1; }
.home-music-panel__state { display: grid; place-items: center; gap: .75rem; min-height: 11rem; padding: 1rem; color: var(--ink-2); text-align: center; }
.home-music-panel__state :deep(svg) { width: 3rem; height: 3rem; color: var(--gold-300); }
.home-music-panel__state--error { color: var(--ink); }
.home-music-panel__loading-icon { animation: home-music-spin 2.4s linear infinite; }
.home-music-panel__retry { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; min-height: 2.75rem; padding: .5rem .8rem; border: 1px solid var(--line); border-radius: .5rem; color: var(--ink); }
.home-music-panel__retry:hover { background: var(--glass-bg); }
.home-music-panel__retry :deep(svg) { width: 1rem; height: 1rem; color: inherit; }

.home-music-panel__player { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr); align-items: center; gap: .75rem; min-height: 11.25rem; }
.home-music-panel__artwork { display: grid; place-items: center; width: 5.5rem; aspect-ratio: 1; overflow: hidden; border: 2px solid var(--gold-300); border-radius: 50%; background: color-mix(in srgb, var(--blue-300) 68%, var(--gold-400)); box-shadow: 0 .8rem 1.8rem rgba(0, 0, 0, .24); }
.home-music-panel__artwork.is-playing { animation: home-music-spin 12s linear infinite; }
.home-music-panel__artwork img { width: 100%; height: 100%; object-fit: cover; }
.home-music-panel__artwork :deep(svg) { width: 2rem; height: 2rem; }
.home-music-panel__body { display: grid; align-content: space-between; gap: .7rem; min-width: 0; min-height: 11.25rem; }
.home-music-panel__info { display: grid; align-content: start; min-width: 0; }
.home-music-panel__status { display: block; overflow: hidden; color: var(--gold-300); font-family: var(--font-mono); font-size: .72rem; letter-spacing: .08em; text-overflow: ellipsis; text-transform: uppercase; white-space: nowrap; }
.home-music-panel__info h2, .home-music-panel__info p { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.home-music-panel__info h2 { margin: .25rem 0 0; color: var(--ink); font-family: var(--font-serif); font-size: 1.35rem; line-height: 1.2; }
.home-music-panel__info p { margin: .25rem 0 0; color: var(--ink-2); font-size: .875rem; }
.home-music-panel__lyric { min-height: 2.1rem; margin-top: .55rem !important; padding-top: .45rem; border-top: 1px solid var(--line); color: var(--ink) !important; font-size: .875rem !important; line-height: 1.35rem; }
.home-music-panel__lyric.is-placeholder { color: var(--ink-3) !important; }

.home-music-panel__transport { display: grid; gap: .25rem; min-width: 0; }
.home-music-panel__progress { position: relative; display: flex; align-items: center; min-height: 1.25rem; border-radius: 99px; cursor: pointer; }
.home-music-panel__progress::before { content: ''; position: absolute; right: 0; left: 0; height: .3rem; border-radius: 99px; background: var(--line); }
.home-music-panel__progress-fill { position: relative; z-index: 1; height: .3rem; border-radius: 99px; background: linear-gradient(90deg, var(--blue-300), var(--gold-300)); transition: width .1s linear; }
.home-music-panel__timeline { display: flex; justify-content: space-between; gap: .5rem; color: var(--ink-3); font-family: var(--font-mono); font-size: .75rem; font-variant-numeric: tabular-nums; }
.home-music-panel__controls { display: flex; justify-content: space-between; align-items: center; gap: .25rem; margin-top: .15rem; }
.home-music-panel__control { display: grid; place-items: center; min-width: 2.5rem; min-height: 2.5rem; border: 1px solid var(--line); border-radius: 50%; color: var(--ink); transition: transform .2s var(--ease-out), background .2s var(--ease-out); }
.home-music-panel__control:hover { background: var(--glass-bg); transform: translateY(-1px); }
.home-music-panel__control:focus-visible, .home-music-panel__progress:focus-visible, .home-music-panel__retry:focus-visible { outline: 2px solid var(--gold-300); outline-offset: 2px; }
.home-music-panel__control--primary { min-width: 2.9rem; min-height: 2.9rem; border-color: var(--gold-300); background: var(--gold-300); color: #2b1e02; box-shadow: 0 .5rem 1.2rem rgba(0, 0, 0, .2); }
.home-music-panel__control--primary:hover { background: #fff1c7; }
.home-music-panel__control :deep(svg) { width: 1.1rem; height: 1.1rem; }

@keyframes home-music-spin { to { transform: rotate(360deg); } }

@media (min-width: 48rem) {
  .home-music-panel { min-height: 17rem; padding: 1rem 1.1rem; }
  .home-music-panel__player { grid-template-columns: 7.5rem minmax(0, 1fr); gap: 1.1rem; min-height: 14.5rem; }
  .home-music-panel__artwork { width: 7.5rem; }
  .home-music-panel__body { min-height: 14.5rem; }
  .home-music-panel__info h2 { font-size: 1.55rem; }
}

@media (prefers-reduced-motion: reduce) {
  .home-music-panel__artwork.is-playing, .home-music-panel__loading-icon { animation: none; }
}
</style>
