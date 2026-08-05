<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { mediaDisplayData } from '@/utils/adminForms'
import { formatBytes, formatDateTime } from '@/utils/format'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'
import StatTile from '@/components/admin/StatTile.vue'

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const ALLOWED_FILE_TYPES = {
  '.png': new Set(['image/png']),
  '.jpg': new Set(['image/jpeg', 'image/jpg']),
  '.jpeg': new Set(['image/jpeg', 'image/jpg']),
  '.gif': new Set(['image/gif']),
  '.webp': new Set(['image/webp']),
  '.mp3': new Set(['audio/mpeg', 'audio/mp3', 'audio/x-mp3', 'audio/mpeg3', 'audio/x-mpeg-3']),
  '.flac': new Set(['audio/flac', 'audio/x-flac']),
  '.ogg': new Set(['audio/ogg', 'application/ogg']),
  '.m4a': new Set(['audio/mp4', 'audio/m4a', 'audio/x-m4a']),
}

const notices = useNoticesStore()
const fileInput = ref(null)
const copyFallbackInput = ref(null)
const selectedFile = ref(null)
const uploadError = ref('')
const uploadProgress = ref(0)
const copyFallback = ref('')
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const deleteError = ref('')

const { data, loading, error, run } = useRequest(() => adminApi.media(), { items: [], totalBytes: 0 })
const { pending: mutationPending, operation: mutationOperation, run: runMutation } = useMutationScope()
const uploading = computed(() => mutationOperation.value === 'upload')
const deleting = computed(() => mutationOperation.value === 'delete')
const items = computed(() => (Array.isArray(data.value?.items) ? data.value.items : []).map(mediaDisplayData))
const totalBytes = computed(() => Math.max(0, Number(data.value?.totalBytes) || 0))
const imageCount = computed(() => items.value.filter((item) => item.kind === 'image').length)
const audioCount = computed(() => items.value.filter((item) => item.kind === 'audio').length)

async function reloadMedia() {
  try { return await run() } catch { return undefined /* PageState owns the request error. */ }
}

async function load() {
  if (mutationPending.value) return undefined
  return reloadMedia()
}

function validateFile(file) {
  if (!file) return '请选择一个文件。'
  if (file.size > MAX_UPLOAD_BYTES) return '文件超过 20 MB，请压缩后再上传。'
  const extension = String(file.name || '').toLowerCase().match(/\.[^.]+$/)?.[0] || ''
  const allowedMimes = ALLOWED_FILE_TYPES[extension]
  const mime = String(file.type || '').trim().toLowerCase().split(';', 1)[0]
  if (!allowedMimes || (mime && !allowedMimes.has(mime))) {
    return '只接受后端支持的图片或音频：PNG / JPG / GIF / WebP / MP3 / FLAC / OGG / M4A。'
  }
  return ''
}

function setSelectedFile(file) {
  if (mutationPending.value) return
  const validation = validateFile(file)
  uploadError.value = validation
  selectedFile.value = validation ? null : file
  uploadProgress.value = 0
}

function handleFileInput(event) {
  setSelectedFile(event.target.files?.[0])
}

function handleDrop(event) {
  setSelectedFile(event.dataTransfer?.files?.[0])
}

function clearSelection(force = false) {
  if (mutationPending.value && !force) return
  selectedFile.value = null
  uploadError.value = ''
  uploadProgress.value = 0
  if (fileInput.value) fileInput.value.value = ''
}

async function uploadSelected() {
  if (mutationPending.value || !selectedFile.value) return
  const file = selectedFile.value
  const validation = validateFile(file)
  if (validation) {
    uploadError.value = validation
    return
  }

  uploadError.value = ''
  uploadProgress.value = 0
  try {
    const created = await runMutation('upload', async (isCurrent) => {
      const response = await adminApi.upload(file, (progress) => {
        if (isCurrent()) uploadProgress.value = Math.max(0, Math.min(100, Number(progress) || 0))
      })
      if (!isCurrent()) return undefined
      await reloadMedia()
      if (!isCurrent()) return undefined
      return response
    })
    if (created === undefined) return
    notices.success(`已上传 ${created?.original || file.name}。`)
    clearSelection()
  } catch (cause) {
    uploadError.value = cause?.message || '上传失败，请稍后重试。'
    notices.error(uploadError.value)
  }
}

async function copyUrl(item) {
  copyFallback.value = ''
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(item.url)
    notices.success('媒体 URL 已复制。')
  } catch {
    copyFallback.value = item.url
    await nextTick()
    copyFallbackInput.value?.focus()
    copyFallbackInput.value?.select()
    notices.info('剪贴板不可用，请在下方手动复制。')
  }
}

function requestDelete(item) {
  if (mutationPending.value) return
  deleteTarget.value = item
  deleteError.value = ''
  deleteOpen.value = true
}

