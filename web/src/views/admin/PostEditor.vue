<script setup>
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from 'vue'
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  useRoute,
  useRouter,
} from 'vue-router'
import { adminApi } from '@/api'
import { useNoticesStore } from '@/stores/notices'
import {
  buildPostPayload,
  createPendingSaver,
  createSaveShortcutHandler,
  normalizePostStatus,
} from '@/utils/postEditor'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import MarkdownBody from '@/components/MarkdownBody.vue'
import PageState from '@/components/PageState.vue'

const route = useRoute()
const router = useRouter()
const notices = useNoticesStore()

function blankPost() {
  return {
    title: '',
    subtitle: '',
    content: '',
    tags: '',
    category: '',
    excerpt: '',
    cover: '',
    slug: '',
    pinned: false,
    status: 'draft',
  }
}

const form = reactive(blankPost())
const loading = ref(false)
const loadError = ref(null)
const saving = ref(false)
const saveError = ref(null)
const savedPost = ref(null)
const baseline = ref('')
let loadSequence = 0
let skipNextLoadId = ''
let bypassNextGuard = false
let editorSession = 0
let disposed = false

const postId = computed(() => route.params.id ? String(route.params.id) : '')
const isNew = computed(() => !postId.value)
const pageTitle = computed(() => isNew.value ? '写新文章' : '编辑文章')
const pageDescription = computed(() => isNew.value
  ? '先保存为草稿，或直接发布到前台。标题留空时由后端保存为“无题”。'
  : '修订文字与元数据，保存成功后会以服务器返回的内容为准。')

function editorTargetKey(id = postId.value) {
  return id ? `edit:${id}` : 'new'
}

function isCurrentEditorSession(session, targetKey) {
  return !disposed
    && session === editorSession
    && targetKey === editorTargetKey()
}

function tagsToText(tags) {
  if (!Array.isArray(tags)) return String(tags || '')
  return tags
    .map((tag) => typeof tag === 'string' ? tag : tag?.name)
    .filter(Boolean)
    .join(', ')
}

function snapshot() {
  return JSON.stringify(buildPostPayload(form, form.status))
}

const dirty = computed(() => Boolean(baseline.value) && snapshot() !== baseline.value)

function syncBaseline() {
  baseline.value = snapshot()
}

function applyPost(post) {
  const source = post || {}
  Object.assign(form, {
    title: String(source.title ?? ''),
    subtitle: String(source.subtitle ?? ''),
    content: String(source.content ?? ''),
    tags: tagsToText(source.tags),
    category: String(source.category ?? ''),
    excerpt: String(source.excerpt ?? ''),
    cover: String(source.cover ?? ''),
    slug: String(source.slug ?? ''),
    pinned: Boolean(source.pinned),
    status: normalizePostStatus(source.status),
  })
  savedPost.value = source
  syncBaseline()
}

function resetNewPost() {
  loadSequence += 1
  Object.assign(form, blankPost())
  savedPost.value = null
  loadError.value = null
  saveError.value = null
  loading.value = false
  syncBaseline()
}

async function loadPost(id = postId.value) {
  if (!id) {
    resetNewPost()
    return
  }

  const requestSequence = ++loadSequence
  loading.value = true
  loadError.value = null
  saveError.value = null

  try {
    const post = await adminApi.post(id)
    if (requestSequence !== loadSequence) return
    applyPost(post)
  } catch (cause) {
    if (requestSequence !== loadSequence) return
    loadError.value = cause
  } finally {
    if (requestSequence === loadSequence) loading.value = false
  }
}

async function performSave(requestedStatus = form.status) {
  const saveSession = editorSession
  const saveTargetKey = editorTargetKey()
  const status = normalizePostStatus(requestedStatus)
  const creating = isNew.value
  const editingId = postId.value
  form.status = status
  saving.value = true
  saveError.value = null
  const payload = buildPostPayload(form, status)

  try {
    const saved = creating
      ? await adminApi.createPost(payload)
      : await adminApi.updatePost(editingId, payload)
    const normalizedSaved = saved && typeof saved === 'object'
      ? saved
      : { ...payload, id: creating ? undefined : editingId }

    if (!isCurrentEditorSession(saveSession, saveTargetKey)) return normalizedSaved

    applyPost(normalizedSaved)
    notices.success(status === 'draft' ? '草稿已保存' : '文章已发布')

    if (creating && normalizedSaved.id != null) {
      skipNextLoadId = String(normalizedSaved.id)
      await router.replace({
        name: 'admin-post-edit',
        params: { id: normalizedSaved.id },
      })
    }
    return normalizedSaved
  } catch (cause) {
    if (isCurrentEditorSession(saveSession, saveTargetKey)) {
      saveError.value = cause
      notices.error(cause?.message || '保存失败，请稍后重试。')
    }
    throw cause
  } finally {
    if (isCurrentEditorSession(saveSession, saveTargetKey)) saving.value = false
  }
}

