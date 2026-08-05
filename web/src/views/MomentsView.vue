<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MomentCard from '@/components/MomentCard.vue'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { normalizePostsQuery, pageCount } from '@/utils/publicPages'

const PAGE_SIZE = 8
const route = useRoute()
const router = useRouter()
const momentsState = useRequest(
  (params) => api.moments(params),
  { items: [], total: 0, page: 1, size: PAGE_SIZE },
)

const page = computed(() => normalizePostsQuery(route.query).page)
const moments = computed(() => momentsState.data.value?.items || [])
const totalPages = computed(() => pageCount(
  momentsState.data.value?.total,
  momentsState.data.value?.size || PAGE_SIZE,
))

function loadMoments() {
  momentsState.run({ page: page.value, size: PAGE_SIZE }).catch(() => {})
}

function changePage(nextPage) {
  return router.push({ name: 'moments', query: { page: String(nextPage) } })
}

watch(() => route.query.page, loadMoments, { immediate: true })
</script>

<template>
  <div class="public-page moments-page">
    <div class="container">
      <PageHero
        eyebrow="FIELD NOTES"
        title="碎碎念"
        description="比日记轻，比状态长。时间、地点和心情，都是这本生活杂志的页码。"
      />

      <p class="moments-page__edition reading-surface">
        <span>VOL. {{ String(page).padStart(2, '0') }}</span>
        <span>{{ momentsState.data.value?.total || 0 }} NOTES IN TOTAL</span>
      </p>

      <div v-if="momentsState.loading.value" class="moments-page__skeleton" role="status" aria-label="碎碎念加载中">
        <article v-for="index in 3" :key="index" class="glass-soft">
          <span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span>
        </article>
      </div>
      <PageState
        v-else
        :error="momentsState.error.value"
        :empty="moments.length === 0"
        empty-title="这一页还没有便签"
        empty-text="生活在进行，新的碎片会慢慢落下来。"
        @retry="loadMoments"
      >
        <ol class="moments-timeline">
          <li v-for="(moment, index) in moments" :key="moment.id || moment.createdAt" class="moments-timeline__entry">
            <span class="moments-timeline__number" aria-hidden="true">{{ String((page - 1) * PAGE_SIZE + index + 1).padStart(2, '0') }}</span>
            <MomentCard class="moments-timeline__card" :moment="moment" />
          </li>
        </ol>
      </PageState>

      <PaginationBar
        :page="page"
        :total-pages="totalPages"
        :disabled="momentsState.loading.value"
        @change="changePage"
      />
    </div>
  </div>
</template>

<style scoped>
.moments-page__edition {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: .75rem;
  margin: 0 0 1.25rem;
  padding: .65rem .85rem;
  border-block: 1px solid var(--line);
  border-radius: var(--radius-sm);
  color: var(--ink-3);
  font-family: var(--font-mono);
  font-size: .875rem;
}
.moments-timeline { position: relative; display: grid; gap: 1rem; margin: 0; padding: 0; list-style: none; }
.moments-timeline__entry { position: relative; min-width: 0; }
.moments-timeline__number {
  display: inline-flex;
  align-items: center;
  margin: 0 0 .4rem .25rem;
  padding: .18rem .45rem;
  border: 1px solid var(--reading-border);
  border-radius: .5rem;
  background: var(--reading-surface);
  box-shadow: var(--glass-sheen);
  color: var(--gold-600);
  font-family: var(--font-mono);
  font-size: .875rem;
}
.moments-page__skeleton { display: grid; gap: 1rem; }
.moments-page__skeleton article { display: grid; gap: .75rem; padding: 1.25rem; }
.moments-page__skeleton .skeleton { display: block; height: 1rem; }
.moments-page__skeleton .skeleton:first-child { width: 38%; }
.moments-page__skeleton .skeleton:last-child { width: 72%; }

@media (min-width: 48rem) {
  .moments-timeline { gap: 1.5rem; }
  .moments-timeline::before { content: ''; position: absolute; left: 2.25rem; width: 1px; height: 100%; background: linear-gradient(var(--gold-300), var(--blue-300), transparent); }
  .moments-timeline__entry { display: grid; grid-template-columns: 3rem minmax(0, 1fr); column-gap: 1.5rem; align-items: start; }
  .moments-timeline__number { grid-column: 1; justify-self: end; margin: 1.25rem 0 0; }
  .moments-timeline__card { grid-column: 2; min-width: 0; }
}

@media (min-width: 64rem) {
  .moments-timeline { width: min(100%, 54rem); margin-inline: auto; }
  .moments-timeline__entry:nth-child(even) .moments-timeline__card { transform: translateX(2.5rem); }
}
</style>
