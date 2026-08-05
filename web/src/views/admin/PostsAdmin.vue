<script setup>
import { computed, onMounted, ref } from 'vue'
import { adminApi } from '@/api'
import { useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import AdminTable from '@/components/admin/AdminTable.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'
import PaginationBar from '@/components/PaginationBar.vue'

const PAGE_SIZE = 10
const notices = useNoticesStore()
const currentPage = ref(1)
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const deleting = ref(false)
const deleteError = ref('')

const { data, loading, error, run } = useRequest(
  (page) => adminApi.posts({ page, size: PAGE_SIZE }),
  { items: [], total: 0, page: 1, size: PAGE_SIZE },
)

const columns = [
  { key: 'title', label: '文章' },
  { key: 'category', label: '栏目' },
  { key: 'status', label: '状态' },
  { key: 'createdAt', label: '日期' },
  { key: 'views', label: '阅读' },
  { key: 'actions', label: '操作', class: 'admin-post-actions-cell' },
]

const items = computed(() => Array.isArray(data.value?.items) ? data.value.items : [])
const total = computed(() => Math.max(0, Number(data.value?.total) || 0))
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const deleteTitle = computed(() => `删除《${deleteTarget.value?.title || '无题'}》？`)

const numberFormat = new Intl.NumberFormat('zh-CN')

function formatNumber(value) {
  return numberFormat.format(Math.max(0, Number(value) || 0))
}

function formatDate(value) {
  if (!value) return '未记录'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '未记录'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date)
}

async function loadPage(page = currentPage.value) {
  currentPage.value = Math.max(1, Number(page) || 1)
  try {
    await run(currentPage.value)
  } catch {
    // useRequest publishes the error; PageState owns its presentation.
  }
}

function requestDelete(item) {
  deleteTarget.value = item
  deleteError.value = ''
  deleteOpen.value = true
}

function closeDeleteDialog() {
  if (deleting.value) return
  deleteOpen.value = false
  deleteTarget.value = null
  deleteError.value = ''
}

async function confirmDelete() {
  if (deleting.value || !deleteTarget.value) return
  const target = deleteTarget.value
  deleting.value = true
  deleteError.value = ''

  try {
    await adminApi.deletePost(target.id)
    data.value = {
      ...data.value,
      items: items.value.filter((item) => item.id !== target.id),
      total: Math.max(0, total.value - 1),
    }
    notices.success(`已删除《${target.title || '无题'}》`)
    deleteOpen.value = false
    deleteTarget.value = null

    if (!items.value.length && currentPage.value > 1) {
      await loadPage(currentPage.value - 1)
    }
  } catch (cause) {
    deleteError.value = cause?.message || '删除失败，请稍后重试。'
    notices.error(deleteError.value)
  } finally {
    deleting.value = false
  }
}

onMounted(() => loadPage(1))
</script>

<template>
  <section class="posts-admin-page">
    <AdminPageHeader
      eyebrow="EDITORIAL INDEX"
      title="文章管理"
      :description="`共 ${formatNumber(total)} 篇文章，包含草稿与已发布内容。`"
    >
      <template #actions>
        <RouterLink class="btn btn-gold" :to="{ name: 'admin-post-new' }">新建文章</RouterLink>
      </template>
    </AdminPageHeader>

    <PageState
      :loading="loading"
      :error="error"
      :empty="!items.length"
      loading-text="正在整理文章列表…"
      error-title="文章列表加载失败"
      empty-title="还没有文章"
      empty-text="从第一篇草稿开始，把想法慢慢写下来。"
      @retry="loadPage(currentPage)"
    >
      <template #empty>
        <RouterLink class="btn btn-gold posts-admin-page__empty-action" :to="{ name: 'admin-post-new' }">新建文章</RouterLink>
      </template>

      <div class="posts-admin-table glass glass-lit">
        <AdminTable
          caption="文章管理列表"
          :columns="columns"
          :rows="items"
        >
          <template #cell-title="{ row }">
            <div class="post-admin-title">
              <strong>{{ row.title || '无题' }}</strong>
              <span v-if="row.pinned" class="badge badge-gold">置顶</span>
              <small>/{{ row.slug || '待生成' }}</small>
            </div>
          </template>

          <template #cell-category="{ row }">
            <span>{{ row.category || '随笔' }}</span>
          </template>

          <template #cell-status="{ row }">
            <span class="badge" :class="{ 'badge-gold': row.status === 'draft' }">
              {{ row.status === 'draft' ? '草稿' : '已发布' }}
            </span>
          </template>

          <template #cell-createdAt="{ row }">
            <time :datetime="row.createdAt">{{ formatDate(row.createdAt) }}</time>
          </template>

          <template #cell-views="{ row }">
            <span class="post-admin-views">{{ formatNumber(row.views) }}</span>
          </template>

          <template #cell-actions="{ row }">
            <div class="post-admin-actions">
              <RouterLink class="btn btn-ghost btn-sm" :to="{ name: 'admin-post-edit', params: { id: row.id } }">编辑</RouterLink>
              <button
                type="button"
                class="btn btn-ghost btn-sm post-admin-delete"
                data-action="request-delete-post"
                @click="requestDelete(row)"
              >删除</button>
            </div>
          </template>
        </AdminTable>
      </div>

      <PaginationBar
        :page="currentPage"
        :total-pages="totalPages"
        :disabled="loading"
        @change="loadPage"
      />
    </PageState>

    <ModalDialog
      v-model="deleteOpen"
      :title="deleteTitle"
      :close-on-backdrop="!deleting"
      :close-on-escape="!deleting"
      @close="closeDeleteDialog"
    >
      <p class="delete-dialog-copy">删除后文章、留言与反应将不再出现。该操作无法撤销。</p>
      <p v-if="deleteError" class="delete-dialog-error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="deleting" @click="closeDeleteDialog">取消</button>
        <button
          type="button"
          class="btn btn-danger"
          data-action="confirm-delete-post"
          :disabled="deleting"
          @click="confirmDelete"
        >{{ deleting ? '正在删除…' : '确认删除' }}</button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.posts-admin-page { min-width: 0; }
.posts-admin-page__empty-action { margin-top: 1rem; }
.posts-admin-table { min-width: 0; padding: .35rem; overflow: hidden; }
.post-admin-title { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem .5rem; min-width: 0; }
.post-admin-title strong { max-width: 32rem; overflow-wrap: anywhere; color: var(--ink); }
.post-admin-title small { flex-basis: 100%; color: var(--ink-3); font-family: var(--font-mono); font-size: .75rem; overflow-wrap: anywhere; }
.post-admin-views { font-variant-numeric: tabular-nums; }
.post-admin-actions { display: flex; flex-wrap: wrap; gap: .45rem; }
.post-admin-delete { color: #c6324a; }
.delete-dialog-copy { margin: 0; color: var(--ink-2); }
.delete-dialog-error {
  margin: 1rem 0 0;
  padding: .75rem .85rem;
  border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--coral) 12%, transparent);
  color: var(--ink-2);
  font-size: .875rem;
}

@media (max-width: 47.999rem) {
  .posts-admin-table { padding: 0; overflow: visible; border: 0; background: transparent; box-shadow: none; }
  .posts-admin-table::before { display: none; }
  .post-admin-actions { justify-content: flex-start; }
}
</style>
