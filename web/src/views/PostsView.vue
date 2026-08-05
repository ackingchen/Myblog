<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import PostCard from '@/components/PostCard.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { normalizePostsQuery, pageCount, postsApiParams } from '@/utils/publicPages'

const PAGE_SIZE = 9
const route = useRoute()
const router = useRouter()
const postsState = useRequest(
  (params) => api.posts(params),
  { items: [], total: 0, page: 1, size: PAGE_SIZE },
)
const facetsState = useRequest(
  () => api.tags(),
  { tags: [], categories: [] },
)

const filters = computed(() => normalizePostsQuery(route.query))
const posts = computed(() => postsState.data.value?.items || [])
const totalPages = computed(() => pageCount(
  postsState.data.value?.total,
  postsState.data.value?.size || PAGE_SIZE,
))

async function loadPosts() {
  const requestedPage = filters.value.page
  try {
    const response = await postsState.run(postsApiParams(route.query, PAGE_SIZE))
    if (!response) return

    const lastPage = pageCount(response.total, response.size || PAGE_SIZE)
    if (requestedPage > lastPage) {
      await router.replace({ name: 'posts', query: nextQuery({ page: lastPage }) })
    }
  } catch { /* PageState 会展示最新请求错误 */ }
}

function loadFacets() {
  facetsState.run().catch(() => {})
}

function nextQuery(overrides = {}) {
  const next = {
    page: String(overrides.page ?? filters.value.page),
    tag: overrides.tag ?? filters.value.tag,
    category: overrides.category ?? filters.value.category,
  }
  return Object.fromEntries(Object.entries(next).filter(([, value]) => value !== ''))
}

function selectTag(tag) {
  const nextTag = filters.value.tag === tag ? '' : tag
  return router.push({ name: 'posts', query: nextQuery({ tag: nextTag, page: 1 }) })
}

function selectCategory(category) {
  const nextCategory = filters.value.category === category ? '' : category
  return router.push({ name: 'posts', query: nextQuery({ category: nextCategory, page: 1 }) })
}

function changePage(page) {
  return router.push({ name: 'posts', query: nextQuery({ page }) })
}

watch(
  () => [route.query.page, route.query.tag, route.query.category],
  loadPosts,
  { immediate: true },
)
loadFacets()
</script>

<template>
  <div class="public-page posts-page">
    <div class="container">
      <PageHero
        eyebrow="STORY INDEX"
        title="文章"
        description="把长思考放在这里：代码、观影、生活，以及它们之间隐秘的连线。"
      />

      <section class="filter-panel glass glass-lit" aria-label="文章筛选">
        <PageState
          :loading="facetsState.loading.value"
          :error="facetsState.error.value"
          :empty="false"
          loading-text="正在整理标签与栏目…"
          @retry="loadFacets"
        >
          <div class="filter-group">
            <span class="filter-group__label">栏目</span>
            <div class="chips">
              <button
                type="button"
                class="chip"
                :class="{ active: !filters.category }"
                @click="selectCategory('')"
              >全部</button>
              <button
                v-for="category in (facetsState.data.value?.categories || [])"
                :key="category.name"
                type="button"
                class="chip"
                :class="{ active: filters.category === category.name }"
                :data-category="category.name"
                @click="selectCategory(category.name)"
              >{{ category.name }} <b>{{ category.count }}</b></button>
            </div>
          </div>

          <div class="filter-group">
            <span class="filter-group__label">标签</span>
            <div class="chips">
              <button
                type="button"
                class="chip chip-gold"
                :class="{ active: !filters.tag }"
                @click="selectTag('')"
              >全部</button>
              <button
                v-for="tag in (facetsState.data.value?.tags || [])"
                :key="tag.name"
                type="button"
                class="chip chip-gold"
                :class="{ active: filters.tag === tag.name }"
                :data-tag="tag.name"
                @click="selectTag(tag.name)"
              >#{{ tag.name }} <b>{{ tag.count }}</b></button>
            </div>
          </div>
        </PageState>
      </section>

      <p class="posts-page__caption reading-surface" aria-live="polite">
        <span>{{ filters.category || '全部栏目' }}</span>
        <span aria-hidden="true">/</span>
        <span>{{ filters.tag ? `#${filters.tag}` : '全部标签' }}</span>
        <strong>{{ postsState.data.value?.total || 0 }} 篇</strong>
      </p>

      <div v-if="postsState.loading.value" class="skeleton-grid" role="status" aria-label="文章加载中">
        <div v-for="index in 6" :key="index" class="skeleton-card glass-soft">
          <span class="skeleton skeleton-card__cover"></span>
          <span class="skeleton skeleton-card__line"></span>
          <span class="skeleton skeleton-card__line skeleton-card__line--short"></span>
        </div>
      </div>
      <PageState
        v-else
        :error="postsState.error.value"
        :empty="posts.length === 0"
        empty-title="没有符合条件的文章"
        empty-text="试试取消一个筛选，或者去归档页慢慢翻。"
        @retry="loadPosts"
      >
        <div class="posts-grid">
          <PostCard v-for="post in posts" :key="post.id || post.slug" :post="post" tilted />
        </div>
      </PageState>

      <PaginationBar
        :page="filters.page"
        :total-pages="totalPages"
        :disabled="postsState.loading.value"
        @change="changePage"
      />
    </div>
  </div>
</template>

<style scoped>
.filter-panel { display: grid; gap: 1.25rem; padding: 1rem; }
.filter-group { display: grid; gap: .65rem; min-width: 0; }
.filter-group + .filter-group { padding-top: 1rem; border-top: 1px solid var(--line); }
.filter-group__label { color: var(--ink-3); font-size: .875rem; font-weight: 700; }
.filter-panel .chip { min-height: 2.75rem; }
.posts-page__caption {
  display: flex;
  flex-wrap: wrap;
  gap: .6rem;
  align-items: center;
  margin: 1.5rem 0 1rem;
  padding: .5rem .75rem;
  border-radius: var(--radius-sm);
  color: var(--ink-3);
  font-size: .875rem;
}
.posts-page__caption strong { margin-left: auto; color: var(--gold-600); }
.posts-grid { display: grid; gap: 1rem; }

@media (min-width: 48rem) {
  .filter-panel { padding: 1.5rem; }
  .filter-group { grid-template-columns: 4rem minmax(0, 1fr); align-items: start; }
  .filter-group + .filter-group { padding-top: 1.25rem; }
  .filter-group__label { padding-top: .55rem; }
  .posts-grid, .skeleton-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .posts-grid, .skeleton-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
