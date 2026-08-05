<script setup>
import { onMounted, computed, ref } from 'vue'
import { usePlayerStore } from '@/stores/player'

const player = usePlayerStore()
const barRef = ref(null)

onMounted(async () => {
  player.restore()
  await player.loadTracks()
})

const fmt = (s) => {
  if (!Number.isFinite(s) || s <= 0) return '0:00'
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

const MODE_LABEL = { list: '列表循环', single: '单曲循环', shuffle: '随机播放' }
const MODE_ICON = { list: '🔁', single: '🔂', shuffle: '🔀' }

const hasTracks = computed(() => player.tracks.length > 0)
const showPlayer = computed(() => hasTracks.value && player.engaged)
const activeLyric = computed(() => {
  for (let i = player.lyrics.length - 1; i >= 0; i -= 1) {
    const line = player.lyrics[i]
    if (line.time <= player.currentTime) return line.text
  }
  return ''
})
const playerMessage = computed(() => {
  if (activeLyric.value) return activeLyric.value
  if (player.error) return player.error
  if (player.loading) return '加载中…'
  if (player.lyricsLoading) return '歌词加载中…'
  if (player.lyricsError) return '歌词暂不可用'
  return ''
})
const playerMessageIsError = computed(() => !activeLyric.value && Boolean(player.error || player.lyricsError))

function seekFromEvent(e) {
  const el = barRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  player.seek((e.clientX - rect.left) / rect.width)
}

// 键盘也能调进度，别让进度条只对鼠标友好
function seekByKey(delta) {
  if (!player.duration) return
  player.seek((player.currentTime + delta) / player.duration)
}
</script>

<template>
  <div v-if="showPlayer" class="player-safe-area" aria-hidden="true"></div>
  <div v-if="showPlayer" class="player" :class="{ expanded: player.expanded }">
    <!-- 展开后的播放列表 -->
    <div v-if="player.expanded" class="playlist glass glass-lit">
      <div class="pl-head">
        <strong>播放列表</strong>
        <span class="muted">{{ player.tracks.length }} 首</span>
      </div>
      <ul class="pl-list">
        <li v-for="(t, i) in player.tracks" :key="t.id">
          <button
            type="button"
            class="pl-row"
            :class="{ on: i === player.index }"
            :aria-label="`播放 ${t.title}`"
            @click="player.playAt(i)"
          >
            <span class="pl-idx">{{ i === player.index && player.playing ? '♪' : String(i + 1).padStart(2, '0') }}</span>
            <span class="pl-title">{{ t.title }}</span>
            <span class="pl-artist muted">{{ t.artist }}</span>
          </button>
        </li>
      </ul>
    </div>

    <div class="dock glass glass-lit">
      <button class="cover" :title="player.expanded ? '收起列表' : '展开列表'" @click="player.expanded = !player.expanded">
        <img v-if="player.current?.cover" :src="player.current.cover" alt="" loading="lazy" decoding="async">
        <span v-else class="cover-fallback" :class="{ spin: player.playing }">♪</span>
      </button>

      <div class="meta">
        <div class="title-row">
          <strong class="title">{{ player.current?.title || '未选择' }}</strong>
          <span v-if="player.current?.artist" class="artist muted">— {{ player.current.artist }}</span>
        </div>
        <div
          ref="barRef" class="bar" role="slider" tabindex="0"
          :aria-valuenow="Math.round(player.progress)" aria-valuemin="0" aria-valuemax="100"
          aria-label="播放进度"
          @click="seekFromEvent"
          @keydown.left.prevent="seekByKey(-5)"
          @keydown.right.prevent="seekByKey(5)"
        >
          <div class="bar-fill" :style="{ width: player.progress + '%' }">
            <i class="bar-dot"></i>
          </div>
        </div>
        <div class="times">
          <span class="time">{{ fmt(player.currentTime) }}</span>
          <span
            class="player-lyric"
            :class="{ err: playerMessageIsError, muted: !activeLyric }"
            :title="activeLyric || undefined"
            aria-live="polite"
            data-player-lyric
          >{{ playerMessage }}</span>
          <span class="time">{{ fmt(player.duration) }}</span>
        </div>
      </div>

      <div class="controls">
        <button class="ctl" title="上一首" @click="player.prev()">⏮</button>
        <button class="ctl main" :title="player.playing ? '暂停' : '播放'" @click="player.toggle()">
          {{ player.playing ? '❚❚' : '▶' }}
        </button>
        <button class="ctl" title="下一首" @click="player.next()">⏭</button>
        <button class="ctl" :title="MODE_LABEL[player.mode]" @click="player.cycleMode()">
          {{ MODE_ICON[player.mode] }}
        </button>
        <div class="vol">
          <button class="ctl" :title="player.muted ? '取消静音' : '静音'" @click="player.toggleMute()">
            {{ player.muted || player.volume === 0 ? '🔇' : '🔊' }}
          </button>
          <input
            class="vol-range" type="range" min="0" max="1" step="0.01"
            :value="player.volume" aria-label="音量"
            @input="player.setVolume(Number($event.target.value))"
          >
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.player-safe-area {
  height: calc(5.25rem + env(safe-area-inset-bottom));
  pointer-events: none;
}
.player {
  position: fixed; left: 50%; bottom: calc(1rem + env(safe-area-inset-bottom)); z-index: 90;
  transform: translateX(-50%);
  width: min(760px, calc(100% - 1.6rem));
  display: grid; gap: .6rem;
}

.dock {
  display: flex; align-items: center; gap: .9rem;
  padding: .6rem .9rem;
  border-radius: var(--radius);
}

.cover {
  width: 3rem; height: 3rem; flex: none;
  border-radius: 12px; overflow: hidden;
  background: linear-gradient(135deg, var(--blue-400), var(--gold-400));
  display: grid; place-items: center;
  box-shadow: 0 4px 12px -3px rgba(43, 131, 240, .5);
  transition: transform .3s var(--ease-spring);
}
.cover:hover { transform: scale(1.05); }
.cover img { width: 100%; height: 100%; object-fit: cover; }
.cover-fallback { color: #fff; font-size: 1.3rem; }
.cover-fallback.spin { animation: spin 3.5s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.meta { flex: 1; min-width: 0; display: grid; gap: .25rem; }
.title-row { display: flex; align-items: baseline; gap: .4rem; min-width: 0; }
.title { font-size: .88rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.artist { font-size: .875rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.bar {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  border-radius: 99px;
  cursor: pointer;
  background: transparent;
}
.bar::before {
  content: '';
  position: absolute;
  right: 0;
  left: 0;
  height: .35rem;
  border-radius: 99px;
  background: var(--line);
}
.bar-fill {
  position: relative;
  z-index: 1;
  height: .35rem;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--blue-400), var(--gold-400));
  transition: width .1s linear;
}
.bar-dot {
  position: absolute; right: -4px; top: 50%; transform: translateY(-50%);
  width: 9px; height: 9px; border-radius: 50%;
  background: #fff; box-shadow: 0 0 0 2px var(--blue-400);
  opacity: 0; transition: opacity .2s;
}
.bar:hover .bar-dot, .bar:focus-visible .bar-dot { opacity: 1; }

.times {
  display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; gap: .5rem;
  font-size: .875rem; color: var(--ink-3); font-variant-numeric: tabular-nums;
}
.player-lyric {
  display: block;
  min-width: 0;
  min-height: 1.5rem;
  line-height: 1.5rem;
  overflow: hidden;
  color: var(--ink-2);
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.times .err { color: var(--coral); }

.controls { display: flex; align-items: center; gap: .15rem; flex: none; }
.ctl {
  min-width: 2.75rem; min-height: 2.75rem; display: grid; place-items: center;
  border-radius: 50%; font-size: .875rem; color: var(--ink-2);
  transition: all .2s var(--ease-out);
}
.ctl:hover { background: var(--glass-bg-2); color: var(--blue-500); }
.ctl.main {
  min-width: 3rem; min-height: 3rem; font-size: .9rem; color: #fff;
  background: linear-gradient(135deg, var(--blue-400), var(--blue-600));
  box-shadow: 0 3px 10px -3px rgba(43, 131, 240, .6);
}
.ctl.main:hover { color: #fff; transform: scale(1.06); }

.vol { display: flex; align-items: center; }
.vol-range { width: 0; min-height: 2.75rem; opacity: 0; transition: width .25s var(--ease-out), opacity .2s; }
.vol:hover .vol-range, .vol-range:focus { width: 4.5rem; opacity: 1; }
.vol-range { accent-color: var(--blue-500); }

.playlist { padding: .8rem; max-height: 15rem; display: flex; flex-direction: column; }
.pl-head { display: flex; justify-content: space-between; align-items: baseline; padding: 0 .4rem .5rem; font-size: .875rem; }
.pl-list { list-style: none; margin: 0; padding: 0; overflow-y: auto; }
.pl-list li { margin: 0; padding: 0; }
.pl-row {
  display: grid; grid-template-columns: 1.6rem 1fr auto; gap: .6rem; align-items: center;
  width: 100%; min-height: 2.75rem; padding: .38rem .5rem; border-radius: 8px; cursor: pointer; font-size: .875rem;
  text-align: left;
  transition: background .18s;
}
.pl-row:hover { background: var(--glass-bg-2); }
.pl-row.on { background: var(--blue-100); color: var(--blue-600); font-weight: 600; }
.pl-idx { font-size: .875rem; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.pl-row.on .pl-idx { color: var(--blue-500); }
.pl-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pl-artist { font-size: .875rem; }

@media (max-width: 768px) {
  .player-safe-area { height: calc(11rem + env(safe-area-inset-bottom)); }
  .player { bottom: calc(.6rem + env(safe-area-inset-bottom)); }
  .dock {
    display: grid;
    grid-template-areas:
      'cover controls'
      'meta meta';
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
  }
  .cover { grid-area: cover; }
  .meta { grid-area: meta; }
  .controls { grid-area: controls; justify-content: flex-end; }
  .times { grid-template-columns: minmax(0, 1fr); }
  .times .time, .vol { display: none; }
  .dock { gap: .5rem .6rem; padding: .5rem .6rem; }
  .cover { width: 2.75rem; height: 2.75rem; }
}
</style>