let guardedSave = createPendingSaver(performSave)

function beginEditorSession() {
  editorSession += 1
  saving.value = false
  guardedSave = createPendingSaver(performSave)
}

function saveAs(status = form.status) {
  return guardedSave(status).catch(() => undefined)
}

const handleSaveShortcut = createSaveShortcutHandler(
  () => saveAs(form.status),
  () => saving.value || loading.value,
)

function handleBeforeUnload(event) {
  if (!dirty.value || bypassNextGuard) return
  event.preventDefault()
  event.returnValue = ''
}

function canLeaveEditor() {
  if (bypassNextGuard || !dirty.value) return true
  return window.confirm('还有未保存的更改，确定离开吗？')
}

async function leaveEditor() {
  if (dirty.value && !window.confirm('还有未保存的更改，确定离开吗？')) return
  bypassNextGuard = true
  try {
    await router.push({ name: 'admin-posts' })
  } finally {
    bypassNextGuard = false
  }
}

onBeforeRouteLeave(() => canLeaveEditor())
onBeforeRouteUpdate((to, from) => {
  if (String(to.params.id || '') === String(from.params.id || '')) return true
  return canLeaveEditor()
})

watch(postId, (id) => {
  beginEditorSession()
  if (id && id === skipNextLoadId) {
    skipNextLoadId = ''
    return
  }
  if (id) loadPost(id)
  else resetNewPost()
}, { immediate: true })

onMounted(() => {
  window.addEventListener('keydown', handleSaveShortcut)
  window.addEventListener('beforeunload', handleBeforeUnload)
})

onBeforeUnmount(() => {
  disposed = true
  editorSession += 1
  loadSequence += 1
  window.removeEventListener('keydown', handleSaveShortcut)
  window.removeEventListener('beforeunload', handleBeforeUnload)
})
</script>

