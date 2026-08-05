<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '@/api'
import CommentThread from '@/components/CommentThread.vue'
import MarkdownBody from '@/components/MarkdownBody.vue'
import PageState from '@/components/PageState.vue'
import PostCard from '@/components/PostCard.vue'
import ReactionBar from '@/components/ReactionBar.vue'
import ReadingProgress from '@/components/ReadingProgress.vue'
import ReadingToc from '@/components/ReadingToc.vue'
import { useRequest } from '@/composables/useRequest'
import { formatDate, formatNumber } from '@/utils/format'
import { renderMarkdown } from '@/utils/markdown'

const route = useRoute()
const emptyResponse = () => ({ post: null, related: [], prev: null, next: null })
const postState = useRequest((slug) => api.post(slug), emptyResponse())
const articleBody = ref(null)
const readingProgress = ref(0)

const response = computed(() => postState.data.value || emptyResponse())
const post = computed(() => response.value.post || null)
const related = computed(() => Array.isArray(response.value.related) ? response.value.related : [])
const toc = computed(() => renderMarkdown(post.value?.content || '').toc)
const errorTitle = computed(() => postState.error.value?.status === 404 ? '没有找到这篇文章' : '文章加载失败')
const coverCredit = computed(() => {
  const credit = post.value?.coverAttribution
  const artist = typeof credit?.artist === 'string' ? credit.artist.trim() : ''
  if (!artist) return null
  return {
    artist,
    url: typeof credit.url === 'string' ? credit.url.trim() : '',
  }
})

async function loadPost(slug = String(route.params.slug || '')) {
  try {
    const result = await postState.run(slug)
    if (result?.post?.title && String(route.params.slug || '') === slug) {
      document.title = `${result.post.title} · 不辍`
    }
  } catch { /* PageState 会展示最新请求的错误 */ }
}

watch(
  () => String(route.params.slug || ''),
  (slug) => {
    postState.reset(emptyResponse())
    readingProgress.value = 0
    articleBody.value = null
    loadPost(slug)
  },
  { immediate: true },
)
</script>

<template>
  <div class="public-page post-detail-page">
    <ReadingProgress :target="articleBody" @update="readingProgress = $event" />

    <div class="container post-detail__container">
      <PageState
        :loading="postState.loading.value"
        :error="postState.error.value"
        :empty="!post"
        loading-text="正在铺开文章…"
        :error-title="errorTitle"
        empty-title="文章暂时不在这里"
        empty-text="它可能还在草稿纸上，也可能已经换了地址。"
        @retry="loadPost()"
      >
        <template v-if="post">
          <article class="post-detail__article reading-surface">
            <figure v-if="post.cover" class="post-detail__cover glass" data-post-cover>
              <img
                :src="post.cover"
                alt=""
                loading="eager"
                decoding="async"
                fetchpriority="high"
              >
              <figcaption v-if="coverCredit" data-cover-credit>
                <a
                  v-if="coverCredit.url"
                  :href="coverCredit.url"
                  target="_blank"
                  rel="noopener noreferrer"
                >插画：{{ coverCredit.artist }}</a>
                <span v-else>插画：{{ coverCredit.artist }}</span>
              </figcaption>
            </figure>

            <header class="post-detail__header">
              <p class="eyebrow">{{ post.category || 'JOURNAL' }}</p>
              <h1>{{ post.title }}</h1>
              <p v-if="post.subtitle" class="post-detail__subtitle">{{ post.subtitle }}</p>
              <div class="post-detail__meta" aria-label="文章信息">
                <time :datetime="post.createdAt">{{ formatDate(post.createdAt) }}</time>
                <span>{{ formatNumber(post.wordCount, '0') }} 字</span>
                <span>{{ formatNumber(post.readingTime, '0') }} 分钟</span>
                <span>{{ formatNumber(post.views, '0') }} 次阅读</span>
              </div>
              <div v-if="post.tags?.length" class="chips post-detail__tags" aria-label="文章标签">
                <RouterLink
                  v-for="tag in post.tags"
                  :key="tag.id || tag.name"
                  class="chip chip-gold"
                  :to="{ name: 'posts', query: { tag: tag.name } }"
                >#{{ tag.name }}</RouterLink>
              </div>
            </header>

            <div class="post-detail__reading">
              <ReadingToc :toc="toc" :reading-time="post.readingTime" :progress="readingProgress" />
              <div class="post-detail__column">
                <div ref="articleBody" class="post-detail__body" data-article-body>
                  <MarkdownBody :source="post.content" />
                </div>

                <ReactionBar
                  :key="`reaction-${post.slug}`"
                  :slug="post.slug"
                  :counts="post.reactions || {}"
                />

                <footer class="post-detail__footer">
                  <p>
                    最后更新于
                    <time :datetime="post.updatedAt">{{ formatDate(post.updatedAt) }}</time>
                  </p>
                </footer>

                <nav class="post-detail__neighbours" aria-label="上一篇与下一篇">
                  <RouterLink v-if="response.prev" :to="`/post/${encodeURIComponent(response.prev.slug)}`">
                    <span>← 上一篇</span>
                    <strong>{{ response.prev.title }}</strong>
                  </RouterLink>
                  <span v-else aria-hidden="true"></span>
                  <RouterLink
                    v-if="response.next"
                    class="post-detail__next"
                    :to="`/post/${encodeURIComponent(response.next.slug)}`"
                  >
                    <span>下一篇 →</span>
                    <strong>{{ response.next.title }}</strong>
                  </RouterLink>
                  <span v-else aria-hidden="true"></span>
                </nav>
              </div>
            </div>
          </article>

          <section v-if="related.length" class="post-detail__related editorial-section" aria-labelledby="related-title">
            <div class="post-detail__section-heading reading-surface">
              <div>
                <p class="eyebrow">MORE THREADS</p>
                <h2 id="related-title">相关阅读</h2>
              </div>
              <RouterLink class="section-link" :to="{ name: 'posts' }">查看全部文章 →</RouterLink>
            </div>
            <div class="post-detail__related-grid">
              <PostCard v-for="item in related" :key="item.id || item.slug" :post="item" />
            </div>
          </section>

          <CommentThread
            :key="`comments-${post.slug}`"
            class="post-detail__comments editorial-section"
            :slug="post.slug"
          />
        </template>
      </PageState>
    </div>
  </div>