function closeDelete() {
  if (deleting.value) return
  deleteOpen.value = false
  deleteTarget.value = null
  deleteError.value = ''
}

async function confirmDelete() {
  if (mutationPending.value || !deleteTarget.value) return
  const target = deleteTarget.value
  deleteError.value = ''
  try {
    const result = await runMutation('delete', async (isCurrent) => {
      await adminApi.deleteMedia(target.id)
      if (!isCurrent()) return undefined
      await reloadMedia()
      if (!isCurrent()) return undefined
      return true
    })
    if (result === undefined) return
    notices.success(`已删除 ${target.original || target.filename || '媒体文件'}。`)
    deleteOpen.value = false
    deleteTarget.value = null
  } catch (cause) {
    deleteError.value = cause?.message || '删除失败，请稍后重试。'
    notices.error(deleteError.value)
  }
}

onMounted(load)
</script>

<template>
  <section class="media-admin">
    <AdminPageHeader
      eyebrow="ASSET LIBRARY"
      title="媒体资料室"
      description="上传经过文件头校验的图片与音频；单文件上限 20 MB，不接受 SVG。"
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="loading || mutationPending" @click="load">{{ loading ? '刷新中…' : '刷新媒体库' }}</button>
      </template>
    </AdminPageHeader>

    <div class="media-stats">
      <StatTile label="媒体占用" :value="formatBytes(totalBytes)" detail="数据库记录的总文件大小" tone="blue" />
      <StatTile label="图片" :value="imageCount" detail="可供封面与页面插图选择" tone="gold" />
      <StatTile label="音频" :value="audioCount" detail="可用于播放列表" tone="mint" />
    </div>

    <section class="upload-panel glass glass-lit" aria-labelledby="upload-title">
      <header><div><p class="eyebrow">UPLOAD DESK</p><h2 id="upload-title">添加媒体</h2></div><span>MAX 20 MB</span></header>
      <label
        class="upload-dropzone"
        :class="{ 'is-disabled': mutationPending }"
        data-dropzone="media"
        :aria-disabled="mutationPending ? 'true' : undefined"
        :inert="mutationPending || undefined"
        @dragover.prevent
        @drop.prevent="handleDrop"
      >
        <input
          ref="fileInput"
          data-input="media-file"
          type="file"
          :disabled="mutationPending"
          accept="image/png,image/jpeg,image/gif,image/webp,audio/mpeg,audio/flac,audio/ogg,audio/mp4,.m4a"
          @change="handleFileInput"
        >
        <span class="upload-dropzone__mark" aria-hidden="true">＋</span>
        <span><strong>拖放文件到这里，或点击选择</strong><small>PNG / JPG / GIF / WebP · MP3 / FLAC / OGG / M4A</small></span>
      </label>
      <div v-if="selectedFile" class="upload-selection">
        <span><strong>{{ selectedFile.name }}</strong><small>{{ formatBytes(selectedFile.size) }} · {{ selectedFile.type }}</small></span>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="mutationPending" @click="clearSelection">移除</button>
      </div>
      <p v-if="uploadError" class="module-error" data-upload-error role="alert">{{ uploadError }}</p>
      <div v-if="uploading" class="upload-progress">
        <div class="upload-progress__track" role="progressbar" aria-label="上传进度" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="uploadProgress">
          <span :style="{ width: `${uploadProgress}%` }"></span>
        </div>
        <strong>{{ uploadProgress }}%</strong>
      </div>
      <div class="upload-panel__actions">
        <button type="button" class="btn btn-gold" data-action="upload-media" :disabled="mutationPending || !selectedFile" @click="uploadSelected">
          {{ uploading ? '上传中…' : '开始上传' }}
        </button>
      </div>
    </section>

    <aside v-if="copyFallback" class="copy-fallback glass-soft" data-copy-fallback role="status">
      <p>剪贴板不可用，请选中下面的地址手动复制：</p>
      <input ref="copyFallbackInput" :value="copyFallback" readonly aria-label="待手动复制的媒体 URL">
      <button type="button" class="btn btn-ghost btn-sm" @click="copyFallback = ''">关闭</button>
    </aside>

    <section class="media-list" aria-labelledby="media-list-title">
      <header><div><p class="eyebrow">LIBRARY INDEX</p><h2 id="media-list-title">文件索引</h2></div></header>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!items.length"
        loading-text="正在读取媒体库…"
        error-title="媒体库加载失败"
        empty-title="媒体库还是空的"
        empty-text="从上面的上传区添加第一张图片或第一首音频。"
        @retry="load"
      >
        <div class="media-grid">
          <article v-for="item in items" :key="item.id" class="media-card glass-soft" :data-media-id="item.id">
            <div class="media-card__preview">
              <img v-if="item.kind === 'image'" :src="item.url" :alt="item.original || item.filename" loading="lazy">
              <audio v-else-if="item.kind === 'audio'" :src="item.url" controls preload="none">浏览器不支持音频播放。</audio>
              <span v-else class="media-card__other" aria-hidden="true">FILE</span>
            </div>
            <div class="media-card__copy">
              <div><span class="badge" :class="{ 'badge-gold': item.kind === 'audio' }">{{ item.kindLabel }}</span><small>{{ item.mime || '未知 MIME' }}</small></div>
              <h3>{{ item.original || item.filename || '未命名文件' }}</h3>
              <p>{{ item.sizeLabel }} · {{ formatDateTime(item.createdAt) }}</p>
              <code>{{ item.url }}</code>
            </div>
            <footer>
              <button type="button" class="btn btn-ghost btn-sm" data-action="copy-media-url" @click="copyUrl(item)">复制 URL</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="request-delete-media" :disabled="mutationPending" @click="requestDelete(item)">删除</button>
            </footer>
          </article>
        </div>
      </PageState>
    </section>

    <ModalDialog
      v-model="deleteOpen"
      :title="`删除 ${deleteTarget?.original || deleteTarget?.filename || '这个文件'}？`"
      :locked="deleting"
      :close-on-backdrop="!deleting"
      :close-on-escape="!deleting"
      @close="closeDelete"
    >
      <p>数据库记录与磁盘文件都会删除；已引用该 URL 的页面可能出现失效资源。</p>
      <p v-if="deleteError" class="module-error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="deleting" @click="closeDelete">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete-media" :disabled="deleting" @click="confirmDelete">
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.media-admin { min-width: 0; }
.media-stats, .media-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.media-stats { margin-bottom: 1rem; }
.upload-panel { display: grid; gap: 1rem; margin-bottom: 1rem; padding: 1rem; }
.upload-panel > header, .media-list > header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; }
.upload-panel .eyebrow, .media-list .eyebrow { margin: 0 0 .2rem; }
.upload-panel h2, .media-list h2 { font-size: 1.25rem; }
.upload-panel > header > span { color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; font-weight: 800; }
.upload-dropzone { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: .85rem; min-height: 8rem; padding: 1rem; border: 1px dashed var(--blue-300); border-radius: var(--radius-sm); background: var(--line-soft); cursor: pointer; }
.upload-dropzone.is-disabled { cursor: wait; opacity: .62; }
.upload-dropzone input { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
.upload-dropzone__mark { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 50%; background: var(--blue-100); color: var(--blue-600); font-size: 1.6rem; }
.upload-dropzone > span:last-child { display: grid; min-width: 0; }
.upload-dropzone small { color: var(--ink-3); font-size: .875rem; overflow-wrap: anywhere; }
.upload-selection, .upload-progress, .copy-fallback { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
.upload-selection > span { display: grid; min-width: 0; }
.upload-selection strong, .upload-selection small { overflow-wrap: anywhere; }
.upload-selection small { color: var(--ink-3); font-size: .875rem; }
.upload-progress__track { flex: 1; min-width: 10rem; height: .75rem; overflow: hidden; border-radius: 999px; background: var(--line); }
.upload-progress__track span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--blue-400), var(--gold-400)); transition: width .2s; }
.upload-panel__actions { display: flex; justify-content: flex-end; }
.module-error { margin: 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }
.copy-fallback { margin-bottom: 1rem; padding: .75rem; }
.copy-fallback p { flex-basis: 100%; margin: 0; color: var(--ink-3); font-size: .875rem; }
.copy-fallback input { flex: 1; min-width: 0; min-height: 2.75rem; padding: .55rem .75rem; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--glass-bg-2); }
.media-list > header { margin: 2rem 0 1rem; }
.media-card { display: grid; min-width: 0; padding: .75rem; }
.media-card__preview { display: grid; place-items: center; min-height: 8rem; overflow: hidden; border-radius: .85rem; background: var(--line-soft); }
.media-card__preview img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; }
.media-card__preview audio { width: calc(100% - 1rem); min-height: 2.75rem; }
.media-card__other { color: var(--ink-3); font-family: var(--font-mono); font-size: 1.5rem; letter-spacing: .12em; }
.media-card__copy { display: grid; gap: .35rem; min-width: 0; padding: .75rem .15rem; }
.media-card__copy > div { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; }
.media-card__copy small, .media-card__copy p { color: var(--ink-3); font-size: .875rem; }
.media-card__copy h3, .media-card__copy p { margin: 0; overflow-wrap: anywhere; }
.media-card code { display: block; min-width: 0; padding: .45rem; overflow: hidden; border-radius: .5rem; background: var(--line-soft); color: var(--ink-3); font-size: .875rem; text-overflow: ellipsis; white-space: nowrap; }
.media-card footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .45rem; padding-top: .65rem; border-top: 1px solid var(--line-soft); }

@media (min-width: 48rem) {
  .media-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .upload-panel { padding: 1.25rem; }
  .media-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .media-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
