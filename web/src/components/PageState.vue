<script setup>
import { computed } from 'vue'

const props = defineProps({
  loading: { type: Boolean, default: false },
  error: { type: [String, Object], default: null },
  empty: { type: Boolean, default: false },
  loadingText: { type: String, default: '加载中…' },
  errorTitle: { type: String, default: '加载失败' },
  emptyTitle: { type: String, default: '暂时没有内容' },
  emptyText: { type: String, default: '稍后再来看看吧。' },
  retryable: { type: Boolean, default: true },
})

defineEmits(['retry'])

const errorMessage = computed(() => {
  if (!props.error) return ''
  if (typeof props.error === 'string') return props.error
  return props.error.message || '请求没有成功，请稍后重试。'
})
</script>

<template>
  <section v-if="loading" class="page-state glass-soft" role="status" aria-live="polite">
    <span class="page-state__spinner" aria-hidden="true"></span>
    <p>{{ loadingText }}</p>
  </section>

  <section v-else-if="error" class="page-state glass-soft page-state--error" role="alert">
    <span class="page-state__icon" aria-hidden="true">!</span>
    <h2>{{ errorTitle }}</h2>
    <p>{{ errorMessage }}</p>
    <button v-if="retryable" type="button" class="btn btn-ghost" @click="$emit('retry')">重试</button>
  </section>

  <section v-else-if="empty" class="page-state glass-soft" role="status">
    <span class="page-state__icon page-state__icon--empty" aria-hidden="true">◇</span>
    <h2>{{ emptyTitle }}</h2>
    <p>{{ emptyText }}</p>
    <slot name="empty" />
  </section>

  <slot v-else />
</template>

<style scoped>
.page-state {
  display: grid;
  justify-items: center;
  gap: .65rem;
  width: 100%;
  padding: 3rem 1.25rem;
  text-align: center;
  color: var(--ink-3);
  border-style: dashed;
}
.page-state h2 { color: var(--ink-2); font-size: 1.05rem; }
.page-state p { max-width: 42ch; margin: 0; font-size: .88rem; }
.page-state .btn { min-height: 2.75rem; margin-top: .35rem; }
.page-state__spinner {
  width: 2rem;
  height: 2rem;
  border: .2rem solid var(--blue-100);
  border-top-color: var(--blue-500);
  border-radius: 50%;
  animation: page-state-spin .8s linear infinite;
}
.page-state__icon {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 50%;
  background: rgba(255, 143, 166, .16);
  color: var(--coral);
  font-weight: 800;
}
.page-state__icon--empty { background: var(--blue-100); color: var(--blue-500); }
@keyframes page-state-spin { to { transform: rotate(360deg); } }
</style>
