<script setup>
import { storeToRefs } from 'pinia'
import { useNoticesStore } from '@/stores/notices'

const store = useNoticesStore()
const { notices } = storeToRefs(store)

const icons = {
  success: '✓',
  error: '!',
  info: 'i',
}

const typeLabels = {
  success: '成功',
  error: '错误',
  info: '信息',
}

function handleFocusIn(notice, event) {
  if (!event.currentTarget.contains(event.relatedTarget)) store.pause(notice.id)
}

function handleFocusOut(notice, event) {
  if (!event.currentTarget.contains(event.relatedTarget)) store.resume(notice.id)
}
</script>

<template>
  <TransitionGroup
    tag="section"
    name="notice"
    class="notice-stack"
    aria-label="通知"
    role="status"
    aria-live="polite"
    aria-atomic="false"
  >
    <article
      v-for="notice in notices"
      :key="notice.id"
      class="notice glass glass-lit"
      :class="`notice--${notice.type}`"
      @mouseenter="store.pause(notice.id)"
      @mouseleave="store.resume(notice.id)"
      @focusin="handleFocusIn(notice, $event)"
      @focusout="handleFocusOut(notice, $event)"
    >
      <span class="notice__icon" aria-hidden="true">{{ icons[notice.type] }}</span>
      <p>{{ notice.message }}</p>
      <button
        type="button"
        :aria-label="`关闭${typeLabels[notice.type]}通知：${notice.message}`"
        @click="store.remove(notice.id)"
      >×</button>
    </article>
  </TransitionGroup>
</template>

<style scoped>
.notice-stack {
  position: fixed;
  z-index: 260;
  top: calc(var(--header-h) + .75rem);
  right: .75rem;
  left: .75rem;
  display: grid;
  gap: .65rem;
  pointer-events: none;
}
.notice {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) 2.75rem;
  align-items: center;
  gap: .65rem;
  width: 100%;
  padding: .65rem .7rem .65rem .85rem;
  pointer-events: auto;
}
.notice p { margin: 0; color: var(--ink-2); font-size: .86rem; line-height: 1.55; }
.notice__icon {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  background: var(--blue-100);
  color: var(--blue-600);
  font-weight: 800;
}
.notice--success .notice__icon { background: rgba(95, 224, 192, .18); color: #17866d; }
.notice--error .notice__icon { background: rgba(255, 143, 166, .18); color: #c83d58; }
.notice button {
  display: grid;
  place-items: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  border-radius: 50%;
  color: var(--ink-3);
  font-size: 1.25rem;
}
.notice button:hover { background: var(--glass-bg-2); color: var(--blue-500); }
.notice-enter-active, .notice-leave-active { transition: opacity .25s var(--ease-out), transform .25s var(--ease-out); }
.notice-enter-from, .notice-leave-to { opacity: 0; transform: translateY(-.75rem) scale(.98); }
.notice-move { transition: transform .25s var(--ease-out); }

@media (min-width: 640px) {
  .notice-stack { right: 1rem; left: auto; width: min(24rem, calc(100% - 2rem)); }
}
</style>
