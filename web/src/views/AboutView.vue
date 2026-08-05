<script setup>
import { computed } from 'vue'
import MarkdownBody from '@/components/MarkdownBody.vue'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import SectionHeading from '@/components/SectionHeading.vue'
import { useSiteStore } from '@/stores/site'
import { formatNumber } from '@/utils/format'

const site = useSiteStore()

const authorName = computed(() => site.settings.author_name || site.title)
const authorBio = computed(() => site.settings.author_bio
  || '你好，我是这座小站的作者。\n\n我在这里写代码，也写生活里还没有想清楚的部分。')
const metrics = computed(() => [
  { label: '文章', value: site.stats.posts },
  { label: '阅读', value: site.stats.views },
  { label: '文字', value: site.stats.words },
  { label: '标签', value: site.stats.tags },
  { label: '碎碎念', value: site.stats.moments },
  { label: '音乐', value: site.stats.tracks },
])

site.load()
</script>

<template>
  <div class="public-page about-page">
    <div class="container">
      <PageHero
        eyebrow="ABOUT THIS EDITION"
        title="关于"
        :description="site.settings.site_description || '一本不定期更新的个人杂志，也是一块不被算法催促的自留地。'"
      />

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

      <section class="about-profile glass glass-lit" aria-labelledby="author-profile-title">
        <div class="about-profile__portrait">
          <img
            v-if="site.settings.author_avatar"
            :src="site.settings.author_avatar"
            :alt="`${authorName} 的头像`"
            loading="lazy"
            decoding="async"
          >
          <span v-else aria-hidden="true">{{ authorName.slice(0, 1) }}</span>
          <i aria-hidden="true"></i>
        </div>

        <div class="about-profile__copy">
          <p class="eyebrow">EDITOR / WRITER / BUILDER</p>
          <h2 id="author-profile-title">{{ authorName }}</h2>
          <MarkdownBody :source="authorBio" compact />
        </div>

        <aside class="about-profile__margin">
          <span>PERSONAL JOURNAL</span>
          <span>EST. {{ new Date().getFullYear() }}</span>
          <span>MADE WITH CURIOSITY</span>
        </aside>
      </section>

      <section class="editorial-section about-page__numbers" aria-labelledby="about-stats-title">
        <SectionHeading
          number="01"
          title-id="about-stats-title"
          eyebrow="THE LEDGER"
          title="这些年写下的东西"
          description="数字不是成就墙，只是记录这座小站走了多远。"
        />
        <PageState
          :loading="site.loading"
          :error="site.statsError"
          :empty="Object.keys(site.stats || {}).length === 0"
          @retry="site.reload"
        >
          <div class="about-page__metric-grid reading-surface">
            <article v-for="metric in metrics" :key="metric.label">
              <strong>{{ formatNumber(metric.value, '0') }}</strong>
              <span>{{ metric.label }}</span>
            </article>
          </div>
        </PageState>
      </section>

      <section class="about-manifesto glass-soft">
        <p class="eyebrow">COLOPHON</p>
        <h2>为什么还要有一个自己的站？</h2>
        <div>
          <p>因为有些话不该被限定在一个信息流卡片里，也不该因为没有即时回应就消失。</p>
          <p>这里保留慢慢写、慢慢改、慢慢认识一个人的权利。</p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.site-settings-alert {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  margin: 0 0 1rem;
  padding: .55rem .7rem;
  border: 1px solid color-mix(in srgb, var(--coral) 38%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--coral) 8%, var(--glass-bg-2));
  color: var(--ink-2);
  font-size: .875rem;
}
.site-settings-alert .btn { flex: none; }
.about-profile { display: grid; gap: 1.5rem; padding: 1.25rem; }
.about-profile__portrait {
  position: relative;
  display: grid;
  place-items: center;
  width: min(100%, 18rem);
  aspect-ratio: 4 / 5;
  margin-inline: auto;
  overflow: hidden;
  border-radius: calc(var(--radius) - .25rem);
  background: linear-gradient(150deg, var(--blue-300), var(--blue-600) 58%, var(--gold-300));
  color: #fff;
  font-family: var(--font-serif);
  font-size: clamp(4rem, 28vw, 8rem);
}
.about-profile__portrait img { width: 100%; height: 100%; object-fit: cover; }
.about-profile__portrait i { position: absolute; inset: .75rem; border: 1px solid rgba(255, 255, 255, .5); border-radius: calc(var(--radius) - .65rem); }
.about-profile__copy { min-width: 0; align-self: center; }
.about-profile__copy .eyebrow { margin: 0 0 .35rem; }
.about-profile__copy h2 { margin-bottom: 1rem; font-family: var(--font-serif); font-size: clamp(2rem, 8vw, 4rem); }
.about-profile__margin { display: flex; flex-wrap: wrap; gap: .75rem; color: var(--ink-3); font-family: var(--font-mono); font-size: .875rem; }
.about-page__metric-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
.about-page__metric-grid article { display: grid; gap: .2rem; padding: 1rem; text-align: center; }
.about-page__metric-grid article:nth-child(even) { border-left: 1px solid var(--line); }
.about-page__metric-grid article:nth-child(n + 3) { border-top: 1px solid var(--line); }
.about-page__metric-grid strong { color: var(--gold-600); font-family: var(--font-serif); font-size: clamp(1.5rem, 7vw, 2.5rem); }
.about-page__metric-grid span { color: var(--ink-3); font-size: .875rem; }
.about-manifesto { padding: clamp(1.25rem, 5vw, 2.5rem); }
.about-manifesto .eyebrow { margin: 0 0 .5rem; }
.about-manifesto h2 { max-width: 18ch; font-family: var(--font-serif); font-size: clamp(1.6rem, 6vw, 2.6rem); }
.about-manifesto > div { display: grid; gap: 1rem; margin-top: 1rem; color: var(--ink-2); }
.about-manifesto p { margin: 0; }

@media (min-width: 48rem) {
  .about-profile { grid-template-columns: minmax(14rem, .7fr) minmax(0, 1.3fr); padding: 2rem; }
  .about-profile__portrait { width: 100%; }
  .about-profile__margin { grid-column: 1 / -1; justify-content: space-between; padding-top: 1rem; border-top: 1px solid var(--line); }
  .about-page__metric-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .about-page__metric-grid article:nth-child(n) { border: 0; }
  .about-page__metric-grid article + article { border-left: 1px solid var(--line); }
  .about-page__metric-grid article:nth-child(n + 4) { border-top: 1px solid var(--line); }
  .about-page__metric-grid article:nth-child(4) { border-left: 0; }
  .about-manifesto > div { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (min-width: 64rem) {
  .about-profile { grid-template-columns: minmax(16rem, .65fr) minmax(0, 1fr) auto; align-items: center; }
  .about-profile__margin { grid-column: auto; display: grid; align-content: space-between; align-self: stretch; padding: 0 0 0 1.25rem; border-top: 0; border-left: 1px solid var(--line); writing-mode: vertical-rl; }
}
</style>
