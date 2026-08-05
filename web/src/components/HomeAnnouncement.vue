<script setup>
import { computed } from 'vue'
import { Icon } from '@iconify/vue'
import bell from '@iconify-icons/lucide/bell.js'
import { useSiteStore } from '@/stores/site'

const site = useSiteStore()

const title = computed(() => String(site.settings.home_notice_title || '').trim() || '公告')
const content = computed(() => String(site.settings.home_notice_content || '').trim() || '欢迎来到不辍。新的文章与小站动态会在这里发布。')
</script>

<template>
  <aside class="home-announcement home-announcement--top-aligned glass glass-lit" aria-label="站点公告" data-home-announcement>
    <div class="home-announcement__eyebrow">
      <Icon :icon="bell" aria-hidden="true" />
      <span>NOTICE BOARD</span>
    </div>
    <div class="home-announcement__body">
      <h2 data-home-announcement-title>{{ title }}</h2>
      <p data-home-announcement-content>{{ content }}</p>
    </div>
  </aside>
</template>

<style scoped>
.home-announcement {
  position: relative;
  display: grid;
  align-content: start;
  gap: 1.5rem;
  min-height: 13rem;
  padding: 1.1rem;
  overflow: hidden;
  background: var(--glass-bg-2);
}
.home-announcement::before {
  content: '';
  position: absolute;
  inset: .65rem;
  border: 1px solid color-mix(in srgb, var(--gold-300) 42%, transparent);
  border-radius: calc(var(--radius) - .35rem);
  pointer-events: none;
}
.home-announcement > * { position: relative; z-index: 1; }
.home-announcement__eyebrow { display: inline-flex; align-items: center; gap: .45rem; color: var(--gold-500); font-family: var(--font-mono); font-size: .72rem; font-weight: 800; letter-spacing: .1em; }
.home-announcement__eyebrow :deep(svg) { width: 1rem; height: 1rem; }
.home-announcement__body { min-width: 0; }
.home-announcement h2 { margin: 0; color: var(--ink-1); font-family: var(--font-serif); font-size: clamp(1.4rem, 6vw, 1.8rem); line-height: 1.2; }
.home-announcement p { max-height: 8.25rem; margin: .65rem 0 0; overflow-y: auto; color: var(--ink-2); font-size: 1rem; line-height: 1.7; scrollbar-color: color-mix(in srgb, var(--gold-500) 65%, transparent) transparent; white-space: pre-line; }

@media (min-width: 48rem) {
  .home-announcement { min-height: 17rem; padding: 1.25rem; }
  .home-announcement p { max-height: 9.25rem; }
}

@media (min-width: 64rem) {
  .home-announcement { min-height: 14rem; }
  .home-announcement p { max-height: 6rem; }
}
</style>
