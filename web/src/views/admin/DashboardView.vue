<script setup>
import { computed, onMounted } from 'vue'
import { adminApi } from '@/api'
import { useRequest } from '@/composables/useRequest'
import PageState from '@/components/PageState.vue'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import SparkChart from '@/components/admin/SparkChart.vue'
import StatTile from '@/components/admin/StatTile.vue'

const { data, loading, error, run } = useRequest(() => adminApi.dashboard())

const totals = computed(() => data.value?.totals || {})
const today = computed(() => data.value?.today || {})
const dailySeries = computed(() => Array.isArray(data.value?.series) ? data.value.series : [])
const hourlySeries = computed(() => Array.isArray(data.value?.hourly) ? data.value.hourly : [])
const topPosts = computed(() => Array.isArray(data.value?.top) ? data.value.top : [])
const recentActivity = computed(() => Array.isArray(data.value?.recent) ? data.value.recent : [])
const drafts = computed(() => Array.isArray(data.value?.drafts) ? data.value.drafts : [])

const totalTiles = computed(() => [
  { key: 'posts', label: '已发布', detail: '公开文章', tone: 'blue' },
  { key: 'drafts', label: '草稿', detail: '待整理与发布', tone: 'gold' },
  { key: 'views', label: '累计阅读', detail: '全站阅读次数', tone: 'lilac' },
  { key: 'comments', label: '留言', detail: '全部讨论', tone: 'mint' },
  { key: 'tags', label: '标签', detail: '内容索引', tone: 'blue' },
  { key: 'words', label: '总字数', detail: '按文章统计', tone: 'gold' },
  { key: 'moments', label: '碎碎念', detail: '日常记录', tone: 'coral' },
  { key: 'collection', label: '在追', detail: '收藏条目', tone: 'lilac' },
  { key: 'tracks', label: '曲目', detail: '音乐列表', tone: 'mint' },
  { key: 'reactions', label: '表情反应', detail: '读者互动', tone: 'coral' },
])

const numberFormat = new Intl.NumberFormat('zh-CN')
const activityLabels = {
  view: '阅读',
  comment: '新留言',
  react: '新反应',
  moment: '发布碎碎念',
}

function formatNumber(value) {
  return numberFormat.format(Math.max(0, Number(value) || 0))
}

