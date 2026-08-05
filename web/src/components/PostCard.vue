<script setup>
import { computed, ref } from 'vue'
import { formatDate } from '@/utils/format'

const props = defineProps({
  post: { type: Object, required: true },
  featured: { type: Boolean, default: false },
  tilted: { type: Boolean, default: false },
  rotateAmplitude: { type: Number, default: 8 },
  scaleOnHover: { type: Number, default: 1.025 },
})

const RESTING_TRANSFORM = 'perspective(56rem) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)'
const tiltTransform = ref(RESTING_TRANSFORM)
const glarePosition = ref({ x: 50, y: 50 })
const tiltActive = ref(false)

const date = computed(() => formatDate(props.post.createdAt))
const coverCredit = computed(() => {
  const credit = props.post.coverAttribution
  const artist = typeof credit?.artist === 'string' ? credit.artist.trim() : ''
  if (!artist) return null
  return {
    artist,
    url: typeof credit.url === 'string' ? credit.url.trim() : '',
  }
})

const tiltStyle = computed(() => {
  if (!props.tilted) return undefined
  return {
    transform: tiltTransform.value,
    '--tilt-glare-x': `${glarePosition.value.x}%`,
    '--tilt-glare-y': `${glarePosition.value.y}%`,
    '--tilt-glare-opacity': tiltActive.value ? '.7' : '0',
  }
})

function matchesMedia(query) {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(query).matches
}

function canTilt(event) {
  if (!props.tilted || event.pointerType === 'touch') return false
  if (matchesMedia('(prefers-reduced-motion: reduce)')) return false
  return matchesMedia('(hover: hover) and (pointer: fine)')
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function tidyNumber(value) {
  return Number(value.toFixed(2))
}

function resetTilt() {
  if (!props.tilted) return
  tiltTransform.value = RESTING_TRANSFORM
  glarePosition.value = { x: 50, y: 50 }
  tiltActive.value = false
}

function updateTilt(event) {
  if (!canTilt(event)) {
    resetTilt()
    return
  }

  const rect = event.currentTarget.getBoundingClientRect()
  if (!rect.width || !rect.height) {
    resetTilt()
    return
  }

  const x = clamp((event.clientX - rect.left) / rect.width, 0, 1)
  const y = clamp((event.clientY - rect.top) / rect.height, 0, 1)
  const amplitude = clamp(props.rotateAmplitude, 0, 20)
  const scale = clamp(props.scaleOnHover, 1, 1.08)
  const rotateX = tidyNumber((.5 - y) * 2 * amplitude)
  const rotateY = tidyNumber((x - .5) * 2 * amplitude)

  tiltTransform.value = `perspective(56rem) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(${scale}, ${scale}, ${scale})`
  glarePosition.value = {
    x: tidyNumber(x * 100),
    y: tidyNumber(y * 100),
  }
  tiltActive.value = true
}
</script>

<template>
  <article
    class="card glass glass-lit hoverable"
    :class="{ featured, 'is-tilted': tilted }"
    :style="tiltStyle"
    @pointermove="updateTilt"
    @pointerleave="resetTilt"
    @pointercancel="resetTilt"
  >
    <div class="cover">
      <img v-if="post.cover" :src="post.cover" alt="" aria-hidden="true" loading="lazy" decoding="async">
      <span v-else class="cover-ph" aria-hidden="true">{{ (post.title || '?').slice(0, 1) }}</span>
      <span v-if="post.pinned" class="pin badge-gold badge">置顶</span>
      <p v-if="coverCredit" class="cover-credit" data-cover-credit>
        <a
          v-if="coverCredit.url"
          :href="coverCredit.url"
          target="_blank"
          rel="noopener noreferrer"
        >插画：{{ coverCredit.artist }}</a>
        <span v-else>插画：{{ coverCredit.artist }}</span>
      </p>
    </div>

    <div class="body">
      <div class="row top">
        <span class="eyebrow">{{ post.category }}</span>
        <span class="muted dot">·</span>
        <time class="muted" :datetime="post.createdAt">{{ date }}</time>
      </div>

      <h3 class="title">
        <RouterLink :to="`/post/${encodeURIComponent(post.slug)}`"><slot name="title">{{ post.title }}</slot></RouterLink>
      </h3>
      <p v-if="post.subtitle" class="sub muted">{{ post.subtitle }}</p>

      <p class="excerpt">
        <slot name="excerpt">{{ post.snippet || post.excerpt }}</slot>
      </p>

      <div class="foot">
        <div class="chips">
          <RouterLink
            v-for="t in (post.tags || []).slice(0, 3)" :key="t.id || t.name"
            class="chip" :to="{ name: 'posts', query: { tag: t.name } }"
          >#{{ t.name }}</RouterLink>
        </div>
        <div class="stat muted">
          <span>{{ post.readingTime }} 分钟</span>
          <span>{{ post.views }} 阅读</span>
          <span v-if="post.commentCount">{{ post.commentCount }} 评论</span>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.card { display: flex; flex-direction: column; overflow: hidden; }

.card.is-tilted {
  isolation: isolate;
  transform-origin: center;
  transform-style: preserve-3d;
  backface-visibility: hidden;
  transition: transform .18s var(--ease-out), box-shadow .35s var(--ease-out);
}
.card.is-tilted::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 4;
  border-radius: inherit;
  background: radial-gradient(
    circle at var(--tilt-glare-x, 50%) var(--tilt-glare-y, 50%),
    rgba(255, 255, 255, .42),
    rgba(134, 195, 255, .12) 22%,
    transparent 54%
  );
  opacity: var(--tilt-glare-opacity, 0);
  pointer-events: none;
  transition: opacity .2s var(--ease-out);
}

