<script setup>
import { computed } from 'vue'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import SectionHeading from '@/components/SectionHeading.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'
import { safeExternalUrl } from '@/utils/publicPages'

const linksState = useRequest(() => api.links(), [])
const links = computed(() => Array.isArray(linksState.data.value) ? linksState.data.value : [])

function loadLinks() {
  linksState.run().catch(() => {})
}

function href(link) {
  return safeExternalUrl(link?.url)
}

function hostname(link) {
  const url = href(link)
  return url ? new URL(url).hostname : ''
}

loadLinks()
</script>

<template>
  <div class="public-page links-page">
    <div class="container">
      <PageHero
        eyebrow="NEIGHBORING WORLDS"
        title="朋友们"
        description="互联网最可爱的部分，是一扇门后面还有另一扇门。这些是我常去拜访的地方。"
      />

      <section class="editorial-section" aria-labelledby="links-grid-title">
        <SectionHeading
          number="01"
          title-id="links-grid-title"
          eyebrow="LINK EXCHANGE"
          title="相邻的站点"
          description="点击将在新标签页打开；每一个外链都使用安全的隔离属性。"
        />

        <PageState
          :loading="linksState.loading.value"
          :error="linksState.error.value"
          :empty="links.length === 0"
          loading-text="正在沿着友链散步…"
          empty-title="邻居名册还是空的"
          empty-text="等第一位朋友挂上门牌，这里就会亮起来。"
          @retry="loadLinks"
        >
          <div class="links-grid">
            <component
              :is="href(link) ? 'a' : 'article'"
              v-for="(link, index) in links"
              :key="link.id || link.url || link.name"
              class="link-card glass glass-lit hoverable"
              :href="href(link) || undefined"
              :target="href(link) ? '_blank' : undefined"
              :rel="href(link) ? 'noopener noreferrer' : undefined"
            >
              <span class="link-card__number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
              <div class="link-card__avatar">
                <img
                  v-if="link.avatar"
                  :src="link.avatar"
                  :alt="`${link.name} 头像`"
                  loading="lazy"
                  decoding="async"
                >
                <span v-else aria-hidden="true">{{ (link.name || '?').slice(0, 1) }}</span>
              </div>
              <div class="link-card__copy">
                <h3>{{ link.name }}</h3>
                <p>{{ link.note || '这位朋友还没留下站点说明。' }}</p>
                <small v-if="href(link)">{{ hostname(link) }}</small>
                <small v-else>链接待修复</small>
              </div>
              <span class="link-card__arrow" aria-hidden="true">{{ href(link) ? '↗' : '—' }}</span>
            </component>
          </div>
        </PageState>
      </section>

      <aside class="links-page__note glass-soft">
        <p class="eyebrow">A SMALL WEB</p>
        <p>愿我们都不只是平台里的一个账号，而是拥有一扇自己的窗。</p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.links-grid { display: grid; gap: 1rem; }
.link-card { position: relative; display: grid; grid-template-columns: 4rem minmax(0, 1fr) 2.75rem; align-items: center; gap: .85rem; min-width: 0; padding: 1rem; }
.link-card__number { position: absolute; top: .65rem; left: .75rem; color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; }
.link-card__avatar { display: grid; place-items: center; width: 4rem; aspect-ratio: 1; overflow: hidden; border-radius: 1.2rem; background: linear-gradient(145deg, var(--blue-300), var(--gold-300)); color: #fff; font-family: var(--font-serif); font-size: 1.6rem; }
.link-card__avatar img { width: 100%; height: 100%; object-fit: cover; }
.link-card__copy { min-width: 0; }
.link-card__copy h3 { overflow: hidden; font-family: var(--font-serif); font-size: 1.15rem; text-overflow: ellipsis; white-space: nowrap; }
.link-card__copy p { display: -webkit-box; margin: .25rem 0; overflow: hidden; color: var(--ink-3); font-size: .9rem; line-height: 1.6; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
.link-card__copy small { color: var(--blue-600); font-size: .875rem; }
.link-card__arrow { display: grid; place-items: center; min-width: 2.75rem; min-height: 2.75rem; border: 1px solid var(--line); border-radius: 50%; color: var(--gold-600); }
.links-page__note { margin-top: 1.5rem; padding: 1.25rem; text-align: center; }
.links-page__note p { margin: 0; }
.links-page__note p:last-child { max-width: 45ch; margin: .5rem auto 0; color: var(--ink-3); font-family: var(--font-serif); font-size: 1rem; }

@media (min-width: 48rem) {
  .links-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .link-card { padding: 1.25rem; }
}

@media (min-width: 64rem) {
  .links-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .link-card { grid-template-columns: 4.5rem minmax(0, 1fr); }
  .link-card__avatar { width: 4.5rem; }
  .link-card__arrow { position: absolute; right: 1rem; bottom: 1rem; }
  .link-card__copy { padding-right: 2.5rem; }
}
</style>
