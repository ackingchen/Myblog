<script setup>
import { computed } from 'vue'
import MarkdownBody from '@/components/MarkdownBody.vue'
import { formatDateTime } from '@/utils/format'

const props = defineProps({
  moment: { type: Object, required: true },
  compact: { type: Boolean, default: false },
})

const images = computed(() => (Array.isArray(props.moment.images) ? props.moment.images : [])
  .filter(Boolean)
  .slice(0, 9))
</script>

<template>
  <article class="moment-card glass glass-lit" :class="{ 'moment-card--compact': compact }">
    <div class="moment-card__pin" aria-hidden="true"></div>
    <header class="moment-card__meta">
      <time :datetime="moment.createdAt">{{ formatDateTime(moment.createdAt) }}</time>
      <span v-if="moment.mood" class="badge">{{ moment.mood }}</span>
      <span v-if="moment.location" class="moment-card__location">⌖ {{ moment.location }}</span>
    </header>

    <MarkdownBody :source="moment.content" compact />

    <div v-if="images.length" class="moment-card__images" :class="`has-${images.length}`">
      <img
        v-for="(image, index) in images"
        :key="`${image}-${index}`"
        :src="image"
        :alt="`碎碎念配图 ${index + 1}`"
        loading="lazy"
        decoding="async"
      >
    </div>
  </article>
</template>

<style scoped>
.moment-card {
  position: relative;
  min-width: 0;
  padding: 1.25rem;
  background: color-mix(in srgb, var(--glass-bg) 88%, var(--gold-100));
}
.moment-card__pin {
  position: absolute;
  top: .8rem;
  right: .9rem;
  width: .65rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--gold-400);
  box-shadow: 0 0 0 .3rem color-mix(in srgb, var(--gold-200) 52%, transparent);
}
.moment-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .55rem;
  padding-right: 1.5rem;
  margin-bottom: .85rem;
  color: var(--ink-3);
  font-size: .875rem;
}
.moment-card__location { color: var(--blue-600); }
.moment-card__images {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: .5rem;
  margin-top: 1rem;
}
.moment-card__images img {
  width: 100%;
  height: 100%;
  min-height: 8rem;
  max-height: 18rem;
  object-fit: cover;
  border-radius: .8rem;
  background: var(--blue-100);
}
.moment-card__images.has-1 { grid-template-columns: 1fr; }
.moment-card--compact { padding: 1rem; }
.moment-card--compact .moment-card__images img { max-height: 12rem; }

@media (min-width: 48rem) {
  .moment-card { padding: 1.5rem; }
  .moment-card__images { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .moment-card__images.has-1 { grid-template-columns: minmax(0, 30rem); }
  .moment-card__images.has-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