<template>
  <section class="post-editor-page">
    <AdminPageHeader
      eyebrow="MARKDOWN WORKROOM"
      :title="pageTitle"
      :description="pageDescription"
    >
      <template #actions>
        <span class="post-editor-dirty" :class="{ 'is-dirty': dirty }" role="status">
          {{ dirty ? '有未保存更改' : '内容已同步' }}
        </span>
        <button type="button" class="btn btn-ghost" data-action="leave-editor" @click="leaveEditor">
          返回文章列表
        </button>
      </template>
    </AdminPageHeader>

    <PageState
      :loading="loading"
      :error="loadError"
      loading-text="正在读取文章…"
      error-title="文章加载失败"
      @retry="loadPost()"
    >
      <form class="post-editor-form" @submit.prevent="saveAs(form.status)">
        <p v-if="saveError" class="post-editor-error" role="alert">
          {{ saveError.message || '保存失败，请稍后重试。' }}
        </p>

        <section class="post-editor-workspace">
          <article class="post-editor-panel post-editor-panel--write glass glass-lit">
            <header>
              <div>
                <p class="eyebrow">WRITE</p>
                <h2>Markdown 正文</h2>
              </div>
              <span>{{ form.content.length.toLocaleString('zh-CN') }} 字符</span>
            </header>

            <div class="field">
              <label for="post-title">标题</label>
              <input
                id="post-title"
                v-model="form.title"
                data-field="title"
                type="text"
                maxlength="200"
                placeholder="留空时由后端保存为“无题”"
                :autofocus="isNew"
                :disabled="saving"
              >
            </div>

            <div class="field">
              <label for="post-subtitle">副标题</label>
              <input
                id="post-subtitle"
                v-model="form.subtitle"
                data-field="subtitle"
                type="text"
                maxlength="200"
                placeholder="可选"
                :disabled="saving"
              >
            </div>

            <div class="field post-editor-content-field">
              <label for="post-content">正文</label>
              <textarea
                id="post-content"
                v-model="form.content"
                data-field="content"
                placeholder="用 Markdown 写下正文…"
                spellcheck="true"
                :disabled="saving"
              ></textarea>
            </div>
          </article>

          <article class="post-editor-panel post-editor-panel--preview glass glass-lit" data-editor-preview>
            <header>
              <div>
                <p class="eyebrow">PREVIEW</p>
                <h2>实时预览</h2>
              </div>
              <span>安全渲染</span>
            </header>
            <div class="post-editor-preview-body">
              <MarkdownBody v-if="form.content" :source="form.content" compact />
              <p v-else class="post-editor-preview-empty">预览会在这里随正文更新。</p>
            </div>
          </article>
        </section>

        <section class="post-editor-settings glass glass-lit" aria-labelledby="post-settings-title">
          <header>
            <p class="eyebrow">PUBLISHING DETAILS</p>
            <h2 id="post-settings-title">发布设置</h2>
          </header>

          <div class="post-editor-settings-grid">
            <div class="field">
              <label for="post-tags">标签</label>
              <textarea
                id="post-tags"
                v-model="form.tags"
                data-field="tags"
                rows="2"
                placeholder="Vue, Markdown, 随笔"
                :disabled="saving"
              ></textarea>
              <p class="field-note">支持逗号、中文逗号、换行或 # 分隔。</p>
            </div>

            <div class="field">
              <label for="post-category">栏目</label>
              <input
                id="post-category"
                v-model="form.category"
                data-field="category"
                type="text"
                maxlength="50"
                placeholder="留空默认为随笔"
                :disabled="saving"
              >
            </div>

            <div class="field post-editor-settings-grid__wide">
              <label for="post-excerpt">摘要</label>
              <textarea
                id="post-excerpt"
                v-model="form.excerpt"
                data-field="excerpt"
                maxlength="300"
                rows="3"
                placeholder="留空由后端从正文生成"
                :disabled="saving"
              ></textarea>
            </div>

            <div class="field">
              <label for="post-cover">封面地址</label>
              <input
                id="post-cover"
                v-model="form.cover"
                data-field="cover"
                type="url"
                inputmode="url"
                placeholder="/uploads/cover.webp"
                :disabled="saving"
              >
            </div>

            <div class="field">
              <label for="post-slug">链接别名 slug</label>
              <input
                id="post-slug"
                v-model="form.slug"
                data-field="slug"
                type="text"
                autocapitalize="none"
                spellcheck="false"
                placeholder="留空自动生成"
                :disabled="saving"
              >
            </div>

            <div class="field">
              <label for="post-status">当前状态</label>
              <select id="post-status" v-model="form.status" data-field="status" :disabled="saving">
                <option value="draft">草稿</option>
                <option value="published">已发布</option>
              </select>
            </div>

            <label class="post-editor-check" for="post-pinned">
              <input
                id="post-pinned"
                v-model="form.pinned"
                data-field="pinned"
                type="checkbox"
                :disabled="saving"
              >
              <span><strong>置顶文章</strong><small>在首页与后台列表中优先显示</small></span>
            </label>
          </div>
        </section>

        <footer class="post-editor-actions glass-soft">
          <p aria-live="polite">
            {{ saving ? '正在保存，内容会保留在当前页。' : (dirty ? '更改尚未保存。' : '当前内容已同步。') }}
          </p>
          <div>
            <button
              type="button"
              class="btn btn-ghost"
              data-action="save-draft"
              :disabled="saving || loading"
              @click="saveAs('draft')"
            >{{ saving && form.status === 'draft' ? '保存中…' : '保存草稿' }}</button>
            <button
              type="button"
              class="btn btn-gold"
              data-action="publish-post"
              :disabled="saving || loading"
              @click="saveAs('published')"
            >{{ saving && form.status === 'published' ? '发布中…' : '发布文章' }}</button>
          </div>
        </footer>
      </form>
    </PageState>
  </section>
</template>

