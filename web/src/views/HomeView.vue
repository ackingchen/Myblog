<script setup>
import { computed } from 'vue'
import CollectionCard from '@/components/CollectionCard.vue'
import HomeAnnouncement from '@/components/HomeAnnouncement.vue'
import HomeMusicPanel from '@/components/HomeMusicPanel.vue'
import HomeWeatherPanel from '@/components/HomeWeatherPanel.vue'
import MomentCard from '@/components/MomentCard.vue'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import PostCard from '@/components/PostCard.vue'
import SectionHeading from '@/components/SectionHeading.vue'
import TechStackCloud from '@/components/TechStackCloud.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { useSiteStore } from '@/stores/site'
import { formatNumber } from '@/utils/format'

const site = useSiteStore()
site.load()

const postsState = useRequest(
  () => api.posts({ page: 1, size: 5 }),
  { items: [], total: 0, page: 1, size: 5 },
)
const momentsState = useRequest(
  () => api.moments({ page: 1, size: 3 }),
  { items: [], total: 0, page: 1, size: 3 },
)
const collectionState = useRequest(
  () => api.collection({ status: 'watching' }),
  { items: [], summary: {}, stats: {}, kinds: {}, statuses: {} },
)
const quoteState = useRequest(() => api.hitokoto(), null)

const posts = computed(() => postsState.data.value?.items || [])
const featuredPost = computed(() => posts.value[0] || null)
const remainingPosts = computed(() => posts.value.slice(1))
const moments = computed(() => momentsState.data.value?.items || [])
const collection = computed(() => collectionState.data.value?.items || [])

const metrics = computed(() => [
  { label: '公开文章', value: site.stats.posts, suffix: '篇' },
  { label: '累计阅读', value: site.stats.views, suffix: '次' },
  { label: '写下的字', value: site.stats.words, suffix: '字' },
  { label: '生活切片', value: site.stats.moments, suffix: '则' },
])

function run(state) {
  state.run().catch(() => {})
}

function loadHome() {
  run(postsState)
  run(momentsState)
  run(collectionState)
  run(quoteState)
}

loadHome()
</script>

<template>
  <div class="public-page home-page">
    <section class="container home-hero" aria-labelledby="home-title">
      <div class="home-hero__copy">
        <div v-if="site.settingsError" class="site-settings-alert" role="alert" data-site-settings-error>
          <span>站点资料未完全加载：{{ site.settingsError }}</span>
          <button
            type="button"
            class="btn btn-sm btn-ghost"
            data-action="retry-site-settings"
            :disabled="site.loading"
            @click="site.reload"
          >{{ site.loading ? '重试中…' : '重试' }}</button>
        </div>
        <PageHero
          align="left"
          eyebrow="THE PERSONAL EDITION"
          title-id="home-title"
          :title="site.title"
          :description="site.settings.site_description || '记录代码、故事与生活边角料的个人杂志。'"
        >
          <template #actions>
            <RouterLink class="btn" to="/posts">开始阅读</RouterLink>
            <RouterLink class="btn btn-ghost" to="/about">认识作者</RouterLink>
          </template>
          <span class="home-hero__subtitle">{{ site.subtitle }}</span>
        </PageHero>
      </div>

      <div class="home-hero__weather">
        <HomeWeatherPanel />
      </div>

      <div class="home-hero__announcement">
        <HomeAnnouncement />
      </div>

      <div class="home-hero__aside">
        <HomeMusicPanel />
      </div>

      <div class="home-quote glass-soft">
        <PageState
          :loading="quoteState.loading.value"
          :error="quoteState.error.value"
          :empty="!quoteState.data.value?.hitokoto"
          loading-text="正在接住今日的一句话…"
          empty-title="今日留白"
          empty-text="把一句话的位置留给你。"
          @retry="run(quoteState)"
        >
          <blockquote>“{{ quoteState.data.value.hitokoto }}”</blockquote>
          <cite>— {{ quoteState.data.value.from || '佚名' }}</cite>
        </PageState>
      </div>
    </section>

    <section class="container editorial-section" aria-labelledby="latest-posts-title">
      <SectionHeading
        number="01"
        title-id="latest-posts-title"
        eyebrow="LATEST STORIES"
        title="新近刊载"
        description="从最新一篇开始，沿着思绪的河流往前走。"
      >
        <template #actions><RouterLink class="section-link" to="/posts">查看全部 →</RouterLink></template>
      </SectionHeading>

      <PageState
        :loading="postsState.loading.value"
        :error="postsState.error.value"
        :empty="posts.length === 0"
        empty-title="这一期还在醍酿"
        empty-text="新文章很快会与你见面。"
        @retry="run(postsState)"
      >
        <div class="home-posts">
          <PostCard v-if="featuredPost" :post="featuredPost" featured />
          <div v-if="remainingPosts.length" class="home-posts__grid">
            <PostCard v-for="post in remainingPosts" :key="post.id || post.slug" :post="post" />
          </div>
        </div>
      </PageState>
    </section>

    <section class="container editorial-section home-numbers" aria-labelledby="site-numbers-title">
      <SectionHeading
        number="02"
        title-id="site-numbers-title"
        eyebrow="BY THE NUMBERS"
        title="记录的重量"
        description="不用热搜衡量，只数每一次真诚的落笔与阅读。"
      />
      <PageState
        :loading="site.loading"
        :error="site.statsError"
        :empty="Object.keys(site.stats || {}).length === 0"
        @retry="site.reload"
      >
        <div class="stat-grid">
          <article v-for="metric in metrics" :key="metric.label" class="stat-tile glass-soft">
            <strong>{{ formatNumber(metric.value, '0') }}</strong>
            <span>{{ metric.label }} · {{ metric.suffix }}</span>
          </article>
        </div>
      </PageState>
    </section>

    <section class="container editorial-section home-split">
      <section aria-labelledby="moments-preview-title">
        <SectionHeading
          number="03"
          title-id="moments-preview-title"
          eyebrow="FIELD NOTES"
          title="最近的碎片"
          description="没有长文的架子，只有当时的风和心情。"
        >
          <template #actions><RouterLink class="section-link" to="/moments">更多碎碎念 →</RouterLink></template>
        </SectionHeading>
        <PageState
          :loading="momentsState.loading.value"
          :error="momentsState.error.value"
          :empty="moments.length === 0"
          @retry="run(momentsState)"
        >
          <div class="home-moments">
            <MomentCard v-for="moment in moments" :key="moment.id || moment.createdAt" :moment="moment" compact />
          </div>
        </PageState>
      </section>

      <section aria-labelledby="collection-preview-title">
        <SectionHeading
          number="04"
          title-id="collection-preview-title"
          eyebrow="NOW FOLLOWING"
          title="正在追的故事"
          description="番剧、书与游戏，是另一种通往远方的车票。"
        >
          <template #actions><RouterLink class="section-link" to="/collection">打开收藏架 →</RouterLink></template>
        </SectionHeading>
        <PageState
          :loading="collectionState.loading.value"
          :error="collectionState.error.value"
          :empty="collection.length === 0"
          @retry="run(collectionState)"
        >
          <div class="home-collection">
            <CollectionCard
              v-for="item in collection.slice(0, 2)"
              :key="item.id || item.title"
              :item="item"
              :kinds="collectionState.data.value.kinds"
              :statuses="collectionState.data.value.statuses"
            />
          </div>
        </PageState>
      </section>
    </section>

    <section class="container editorial-section home-tech-stack" aria-labelledby="tech-stack-title" data-tech-stack>
      <SectionHeading
        number="05"
        title-id="tech-stack-title"
        eyebrow="SKILL ORBIT"
        title="我的技术栈"
        description="都会一点但是会的不多喵"
      />
      <TechStackCloud />
    </section>

    <section class="container home-cta glass glass-lit">
      <p class="eyebrow">NEXT PAGE</p>
      <h2>翻一页，或者随便走走。</h2>
      <p>这里不追求看完，只希望你能偶遇一个想留下的句子。</p>
      <div class="home-cta__actions">
        <RouterLink class="btn btn-gold" to="/archive">沿时间阅读</RouterLink>
        <RouterLink class="btn btn-ghost" to="/links">去朋友们那里</RouterLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.home-page { padding-bottom: 2rem; }
