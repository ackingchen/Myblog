<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { Icon } from '@iconify/vue'
import imageIcon from '@iconify-icons/lucide/image.js'
import mapPin from '@iconify-icons/lucide/map-pin.js'
import refreshCw from '@iconify-icons/lucide/refresh-cw.js'
import send from '@iconify-icons/lucide/send.js'
import smile from '@iconify-icons/lucide/smile.js'
import trash2 from '@iconify-icons/lucide/trash-2.js'
import { api, adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { parseMomentImages } from '@/utils/adminForms'
import { formatDateTime } from '@/utils/format'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'
import PaginationBar from '@/components/PaginationBar.vue'

const PAGE_SIZE = 10
const notices = useNoticesStore()
const page = ref(1)
const formError = ref('')
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const deleteError = ref('')
const form = reactive({ content: '', mood: '', location: '', images: '' })

const { data, loading, error, run } = useRequest(
  (nextPage) => api.moments({ page: nextPage, size: PAGE_SIZE }),
  { items: [], total: 0, page: 1, size: PAGE_SIZE },
)
const { pending: mutationPending, operation: mutationOperation, run: runMutation } = useMutationScope()
const saving = computed(() => mutationOperation.value === 'save')
const deleting = computed(() => mutationOperation.value === 'delete')

const items = computed(() => Array.isArray(data.value?.items) ? data.value.items : [])
const total = computed(() => Math.max(0, Number(data.value?.total) || 0))
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const imageCount = computed(() => parseMomentImages(form.images).length)

async function reloadMoments(nextPage = page.value) {
  page.value = Math.max(1, Number(nextPage) || 1)
  try { return await run(page.value) } catch { return undefined /* PageState presents the newest error. */ }
}

async function load(nextPage = page.value) {
  if (mutationPending.value) return undefined
  return reloadMoments(nextPage)
}

function resetForm() {
  if (mutationPending.value) return
  form.content = ''
  form.mood = ''
  form.location = ''
  form.images = ''
  formError.value = ''
}

async function submitMoment() {
  if (mutationPending.value) return
  const content = form.content.trim()
  if (!content) {
    formError.value = '内容不能为空。'
    return
  }

  formError.value = ''
  try {
    const payload = {
      content, mood: form.mood.trim(), location: form.location.trim(), images: parseMomentImages(form.images),
    }
    const result = await runMutation('save', async (isCurrent) => {
      await adminApi.createMoment(payload)
      if (!isCurrent()) return undefined
      await reloadMoments(1)
      if (!isCurrent()) return undefined
      return true
    })
    if (result === undefined) return
    resetForm()
    notices.success('动态已发布。')
  } catch (cause) {
    formError.value = cause?.message || '发布失败，请稍后重试。'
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
  const nextPage = items.value.length === 1 && page.value > 1 ? page.value - 1 : page.value
  deleteError.value = ''
  try {
    const result = await runMutation('delete', async (isCurrent) => {
      await adminApi.deleteMoment(target.id)
      if (!isCurrent()) return undefined
      await reloadMoments(nextPage)
      if (!isCurrent()) return undefined
      return true
    })
    if (result === undefined) return
    notices.success('动态已删除。')
    deleteOpen.value = false
    deleteTarget.value = null
  } catch (cause) {
    deleteError.value = cause?.message || '删除失败，请稍后重试。'
    notices.error(deleteError.value)
  }
}

onMounted(() => load(1))
</script>

<template>
  <section class="moments-admin">
    <AdminPageHeader
      eyebrow="ACTIVITY LOG"
      title="动态管理"
      :description="`共 ${total} 条动态，按发布时间倒序展示。`"
    />

    <section class="moment-compose" aria-labelledby="moment-compose-title">
      <header class="moment-compose__header">
        <div><p class="eyebrow">PUBLISH UPDATE</p><h2 id="moment-compose-title">发布新动态</h2></div>
        <span class="moment-compose__counter"><Icon :icon="imageIcon" aria-hidden="true" /> {{ imageCount }}/9</span>
      </header>

      <form class="module-form" data-form="moment" :inert="mutationPending || undefined" :aria-busy="mutationPending" @submit.prevent="submitMoment">
        <div class="field module-form__content">
          <label for="moment-content">动态内容 *</label>
          <textarea id="moment-content" v-model="form.content" name="content" required maxlength="2000" placeholder="记录此刻的想法或进展"></textarea>
        </div>
        <div class="module-form__details">
          <div class="field">
            <label for="moment-mood"><Icon :icon="smile" aria-hidden="true" /> 心情</label>
            <input id="moment-mood" v-model="form.mood" name="mood" maxlength="8" placeholder="晴 / 雨 / 发光">
          </div>
          <div class="field">
            <label for="moment-location"><Icon :icon="mapPin" aria-hidden="true" /> 地点</label>
            <input id="moment-location" v-model="form.location" name="location" maxlength="64" placeholder="书房、路上……">
          </div>
        </div>
        <div class="field module-form__images">
          <label for="moment-images"><Icon :icon="imageIcon" aria-hidden="true" /> 图片地址</label>
          <textarea id="moment-images" v-model="form.images" name="images" placeholder="每行一个，也可用逗号分隔"></textarea>
          <p class="field-note">支持站内 /uploads 路径或 http(s) 图片，最多保留 9 张。</p>
        </div>
        <p v-if="formError" class="module-error" role="alert">{{ formError }}</p>
        <div class="module-form__actions">
          <button type="button" class="btn btn-ghost" :disabled="mutationPending" @click="resetForm">清空</button>
          <button type="submit" class="btn btn-gold" data-action="save-moment" :disabled="mutationPending">
            <Icon :icon="send" aria-hidden="true" />
            {{ saving ? '发布中…' : '发布动态' }}
          </button>
        </div>
      </form>
    </section>

    <section class="module-list" aria-labelledby="moments-list-title">
      <div class="module-list__heading">
        <div><p class="eyebrow">PUBLISHED</p><h2 id="moments-list-title">动态记录</h2></div>
        <button type="button" class="btn btn-ghost" :disabled="loading || mutationPending" @click="load(page)">
          <Icon :icon="refreshCw" aria-hidden="true" :class="{ 'is-spinning': loading }" />
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!items.length"
        loading-text="正在读取动态…"
        error-title="动态加载失败"
        empty-title="还没有动态"
        empty-text="从上面的发布区添加第一条动态。"
        @retry="load(page)"
      >
        <div class="moment-table-shell">
          <table class="moment-table" data-moments-table aria-label="已发布动态信息">
            <thead>
              <tr>
                <th scope="col">发布时间</th>
                <th scope="col">内容</th>
                <th scope="col">状态</th>
                <th scope="col">媒体</th>
                <th scope="col"><span class="sr-only">操作</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in items" :key="item.id" :data-moment-id="item.id">
                <td data-label="发布时间" class="moment-info__time">
                  <time :datetime="item.createdAt">{{ formatDateTime(item.createdAt) }}</time>
                  <small>#{{ item.id }}</small>
                </td>
                <td data-label="内容" class="moment-info__body"><p>{{ item.content }}</p></td>
                <td data-label="状态">
                  <div class="moment-info__meta">
                    <span v-if="item.mood"><Icon :icon="smile" aria-hidden="true" />{{ item.mood }}</span>
                    <span v-if="item.location"><Icon :icon="mapPin" aria-hidden="true" />{{ item.location }}</span>
                    <span v-if="!item.mood && !item.location" class="moment-info__muted">未填写</span>
                  </div>
                </td>
                <td data-label="媒体">
                  <div class="moment-info__media">
                    <span><Icon :icon="imageIcon" aria-hidden="true" />{{ item.images?.length || 0 }} 张</span>
                    <div v-if="item.images?.length" class="moment-info__thumbs" aria-hidden="true">
                      <img v-for="image in item.images.slice(0, 2)" :key="image" :src="image" alt="" loading="lazy">
                    </div>
                  </div>
                </td>
                <td data-label="操作" class="moment-info__actions">
                  <button
                    type="button"
                    class="icon-button"
                    data-action="request-delete-moment"
                    :disabled="mutationPending"
                    :aria-label="`删除动态 ${item.id}`"
                    title="删除动态"
                    @click="requestDelete(item)"
                  >
                    <Icon :icon="trash2" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <PaginationBar :page="page" :total-pages="totalPages" :disabled="loading || mutationPending" @change="load" />
      </PageState>
    </section>

    <ModalDialog
      v-model="deleteOpen"
      :title="`删除「${deleteTarget?.content?.slice(0, 18) || '这条动态'}」？`"
      :locked="deleting"
      :close-on-backdrop="!deleting"
      :close-on-escape="!deleting"
      @close="closeDelete"
    >
      <p>删除后无法找回，图片文件本身不会随记录删除。</p>
      <p v-if="deleteError" class="module-error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="deleting" @click="closeDelete">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete-moment" :disabled="deleting" @click="confirmDelete">
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.moments-admin { min-width: 0; }
.moment-compose {
  margin-bottom: 2.25rem;
  padding: 1rem 0;
  border-block: 1px solid var(--line);
  background: color-mix(in srgb, var(--glass-bg-2) 62%, transparent);
}
.moment-compose__header, .module-list__heading { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; }
.moment-compose__header { padding: 0 1rem 1rem; }
.moment-compose__header .eyebrow, .module-list .eyebrow { margin: 0 0 .2rem; }
.moment-compose h2, .module-list h2 { font-size: 1.25rem; }
.moment-compose__counter { display: inline-flex; align-items: center; gap: .35rem; min-height: 2.75rem; color: var(--blue-600); font-size: .875rem; font-weight: 800; }
.moment-compose__counter :deep(svg) { width: 1rem; height: 1rem; }
.module-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; padding: 0 1rem; }
.module-form__details { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
.module-form label { display: inline-flex; align-items: center; gap: .35rem; }
.module-form label :deep(svg) { width: 1rem; height: 1rem; color: var(--blue-500); }
.module-form__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .6rem; }
.module-form__actions .btn { min-height: 2.75rem; }
.module-form__actions :deep(svg), .module-list__heading :deep(svg) { width: 1rem; height: 1rem; }
.module-error { margin: 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }
.module-list { min-width: 0; }
.module-list__heading { margin-bottom: 1rem; }
.moment-table-shell { min-width: 0; border-top: 1px solid var(--line); }
.moment-table, .moment-table tbody, .moment-table tr, .moment-table td { display: block; width: 100%; }
.moment-table { border-collapse: collapse; color: var(--ink-2); }
.moment-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
.moment-table tbody { display: grid; }
.moment-table tbody tr { padding: .65rem 0; border-bottom: 1px solid var(--line); }
.moment-table td { display: grid; grid-template-columns: 5.8rem minmax(0, 1fr); gap: .75rem; min-width: 0; padding: .55rem .35rem; vertical-align: middle; }
.moment-table td::before { content: attr(data-label); color: var(--ink-3); font-size: .75rem; font-weight: 800; }
.moment-info__time time, .moment-info__time small { display: block; }
.moment-info__time time { color: var(--ink-2); font-family: var(--font-mono); font-size: .78rem; }
.moment-info__time small { margin-top: .15rem; color: var(--ink-3); font-family: var(--font-mono); }
.moment-info__body p { max-width: 62ch; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.65; }
.moment-info__meta, .moment-info__media { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.moment-info__meta span, .moment-info__media > span { display: inline-flex; align-items: center; gap: .3rem; color: var(--ink-3); font-size: .82rem; }
.moment-info__meta :deep(svg), .moment-info__media :deep(svg) { flex: none; width: .95rem; height: .95rem; color: var(--blue-500); }
.moment-info__muted { color: var(--ink-3); }
.moment-info__thumbs { display: flex; align-items: center; }
.moment-info__thumbs img { width: 2.25rem; height: 2.25rem; border: 2px solid var(--paper); border-radius: .35rem; object-fit: cover; }
.moment-info__thumbs img + img { margin-left: -.45rem; }
.moment-info__actions { align-items: center; }
.icon-button { display: inline-grid; place-items: center; width: 2.75rem; height: 2.75rem; border: 1px solid var(--line); border-radius: .45rem; color: var(--ink-3); }
.icon-button:hover { border-color: color-mix(in srgb, var(--coral) 45%, var(--line)); background: color-mix(in srgb, var(--coral) 8%, transparent); color: #c6324a; }
.icon-button :deep(svg) { width: 1rem; height: 1rem; }
.is-spinning { animation: moment-spin 1s linear infinite; }

@keyframes moment-spin { to { transform: rotate(360deg); } }

@media (min-width: 48rem) {
  .moment-compose { padding-block: 1.25rem; }
  .moment-compose__header, .module-form { padding-inline: 1.25rem; }
  .module-form { grid-template-columns: minmax(0, 1.55fr) minmax(16rem, .8fr); }
  .module-form__content { grid-row: span 2; }
  .module-form__content textarea { min-height: 11.5rem; }
  .module-form__details { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .module-form__images { grid-column: 2; }
  .module-form__actions, .module-error { grid-column: 1 / -1; }
  .moment-table { display: table; width: 100%; table-layout: fixed; }
  .moment-table thead { position: static; display: table-header-group; width: auto; height: auto; overflow: visible; clip: auto; }
  .moment-table tbody { display: table-row-group; }
  .moment-table tr { display: table-row; width: auto; padding: 0; }
  .moment-table th, .moment-table td { padding: .85rem .65rem; border-bottom: 1px solid var(--line); text-align: left; }
  .moment-table th { color: var(--ink-3); font-size: .72rem; font-weight: 800; text-transform: uppercase; }
  .moment-table th:nth-child(1) { width: 9.5rem; }
  .moment-table th:nth-child(3) { width: 9rem; }
  .moment-table th:nth-child(4) { width: 8rem; }
  .moment-table th:nth-child(5) { width: 3.75rem; }
  .moment-table td { display: table-cell; width: auto; }
  .moment-table td::before { content: none; }
  .moment-table tbody tr:hover { background: color-mix(in srgb, var(--blue-100) 38%, transparent); }
  .moment-info__actions { text-align: right; }
}
</style>
