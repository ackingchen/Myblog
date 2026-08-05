<script setup>
import { computed } from 'vue'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import SectionHeading from '@/components/SectionHeading.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { formatNumber } from '@/utils/format'

const tagsState = useRequest(() => api.tags(), { tags: [], categories: [] })
const tags = computed(() => tagsState.data.value?.tags || [])
const categories = computed(() => tagsState.data.value?.categories || [])
const maxCount = computed(() => Math.max(1, ...tags.value.map((tag) => Number(tag.count) || 0)))
const totalAssignments = computed(() => tags.value.reduce((sum, tag) => sum + (Number(tag.count) || 0), 0))

function tagStyle(count) {
  const ratio = Math.max(0, Math.min(1, (Number(count) || 0) / maxCount.value))
  return { '--tag-scale': String(ratio) }
}

function loadTags() {
  tagsState.run().catch(() => {})
}

loadTags()
</script>

<template>
  <div class="public-page tags-page">
    <div class="container">
      <PageHero
        eyebrow="TOPIC CONSTELLATION"
        title="标签与栏目"
        description="栏目是书架，标签是线索。从一个词开始，比从第一页开始更像偶遇。"
      />

      <PageState
        :loading="tagsState.loading.value"
        :error="tagsState.error.value"
        :empty="tags.length === 0 && categories.length === 0"
        loading-text="正在连接主题星座…"
        empty-title="主题星座还没有被命名"
        empty-text="文章加入栏目或标签后，它们会在这里发光。"
        @retry="loadTags"
      >
        <section class="tags-page__categories editorial-section" aria-labelledby="category-cloud-title">
          <SectionHeading
            number="01"
            title-id="category-cloud-title"
            eyebrow="COLUMNS"
            title="栏目"
            :description="`${categories.length} 个长期书架，让相似的文章住在一起。`"
          />
          <div class="category-cloud">
            <RouterLink
              v-for="(category, index) in categories"
              :key="category.name"
              class="category-ticket glass glass-lit hoverable"
              :to="{ name: 'posts', query: { category: category.name, page: '1' } }"
            >
              <span>{{ String(index + 1).padStart(2, '0') }}</span>
              <strong>{{ category.name }}</strong>
              <small>{{ formatNumber(category.count, '0') }} 篇</small>
            </RouterLink>
          </div>
        </section>

        <section class="tags-page__tags editorial-section" aria-labelledby="tag-cloud-title">
          <SectionHeading
            number="02"
            title-id="tag-cloud-title"
            eyebrow="KEYWORDS"
            title="标签云"
            :description="`${tags.length} 个关键词，共被使用 ${formatNumber(totalAssignments, '0')} 次。字号越大，出现越多。`"
          />
          <div class="tag-cloud glass-soft">
            <RouterLink
              v-for="tag in tags"
              :key="tag.name"
              :style="tagStyle(tag.count)"
              :to="{ name: 'posts', query: { tag: tag.name, page: '1' } }"
            >
              <span>#</span>{{ tag.name }}<small>{{ tag.count }}</small>
            </RouterLink>
          </div>
        </section>
      </PageState>
    </div>
  </div>
</template>

<style scoped>
.category-cloud { display: grid; gap: .75rem; }
.category-ticket { display: grid; grid-template-columns: 2.5rem minmax(0, 1fr) auto; align-items: center; gap: .75rem; min-height: 4.5rem; padding: .85rem 1rem; }
.category-ticket > span { color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; }
.category-ticket strong { overflow: hidden; font-family: var(--font-serif); font-size: 1.15rem; text-overflow: ellipsis; white-space: nowrap; }
.category-ticket small { color: var(--ink-3); font-size: .875rem; }
.tag-cloud { display: flex; flex-wrap: wrap; gap: .65rem; align-items: center; justify-content: center; padding: clamp(1.25rem, 6vw, 3rem); }
.tag-cloud a {
  display: inline-flex;
  align-items: center;
  gap: .3rem;
  min-height: 2.75rem;
  padding: .45rem .8rem;
  color: var(--blue-600);
  font-family: var(--font-serif);
  font-size: clamp(1rem, calc(1rem + var(--tag-scale) * .9rem), 1.9rem);
  line-height: 1.2;
}
.tag-cloud a:hover { color: var(--gold-600); transform: translateY(-2px) rotate(-1deg); }
.tag-cloud a > span { color: var(--gold-600); }
.tag-cloud small { align-self: flex-start; color: var(--ink-3); font-family: var(--font-mono); font-size: .875rem; }

@media (min-width: 48rem) {
  .category-cloud { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .category-cloud { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
