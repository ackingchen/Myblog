<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { api, adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { buildCollectionPayload } from '@/utils/adminForms'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'
import StatTile from '@/components/admin/StatTile.vue'

const KIND_OPTIONS = {
  anime: '番剧', manga: '漫画', game: '游戏', book: '书',
}
const STATUS_OPTIONS = {
  watching: '在看', done: '看完了', planned: '想看', dropped: '弃了',
}

const notices = useNoticesStore()
const formError = ref('')
const editingId = ref(null)
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const deleteError = ref('')
const bangumiQuery = ref('')
const bangumiResults = ref([])
const bangumiLoading = ref(false)
const bangumiError = ref('')
let bangumiTimer = null
let bangumiGeneration = 0
let disposed = false

const form = reactive({
  kind: 'anime', title: '', subtitle: '', cover: '', status: 'watching', rating: 0,
  progress: '', comment: '', link: '', bangumiId: 0, pinned: false, sort: 0,
})

const { data, loading, error, run } = useRequest(() => api.collection(), {
  items: [], summary: {}, stats: {}, kinds: {}, statuses: {},
})
const { pending: mutationPending, operation: mutationOperation, run: runMutation } = useMutationScope()
const saving = computed(() => mutationOperation.value === 'save')
const deleting = computed(() => mutationOperation.value === 'delete')
const items = computed(() => Array.isArray(data.value?.items) ? data.value.items : [])
const stats = computed(() => data.value?.stats || {})
const kindOptions = computed(() => Object.keys(data.value?.kinds || {}).length ? data.value.kinds : KIND_OPTIONS)
const statusOptions = computed(() => Object.keys(data.value?.statuses || {}).length ? data.value.statuses : STATUS_OPTIONS)

async function reloadCollection() {
  try { return await run() } catch { return undefined /* PageState presents the current request error. */ }
}

async function load() {
  if (mutationPending.value) return undefined
  return reloadCollection()
}

function resetForm() {
  if (mutationPending.value) return
  Object.assign(form, {
    kind: 'anime', title: '', subtitle: '', cover: '', status: 'watching', rating: 0,
    progress: '', comment: '', link: '', bangumiId: 0, pinned: false, sort: 0,
  })
  editingId.value = null
  formError.value = ''
  bangumiQuery.value = ''
  bangumiResults.value = []
  bangumiError.value = ''
}

function editItem(item) {
  if (mutationPending.value) return
  Object.assign(form, buildCollectionPayload(item))
  editingId.value = item.id
  formError.value = ''
  bangumiQuery.value = ''
  bangumiResults.value = []
  document.querySelector('[data-form="collection"]')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

async function submitCollection() {
  if (mutationPending.value) return
  const payload = buildCollectionPayload(form)
  if (!payload.title) {
    formError.value = '标题不能为空。'
    return
  }

  formError.value = ''
  const currentId = editingId.value
  try {
    const result = await runMutation('save', async () => {
      if (currentId) await adminApi.updateCollection(currentId, payload)
      else await adminApi.createCollection(payload)
      await reloadCollection()
      return true
    })
    if (result === undefined) return
    notices.success(currentId ? '收藏条目已更新。' : '收藏条目已创建。')
    resetForm()
  } catch (cause) {
    formError.value = cause?.message || '保存失败，请稍后重试。'
    notices.error(formError.value)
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
    const result = await runMutation('delete', async () => {
      await adminApi.deleteCollection(target.id)
      await reloadCollection()
      return true
    })
    if (result === undefined) return
    notices.success(`已删除《${target.title || '无题'}》。`)
    deleteOpen.value = false
    deleteTarget.value = null
    if (editingId.value === target.id) resetForm()
  } catch (cause) {
    deleteError.value = cause?.message || '删除失败，请稍后重试。'
    notices.error(deleteError.value)
  }
}

function scheduleBangumiSearch() {
  bangumiGeneration += 1
  const generation = bangumiGeneration
  if (bangumiTimer) clearTimeout(bangumiTimer)
  bangumiTimer = null
  bangumiResults.value = []
  bangumiError.value = ''
  bangumiLoading.value = false
  const query = bangumiQuery.value.trim()
  if (query.length < 2) return

  bangumiTimer = setTimeout(async () => {
    bangumiTimer = null
    if (disposed || generation !== bangumiGeneration) return
    bangumiLoading.value = true
    try {
      const response = await api.bangumi(query, form.kind)
      if (disposed || generation !== bangumiGeneration) return
      bangumiResults.value = Array.isArray(response?.items) ? response.items : []
    } catch (cause) {
      if (disposed || generation !== bangumiGeneration) return
      bangumiError.value = cause?.message || 'Bangumi 查询失败。'
    } finally {
      if (!disposed && generation === bangumiGeneration) bangumiLoading.value = false
    }
  }, 400)
}

function applyBangumi(item) {
  if (mutationPending.value) return
  form.title = String(item.title || '')
  form.subtitle = String(item.subtitle || '')
  form.cover = String(item.cover || '')
  form.comment = String(item.summary || '')
  form.link = String(item.link || '')
  form.bangumiId = Number(item.bangumiId) || 0
  bangumiResults.value = []
  bangumiQuery.value = ''
}

watch([bangumiQuery, () => form.kind], scheduleBangumiSearch)
onMounted(load)
onBeforeUnmount(() => {
  disposed = true
  bangumiGeneration += 1
  if (bangumiTimer) clearTimeout(bangumiTimer)
})
</script>

<template>
  <section class="collection-admin">
    <AdminPageHeader
      eyebrow="WATCH DESK"
      title="在追编辑台"
      description="整理番剧、漫画、游戏与书；Bangumi 只用于辅助填表，采用后仍可自由改写。"
    />

    <div class="collection-stats">
      <StatTile label="全部条目" :value="stats.total || items.length" detail="当前收藏索引" tone="blue" />
      <StatTile label="正在看" :value="stats.watching || 0" detail="优先显示的进行中条目" tone="gold" />
      <StatTile label="平均评分" :value="stats.avgRating || 0" detail="仅统计已评分项目" tone="lilac" />
    </div>

    <form class="collection-form glass glass-lit" data-form="collection" :inert="mutationPending || undefined" :aria-busy="mutationPending" @submit.prevent="submitCollection">
      <header class="collection-form__header">
        <div>
          <p class="eyebrow">{{ editingId ? 'EDIT ENTRY' : 'NEW ENTRY' }}</p>
          <h2>{{ editingId ? '编辑收藏条目' : '录入收藏条目' }}</h2>
        </div>
        <button v-if="editingId" type="button" class="btn btn-ghost" :disabled="mutationPending" @click="resetForm">退出编辑</button>
      </header>

      <section class="bangumi-search" aria-labelledby="bangumi-search-title">
        <div>
          <h3 id="bangumi-search-title">Bangumi 辅助查询</h3>
          <p>输入至少 2 个字，停顿约 400ms 后查询；新关键词会立即让旧结果失效。</p>
        </div>
        <div class="field">
          <label for="bangumi-query">作品关键词</label>
          <input id="bangumi-query" v-model="bangumiQuery" name="bangumi-query" autocomplete="off" placeholder="例如：夏日重现" :disabled="mutationPending">
        </div>
        <p v-if="bangumiLoading" class="bangumi-search__state" role="status">正在查询 Bangumi…</p>
        <p v-else-if="bangumiError" class="module-error" role="alert">{{ bangumiError }}</p>
        <div v-else-if="bangumiResults.length" class="bangumi-results">
          <button
            v-for="item in bangumiResults"
            :key="item.bangumiId || item.title"
            type="button"
            class="bangumi-result glass-soft"
            :data-bangumi-id="item.bangumiId"
            :disabled="mutationPending"
            @click="applyBangumi(item)"
          >
            <img v-if="item.cover" :src="item.cover" alt="" loading="lazy">
            <span><strong>{{ item.title || '未命名作品' }}</strong><small>{{ item.subtitle || item.airDate || '暂无副标题' }}</small></span>
            <b>{{ item.score || '—' }}</b>
          </button>
        </div>
      </section>

      <input v-model="form.bangumiId" type="hidden" name="bangumiId">
      <div class="field">
        <label for="collection-kind">类型</label>
        <select id="collection-kind" v-model="form.kind" name="kind">
          <option v-for="(label, value) in kindOptions" :key="value" :value="value">{{ label }}</option>
        </select>
      </div>
      <div class="field">
        <label for="collection-status">状态</label>
        <select id="collection-status" v-model="form.status" name="status">
          <option v-for="(label, value) in statusOptions" :key="value" :value="value">{{ label }}</option>
        </select>
      </div>
      <div class="field collection-form__wide">
        <label for="collection-title">标题 *</label>
        <input id="collection-title" v-model="form.title" name="title" required maxlength="200">
      </div>
      <div class="field">
        <label for="collection-subtitle">副标题</label>
        <input id="collection-subtitle" v-model="form.subtitle" name="subtitle" maxlength="200">
      </div>
      <div class="field">
        <label for="collection-rating">评分（0–10）</label>
        <input id="collection-rating" v-model="form.rating" name="rating" type="number" min="0" max="10" step="1">
      </div>
      <div class="field collection-form__wide">
        <label for="collection-cover">封面 URL</label>
        <input id="collection-cover" v-model="form.cover" name="cover" inputmode="url">
      </div>
      <div class="field">
        <label for="collection-progress">进度</label>
        <input id="collection-progress" v-model="form.progress" name="progress" maxlength="60" placeholder="8/12 话">
      </div>
      <div class="field">
        <label for="collection-sort">排序权重</label>
        <input id="collection-sort" v-model="form.sort" name="sort" type="number" step="1">
      </div>
      <div class="field collection-form__wide">
        <label for="collection-link">详情链接</label>
        <input id="collection-link" v-model="form.link" name="link" inputmode="url">
      </div>
      <div class="field collection-form__wide">
        <label for="collection-comment">短评</label>
        <textarea id="collection-comment" v-model="form.comment" name="comment" maxlength="1000"></textarea>
      </div>
      <label class="collection-pin collection-form__wide">
        <input v-model="form.pinned" name="pinned" type="checkbox">
        <span><strong>置顶条目</strong><small>置顶内容会排在同状态条目前方。</small></span>
      </label>
      <p v-if="formError" class="module-error collection-form__wide" role="alert">{{ formError }}</p>
      <div class="collection-form__actions collection-form__wide">
        <button type="button" class="btn btn-ghost" :disabled="mutationPending" @click="resetForm">重置</button>
        <button type="submit" class="btn btn-gold" data-action="save-collection" :disabled="mutationPending">
          {{ saving ? '保存中…' : editingId ? '保存修改' : '创建条目' }}
        </button>
      </div>
    </form>

    <section class="collection-list" aria-labelledby="collection-list-title">
      <header>
        <div><p class="eyebrow">COLLECTION INDEX</p><h2 id="collection-list-title">收藏索引</h2></div>
        <button type="button" class="btn btn-ghost" :disabled="loading || mutationPending" @click="load">{{ loading ? '刷新中…' : '刷新' }}</button>
      </header>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!items.length"
        loading-text="正在整理收藏索引…"
        error-title="收藏加载失败"
        empty-title="还没有收藏条目"
        empty-text="从上面的录入台添加第一部作品。"
        @retry="load"
      >
        <div class="collection-grid">
          <article v-for="item in items" :key="item.id" class="collection-card glass-soft" :data-collection-id="item.id">
            <img v-if="item.cover" class="collection-card__cover" :src="item.cover" alt="" loading="lazy">
            <div class="collection-card__body">
              <div class="collection-card__badges">
                <span class="badge">{{ kindOptions[item.kind] || item.kind }}</span>
                <span class="badge badge-gold">{{ statusOptions[item.status] || item.status }}</span>
                <span v-if="item.pinned" class="badge">置顶</span>
              </div>
              <h3>{{ item.title || '无题' }}</h3>
              <p v-if="item.subtitle" class="collection-card__subtitle">{{ item.subtitle }}</p>
              <p v-if="item.comment" class="collection-card__comment">{{ item.comment }}</p>
              <dl><div><dt>进度</dt><dd>{{ item.progress || '未记录' }}</dd></div><div><dt>评分</dt><dd>{{ item.rating || '—' }}/10</dd></div></dl>
              <div class="collection-card__actions">
                <button type="button" class="btn btn-ghost btn-sm" data-action="edit-collection" :disabled="mutationPending" @click="editItem(item)">编辑</button>
                <button type="button" class="btn btn-ghost btn-sm" data-action="request-delete-collection" :disabled="mutationPending" @click="requestDelete(item)">删除</button>
              </div>
            </div>
          </article>
        </div>
      </PageState>
    </section>

    <ModalDialog
      v-model="deleteOpen"
      :title="`删除《${deleteTarget?.title || '无题'}》？`"
      :locked="deleting"
      :close-on-backdrop="!deleting"
      :close-on-escape="!deleting"
      @close="closeDelete"
    >
      <p>该条目的进度、短评与 Bangumi 关联都会一并删除，操作无法撤销。</p>
      <p v-if="deleteError" class="module-error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="deleting" @click="closeDelete">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete-collection" :disabled="deleting" @click="confirmDelete">
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.collection-admin { min-width: 0; }
.collection-stats, .collection-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.collection-stats { margin-bottom: 1rem; }
.collection-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; margin-bottom: 2rem; padding: 1rem; }
.collection-form__header, .collection-list > header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; }
.collection-form__header { grid-column: 1 / -1; padding-bottom: .8rem; border-bottom: 1px solid var(--line); }
.collection-form .eyebrow, .collection-list .eyebrow { margin: 0 0 .2rem; }
.collection-form h2, .collection-list h2 { font-size: 1.25rem; }
.bangumi-search { display: grid; grid-column: 1 / -1; gap: .75rem; padding: 1rem; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--line-soft); }
.bangumi-search h3 { font-size: 1rem; }
.bangumi-search p { margin: .2rem 0 0; color: var(--ink-3); font-size: .875rem; }
.bangumi-results { display: grid; gap: .5rem; }
.bangumi-result { display: grid; grid-template-columns: 3rem minmax(0, 1fr) auto; align-items: center; gap: .7rem; width: 100%; min-height: 3.75rem; padding: .5rem; text-align: left; }
.bangumi-result img { width: 3rem; aspect-ratio: 3 / 4; border-radius: .5rem; object-fit: cover; }
.bangumi-result > span { display: grid; min-width: 0; }
.bangumi-result strong, .bangumi-result small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bangumi-result small { color: var(--ink-3); font-size: .875rem; }
.bangumi-result b { color: var(--gold-600); }
.collection-pin { display: flex; align-items: center; gap: .75rem; min-height: 2.75rem; }
.collection-pin input { width: 1.25rem; height: 1.25rem; }
.collection-pin span { display: grid; }
.collection-pin small { color: var(--ink-3); font-size: .875rem; }
.collection-form__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .6rem; }
.module-error { margin: 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }
.collection-list > header { margin-bottom: 1rem; }
.collection-card { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr); min-width: 0; padding: .75rem; }
.collection-card__cover { width: 100%; aspect-ratio: 3 / 4; border-radius: .75rem; object-fit: cover; }
.collection-card__body { display: grid; align-content: start; gap: .45rem; min-width: 0; padding: .2rem .2rem .2rem .85rem; }
.collection-card__badges { display: flex; flex-wrap: wrap; gap: .35rem; }
.collection-card h3 { overflow-wrap: anywhere; font-size: 1.05rem; }
.collection-card__subtitle, .collection-card__comment { margin: 0; color: var(--ink-3); font-size: .875rem; overflow-wrap: anywhere; }
.collection-card dl { display: flex; flex-wrap: wrap; gap: .5rem 1rem; margin: .25rem 0; }
.collection-card dl div { display: flex; gap: .35rem; }
.collection-card dt { color: var(--ink-3); font-size: .875rem; }
.collection-card dd { margin: 0; font-size: .875rem; font-weight: 700; }
.collection-card__actions { display: flex; flex-wrap: wrap; gap: .45rem; margin-top: auto; padding-top: .45rem; }

@media (min-width: 48rem) {
  .collection-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .collection-form { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 1.25rem; }
  .collection-form__wide { grid-column: 1 / -1; }
  .bangumi-search { grid-template-columns: minmax(0, .8fr) minmax(16rem, 1.2fr); align-items: end; }
  .bangumi-results, .bangumi-search__state, .bangumi-search > .module-error { grid-column: 1 / -1; }
  .collection-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .collection-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
