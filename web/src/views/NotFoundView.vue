<script setup>
import { useRouter } from 'vue-router'
import PageHero from '@/components/PageHero.vue'
import PageState from '@/components/PageState.vue'
import { useRequest } from '@/composables/useRequest'
import { api } from '@/api'

const router = useRouter()
const randomState = useRequest(async () => {
  const result = await api.randomPost()
  if (!result?.slug) throw new Error('暂时没有可以抽取的文章')
  return result
}, null)

async function tryRandom() {
  try {
    const result = await randomState.run()
    if (result?.slug) {
      await router.push({ name: 'post', params: { slug: result.slug } })
    }
  } catch {
    // useRequest 已将当前错误发布给页面状态。
  }
}
</script>

<template>
  <div class="not-found-page">
    <div class="not-found-page__orbit" aria-hidden="true">
      <span>4</span><i></i><span>4</span>
    </div>
    <section class="container-narrow not-found-page__card glass glass-lit">
      <PageHero
        eyebrow="PAGE OFF THE MAP"
        title="404 · 这一页漂走了"
        description="也许它改了名字，也许只是在蓝色的雾里迷了路。"
      >
        <template #actions>
          <RouterLink class="btn" to="/">返回首页</RouterLink>
          <button
            type="button"
            class="btn btn-gold"
            data-action="random-post"
            :disabled="randomState.loading.value"
            @click="tryRandom"
          >{{ randomState.loading.value ? '正在抽取…' : '随机读一篇' }}</button>
        </template>
      </PageHero>

      <PageState
        v-if="randomState.error.value"
        :error="randomState.error.value"
        error-title="没抽到文章"
        @retry="tryRandom"
      />

      <nav class="not-found-page__routes" aria-label="其他去处">
        <RouterLink to="/posts"><span>01</span>翻阅文章</RouterLink>
        <RouterLink to="/archive"><span>02</span>查看归档</RouterLink>
        <RouterLink to="/moments"><span>03</span>读碎碎念</RouterLink>
      </nav>
      <p class="not-found-page__footnote">ERROR 404 / LOST LEAF / PLEASE TURN BACK</p>
    </section>
  </div>
</template>

<style scoped>
.not-found-page {
  position: relative;
  display: grid;
  place-items: center;
  min-height: calc(100vh - var(--header-h));
  padding: 2rem 0 5rem;
  overflow: hidden;
}
.not-found-page__orbit {
  position: absolute;
  inset: 10% auto auto 50%;
  display: flex;
  align-items: center;
  gap: .5rem;
  transform: translateX(-50%);
  color: color-mix(in srgb, var(--blue-300) 24%, transparent);
  font-family: var(--font-serif);
  font-size: clamp(7rem, 42vw, 20rem);
  line-height: 1;
  white-space: nowrap;
}
.not-found-page__orbit i { width: .2em; aspect-ratio: 1; border: .04em solid var(--gold-300); border-radius: 50%; }
.not-found-page__card { position: relative; z-index: 1; padding: 1rem; }
.not-found-page__routes { display: grid; gap: .5rem; margin-top: 1rem; }
.not-found-page__routes a { display: flex; align-items: center; min-height: 2.75rem; padding: .65rem .8rem; border-top: 1px solid var(--line); color: var(--ink-2); }
.not-found-page__routes span { width: 3rem; color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; }
.not-found-page__routes a:hover { color: var(--blue-600); }
.not-found-page__footnote { margin: 1.25rem 0 0; color: var(--ink-3); font-family: var(--font-mono); font-size: .875rem; text-align: center; }

@media (min-width: 48rem) {
  .not-found-page__card { padding: 2rem; }
  .not-found-page__routes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .not-found-page__routes a { display: grid; justify-items: center; gap: .35rem; text-align: center; }
}
</style>
