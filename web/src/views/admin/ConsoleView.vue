<script setup>
import { computed, onMounted, ref } from 'vue'
import { adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { formatBytes, formatDuration, formatNumber } from '@/utils/format'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import AdminTable from '@/components/admin/AdminTable.vue'
import ModalDialog from '@/components/ModalDialog.vue'
import PageState from '@/components/PageState.vue'
import StatTile from '@/components/admin/StatTile.vue'

const ACTIONS = [
  {
    action: 'optimize',
    title: '整理数据库表',
    button: '整理表空间',
    description: '执行 OPTIMIZE TABLE，重建表并尝试回收碎片空间；大型表可能短暂繁忙。',
  },
  {
    action: 'prune',
    title: '清理历史动态',
    button: '清理动态',
    description: '删除超过保留期的后台活动记录，不会删除文章、留言或阅读计数。',
  },
  {
    action: 'tidy',
    title: '清理孤立数据',
    button: '整理关联',
    description: '移除没有文章引用的空标签与孤儿评论，适合数据迁移后使用。',
  },
  {
    action: 'reindex',
    title: '重建全文索引',
    button: '重建索引',
    description: '删除并重建文章全文索引；执行期间站内搜索可能暂时不可用。',
  },
]
const tableColumns = [
  { key: 'name', label: '数据表' },
  { key: 'rows', label: '估算行数' },
  { key: 'bytes', label: '占用空间' },
]

const notices = useNoticesStore()
const LOCAL_ACTION_ERROR = '控制台维护动作仅服务器本机直连可用。请登录服务器后重试。'
const GENERIC_ACTION_ERROR = '维护动作失败，请在服务器本机检查服务日志或稍后重试。'
const actionOpen = ref(false)
const actionTarget = ref(null)
const actionError = ref('')
const { data, loading, error, run } = useRequest(() => adminApi.console(), null)
const { pending: actionPending, run: runActionMutation } = useMutationScope()

const runtime = computed(() => data.value?.runtime || {})
const database = computed(() => data.value?.database || {})
const tables = computed(() => Array.isArray(database.value.tables) ? database.value.tables : [])
const safeLoadError = computed(() => {
  if (!error.value) return null
  return new Error('控制台仅允许从服务器本机直连访问。请登录服务器后打开后台；经代理、远程网络或隐藏端点访问都会被拒绝。')
})

async function reloadConsole() {
  try { return await run() } catch { return undefined /* PageState receives a deliberately sanitized error. */ }
}

async function load() {
  if (actionPending.value) return undefined
  return reloadConsole()
}

function requestAction(action) {
  if (actionPending.value) return
  actionTarget.value = ACTIONS.find((item) => item.action === action) || null
  actionError.value = ''
  actionOpen.value = Boolean(actionTarget.value)
}

function closeAction() {
  if (actionPending.value) return
  actionOpen.value = false
  actionTarget.value = null
  actionError.value = ''
}

function safeActionError(cause) {
  const status = Number(cause?.status)
  const message = String(cause?.message || '')
  const networkFailure = /network|econn|failed to fetch|load failed|timeout|offline|网络|连接(?:失败|中断|被拒绝)/i.test(message)
  return [403, 404].includes(status) || networkFailure
    ? LOCAL_ACTION_ERROR
    : GENERIC_ACTION_ERROR
}

async function confirmAction() {
  if (actionPending.value || !actionTarget.value) return
  const target = actionTarget.value
  actionError.value = ''
  try {
    const response = await runActionMutation('console', async (isCurrent) => {
      const result = await adminApi.consoleAction(target.action)
      if (!isCurrent()) return undefined
      await reloadConsole()
      if (!isCurrent()) return undefined
      return result
    })
    if (response === undefined) return
    notices.success(response?.message || `${target.title}已完成。`)
    actionOpen.value = false
    actionTarget.value = null
  } catch (cause) {
    actionError.value = safeActionError(cause)
    notices.error(actionError.value)
  }
}

onMounted(load)
</script>

<template>
  <section class="console-view">
    <AdminPageHeader
      eyebrow="LOCAL OPERATIONS"
      title="服务器控制台"
      description="运行状态与维护动作仅供服务器本机直连使用，不是远程运维面板。"
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="loading || actionPending" @click="load">{{ loading ? '刷新中…' : '刷新状态' }}</button>
      </template>
    </AdminPageHeader>

    <aside class="local-only glass glass-lit" role="note">
      <span aria-hidden="true">LOCAL</span>
      <div><h2>仅服务器本机可用</h2><p>后端会拒绝带代理转发头或来自非回环地址的请求。远程浏览后台时看到不可用是预期行为，请不要把该接口暴露成公网功能。</p></div>
    </aside>

    <PageState
      :loading="loading && !data"
      :error="safeLoadError"
      loading-text="正在读取本机运行状态…"
      error-title="本机控制台不可用"
      @retry="load"
    >
      <div class="console-stats">
        <StatTile label="运行时" :value="runtime.go || '—'" :detail="runtime.os || '系统信息不可用'" tone="blue" />
        <StatTile label="运行时长" :value="formatDuration(runtime.uptime)" detail="自服务进程启动起" tone="gold" />
        <StatTile label="Goroutines" :value="formatNumber(runtime.goroutines, '0')" detail="当前并发任务" tone="mint" />
        <StatTile label="数据库占用" :value="formatBytes(database.totalBytes)" :detail="database.name || '数据库名不可用'" tone="lilac" />
      </div>

      <section class="runtime-panel glass glass-lit" aria-labelledby="runtime-title">
        <header><div><p class="eyebrow">RUNTIME / DATABASE</p><h2 id="runtime-title">运行与连接概览</h2></div></header>
        <dl>
          <div><dt>Go / 系统</dt><dd>{{ runtime.go || '—' }} · {{ runtime.os || '—' }}</dd></div>
          <div><dt>内存</dt><dd>Alloc {{ formatNumber(runtime.allocMB, '0') }} MB · Sys {{ formatNumber(runtime.sysMB, '0') }} MB</dd></div>
          <div><dt>数据库</dt><dd>{{ database.name || '—' }} · {{ database.version || '—' }}</dd></div>
          <div><dt>连接池</dt><dd>打开 {{ formatNumber(database.openConns, '0') }} · 使用中 {{ formatNumber(database.inUse, '0') }} · 空闲 {{ formatNumber(database.idle, '0') }}</dd></div>
        </dl>
      </section>

      <section class="console-table glass glass-lit" aria-labelledby="console-table-title">
        <header><div><p class="eyebrow">TABLE FOOTPRINT</p><h2 id="console-table-title">数据表占用</h2></div></header>
        <AdminTable caption="数据库表占用" :columns="tableColumns" :rows="tables" row-key="name" empty-text="没有可展示的数据表信息">
          <template #cell-rows="{ value }">{{ formatNumber(value, '0') }}</template>
          <template #cell-bytes="{ value }">{{ formatBytes(value) }}</template>
        </AdminTable>
      </section>

      <section class="maintenance-panel" aria-labelledby="maintenance-title">
        <header><div><p class="eyebrow">MAINTENANCE</p><h2 id="maintenance-title">本机维护动作</h2></div><p>每个动作都会在提交前说明影响并要求确认。</p></header>
        <div class="maintenance-grid">
          <article v-for="item in ACTIONS" :key="item.action" class="maintenance-card glass-soft">
            <span class="maintenance-card__code">{{ item.action }}</span>
            <h3>{{ item.title }}</h3>
            <p>{{ item.description }}</p>
            <button type="button" class="btn btn-ghost" :data-console-action="item.action" :disabled="actionPending" @click="requestAction(item.action)">{{ item.button }}</button>
          </article>
        </div>
      </section>
    </PageState>

    <ModalDialog
      v-model="actionOpen"
      :title="actionTarget?.title || '确认维护动作'"
      :locked="actionPending"
      :close-on-backdrop="!actionPending"
      :close-on-escape="!actionPending"
      @close="closeAction"
    >
      <p>{{ actionTarget?.description }}</p>
      <p class="console-confirm-note">该请求不会自动重试。请确认当前没有正在进行的数据迁移或高峰写入。</p>
      <p v-if="actionError" class="module-error" role="alert">{{ actionError }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" :disabled="actionPending" @click="closeAction">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-console-action" :disabled="actionPending" @click="confirmAction">
          {{ actionPending ? '执行中…' : '确认执行' }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.console-view { min-width: 0; }
.local-only { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .85rem; margin-bottom: 1rem; padding: 1rem; }
.local-only > span { display: grid; place-items: center; width: 3.5rem; height: 3.5rem; border-radius: 1rem; background: linear-gradient(145deg, var(--gold-200), var(--blue-200)); color: var(--blue-700); font-family: var(--font-mono); font-size: .75rem; font-weight: 900; }
.local-only h2 { font-size: 1.1rem; }
.local-only p { margin: .25rem 0 0; color: var(--ink-3); font-size: .875rem; }
.console-stats, .maintenance-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.console-stats { margin-bottom: 1rem; }
.runtime-panel, .console-table { min-width: 0; margin-bottom: 1rem; padding: 1rem; }
.runtime-panel > header, .console-table > header, .maintenance-panel > header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; margin-bottom: 1rem; }
.runtime-panel .eyebrow, .console-table .eyebrow, .maintenance-panel .eyebrow { margin: 0 0 .2rem; }
.runtime-panel h2, .console-table h2, .maintenance-panel h2 { font-size: 1.25rem; }
.runtime-panel dl { display: grid; grid-template-columns: minmax(0, 1fr); gap: .65rem; margin: 0; }
.runtime-panel dl div { padding: .75rem; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--line-soft); }
.runtime-panel dt { color: var(--ink-3); font-size: .875rem; }
.runtime-panel dd { margin: .15rem 0 0; overflow-wrap: anywhere; font-weight: 700; }
.maintenance-panel { margin-top: 2rem; }
.maintenance-panel > header > p { max-width: 36ch; margin: 0; color: var(--ink-3); font-size: .875rem; }
.maintenance-card { display: grid; align-content: start; gap: .55rem; min-width: 0; padding: 1rem; }
.maintenance-card__code { color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; text-transform: uppercase; }
.maintenance-card h3 { font-size: 1.05rem; }
.maintenance-card p { margin: 0 0 .5rem; color: var(--ink-3); font-size: .875rem; }
.maintenance-card .btn { align-self: end; justify-self: start; min-height: 2.75rem; margin-top: auto; }
.console-confirm-note { padding: .75rem; border-radius: var(--radius-sm); background: var(--line-soft); color: var(--ink-3); font-size: .875rem; }
.module-error { margin: 1rem 0 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }

@media (min-width: 48rem) {
  .console-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .runtime-panel, .console-table { padding: 1.25rem; }
  .runtime-panel dl { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .maintenance-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .console-stats, .maintenance-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
</style>
