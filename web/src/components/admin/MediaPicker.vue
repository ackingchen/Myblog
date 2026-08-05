<script setup>
import { computed, ref, watch } from 'vue'
import { adminApi } from '@/api'
import { useRequest } from '@/composables/useRequest'
import { classifyMediaMime, mediaDisplayData } from '@/utils/adminForms'
import ModalDialog from '@/components/ModalDialog.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: '图片 URL' },
  hint: { type: String, default: '可手动输入，也可从媒体库挑选。' },
})
const emit = defineEmits(['update:modelValue'])
const open = ref(false)
const manualValue = ref(props.modelValue)
const { data, loading, error, run } = useRequest(() => adminApi.media(), { items: [], totalBytes: 0 })
const images = computed(() => (Array.isArray(data.value?.items) ? data.value.items : [])
  .filter((item) => classifyMediaMime(item?.mime) === 'image')
  .map(mediaDisplayData))

watch(() => props.modelValue, (value) => { manualValue.value = value })

function updateManual(event) {
  emit('update:modelValue', String(event.target.value || '').trim())
}

async function loadLibrary() {
  try { await run() } catch { /* The picker renders the request error inline. */ }
}

function openLibrary() {
  open.value = true
  loadLibrary()
}

function choose(item) {
  manualValue.value = item.url
  emit('update:modelValue', item.url)
  open.value = false
}
</script>

<template>
  <div class="media-picker">
    <div class="field">
      <label :for="`media-picker-${$attrs.name || label}`">{{ label }}</label>
      <div class="media-picker__input-row">
        <input
          :id="`media-picker-${$attrs.name || label}`"
          v-model="manualValue"
          data-input="media-url"
          inputmode="url"
          :placeholder="hint"
          @input="updateManual"
        >
        <button type="button" class="btn btn-ghost" data-action="open-media-picker" @click="openLibrary">打开媒体库</button>
      </div>
      <p class="field-note">{{ hint }}</p>
    </div>

    <ModalDialog v-model="open" title="从媒体库选择图片">
      <div class="media-picker__toolbar">
        <p>仅显示后端识别为图片的媒体文件。</p>
        <button type="button" class="btn btn-ghost btn-sm" data-action="refresh-media-picker" :aria-busy="loading ? 'true' : undefined" @click="loadLibrary">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>

      <section v-if="loading" class="media-picker__state" role="status" aria-live="polite">正在加载媒体库图片…</section>
      <section v-else-if="error" class="media-picker__state media-picker__state--error" role="alert">
        <strong>媒体库暂时不可用</strong>
        <p>{{ error.message || '请稍后重试。' }}</p>
        <button type="button" class="btn btn-ghost" data-action="retry-media-picker" @click="loadLibrary">重试</button>
      </section>
      <section v-else-if="!images.length" class="media-picker__state" role="status">
        <strong>没有可选择的图片</strong>
        <p>可以先到媒体库上传图片，或关闭后手动输入 URL。</p>
      </section>
      <div v-else class="media-picker__grid">
        <button
          v-for="item in images"
          :key="item.id || item.url"
          type="button"
          class="media-picker__item glass-soft"
          data-action="choose-media-image"
          @click="choose(item)"
        >
          <img :src="item.url" :alt="item.original || item.filename" loading="lazy">
          <span><strong>{{ item.original || item.filename || '未命名图片' }}</strong><small>{{ item.sizeLabel }} · {{ item.mime }}</small></span>
        </button>
      </div>
    </ModalDialog>
  </div>
</template>

<style scoped>
.media-picker { min-width: 0; }
.media-picker__input-row { display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; }
.media-picker__input-row .btn { width: 100%; min-height: 2.75rem; }
.media-picker__toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; margin-bottom: 1rem; }
.media-picker__toolbar p { margin: 0; color: var(--ink-3); font-size: .875rem; }
.media-picker__state { display: grid; justify-items: center; gap: .55rem; padding: 2rem 1rem; border: 1px dashed var(--line); border-radius: var(--radius-sm); color: var(--ink-3); text-align: center; }
.media-picker__state p { margin: 0; font-size: .875rem; }
.media-picker__state--error { border-color: color-mix(in srgb, var(--coral) 45%, transparent); color: #c6324a; }
.media-picker__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem; }
.media-picker__item { display: grid; align-content: start; min-width: 0; min-height: 2.75rem; padding: .45rem; text-align: left; }
.media-picker__item img { width: 100%; aspect-ratio: 1; border-radius: .7rem; object-fit: cover; }
.media-picker__item > span { display: grid; min-width: 0; padding: .45rem .2rem .1rem; }
.media-picker__item strong, .media-picker__item small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.media-picker__item small { color: var(--ink-3); font-size: .875rem; }

@media (min-width: 48rem) {
  .media-picker__input-row { grid-template-columns: minmax(0, 1fr) auto; }
  .media-picker__input-row .btn { width: auto; }
  .media-picker__grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
