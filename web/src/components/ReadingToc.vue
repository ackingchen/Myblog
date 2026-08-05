<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  toc: { type: Array, default: () => [] },
  readingTime: { type: Number, default: 0 },
  progress: { type: Number, default: 0 },
})

const items = computed(() => props.toc.filter((item) => item.level === 2 || item.level === 3))
const activeId = ref('')
const mobileOpen = ref(false)
const remainingMinutes = computed(() => {
  const total = Math.max(0, Number(props.readingTime) || 0)
  const done = Math.min(100, Math.max(0, Number(props.progress) || 0))
  return Math.max(0, Math.ceil(total * (1 - done / 100)))
})

let observer = null
let fallbackFrame = null
let headings = []
let usingFallback = false
let observationGeneration = 0
let disposed = false

function scheduleFallback() {
  if (fallbackFrame !== null) return
  fallbackFrame = window.requestAnimationFrame(() => {
    fallbackFrame = null
    let current = headings[0]
    const readingLine = window.innerHeight * .35
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= readingLine) current = heading
    }
    if (current?.id) activeId.value = current.id
  })
}

function teardownObserver() {
  observer?.disconnect()
  observer = null
  if (usingFallback) {
    window.removeEventListener('scroll', scheduleFallback)
    window.removeEventListener('resize', scheduleFallback)
    usingFallback = false
  }
  if (fallbackFrame !== null) {
    window.cancelAnimationFrame(fallbackFrame)
    fallbackFrame = null
  }
  headings = []
}

async function observeHeadings() {
  const generation = ++observationGeneration
  teardownObserver()
  activeId.value = items.value[0]?.id || ''
  if (!items.value.length) return

  const collectHeadings = () => items.value
    .map((item) => document.getElementById(item.id))
    .filter(Boolean)

  headings = collectHeadings()
  if (!headings.length) {
    await nextTick()
    if (disposed || generation !== observationGeneration) return
    headings = collectHeadings()
  }
  if (!headings.length) return
  if (disposed || generation !== observationGeneration) return

  if (typeof globalThis.IntersectionObserver === 'function') {
    observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting)
      if (!visible.length) return
      const current = visible.sort((a, b) => (
        (a.boundingClientRect?.top ?? 0) - (b.boundingClientRect?.top ?? 0)
      ))[0]
      if (current?.target?.id) activeId.value = current.target.id
    }, { rootMargin: '-18% 0px -68% 0px', threshold: [0, 1] })
    headings.forEach((heading) => observer.observe(heading))
    return
  }

  usingFallback = true
  window.addEventListener('scroll', scheduleFallback, { passive: true })
  window.addEventListener('resize', scheduleFallback, { passive: true })
  scheduleFallback()
}

function selectItem(id) {
  activeId.value = id
  mobileOpen.value = false
}

function syncDetails(event) {
  mobileOpen.value = event.currentTarget.open
}

watch(
  () => items.value.map((item) => `${item.level}:${item.id}`).join('|'),
  observeHeadings,
  { immediate: true },
)

onBeforeUnmount(() => {
  disposed = true
  observationGeneration += 1
  teardownObserver()
})
</script>

<template>
  <aside v-if="items.length" class="reading-toc">
    <nav class="reading-toc__desktop glass-soft" aria-label="文章目录">
      <p class="reading-toc__title"><span aria-hidden="true">CONTENTS</span>文章目录</p>
      <ol class="reading-toc__list">
        <li v-for="item in items" :key="item.id" :class="`reading-toc__level-${item.level}`">
          <a
            :href="`#${item.id}`"
            :aria-current="activeId === item.id ? 'location' : undefined"
            @click="selectItem(item.id)"
          >{{ item.text }}</a>
        </li>
      </ol>
      <p class="reading-toc__remain" aria-live="polite">
        {{ remainingMinutes ? `还剩约 ${remainingMinutes} 分钟` : '已读完' }}
      </p>
    </nav>

    <details class="reading-toc__mobile glass-soft" :open="mobileOpen" @toggle="syncDetails">
      <summary>文章目录 <span>{{ items.length }} 节</span></summary>
      <nav aria-label="移动端文章目录">
        <ol class="reading-toc__list">
          <li v-for="item in items" :key="item.id" :class="`reading-toc__level-${item.level}`">
            <a
              :href="`#${item.id}`"
              :aria-current="activeId === item.id ? 'location' : undefined"
              @click="selectItem(item.id)"
            >{{ item.text }}</a>
          </li>
        </ol>
        <p class="reading-toc__remain" aria-live="polite">
          {{ remainingMinutes ? `还剩约 ${remainingMinutes} 分钟` : '已读完' }}
        </p>
      </nav>
    </details>
  </aside>
</template>

<style scoped>
.reading-toc { min-width: 0; }
.reading-toc__desktop { display: none; }
.reading-toc__mobile {
  max-width: 100%;
  overflow: hidden;
  margin-bottom: 1rem;
}
.reading-toc__mobile summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 2.75rem;
  padding: .55rem .85rem;
  color: var(--ink-2);
  font-weight: 700;
  cursor: pointer;
}
.reading-toc__mobile summary span { color: var(--ink-3); font-size: .875rem; font-weight: 500; }
.reading-toc__mobile nav { padding: 0 .75rem .75rem; border-top: 1px solid var(--line); }
.reading-toc__title {
  display: grid;
  gap: .15rem;
  margin: 0 0 .75rem;
  color: var(--ink-2);
  font-size: .95rem;
  font-weight: 800;
}
.reading-toc__title span { color: var(--gold-600); font-size: .7rem; letter-spacing: .18em; }
.reading-toc__list { display: grid; gap: .2rem; margin: .65rem 0 0; padding: 0; list-style: none; }
.reading-toc__list li { min-width: 0; }
.reading-toc__list a {
  display: flex;
  align-items: center;
  min-height: 2.75rem;
  padding: .35rem .55rem;
  border-left: .18rem solid transparent;
  border-radius: 0 .55rem .55rem 0;
  color: var(--ink-3);
  font-size: .875rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.reading-toc__list a:hover { color: var(--blue-600); background: var(--blue-50); }
.reading-toc__list a[aria-current="location"] {
  border-left-color: var(--gold-400);
  background: linear-gradient(90deg, var(--gold-100), transparent);
  color: var(--ink);
  font-weight: 700;
}
.reading-toc__level-3 a { padding-left: 1.35rem; font-size: .82rem; }
.reading-toc__remain { margin: .75rem .55rem 0; color: var(--ink-3); font-size: .8rem; }

@media (min-width: 64rem) {
  .reading-toc__mobile { display: none; }
  .reading-toc__desktop {
    position: sticky;
    top: calc(var(--header-h) + 1.25rem);
    display: block;
    max-height: calc(100vh - var(--header-h) - 2.5rem);
    overflow-y: auto;
    padding: 1rem;
  }
}
</style>