.home-hero {
  display: grid;
  gap: 1rem;
    grid-template-areas:
    'copy'
    'weather'
    'announcement'
    'aside'
    'quote';
  align-items: stretch;
  padding-top: clamp(1rem, 4vw, 3rem);
}
.home-hero__copy { grid-area: copy; min-width: 0; }
.home-hero__weather { grid-area: weather; min-width: 0; }
.home-hero__announcement { grid-area: announcement; min-width: 0; }
.home-hero__aside { grid-area: aside; display: grid; align-content: start; gap: 1rem; min-width: 0; }
.site-settings-alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  margin-bottom: .75rem;
  padding: .55rem .7rem;
  border: 1px solid color-mix(in srgb, var(--coral) 38%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--coral) 8%, var(--glass-bg-2));
  color: var(--ink-2);
  font-size: .875rem;
}
.site-settings-alert .btn { flex: none; }
.home-hero__subtitle {
  display: inline-block;
  margin-top: 1.25rem;
  color: var(--gold-600);
  font-family: var(--font-mono);
  font-size: .875rem;
  letter-spacing: .12em;
}
.home-quote { grid-area: quote; padding: 1.15rem; }
.home-quote blockquote { margin: 0; color: var(--ink-2); font-family: var(--font-serif); font-size: 1.05rem; line-height: 1.7; }
.home-quote cite { display: block; margin-top: .5rem; color: var(--ink-3); font-size: .875rem; font-style: normal; }
.home-posts, .home-moments, .home-collection { display: grid; gap: 1rem; }
.home-posts__grid { display: grid; gap: 1rem; }
.home-split { display: grid; gap: 3rem; }
.home-tech-stack { min-width: 0; }
.home-cta { margin-top: 3rem; padding: clamp(1.5rem, 5vw, 3.5rem); text-align: left; }
.home-cta h2 { max-width: 16ch; font-family: var(--font-serif); font-size: clamp(1.8rem, 7vw, 3.4rem); }
.home-cta > p:not(.eyebrow) { max-width: 48ch; margin: 1rem 0 0; color: var(--ink-3); }
.home-cta__actions { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: 1.5rem; }

@media (min-width: 48rem) {
  .home-hero {
    grid-template-columns: minmax(0, 1.05fr) minmax(17rem, .75fr);
    grid-template-areas:
      'copy weather'
      'announcement aside'
      'quote quote';
  }
  .home-hero__weather { padding-top: calc(2.5rem - .15rem); }
  .home-posts__grid, .home-collection { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .home-cta { text-align: center; }
  .home-cta h2, .home-cta > p:not(.eyebrow) { margin-inline: auto; }
  .home-cta__actions { justify-content: center; }
}

@media (min-width: 64rem) {
  .home-hero {
    grid-template-columns: minmax(0, 1.15fr) minmax(22rem, .85fr);
    grid-template-areas:
      'copy weather'
      'announcement aside'
      'quote .';
  }
  .home-hero__announcement { margin-right: 3rem; }
  .home-hero__aside { align-self: start; }
  .home-quote { margin-top: -2.5rem; margin-right: 3rem; z-index: 2; }
  .home-posts__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .home-split { grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); }
}
</style>