<style scoped>
.post-editor-page,
.post-editor-form,
.post-editor-workspace,
.post-editor-panel,
.post-editor-settings { min-width: 0; }
.post-editor-form { display: grid; gap: 1rem; }
.post-editor-error {
  margin: 0;
  padding: .85rem 1rem;
  border: 1px solid color-mix(in srgb, var(--coral) 48%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--coral) 12%, transparent);
  color: var(--ink-2);
}
.post-editor-workspace { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
.post-editor-panel { display: flex; flex-direction: column; gap: 1rem; padding: 1rem; }
.post-editor-panel > header,
.post-editor-settings > header {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: .65rem;
  padding-bottom: .85rem;
  border-bottom: 1px solid var(--line);
}
.post-editor-panel > header .eyebrow,
.post-editor-settings > header .eyebrow { margin: 0 0 .2rem; font-size: .7rem; }
.post-editor-panel > header h2,
.post-editor-settings > header h2 { font-size: 1.15rem; }
.post-editor-panel > header > span { color: var(--ink-3); font-family: var(--font-mono); font-size: .75rem; }
.post-editor-content-field { flex: 1; }
.post-editor-content-field textarea {
  min-height: clamp(24rem, 62vh, 48rem);
  height: 100%;
  font-family: var(--font-mono);
  font-size: .9rem;
  line-height: 1.75;
  tab-size: 2;
}
.post-editor-panel--preview { overflow: hidden; }
.post-editor-preview-body {
  min-height: 24rem;
  max-width: 100%;
  padding: .35rem;
  overflow-x: hidden;
}
.post-editor-preview-empty { margin: 0; padding: 4rem 1rem; color: var(--ink-3); text-align: center; }
.post-editor-settings { padding: 1rem; }
.post-editor-settings-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; margin-top: 1rem; }
.post-editor-check {
  display: flex;
  align-items: center;
  gap: .75rem;
  min-height: 2.75rem;
  padding: .7rem .8rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--glass-bg-2);
  cursor: pointer;
}
.post-editor-check input { flex: none; width: 1.2rem; height: 1.2rem; accent-color: var(--blue-500); }
.post-editor-check span { display: grid; min-width: 0; }
.post-editor-check small { color: var(--ink-3); font-size: .78rem; line-height: 1.5; }
.post-editor-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  padding: .75rem;
  border-radius: var(--radius-sm);
  box-shadow: var(--glass-shadow);
}
.post-editor-actions p { margin: 0; color: var(--ink-3); font-size: .82rem; }
.post-editor-actions > div { display: flex; flex-wrap: wrap; gap: .55rem; }
.post-editor-dirty {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
  color: var(--ink-3);
  font-size: .82rem;
  font-weight: 700;
}
.post-editor-dirty::before {
  content: "";
  width: .55rem;
  height: .55rem;
  margin-right: .45rem;
  border-radius: 50%;
  background: var(--mint);
  box-shadow: 0 0 0 .25rem color-mix(in srgb, var(--mint) 18%, transparent);
}
.post-editor-dirty.is-dirty { color: var(--gold-600); }
.post-editor-dirty.is-dirty::before { background: var(--gold-400); box-shadow: 0 0 0 .25rem color-mix(in srgb, var(--gold-400) 18%, transparent); }

@media (min-width: 48rem) {
  .post-editor-panel,
  .post-editor-settings { padding: 1.25rem; }
  .post-editor-settings-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .post-editor-settings-grid__wide { grid-column: 1 / -1; }
  .post-editor-actions { padding: .8rem 1rem; }
}

@media (min-width: 64rem) {
  .post-editor-workspace { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  .post-editor-panel--preview { position: sticky; top: 1rem; max-height: calc(100vh - 2rem); }
  .post-editor-preview-body { max-height: calc(100vh - 8rem); overflow-y: auto; }
}

@media (min-width: 80rem) {
  .post-editor-form {
    grid-template-columns: minmax(0, 1fr) minmax(12rem, 14rem);
    align-items: start;
  }
  .post-editor-error,
  .post-editor-workspace,
  .post-editor-settings { grid-column: 1; }
  .post-editor-actions {
    grid-column: 2;
    grid-row: 1;
    position: sticky;
    top: 1rem;
    display: grid;
    align-items: stretch;
  }
  .post-editor-actions > div { display: grid; grid-template-columns: minmax(0, 1fr); }
  .post-editor-actions button { width: 100%; }
}
</style>
