<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CollectionCard from '@/components/CollectionCard.vue'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import SectionHeading from '@/components/SectionHeading.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { formatNumber } from '@/utils/format'
import {
  collectionDefaults,
  collectionOptionEntries,
  normalizeCollectionQuery,
} from '@/utils/publicPages'

const route = useRoute()
const router = useRouter()
const collectionState = useRequest(
  (params) => api.collection(params),
  { items: [], summary: { byKind: {}, total: 0 }, stats: {}, kinds: {}, statuses: {} },
)

const options = computed(() => ({
  kinds: collectionState.data.value?.kinds || collectionDefaults.kinds,
  statuses: collectionState.data.value?.statuses || collectionDefaults.statuses,
}))
const filters = computed(() => normalizeCollectionQuery(route.query, {
  kinds: Object.keys(collectionDefaults.kinds),
  statuses: Object.keys(collectionDefaults.statuses),
}))
const kindOptions = computed(() => collectionOptionEntries(options.value.kinds, collectionDefaults.kinds))
const statusOptions = computed(() => collectionOptionEntries(options.value.statuses, collectionDefaults.statuses))
const items = computed(() => collectionState.data.value?.items || [])
const stats = computed(() => collectionState.data.value?.stats || {})

const metrics = computed(() => [
  { label: '全部收录', value: stats.value.total ?? collectionState.data.value?.summary?.total, suffix: '部' },
  { label: '正在进行', value: stats.value.watching, suffix: '部' },
  { label: '已经完成', value: stats.value.done, suffix: '部' },
  { label: '平均评分', value: stats.value.avgRating, suffix: '/ 10' },
])

function loadCollection() {
  const params = {}
  if (filters.value.kind) params.kind = filters.value.kind
  if (filters.value.status) params.status = filters.value.status
  collectionState.run(params).catch(() => {})
}

function updateFilter(key, value) {
  const query = {
    kind: key === 'kind' ? value : filters.value.kind,
    status: key === 'status' ? value : filters.value.status,
  }
  return router.push({
    name: 'collection',
    query: Object.fromEntries(Object.entries(query).filter(([, entry]) => entry)),
  })
}

watch(() => [route.query.kind, route.query.status], loadCollection, { immediate: true })
</script>

<template>
  <div class="public-page collection-page">
    <div class="container">
      <PageHero
        eyebrow="CULTURE SHELF"
        title="在追"
        description="动画、漫画、游戏和书：所有正在打开的世界，都放在这张架子上。"
      />

      <section class="collection-page__stats stat-grid" aria-label="收藏统计">
        <article v-for="metric in metrics" :key="metric.label" class="stat-tile glass-soft">
          <strong>{{ formatNumber(metric.value, '0') }}</strong>
          <span>{{ metric.label }} · {{ metric.suffix }}</span>
        </article>
      </section>

      <section class="filter-panel glass glass-lit" aria-label="收藏筛选">
        <div class="filter-group">
          <span class="filter-group__label">种类</span>
          <div class="chips">
            <button type="button" class="chip" :class="{ active: !filters.kind }" @click="updateFilter('kind', '')">全部</button>
            <button
              v-for="kind in kindOptions"
              :key="kind.value"
              type="button"
              class="chip"
              :class="{ active: filters.kind === kind.value }"
              @click="updateFilter('kind', kind.value)"
            >
              {{ kind.label }}
              <b>{{ collectionState.data.value?.summary?.byKind?.[kind.value] || 0 }}</b>
            </button>
          </div>
        </div>
        <div class="filter-group">
          <span class="filter-group__label">状态</span>
          <div class="chips">
            <button type="button" class="chip chip-gold" :class="{ active: !filters.status }" @click="updateFilter('status', '')">全部</button>
            <button
              v-for="status in statusOptions"
              :key="status.value"
              type="button"
              class="chip chip-gold"
              :class="{ active: filters.status === status.value }"
              @click="updateFilter('status', status.value)"
            >{{ status.label }}</button>
          </div>
        </div>
      </section>

      <section class="editorial-section" aria-labelledby="collection-grid-title">
        <SectionHeading
          number="01"
          title-id="collection-grid-title"
          eyebrow="ON THE SHELF"
          title="正在打开的世界"
          :description="`${filters.kind ? kindOptions.find((item) => item.value === filters.kind)?.label : '全部种类'} · ${filters.status ? statusOptions.find((item) => item.value === filters.status)?.label : '全部状态'}`"
        />

        <PageState
          :loading="collectionState.loading.value"
          :error="collectionState.error.value"
          :empty="items.length === 0"
          loading-text="正在整理收藏架…"
          empty-title="这格架子还是空的"
          empty-text="换一个种类或状态，也许会找到别的故事。"
          @retry="loadCollection"
        >
          <div class="collection-grid">
            <CollectionCard
              v-for="item in items"
              :key="item.id || item.title"
              :item="item"
              :kinds="options.kinds"
              :statuses="options.statuses"
            />
          </div>
        </PageState>
      </section>
    </div>
  </div>
</template>

<style scoped>
.collection-page__stats { margin-bottom: 1rem; }
.filter-panel { display: grid; gap: 1rem; padding: 1rem; }
.filter-group { display: grid; gap: .65rem; }
.filter-group + .filter-group { padding-top: 1rem; border-top: 1px solid var(--line); }
.filter-group__label { color: var(--ink-3); font-size: .875rem; font-weight: 700; }
.filter-panel .chip { min-height: 2.75rem; }
.collection-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }

@media (min-width: 48rem) {
  .filter-panel { padding: 1.5rem; }
  .filter-group { grid-template-columns: 4rem minmax(0, 1fr); }
  .filter-group__label { padding-top: .55rem; }
  .collection-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .collection-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