</template>

<style scoped>
.post-detail__container { min-width: 0; padding-top: clamp(1rem, 4vw, 2.5rem); }
.post-detail__article { min-width: 0; padding: clamp(1rem, 5vw, 2.5rem); }
.post-detail__cover {
  width: min(62rem, 100%);
  aspect-ratio: 16 / 9;
  margin: 0 auto clamp(1.5rem, 5vw, 3rem);
  position: relative; overflow: hidden;
}
.post-detail__cover img { width: 100%; height: 100%; object-fit: cover; }
.post-detail__cover figcaption {
  position: absolute; right: 0; bottom: 0; max-width: 100%;
  margin: 0; background: rgba(15, 23, 42, .72); color: #fff;
  font-size: .875rem; line-height: 1.35;
}
.post-detail__cover figcaption a, .post-detail__cover figcaption span {
  display: flex; align-items: center; min-height: 2.75rem;
  padding: .25rem .8rem; color: inherit; overflow-wrap: anywhere;
}
.post-detail__cover figcaption a:hover, .post-detail__cover figcaption a:focus-visible { background: rgba(15, 23, 42, .2); }
.post-detail__header {
  width: min(var(--measure), 100%);
  margin-inline: auto;
  padding-bottom: clamp(1.5rem, 5vw, 2.75rem);
  text-align: center;
  border-bottom: 1px solid var(--line);
}
.post-detail__header .eyebrow { margin: 0 0 .65rem; }
.post-detail__header h1 {
  font-family: var(--font-serif);
  font-size: clamp(2rem, 9vw, 4rem);
  line-height: 1.15;
  text-wrap: balance;
}
.post-detail__subtitle {
  margin: 1rem auto 0;
  color: var(--ink-2);
  font-family: var(--font-serif);
  font-size: clamp(1.05rem, 3vw, 1.3rem);
  font-style: italic;
}
.post-detail__meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: .35rem .9rem;
  margin-top: 1rem;
  color: var(--ink-3);
  font-size: .875rem;
  font-variant-numeric: tabular-nums;
}
.post-detail__meta > * + *::before { content: '·'; margin-right: .9rem; color: var(--gold-400); }
.post-detail__tags { justify-content: center; margin-top: .9rem; }
.post-detail__reading { display: grid; min-width: 0; margin-top: 1rem; }
.post-detail__column { display: grid; gap: 1.5rem; min-width: 0; }
.post-detail__body {
  min-width: 0;
  padding: clamp(1rem, 5vw, 2.25rem) 0;
}
.post-detail__footer {
  padding: .9rem 0;
  border-block: 1px solid var(--line);
  color: var(--ink-3);
  font-size: .875rem;
  text-align: center;
}
.post-detail__footer p { margin: 0; }
.post-detail__neighbours { display: grid; gap: .75rem; }
.post-detail__neighbours a {
  display: grid;
  gap: .3rem;
  min-width: 0;
  min-height: 5.5rem;
  padding: 1rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--glass-bg-2);
}
.post-detail__neighbours a:hover { border-color: var(--blue-300); }
.post-detail__neighbours span { color: var(--ink-3); font-size: .8rem; letter-spacing: .08em; }
.post-detail__neighbours strong { overflow-wrap: anywhere; }
.post-detail__section-heading { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; padding: .75rem .9rem; border-radius: var(--radius-sm); }
.post-detail__section-heading .eyebrow { margin: 0 0 .15rem; }
.post-detail__section-heading h2 { font-family: var(--font-serif); font-size: clamp(1.5rem, 5vw, 2rem); }
.post-detail__related-grid { display: grid; gap: 1rem; }
.post-detail__comments { width: min(56rem, 100%); margin-inline: auto; }

@media (min-width: 48rem) {
  .post-detail__neighbours { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .post-detail__next { text-align: right; }
  .post-detail__related-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .post-detail__reading {
    grid-template-columns: minmax(12rem, 15rem) minmax(0, var(--measure));
    justify-content: center;
    align-items: start;
    gap: 2rem;
    margin-top: 2rem;
  }
  .post-detail__body { padding-top: 0; }
  .post-detail__related-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
