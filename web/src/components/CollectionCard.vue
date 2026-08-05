<script setup>
import { computed } from 'vue'
import {
  collectionKindLabel,
  collectionStatusLabel,
  safeExternalUrl,
} from '@/utils/publicPages'

const props = defineProps({
  item: { type: Object, required: true },
  kinds: { type: [Array, Object], default: undefined },
  statuses: { type: [Array, Object], default: undefined },
})

const href = computed(() => safeExternalUrl(props.item.link))
const rating = computed(() => {
  const value = Number(props.item.rating)
  return Number.isFinite(value) ? Math.max(0, Math.min(10, value)) : 0
})
</script>

<template>
  <article class="collection-card glass glass-lit hoverable">
    <div class="collection-card__cover">
      <img
        v-if="item.cover"
        :src="item.cover"
        :alt="`${item.title} 封面`"
        loading="lazy"
        decoding="async"
      >
      <span v-else aria-hidden="true">{{ (item.title || '?').slice(0, 1) }}</span>
      <span v-if="item.pinned" class="badge badge-gold collection-card__pin">置顶</span>
    </div>

    <div class="collection-card__body">
      <div class="collection-card__labels">
        <span class="eyebrow">{{ collectionKindLabel(item.kind, kinds) }}</span>
        <span class="badge">{{ collectionStatusLabel(item.status, statuses) }}</span>
      </div>
      <h3>{{ item.title }}</h3>
      <p v-if="item.subtitle" class="collection-card__subtitle">{{ item.subtitle }}</p>

      <div class="collection-card__facts">
        <span v-if="item.progress"><b>进度</b>{{ item.progress }}</span>
        <span v-if="rating"><b>评分</b>{{ rating }} / 10</span>
      </div>
      <div v-if="rating" class="collection-card__rating" :aria-label="`评分 ${rating} / 10`">
        <span v-for="score in 10" :key="score" :class="{ active: score <= rating }" aria-hidden="true"></span>
      </div>

      <p v-if="item.comment" class="collection-card__comment">{{ item.comment }}</p>
      <a
        v-if="href"
        class="collection-card__link"
        :href="href"
        target="_blank"
        rel="noopener noreferrer"
      >查看来源 <span aria-hidden="true">↗</span></a>
    </div>
  </article>
</template>

<style scoped>
.collection-card { display: flex; flex-direction: column; min-width: 0; overflow: hidden; }
.collection-card__cover {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  background: linear-gradient(145deg, var(--blue-200), var(--blue-400), var(--gold-300));
  color: rgba(255, 255, 255, .9);
  font-family: var(--font-serif);
  font-size: clamp(2.5rem, 15vw, 5rem);
}
.collection-card__cover img { width: 100%; height: 100%; object-fit: cover; }
.collection-card__pin { position: absolute; top: .75rem; left: .75rem; font-size: .875rem; }
.collection-card__body { display: flex; flex: 1; flex-direction: column; gap: .65rem; padding: 1.15rem; }
.collection-card__labels { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
.collection-card__labels .eyebrow { margin: 0; }
.collection-card h3 { font-family: var(--font-serif); font-size: 1.25rem; }
.collection-card__subtitle, .collection-card__comment { margin: 0; color: var(--ink-3); font-size: .9rem; }
.collection-card__comment { color: var(--ink-2); line-height: 1.75; }
.collection-card__facts { display: flex; flex-wrap: wrap; gap: .75rem; color: var(--ink-2); font-size: .875rem; }
.collection-card__facts span { display: inline-flex; gap: .35rem; }
.collection-card__facts b { color: var(--ink-3); font-weight: 500; }
.collection-card__rating { display: grid; grid-template-columns: repeat(10, 1fr); gap: .2rem; }
.collection-card__rating span { height: .3rem; border-radius: 999px; background: var(--line); }
.collection-card__rating span.active { background: linear-gradient(90deg, var(--blue-400), var(--gold-400)); }
.collection-card__link {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  min-height: 2.75rem;
  margin-top: auto;
  color: var(--blue-600);
  font-size: .9rem;
  font-weight: 700;
}
</style>
