<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { renderMarkdown } from '@/utils/markdown'
import { useNoticesStore } from '@/stores/notices'

const props = defineProps({
  source: { type: String, default: '' },
  compact: { type: Boolean, default: false },
})

const rendered = computed(() => renderMarkdown(props.source))
const toc = computed(() => rendered.value.toc)
const notices = useNoticesStore()
const copyFeedback = ref('')
const copyFailed = ref(false)
const resetButtonTimers = new Map()

function clearButtonTimer(button) {
  const timer = resetButtonTimers.get(button)
  if (timer !== undefined) clearTimeout(timer)
  resetButtonTimers.delete(button)
}

function clearAllButtonTimers() {
  resetButtonTimers.forEach((timer) => clearTimeout(timer))
  resetButtonTimers.clear()
}

watch(() => props.source, () => {
  clearAllButtonTimers()
  copyFeedback.value = ''
  copyFailed.value = false
})

async function handleCopy(event) {
  const button = event.target instanceof Element
    ? event.target.closest('.markdown-copy')
    : null
  if (!button) return

  const code = button.closest('.markdown-code-block')?.querySelector('code')
  if (!code) return

  try {
    if (!navigator.clipboard?.writeText) throw new Error('当前浏览器不支持剪贴板')
    await navigator.clipboard.writeText(code.textContent || '')
    copyFailed.value = false
    copyFeedback.value = '代码已复制。'
    notices.success(copyFeedback.value)
    button.textContent = '已复制'
    clearButtonTimer(button)
    const timer = setTimeout(() => {
      resetButtonTimers.delete(button)
      if (button.isConnected) button.textContent = '复制'
    }, 1500)
    resetButtonTimers.set(button, timer)
  } catch (error) {
    copyFailed.value = true
    copyFeedback.value = `复制失败：${error?.message || '请手动选中代码'}。`
    notices.error(copyFeedback.value)
  }
}

onBeforeUnmount(clearAllButtonTimers)

defineExpose({ toc })
</script>

<template>
  <!-- renderMarkdown 禁用了原始 HTML；这是应用中唯一允许渲染 Markdown HTML 的边界。 -->
  <article
    class="markdown-body"
    :class="{ 'markdown-body--compact': compact }"
    @click="handleCopy"
    v-html="rendered.html"
  ></article>
  <p
    v-if="copyFeedback"
    class="markdown-copy-feedback"
    :role="copyFailed ? 'alert' : 'status'"
    aria-live="polite"
  >{{ copyFeedback }}</p>
</template>

