<script setup>
import { computed, onMounted, ref } from 'vue'
import { adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { formatDateTime } from '@/utils/format'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'

const notices = useNoticesStore()
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const deleteError = ref('')
const { data, loading, error, run } = useRequest(() => adminApi.comments(), [])
const { pending: mutationPending, operation: mutationOperation, run: runMutation } = useMutationScope()
const deleting = computed(() => mutationOperation.value === 'delete')
const items = computed(() => Array.isArray(data.value) ? data.value : [])

async function reloadComments() {
  try { return await run() } catch { return undefined /* PageState presents the current error. */ }
}

async function load() {
  if (mutationPending.value) return undefined
  return reloadComments()
}

function postHref(item) {
  return `/post/${encodeURIComponent(item?.post?.slug || '')}`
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
      await adminApi.deleteComment(target.id)
      if (!isCurrent()) return undefined
      await reloadComments()
      if (!isCurrent()) return undefined
      return true
    })
    if (result === undefined) return
    notices.success('留言已删除。')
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
  <section class="comments-admin">
    <AdminPageHeader
      eyebrow="READER LETTERS"
      title="留言编辑部"
      :description="`最近最多展示 200 条留言；当前载入 ${items.length} 条。`"
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="loading || mutationPending" @click="load">{{ loading ? '刷新中…' : '刷新留言' }}</button>
      </template>
    </AdminPageHeader>

    <PageState
      :loading="loading"
      :error="error"
      :empty="!items.length"
      loading-text="正在拆阅读者来信…"
      error-title="留言加载失败"
      empty-title="还没有留言"
      empty-text="安静也是一种读者反馈。"
      @retry="load"
    >
      <div class="comment-list">
        <article v-for="item in items" :key="item.id" class="comment-card glass glass-lit" :data-comment-id="item.id">
          <header>
            <div class="comment-card__identity">
              <span class="comment-card__avatar" aria-hidden="true">{{ (item.author || '?').slice(0, 1) }}</span>
              <span><strong>{{ item.author || '匿名读者' }}</strong><small>{{ item.website || '未留下站点' }}</small></span>
            </div>
            <div class="comment-card__meta">
              <span v-if="item.parentId" class="badge badge-gold">回复</span>
              <span v-else class="badge">顶层留言</span>
              <time :datetime="item.createdAt">{{ formatDateTime(item.createdAt) }}</time>
            </div>
          </header>
          <p class="comment-card__content">{{ item.content }}</p>
          <footer>
            <a :href="postHref(item)" target="_blank" rel="noopener">
              <span>所属文章</span><strong>{{ item.post?.title || '文章已不可用' }}</strong><span aria-hidden="true">↗</span>
            </a>
            <button type="button" class="btn btn-ghost btn-sm" data-action="request-delete-comment" :disabled="mutationPending" @click="requestDelete(item)">删除留言</button>
          </footer>
        </article>
      </div>
    </PageState>

    <ModalDialog
      v-model="deleteOpen"
      title="删除这条留言？"
      :locked="deleting"
      :close-on-backdrop="!deleting"
      :close-on-escape="!deleting"
      @close="closeDelete"
    >
      <p>确认后会删除该留言及其所有后代回复，且无法撤销。</p>
      <blockquote v-if="deleteTarget">{{ deleteTarget.content }}</blockquote>
      <p v-if="deleteError" class="module-error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="deleting" @click="closeDelete">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete-comment" :disabled="deleting" @click="confirmDelete">
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.comments-admin { min-width: 0; }
.comment-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.comment-card { min-width: 0; padding: 1rem; }
.comment-card header, .comment-card footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .75rem; }
.comment-card__identity { display: flex; align-items: center; gap: .65rem; min-width: 0; }
.comment-card__identity > span:last-child { display: grid; min-width: 0; }
.comment-card__identity small { color: var(--ink-3); font-size: .875rem; overflow-wrap: anywhere; }
.comment-card__avatar { display: grid; place-items: center; flex: none; width: 2.75rem; height: 2.75rem; border-radius: 50%; background: linear-gradient(145deg, var(--blue-200), var(--gold-200)); color: var(--blue-700); font-family: var(--font-serif); font-weight: 900; }
.comment-card__meta { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; }
.comment-card time { color: var(--ink-3); font-size: .875rem; }
.comment-card__content { margin: 1rem 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.comment-card footer { padding-top: .75rem; border-top: 1px solid var(--line-soft); }
.comment-card footer a { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; min-width: 0; min-height: 2.75rem; color: var(--ink-3); font-size: .875rem; }
.comment-card footer a strong { color: var(--blue-600); overflow-wrap: anywhere; }
blockquote { margin: 1rem 0 0; padding: .75rem 1rem; border-left: .2rem solid var(--gold-400); background: var(--line-soft); color: var(--ink-2); overflow-wrap: anywhere; }
.module-error { margin: 1rem 0 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }

@media (min-width: 48rem) {
  .comment-card { padding: 1.25rem; }
}

@media (min-width: 64rem) {
  .comment-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
