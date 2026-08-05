<script setup>
import { computed } from 'vue'

const props = defineProps({
  page: { type: Number, default: 1 },
  totalPages: { type: Number, default: 1 },
  disabled: { type: Boolean, default: false },
  hideSingle: { type: Boolean, default: true },
})

const emit = defineEmits(['change'])

function positiveInteger(value) {
  return Number.isFinite(value) && value >= 1 ? Math.trunc(value) : 1
}

const total = computed(() => positiveInteger(props.totalPages))
const current = computed(() => Math.min(total.value, positiveInteger(props.page)))
const visible = computed(() => !props.hideSingle || total.value > 1)

const items = computed(() => {
  if (total.value <= 7) {
    return Array.from({ length: total.value }, (_, index) => index + 1)
  }

  const pages = [...new Set([1, total.value, current.value - 1, current.value, current.value + 1])]
    .filter((page) => page >= 1 && page <= total.value)
    .sort((a, b) => a - b)
  const result = []

  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) result.push(`ellipsis-${page}`)
    result.push(page)
  })

  return result
})

function goTo(page) {
  if (props.disabled || page < 1 || page > total.value || page === current.value) return
  emit('change', page)
}
</script>

<template>
  <nav v-if="visible" class="pagination" aria-label="分页导航">
    <button
      type="button"
      class="pagination__button pagination__boundary"
      aria-label="上一页"
      :disabled="disabled || current <= 1"
      @click="goTo(current - 1)"
    >
      <span aria-hidden="true">‹</span>
      <span class="pagination__label">上一页</span>
    </button>

    <template v-for="item in items" :key="item">
      <span v-if="typeof item === 'string'" class="pagination__ellipsis" aria-hidden="true">…</span>
      <button
        v-else
        type="button"
        class="pagination__button"
        :class="{ 'is-current': item === current }"
        :aria-label="`第 ${item} 页`"
        :aria-current="item === current ? 'page' : undefined"
        :disabled="disabled"
        @click="goTo(item)"
      >{{ item }}</button>
    </template>

    <button
      type="button"
      class="pagination__button pagination__boundary"
      aria-label="下一页"
      :disabled="disabled || current >= total"
      @click="goTo(current + 1)"
    >
      <span class="pagination__label">下一页</span>
      <span aria-hidden="true">›</span>
    </button>
  </nav>
</template>

<style scoped>
.pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: .45rem;
  width: 100%;
  margin-block: 1.5rem;
}
.pagination__button {
  display: inline-grid;
  place-items: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  padding: .35rem .65rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--glass-bg-2);
  color: var(--ink-2);
  backdrop-filter: blur(.5rem);
  transition: transform .2s var(--ease-out), border-color .2s, color .2s, background .2s;
}
.pagination__button:hover:not(:disabled) {
  transform: translateY(-2px);
  border-color: var(--blue-300);
  color: var(--blue-500);
}
.pagination__button.is-current {
  border-color: transparent;
  background: linear-gradient(135deg, var(--blue-400), var(--blue-600));
  color: #fff;
  box-shadow: 0 4px 14px -5px rgba(43, 131, 240, .7);
}
.pagination__button:disabled { cursor: not-allowed; opacity: .45; }
.pagination__boundary { display: inline-flex; gap: .35rem; }
.pagination__label { display: none; }
.pagination__ellipsis { min-width: 1rem; color: var(--ink-3); text-align: center; }

@media (min-width: 640px) {
  .pagination__boundary { padding-inline: 1rem; }
  .pagination__label { display: inline; }
}
</style>
