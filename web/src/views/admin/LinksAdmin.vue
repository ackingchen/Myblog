<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { api, adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { buildLinkPayload } from '@/utils/adminForms'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'

const notices = useNoticesStore()
const editingId = ref(null)
const formError = ref('')
const urlError = ref('')
const deleteOpen = ref(false)
const deleteTarget = ref(null)
const deleteError = ref('')
const form = reactive({ name: '', url: '', avatar: '', note: '', sort: 0 })

const { data, loading, error, run } = useRequest(() => api.links(), [])
const { pending: mutationPending, operation: mutationOperation, run: runMutation } = useMutationScope()
const saving = computed(() => mutationOperation.value === 'save')
const deleting = computed(() => mutationOperation.value === 'delete')
const items = computed(() => Array.isArray(data.value) ? data.value : [])

async function reloadLinks() {
  try { return await run() } catch { return undefined /* PageState presents the error. */ }
}

async function load() {
  if (mutationPending.value) return undefined
  return reloadLinks()
}

function resetForm() {
  if (mutationPending.value) return
  Object.assign(form, { name: '', url: '', avatar: '', note: '', sort: 0 })
  editingId.value = null
  formError.value = ''
  urlError.value = ''
}

function editLink(item) {
  if (mutationPending.value) return
  Object.assign(form, {
    name: item.name || '', url: item.url || '', avatar: item.avatar || '',
    note: item.note || '', sort: item.sort || 0,
  })
  editingId.value = item.id
  formError.value = ''
  urlError.value = ''
}

async function submitLink() {
  if (mutationPending.value) return
  urlError.value = ''
  formError.value = ''
  const result = buildLinkPayload(form)
  if (!result.valid) {
    urlError.value = result.error
    return
  }
  if (!result.payload.name) {
    formError.value = '友链名称不能为空。'
    return
  }

  const currentId = editingId.value
  try {
    const outcome = await runMutation('save', async () => {
      if (currentId) await adminApi.updateLink(currentId, result.payload)
      else await adminApi.createLink(result.payload)
      await reloadLinks()
      return true
    })
    if (outcome === undefined) return
    notices.success(currentId ? '友链已更新。' : '友链已添加。')
    resetForm()
  } catch (cause) {
    formError.value = cause?.message || '友链保存失败，请稍后重试。'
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
    const outcome = await runMutation('delete', async () => {
      await adminApi.deleteLink(target.id)
      await reloadLinks()
      return true
    })
    if (outcome === undefined) return
    notices.success(`友链「${target.name || '未命名'}」已删除。`)
    deleteOpen.value = false
    deleteTarget.value = null
    if (editingId.value === target.id) resetForm()
  } catch (cause) {
    deleteError.value = cause?.message || '删除失败，请稍后重试。'
    notices.error(deleteError.value)
  }
}

onMounted(load)
</script>

<template>
  <section class="links-admin">
    <AdminPageHeader
      eyebrow="FRIENDSHIP EDITION"
      title="友链编辑台"
      description="维护公开朋友页；地址会先在浏览器中检查 http(s)，服务器仍会再次校验。"
    />

    <form class="link-form glass glass-lit" data-form="link" :inert="mutationPending || undefined" :aria-busy="mutationPending" @submit.prevent="submitLink">
      <header>
        <div><p class="eyebrow">{{ editingId ? 'EDIT FRIEND' : 'NEW FRIEND' }}</p><h2>{{ editingId ? '编辑友链' : '添加友链' }}</h2></div>
        <button v-if="editingId" type="button" class="btn btn-ghost" :disabled="mutationPending" @click="resetForm">退出编辑</button>
      </header>
      <div class="field">
        <label for="link-name">名称 *</label>
        <input id="link-name" v-model="form.name" name="name" required maxlength="60">
      </div>
      <div class="field">
        <label for="link-sort">排序权重</label>
        <input id="link-sort" v-model="form.sort" name="sort" type="number" step="1">
      </div>
      <div class="field link-form__wide">
        <label for="link-url">站点地址 *</label>
        <input id="link-url" v-model="form.url" name="url" required inputmode="url" placeholder="https://friend.example">
        <p v-if="urlError" class="field-error" data-form-error="link-url" role="alert">{{ urlError }}</p>
      </div>
      <div class="field link-form__wide">
        <label for="link-avatar">头像 URL</label>
        <input id="link-avatar" v-model="form.avatar" name="avatar" inputmode="url">
      </div>
      <div class="field link-form__wide">
        <label for="link-note">一句话介绍</label>
        <textarea id="link-note" v-model="form.note" name="note" maxlength="200"></textarea>
      </div>
      <p v-if="formError" class="module-error link-form__wide" role="alert">{{ formError }}</p>
      <div class="link-form__actions link-form__wide">
        <button type="button" class="btn btn-ghost" :disabled="mutationPending" @click="resetForm">重置</button>
        <button type="submit" class="btn btn-gold" data-action="save-link" :disabled="mutationPending">
          {{ saving ? '保存中…' : editingId ? '保存修改' : '添加友链' }}
        </button>
      </div>
    </form>

    <section class="link-list" aria-labelledby="link-list-title">
      <header>
        <div><p class="eyebrow">FRIENDS DIRECTORY</p><h2 id="link-list-title">朋友名录</h2></div>
        <button type="button" class="btn btn-ghost" :disabled="loading || mutationPending" @click="load">{{ loading ? '刷新中…' : '刷新' }}</button>
      </header>
      <PageState
        :loading="loading"
        :error="error"
        :empty="!items.length"
        loading-text="正在读取友链…"
        error-title="友链加载失败"
        empty-title="还没有友链"
        empty-text="等一封交换链接的来信，或主动添加第一位朋友。"
        @retry="load"
      >
        <div class="link-grid">
          <article v-for="item in items" :key="item.id" class="link-card glass-soft" :data-link-id="item.id">
            <img v-if="item.avatar" :src="item.avatar" alt="" loading="lazy">
            <span v-else class="link-card__fallback" aria-hidden="true">{{ (item.name || '?').slice(0, 1) }}</span>
            <div class="link-card__copy">
              <a :href="item.url" target="_blank" rel="noopener noreferrer"><h3>{{ item.name || '未命名友链' }}</h3><span aria-hidden="true">↗</span></a>
              <p>{{ item.note || '对方还没有留下介绍。' }}</p>
              <small>排序 {{ item.sort || 0 }}</small>
            </div>
            <footer>
              <button type="button" class="btn btn-ghost btn-sm" data-action="edit-link" :disabled="mutationPending" @click="editLink(item)">编辑</button>
              <button type="button" class="btn btn-ghost btn-sm" data-action="request-delete-link" :disabled="mutationPending" @click="requestDelete(item)">删除</button>
            </footer>
          </article>
        </div>
      </PageState>
    </section>

    <ModalDialog
      v-model="deleteOpen"
      :title="`删除友链「${deleteTarget?.name || '未命名'}」？`"
      :locked="deleting"
      :close-on-backdrop="!deleting"
      :close-on-escape="!deleting"
      @close="closeDelete"
    >
      <p>删除后该站点会立即从公开朋友页消失，操作无法撤销。</p>
      <p v-if="deleteError" class="module-error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="deleting" @click="closeDelete">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete-link" :disabled="deleting" @click="confirmDelete">
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.links-admin { min-width: 0; }
.link-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; margin-bottom: 2rem; padding: 1rem; }
.link-form > header, .link-list > header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; }
.link-form > header { grid-column: 1 / -1; padding-bottom: .8rem; border-bottom: 1px solid var(--line); }
.link-form .eyebrow, .link-list .eyebrow { margin: 0 0 .2rem; }
.link-form h2, .link-list h2 { font-size: 1.25rem; }
.link-form__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .6rem; }
.field-error, .module-error { margin: 0; color: #c6324a; font-size: .875rem; }
.module-error { padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); }
.link-list > header { margin-bottom: 1rem; }
.link-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.link-card { display: grid; grid-template-columns: 3.75rem minmax(0, 1fr); gap: .75rem; min-width: 0; padding: .9rem; }
.link-card > img, .link-card__fallback { width: 3.75rem; aspect-ratio: 1; border-radius: 1rem; object-fit: cover; }
.link-card__fallback { display: grid; place-items: center; background: linear-gradient(145deg, var(--blue-200), var(--gold-200)); color: var(--blue-700); font-family: var(--font-serif); font-size: 1.5rem; font-weight: 900; }
.link-card__copy { min-width: 0; }
.link-card__copy a { display: flex; align-items: center; gap: .35rem; width: fit-content; max-width: 100%; min-height: 2.75rem; }
.link-card h3 { overflow-wrap: anywhere; font-size: 1.05rem; }
.link-card p { margin: .15rem 0; color: var(--ink-3); font-size: .875rem; overflow-wrap: anywhere; }
.link-card small { color: var(--gold-600); font-size: .875rem; }
.link-card footer { display: flex; grid-column: 1 / -1; flex-wrap: wrap; justify-content: flex-end; gap: .45rem; padding-top: .65rem; border-top: 1px solid var(--line-soft); }

@media (min-width: 48rem) {
  .link-form { grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 1.25rem; }
  .link-form__wide { grid-column: 1 / -1; }
  .link-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