<style scoped>
.markdown-body {
  min-width: 0;
  color: var(--ink-2);
  font-size: 1rem;
  line-height: 1.9;
  overflow-wrap: anywhere;
}
.markdown-body :deep(> :first-child) { margin-top: 0; }
.markdown-body :deep(> :last-child) { margin-bottom: 0; }
.markdown-body :deep(h1),
.markdown-body :deep(h2),
.markdown-body :deep(h3),
.markdown-body :deep(h4),
.markdown-body :deep(h5),
.markdown-body :deep(h6) {
  scroll-margin-top: calc(var(--header-h) + 1rem);
  margin: 2em 0 .75em;
  color: var(--ink);
}
.markdown-body :deep(h1) { font-size: clamp(1.75rem, 7vw, 2.35rem); }
.markdown-body :deep(h2) {
  padding-bottom: .35rem;
  border-bottom: 1px solid var(--line);
  font-size: clamp(1.35rem, 5vw, 1.75rem);
}
.markdown-body :deep(h3) { font-size: 1.25rem; }
.markdown-body :deep(p),
.markdown-body :deep(ul),
.markdown-body :deep(ol),
.markdown-body :deep(blockquote),
.markdown-body :deep(pre),
.markdown-body :deep(table) { margin: 1.1rem 0; }
.markdown-body :deep(a) { color: var(--blue-600); text-decoration: underline; text-underline-offset: .2em; }
.markdown-body :deep(img) { margin-inline: auto; border-radius: var(--radius-sm); box-shadow: var(--glass-shadow); }
.markdown-body :deep(blockquote) {
  margin-inline: 0;
  padding: .85rem 1rem;
  border-left: .22rem solid var(--gold-400);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--gold-100);
  color: var(--ink-2);
}
.markdown-body :deep(code) {
  padding: .12rem .35rem;
  border: 1px solid var(--line-soft);
  border-radius: .35rem;
  background: var(--blue-50);
  color: var(--blue-700);
  font-family: var(--font-mono);
  font-size: .88em;
}
.markdown-body :deep(pre) {
  max-width: 100%;
  padding: 1rem;
  overflow-x: auto;
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-sm);
  background: #101b2d;
  box-shadow: var(--glass-sheen);
}
.markdown-body :deep(.markdown-code-block) {
  position: relative;
  max-width: 100%;
}
.markdown-body :deep(.markdown-code-block pre) { padding-top: 3.25rem; }
.markdown-body :deep(.markdown-copy) {
  position: absolute;
  z-index: 1;
  top: .45rem;
  right: .45rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 3.75rem;
  min-height: 2.75rem;
  padding: .35rem .8rem;
  border: 1px solid rgba(219, 238, 255, .28);
  border-radius: 999px;
  background: rgba(16, 27, 45, .78);
  color: #dbeeff;
  font-size: .875rem;
  font-weight: 700;
  backdrop-filter: blur(8px);
}
.markdown-body :deep(.markdown-copy:hover) { border-color: var(--gold-300); color: var(--gold-300); }
.markdown-copy-feedback {
  margin: .75rem 0 0;
  color: var(--ink-3);
  font-size: .875rem;
}
.markdown-copy-feedback[role="alert"] { color: var(--coral); }
.markdown-body :deep(pre code) { padding: 0; border: 0; background: transparent; color: #dbeeff; }
.markdown-body :deep(pre:focus-visible), .markdown-body :deep(table:focus-visible) {
  outline: 2px solid var(--blue-400);
  outline-offset: .2rem;
}
.markdown-body :deep(.hljs-keyword), .markdown-body :deep(.hljs-selector-tag) { color: #86c3ff; }
.markdown-body :deep(.hljs-string), .markdown-body :deep(.hljs-attr) { color: #f7d382; }
.markdown-body :deep(.hljs-number), .markdown-body :deep(.hljs-literal) { color: #ff9fb2; }
.markdown-body :deep(.hljs-comment) { color: #7d90ab; font-style: italic; }
.markdown-body :deep(table) {
  display: block;
  width: 100%;
  overflow-x: auto;
  border-spacing: 0;
  border-collapse: collapse;
}
.markdown-body :deep(th), .markdown-body :deep(td) { padding: .65rem .8rem; border: 1px solid var(--line); text-align: left; }
.markdown-body :deep(th) { background: var(--blue-50); color: var(--ink); }
.markdown-body :deep(hr) { height: 1px; margin: 2rem 0; border: 0; background: linear-gradient(90deg, transparent, var(--line), transparent); }
.markdown-body--compact { line-height: 1.75; }
.markdown-body--compact :deep(p),
.markdown-body--compact :deep(ul),
.markdown-body--compact :deep(ol),
.markdown-body--compact :deep(blockquote),
.markdown-body--compact :deep(pre),
.markdown-body--compact :deep(table) { margin: .65rem 0; }
.markdown-body--compact :deep(h1),
.markdown-body--compact :deep(h2),
.markdown-body--compact :deep(h3),
.markdown-body--compact :deep(h4),
.markdown-body--compact :deep(h5),
.markdown-body--compact :deep(h6) { margin: 1.25em 0 .5em; }

html[data-theme="dark"] .markdown-body :deep(code) { background: var(--blue-100); color: var(--blue-300); }
</style>
