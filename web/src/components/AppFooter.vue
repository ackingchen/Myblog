<script setup>
import { useSiteStore } from '@/stores/site'
const site = useSiteStore()
const year = new Date().getFullYear()
</script>

<template>
  <footer class="footer">
    <div class="container">
      <div class="inner glass glass-lit">
        <div>
          <strong class="text-gradient">{{ site.title }}</strong>
          <p class="muted">{{ site.settings.footer_note || '' }}</p>
        </div>
        <nav class="links">
          <RouterLink to="/archive">归档</RouterLink>
          <RouterLink to="/tags">标签</RouterLink>
          <RouterLink to="/links">朋友</RouterLink>
          <RouterLink to="/admin">后台</RouterLink>
        </nav>
        <div class="meta muted">
          <p>© {{ year }} {{ site.settings.author_name || site.title }}</p>
          <p class="tiny">Vue 3 · Go · MySQL</p>
          <p v-if="site.settings.icp" class="tiny">{{ site.settings.icp }}</p>
        </div>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.footer { padding: 3rem 0; }
.inner {
  display: grid; grid-template-columns: 1.4fr auto auto; gap: 2rem; align-items: start;
  padding: 1.6rem 1.8rem;
}
.inner strong { font-size: 1.05rem; }
.inner p { margin: .3rem 0 0; font-size: .875rem; }
.links { display: flex; flex-direction: column; gap: .35rem; font-size: .875rem; }
.links a { color: var(--ink-2); transition: color .2s; }
.links a { display: inline-flex; align-items: center; min-height: 2.75rem; }
.links a:hover { color: var(--blue-500); }
.meta { text-align: right; font-size: .875rem; }
.tiny { font-size: .875rem; opacity: .8; }

@media (max-width: 768px) {
  .inner { grid-template-columns: 1fr; gap: 1.2rem; text-align: left; }
  .links { flex-direction: row; flex-wrap: wrap; gap: .8rem; }
  .meta { text-align: left; }
}
</style>