.cover {
  position: relative; display: block;
  aspect-ratio: 16 / 9; overflow: hidden;
  background: linear-gradient(135deg, var(--blue-200), var(--lilac) 60%, var(--gold-200));
  display: grid; place-items: center;
}
.cover img { width: 100%; height: 100%; object-fit: cover; transition: transform .55s var(--ease-out); }
.card:hover .cover img { transform: scale(1.06); }
.cover-ph {
  font-family: var(--font-serif); font-size: 2.6rem; font-weight: 700;
  color: rgba(255, 255, 255, .8); text-shadow: 0 2px 12px rgba(0, 0, 0, .12);
}
.pin { position: absolute; top: .6rem; left: .6rem; }
.cover-credit {
  position: absolute; inset-inline: 0; bottom: 0; margin: 0;
  background: rgba(15, 23, 42, .72); color: #fff;
  font-size: .875rem; line-height: 1.35;
}
.cover-credit a, .cover-credit span {
  display: flex; align-items: center; min-height: 2.75rem;
  padding: .25rem .8rem; color: inherit; overflow-wrap: anywhere;
}
.cover-credit a:hover, .cover-credit a:focus-visible { background: rgba(15, 23, 42, .2); }

.body { padding: 1rem 1.15rem 1.15rem; display: flex; flex-direction: column; gap: .45rem; flex: 1; }
.top { font-size: .875rem; gap: .4rem; }
.dot { opacity: .5; }

.title { font-size: 1.06rem; line-height: 1.45; }
.title a { display: inline-flex; align-items: center; min-height: 2.75rem; transition: color .2s; }
.title a:hover { color: var(--blue-500); }
.sub { font-size: .875rem; margin: 0; }

.excerpt {
  margin: 0; font-size: .9rem; line-height: 1.75; color: var(--ink-2);
  display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3;
  -webkit-box-orient: vertical; overflow: hidden;
}
.excerpt :deep(mark) {
  background: var(--gold-200); color: var(--ink);
  padding: 0 .15em; border-radius: 3px;
}

.foot {
  margin-top: auto; padding-top: .7rem;
  display: flex; align-items: center; justify-content: space-between; gap: .6rem;
  flex-wrap: wrap;
}
.chips .chip { min-height: 2.75rem; font-size: .875rem; padding: .18rem .7rem; }
.stat { display: flex; flex-wrap: wrap; gap: .6rem; font-size: .875rem; }

/* 头条：移动端仍保持单列，宽屏再横向排布。 */
.card.featured .body { padding: 1.1rem 1.2rem 1.2rem; gap: .6rem; }
.card.featured .title { font-size: clamp(1.3rem, 2.6vw, 1.9rem); }
.card.featured .excerpt { -webkit-line-clamp: 4; line-clamp: 4; font-size: .9rem; }

@media (min-width: 64rem) {
  .card.featured { flex-direction: row; }
  .card.featured .cover { aspect-ratio: auto; width: 46%; flex: none; }
  .card.featured .body { padding: 1.6rem 1.8rem; }
}

@media (hover: hover) and (pointer: fine) {
  .card.is-tilted { will-change: transform; }
}

@media (prefers-reduced-motion: reduce), (hover: none), (pointer: coarse) {
  .card.is-tilted {
    transform: none !important;
    will-change: auto;
  }
  .card.is-tilted::after { display: none; }
}
</style>
