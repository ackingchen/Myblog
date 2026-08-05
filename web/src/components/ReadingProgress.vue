<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  target: { type: [Object, String], default: null },
})

const emit = defineEmits(['update', 'update:progress'])
const progress = ref(0)
let frame = null

function resolveTarget() {
  if (typeof props.target === 'string') return document.querySelector(props.target)
  return props.target?.$el || props.target || null
}

function publish(value) {
  const next = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0))
  const rounded = Math.round(next * 100) / 100
  if (rounded === progress.value) return
  progress.value = rounded
  emit('update', rounded)
  emit('update:progress', rounded)
}

function update() {
  const target = resolveTarget()
  if (!(target instanceof Element)) {
    publish(0)
    return
  }

  const scrollY = window.scrollY || window.pageYOffset || 0
  const rect = target.getBoundingClientRect()
  const top = rect.top + scrollY
  const height = Math.max(Number(target.scrollHeight) || 0, rect.height || 0)
  if (height <= 0) {
    publish(0)
    return
  }

  const viewportTail = Math.max(0, window.innerHeight * .35)
  const span = Math.max(1, height - viewportTail)
  publish(((scrollY - top) / span) * 100)
}

function scheduleUpdate() {
  if (frame !== null) return
  frame = window.requestAnimationFrame(() => {
    frame = null
    update()
  })
}

onMounted(() => {
  window.addEventListener('scroll', scheduleUpdate, { passive: true })
  window.addEventListener('resize', scheduleUpdate, { passive: true })
  scheduleUpdate()
})

watch(() => props.target, scheduleUpdate)

onBeforeUnmount(() => {
  window.removeEventListener('scroll', scheduleUpdate)
  window.removeEventListener('resize', scheduleUpdate)
  if (frame !== null) window.cancelAnimationFrame(frame)
})
</script>

<template>
  <div
    class="reading-progress"
    role="progressbar"
    aria-label="文章阅读进度"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="Math.round(progress)"
  >
    <span class="reading-progress__bar" :style="{ transform: `scaleX(${progress / 100})` }"></span>
  </div>
</template>

<style scoped>
.reading-progress {
  position: fixed;
  z-index: 280;
  inset: 0 0 auto;
  height: .2rem;
  overflow: hidden;
  pointer-events: none;
  background: var(--line-soft);
}
.reading-progress__bar {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: left center;
  background: linear-gradient(90deg, var(--blue-400), var(--gold-400));
  box-shadow: 0 0 .75rem rgba(78, 163, 255, .55);
  will-change: transform;
}

@media (prefers-reduced-motion: reduce) {
  .reading-progress__bar { transition: none; }
}
</style>
