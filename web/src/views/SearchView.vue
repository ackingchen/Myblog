<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import PostCard from '@/components/PostCard.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { highlightSegments } from '@/utils/format'
import { normalizePostsQuery, pageCount, postsApiParams } from '@/utils/publicPages'

const PAGE_SIZE = 9
const route = useRoute()
const router = useRouter()
const keyword = ref('')
const resultsState = useRequest(
  (params) => api.posts(params),
  { items: [], total: 0, page: 1, size: PAGE_SIZE, mode: '' },
)

const query = computed(() => normalizePostsQuery(route.query))
const results = computed(() => resultsState.data.value?.items || [])
const totalPages = computed(() => pageCount(
  resultsState.data.value?.total,
  resultsState.data.value?.size || PAGE_SIZE,
))
const modeLabel = computed(() => {
  const mode = String(resultsState.data.value?.mode || '').toLowerCase()
  if (mode.includes('full')) return '全文检索'
  if (mode.includes('like') || mode.includes('fallback')) return '关键词匹配'
  return '站内检索'
})

async function loadResults() {
  keyword.value = query.value.q
  if (!query.value.q) {
    resultsState.reset({ items: [], total: 0, page: 1, size: PAGE_SIZE, mode: '' })
    return
  }

  const requestedPage = query.value.page
  const requestedQuery = query.value.q
  try {
    const response = await resultsState.run(postsApiParams(route.query, PAGE_SIZE, true))
    if (!response) return

    const lastPage = pageCount(response.total, response.size || PAGE_SIZE)
    if (requestedPage > lastPage) {
      await router.replace({
        name: 'search',
        query: { q: requestedQuery, page: String(lastPage) },
      })
    }
  } catch { /* PageState 会展示最新请求错误 */ }
}

function submitSearch() {
  const q = keyword.value.trim()
  return router.push({ name: 'search', query: q ? { q, page: '1' } : {} })
}

function changePage(page) {
  return router.push({ name: 'search', query: { q: query.value.q, page: String(page) } })
}

function segments(value) {
  return highlightSegments(value, query.value.q)
}

watch(
  () => [route.query.q, route.query.page],
  loadResults,
  { immediate: true },
)
</script>

<template>
  <div class="public-page search-page">
    <div class="container">
      <PageHero
        eyebrow="FIND A THREAD"
        title="搜索"
        description="从标题、摘要与正文里，找回那个差点忘记的念头。"
      />

      <form class="search-page__form glass glass-lit" role="search" @submit.prevent="submitSearch">
        <label for="public-search">搜索站内文章</label>
        <div class="search-page__field">
          <span aria-hidden="true">⌕</span>
          <input
            id="public-search"
            v-model="keyword"
            type="search"
            name="q"
            placeholder="输入关键词…"
            autocomplete="off"
          >
          <button class="btn" type="submit">搜索</button>
        </div>
      </form>

      <PageState
        v-if="!query.q"
        empty
        empty-title="输入关键词，开始站内寻路"
        empty-text="可以试试技术名、一部作品，或一句你记得的话。"
      >
        <template #empty>
          <div class="search-page__suggestions" aria-label="搜索建议">
            <button type="button" class="chip" @click="keyword = 'Vue'; submitSearch()">Vue</button>
            <button type="button" class="chip" @click="keyword = '生活'; submitSearch()">生活</button>
            <button type="button" class="chip" @click="keyword = '阅读'; submitSearch()">阅读</button>
          </div>
        </template>
      </PageState>

      <template v-else>
        <p class="search-page__summary reading-surface" aria-live="polite">
          <span class="badge badge-gold">{{ modeLabel }}</span>
          关于“<strong>{{ query.q }}</strong>”，找到
          <strong>{{ resultsState.data.value?.total || 0 }}</strong> 条结果
        </p>

        <div v-if="resultsState.loading.value" class="skeleton-grid" role="status" aria-label="搜索中">
          <div v-for="index in 3" :key="index" class="skeleton-card glass-soft">
            <span class="skeleton skeleton-card__cover"></span>
            <span class="skeleton skeleton-card__line"></span>
            <span class="skeleton skeleton-card__line skeleton-card__line--short"></span>
          </div>
        </div>
        <PageState
          v-else
          :error="resultsState.error.value"
          :empty="results.length === 0"
          empty-title="没找到对应的文章"
          empty-text="换个更短的词，或者去标签页从主题开始。"
          @retry="loadResults"
        >
          <div class="search-results">
            <PostCard v-for="post in results" :key="post.id || post.slug" :post="post">
              <template #title>
                <template v-for="(segment, index) in segments(post.title)" :key="`${segment.text}-${index}`">
                  <mark v-if="segment.highlighted">{{ segment.text }}</mark>
                  <span v-else>{{ segment.text }}</span>
                </template>
              </template>
              <template #excerpt>
                <template v-for="(segment, index) in segments(post.snippet || post.excerpt)" :key="`${segment.text}-${index}`">
                  <mark v-if="segment.highlighted">{{ segment.text }}</mark>
                  <span v-else>{{ segment.text }}</span>
                </template>
              </template>
            </PostCard>
          </div>
        </PageState>

        <PaginationBar
          :page="query.page"
          :total-pages="totalPages"
          :disabled="resultsState.loading.value"
          @change="changePage"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.search-page__form { max-width: 54rem; margin: 0 auto 2rem; padding: 1rem; }
.search-page__form > label { display: block; margin-bottom: .55rem; color: var(--ink-3); font-size: .875rem; font-weight: 700; }
.search-page__field { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .6rem; align-items: center; }
.search-page__field > span { color: var(--gold-600); font-size: 1.4rem; }
.search-page__field input {
  width: 100%;
  min-height: 2.75rem;
  padding: .65rem .75rem;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: transparent;
  font-size: 1rem;
}
.search-page__field input:focus { outline: 0; border-color: var(--blue-400); }
.search-page__summary { margin: 0 0 1rem; padding: .5rem .75rem; border-radius: var(--radius-sm); color: var(--ink-3); font-size: .9rem; }
.search-page__summary strong { color: var(--ink-2); }
.search-page__suggestions { display: flex; flex-wrap: wrap; justify-content: center; gap: .6rem; margin-top: .75rem; }
.search-page__suggestions .chip { min-height: 2.75rem; }
.search-results { display: grid; gap: 1rem; }
.search-results :deep(mark) { padding: 0 .12em; border-radius: .25rem; background: var(--gold-200); color: var(--ink); }

@media (min-width: 48rem) {
  .search-page__form { padding: 1.25rem 1.5rem; }
  .search-results, .skeleton-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .search-results, .skeleton-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