function formatDate(value) {
  if (!value) return '时间未记录'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '时间未记录'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

function loadDashboard() {
  return run().catch(() => undefined)
}

onMounted(loadDashboard)
</script>

<template>
  <section class="dashboard-page">
    <AdminPageHeader
      eyebrow="LIVE OVERVIEW"
      title="编辑部仪表盘"
      description="用一张安静的数据地图，看见近日阅读、内容积累与待办。"
    >
      <template #actions>
        <button type="button" class="btn btn-ghost" :disabled="loading" @click="loadDashboard">
          {{ loading ? '同步中…' : '刷新数据' }}
        </button>
      </template>
    </AdminPageHeader>

    <PageState
      :loading="loading && !data"
      :error="error"
      loading-text="正在汇总站点数据…"
      error-title="仪表盘加载失败"
      @retry="loadDashboard"
    >
      <div class="dashboard-now">
        <StatTile
          label="今日阅读"
          :value="formatNumber(today.views)"
          detail="从今日 00:00 起"
          tone="gold"
        />
        <StatTile
          label="本周阅读"
          :value="formatNumber(data?.week)"
          detail="近 7 天阅读合计"
          tone="blue"
        />
      </div>

      <section class="dashboard-section" aria-labelledby="dashboard-totals-title">
        <div class="dashboard-section__heading">
          <div>
            <p class="eyebrow">SITE TOTALS</p>
            <h2 id="dashboard-totals-title">站点积累</h2>
          </div>
          <time v-if="data?.now" :datetime="data.now">更新于 {{ formatDate(data.now) }}</time>
        </div>
        <div class="dashboard-total-grid">
          <StatTile
            v-for="tile in totalTiles"
            :key="tile.key"
            :label="tile.label"
            :value="formatNumber(totals[tile.key])"
            :detail="tile.detail"
            :tone="tile.tone"
          />
        </div>
      </section>

      <section class="dashboard-chart-grid" aria-label="阅读趋势">
        <article class="dashboard-panel glass glass-lit dashboard-panel--wide">
          <header>
            <p class="eyebrow">14 DAY FLOW</p>
            <h2>近 14 天阅读趋势</h2>
            <p>每日阅读量，包含没有访问的日期。</p>
          </header>
          <SparkChart
            title="近 14 天每日阅读量"
            :data="dailySeries"
            x-key="day"
            y-key="views"
          />
        </article>

        <article class="dashboard-panel glass glass-lit">
          <header>
            <p class="eyebrow">24 HOUR PULSE</p>
            <h2>今日 24 小时分布</h2>
            <p>按小时查看今日的阅读节奏。</p>
          </header>
          <SparkChart
            title="今日 24 小时阅读分布"
            type="bars"
            :data="hourlySeries"
            x-key="hour"
            y-key="n"
          />
        </article>
      </section>

      <section class="dashboard-detail-grid">
        <article class="dashboard-panel glass glass-lit">
          <header>
            <p class="eyebrow">TOP POSTS</p>
            <h2>热门文章</h2>
          </header>
          <ol v-if="topPosts.length" class="dashboard-rank">
            <li v-for="(item, index) in topPosts" :key="item.id || item.slug || index">
              <span class="dashboard-rank__number">{{ String(index + 1).padStart(2, '0') }}</span>
              <a :href="`/post/${encodeURIComponent(item.slug || '')}`" target="_blank" rel="noopener">
                <strong>{{ item.title || '无题' }}</strong>
                <small>{{ item.category || '未分类' }}</small>
              </a>
              <b>{{ formatNumber(item.views) }}</b>
            </li>
          </ol>
          <p v-else class="dashboard-empty">暂无热门文章。</p>
        </article>

        <article class="dashboard-panel glass glass-lit">
          <header>
            <p class="eyebrow">RECENT SIGNALS</p>
            <h2>最近动态</h2>
          </header>
          <ul v-if="recentActivity.length" class="dashboard-feed">
            <li v-for="item in recentActivity" :key="item.id">
              <span class="dashboard-feed__dot" aria-hidden="true"></span>
              <span>
                <strong>{{ activityLabels[item.type] || item.type || '站点动态' }}</strong>
                <span>{{ item.meta || item.title || '内容已更新' }}</span>
              </span>
              <time :datetime="item.createdAt">{{ formatDate(item.createdAt) }}</time>
            </li>
          </ul>
          <p v-else class="dashboard-empty">还没有最近动态。</p>
        </article>

        <article class="dashboard-panel glass glass-lit">
          <header>
            <p class="eyebrow">DRAFT DESK</p>
            <h2>待发布草稿</h2>
          </header>
          <ul v-if="drafts.length" class="dashboard-drafts">
            <li v-for="item in drafts" :key="item.id">
              <a :href="`/admin/posts/${item.id}/edit`">
                <strong>{{ item.title || '无题' }}</strong>
                <small>最后修改 {{ formatDate(item.updatedAt) }}</small>
              </a>
            </li>
          </ul>
          <p v-else class="dashboard-empty">没有待发布草稿。</p>
        </article>
      </section>
    </PageState>
  </section>
</template>

<style scoped>
.dashboard-page { min-width: 0; }
.dashboard-now,
.dashboard-total-grid,
.dashboard-chart-grid,
.dashboard-detail-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; }
.dashboard-now { margin-bottom: clamp(2rem, 6vw, 3.5rem); }
.dashboard-section { min-width: 0; margin-bottom: clamp(2rem, 6vw, 3.5rem); }
.dashboard-section__heading {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: .75rem;
  margin-bottom: 1rem;
}
.dashboard-section__heading .eyebrow { margin: 0 0 .25rem; }
.dashboard-section__heading h2,
.dashboard-panel h2 { font-size: clamp(1.2rem, 4vw, 1.55rem); }
.dashboard-section__heading time { color: var(--ink-3); font-size: .8rem; }
.dashboard-chart-grid,
.dashboard-detail-grid { margin-bottom: .85rem; }
.dashboard-panel { min-width: 0; padding: 1rem; }
.dashboard-panel > header { margin-bottom: 1rem; }
.dashboard-panel > header .eyebrow { margin: 0 0 .2rem; font-size: .72rem; }
.dashboard-panel > header > p:last-child { margin: .35rem 0 0; color: var(--ink-3); font-size: .85rem; }
.dashboard-rank,
.dashboard-feed,
.dashboard-drafts { display: grid; gap: .2rem; margin: 0; padding: 0; list-style: none; }
.dashboard-rank li {
  display: grid;
  grid-template-columns: 2rem minmax(0, 1fr) auto;
  align-items: center;
  gap: .65rem;
  min-width: 0;
  padding: .65rem 0;
  border-bottom: 1px solid var(--line-soft);
}
.dashboard-rank li:last-child,
.dashboard-feed li:last-child { border-bottom: 0; }
.dashboard-rank__number { color: var(--gold-600); font-family: var(--font-mono); font-size: .8rem; }
.dashboard-rank a { display: grid; min-width: 0; }
.dashboard-rank strong,
.dashboard-drafts strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dashboard-rank small,
.dashboard-drafts small { color: var(--ink-3); font-size: .78rem; }
.dashboard-rank b { color: var(--blue-600); font-size: .875rem; font-variant-numeric: tabular-nums; }
.dashboard-feed li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: .65rem;
  padding: .7rem 0;
  border-bottom: 1px solid var(--line-soft);
}
.dashboard-feed__dot { width: .55rem; height: .55rem; margin-top: .55rem; border-radius: 50%; background: var(--gold-400); box-shadow: 0 0 0 .3rem color-mix(in srgb, var(--gold-300) 20%, transparent); }
.dashboard-feed li > span:nth-child(2) { display: grid; min-width: 0; }
.dashboard-feed li > span span { color: var(--ink-3); font-size: .84rem; overflow-wrap: anywhere; }
.dashboard-feed time { grid-column: 2; color: var(--ink-3); font-size: .75rem; }
.dashboard-drafts li a { display: grid; gap: .15rem; min-height: 2.75rem; padding: .55rem 0; }
.dashboard-drafts li a:hover strong { color: var(--blue-600); }
.dashboard-empty { margin: 0; padding: 2rem .75rem; color: var(--ink-3); text-align: center; }

@media (min-width: 48rem) {
  .dashboard-now { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dashboard-total-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dashboard-detail-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dashboard-panel { padding: 1.25rem; }
}

@media (min-width: 64rem) {
  .dashboard-total-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .dashboard-chart-grid { grid-template-columns: minmax(0, 1.65fr) minmax(18rem, .85fr); }
  .dashboard-detail-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
