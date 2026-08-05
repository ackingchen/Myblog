<script setup>
import { computed } from 'vue'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { formatNumber } from '@/utils/format'
import { formatArchiveDate } from '@/utils/publicPages'

const archiveState = useRequest(() => api.archive(), [])
const groups = computed(() => Array.isArray(archiveState.data.value) ? archiveState.data.value : [])
const total = computed(() => groups.value.reduce((sum, group) => sum + (group.items?.length || 0), 0))

function loadArchive() {
  archiveState.run().catch(() => {})
}

loadArchive()
</script>

<template>
  <div class="public-page archive-page">
    <div class="container-narrow">
      <PageHero
        eyebrow="CHRONOLOGICAL INDEX"
        title="归档"
        description="时间不是目录，却会替每一篇文章留下一枚书签。"
      />

      <section class="archive-page__content reading-surface" aria-label="归档时间线">
        <p class="archive-page__summary">共收录 <strong>{{ formatNumber(total, '0') }}</strong> 篇文章，横跨 <strong>{{ groups.length }}</strong> 个年份。</p>

        <PageState
          :loading="archiveState.loading.value"
          :error="archiveState.error.value"
          :empty="groups.length === 0"
          loading-text="正在沿时间线整理书签…"
          empty-title="时间轴还没有起点"
          empty-text="第一篇文章发布后，这里就会出现第一个年份。"
          @retry="loadArchive"
        >
          <div class="archive-timeline">
            <section v-for="group in groups" :key="group.year" class="archive-year">
              <header>
                <span>{{ group.year }}</span>
                <small>{{ group.items?.length || 0 }} STORIES</small>
              </header>
              <ol>
                <li v-for="item in (group.items || [])" :key="item.slug">
                  <time :datetime="item.date">{{ formatArchiveDate(item.date) }}</time>
                  <RouterLink :to="`/post/${encodeURIComponent(item.slug)}`">{{ item.title }}</RouterLink>
                  <span>{{ item.category || '未分类' }}</span>
                </li>
              </ol>
            </section>
          </div>
        </PageState>
      </section>
    </div>
  </div>
</template>

<style scoped>
.archive-page__content { padding: 1rem; }
.archive-page__summary { margin: 0 0 2rem; color: var(--ink-3); font-size: .9rem; text-align: center; }
.archive-page__summary strong { color: var(--gold-600); }
.archive-timeline { display: grid; gap: 2rem; }
.archive-year { position: relative; display: grid; gap: 1rem; }
.archive-year > header { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; border-bottom: 1px solid var(--gold-300); }
.archive-year > header span { color: var(--ink); font-family: var(--font-serif); font-size: clamp(2.2rem, 12vw, 4.5rem); line-height: 1; }
.archive-year > header small { color: var(--ink-3); font-family: var(--font-mono); font-size: .875rem; }
.archive-year ol { display: grid; margin: 0; padding: 0; list-style: none; }
.archive-year li { display: grid; gap: .3rem; min-width: 0; padding: .85rem .25rem; border-bottom: 1px solid var(--line); }
.archive-year time, .archive-year li > span { color: var(--ink-3); font-size: .875rem; }
.archive-year a { min-height: 2.75rem; color: var(--ink-2); font-family: var(--font-serif); font-size: 1.05rem; line-height: 1.5; }
.archive-year a:hover { color: var(--blue-600); }

@media (min-width: 48rem) {
  .archive-page__content { padding: 1.5rem; }
  .archive-year { grid-template-columns: 8rem minmax(0, 1fr); gap: 1.5rem; }
  .archive-year > header { display: block; border: 0; text-align: right; }
  .archive-year > header small { display: block; margin-top: .5rem; }
  .archive-year ol { border-left: 1px solid var(--line); padding-left: 1.5rem; }
  .archive-year li { grid-template-columns: 7rem minmax(0, 1fr) auto; align-items: center; gap: 1rem; }
}
</style>
