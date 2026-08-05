<script setup>
import { formatDuration, formatNumber } from '@/utils/format'

defineProps({
  track: { type: Object, required: true },
  index: { type: Number, required: true },
  current: { type: Boolean, default: false },
  playing: { type: Boolean, default: false },
})

defineEmits(['play'])
</script>

<template>
  <article class="track-row glass-soft" :class="{ 'is-current': current }">
    <span class="track-row__index" aria-hidden="true">
      {{ current && playing ? '♪' : String(index + 1).padStart(2, '0') }}
    </span>
    <div class="track-row__cover">
      <img v-if="track.cover" :src="track.cover" :alt="`${track.title} 封面`" loading="lazy" decoding="async">
      <span v-else aria-hidden="true">♪</span>
    </div>
    <div class="track-row__meta">
      <h3>{{ track.title }}</h3>
      <p>{{ [track.artist, track.album].filter(Boolean).join(' · ') || '未署名曲目' }}</p>
    </div>
    <div class="track-row__facts">
      <span>{{ formatNumber(track.plays || 0) }} 次播放</span>
      <span v-if="track.duration">{{ formatDuration(track.duration) }}</span>
    </div>
    <button
      type="button"
      class="track-row__play"
      :data-track-index="index"
      :aria-label="`${current && playing ? '暂停' : '播放'} ${track.title}`"
      @click="$emit('play', index)"
    >
      <span aria-hidden="true">{{ current && playing ? 'Ⅱ' : '▶' }}</span>
    </button>
  </article>
</template>

<style scoped>
.track-row {
  display: grid;
  grid-template-columns: 2rem 3.25rem minmax(0, 1fr) 2.75rem;
  align-items: center;
  gap: .75rem;
  padding: .75rem;
  transition: border-color .2s, background .2s, transform .2s var(--ease-out);
}
.track-row:hover { transform: translateY(-2px); border-color: var(--blue-300); }
.track-row.is-current { background: color-mix(in srgb, var(--blue-100) 72%, var(--glass-bg)); border-color: var(--blue-300); }
.track-row__index { color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; text-align: center; }
.track-row__cover {
  display: grid;
  place-items: center;
  width: 3.25rem;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: .75rem;
  background: linear-gradient(145deg, var(--blue-400), var(--gold-400));
  color: #fff;
}
.track-row__cover img { width: 100%; height: 100%; object-fit: cover; }
.track-row__meta { min-width: 0; }
.track-row__meta h3, .track-row__meta p { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.track-row__meta h3 { font-size: 1rem; }
.track-row__meta p { margin: .15rem 0 0; color: var(--ink-3); font-size: .875rem; }
.track-row__facts { display: none; color: var(--ink-3); font-size: .875rem; text-align: right; }
.track-row__play {
  display: grid;
  place-items: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--blue-400), var(--blue-600));
  color: #fff;
  box-shadow: 0 .35rem 1rem -.5rem rgba(43, 131, 240, .9);
}

@media (min-width: 48rem) {
  .track-row { grid-template-columns: 2.5rem 3.5rem minmax(0, 1fr) auto 3rem; padding: .8rem 1rem; }
  .track-row__facts { display: grid; }
}
</style>
