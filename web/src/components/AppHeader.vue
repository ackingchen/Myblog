<script setup>
import { ref, computed, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useWindowScroll, onClickOutside } from '@vueuse/core'
import { useSiteStore } from '@/stores/site'
import { useAuthStore } from '@/stores/auth'
import YunoNavMascot from '@/components/YunoNavMascot.vue'

const site = useSiteStore()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const { y } = useWindowScroll()

// 滚动一点之后收紧头部，腾出阅读空间
const condensed = computed(() => y.value > 40)

const NAV = [
  { to: '/', label: '首页', icon: '✦' },
  { to: '/posts', label: '文章', icon: '✎' },
  { to: '/moments', label: '碎碎念', icon: '✿' },
  { to: '/collection', label: '在追', icon: '★' },
  { to: '/archive', label: '归档', icon: '❑' },
  { to: '/links', label: '朋友', icon: '❥' },
  { to: '/about', label: '关于', icon: '☺' },
]

const menuOpen = ref(false)
const searchOpen = ref(false)
const keyword = ref('')
const searchBox = ref(null)
const navElement = ref(null)
const navItemElements = ref([])
const mascotX = ref(0)
const navHovered = ref(false)
const mascotMotion = ref('idle')
let mascotResetTimer

function navIndexForPath(path) {
  const index = NAV.findIndex(item => item.to === path)
  if (index >= 0) return index
  if (path.startsWith('/post/') || path.startsWith('/search')) return 1
  return 0
}

const activeNavIndex = computed(() => navIndexForPath(route.path))
const mascotMode = computed(() => {
  if (mascotMotion.value !== 'idle') return mascotMotion.value
  return navHovered.value ? 'dance' : 'idle'
})

function setNavItemElement(element, index) {
  const item = element?.$el || element
  if (item instanceof HTMLElement) navItemElements.value[index] = item
}

function updateMascotPosition(index = activeNavIndex.value) {
  const item = navItemElements.value[index]
  if (!item) return
  mascotX.value = item.offsetLeft + item.offsetWidth / 2
}

function setMascotMotion(motion) {
  mascotMotion.value = motion
  window.clearTimeout(mascotResetTimer)
  mascotResetTimer = window.setTimeout(() => {
    mascotMotion.value = 'idle'
  }, 760)
}

function handleNavClick(index) {
  const activeIndex = activeNavIndex.value
  if (index !== activeIndex) {
    setMascotMotion(index > activeIndex ? 'walk-right' : 'walk-left')
    updateMascotPosition(index)
  }
  menuOpen.value = false
}

function handleNavEnter() {
  navHovered.value = true
}

function handleNavLeave() {
  navHovered.value = false
}

onMounted(() => {
  nextTick(updateMascotPosition)
  window.addEventListener('resize', updateMascotPosition)
})

onBeforeUnmount(() => {
  window.clearTimeout(mascotResetTimer)
  window.removeEventListener('resize', updateMascotPosition)
})

watch(() => route.path, () => {
  nextTick(updateMascotPosition)
})

onClickOutside(searchBox, () => { searchOpen.value = false })

function submitSearch() {
  const q = keyword.value.trim()
  if (!q) return
  searchOpen.value = false
  menuOpen.value = false
  router.push({ name: 'search', query: { q } })
}

async function lucky() {
  try {
    const { slug } = await (await import('@/api')).api.randomPost()
    router.push({ name: 'post', params: { slug } })
  } catch { /* 没有文章时安静地什么都不做 */ }
}
</script>

<template>
  <header class="header" :class="{ condensed }">
    <div class="bar glass">
      <RouterLink to="/" class="brand">
        <span class="brand-mark" aria-hidden="true">不</span>
        <span class="brand-text">
          <strong class="text-gradient">{{ site.title }}</strong>
          <small>{{ site.subtitle }}</small>
        </span>
      </RouterLink>

      <nav
        ref="navElement"
        class="nav"
        :class="{ open: menuOpen }"
        @mouseenter="handleNavEnter"
        @mouseleave="handleNavLeave"
      >
        <YunoNavMascot :mode="mascotMode" :x="mascotX" />
        <RouterLink
          v-for="(n, index) in NAV" :key="n.to" :to="n.to"
          :ref="element => setNavItemElement(element, index)"
          class="nav-item" @click="handleNavClick(index)"
        >
          <span class="nav-icon" aria-hidden="true">{{ n.icon }}</span>{{ n.label }}
        </RouterLink>
      </nav>

      <div class="tools">
        <div ref="searchBox" class="search-wrap">
          <button type="button" class="tool" :class="{ on: searchOpen }" title="搜索" aria-label="打开搜索" @click="searchOpen = !searchOpen">🔍</button>
          <form v-if="searchOpen" class="search-pop glass" @submit.prevent="submitSearch">
            <input v-model="keyword" placeholder="搜点什么…" aria-label="搜索关键词" autofocus>
            <button class="btn btn-sm" type="submit">搜索</button>
          </form>
        </div>
        <button type="button" class="tool" title="手气不错" aria-label="随机读一篇文章" @click="lucky">🎲</button>
        <button type="button" class="tool" :title="site.theme === 'dark' ? '切到日间' : '切到夜间'" :aria-label="site.theme === 'dark' ? '切换到日间模式' : '切换到夜间模式'" @click="site.toggleTheme()">
          {{ site.theme === 'dark' ? '☀️' : '🌙' }}
        </button>
        <RouterLink v-if="auth.isLoggedIn" to="/admin" class="tool" title="后台" aria-label="进入管理后台">⚙️</RouterLink>
        <button type="button" class="tool burger" :class="{ on: menuOpen }" aria-label="菜单" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.header {
  position: sticky; top: 0; z-index: 100;
  padding: 3rem 0 .8rem;
  transition: padding .3s var(--ease-out);
}
.header.condensed { padding: 3rem 0 .4rem; }

.bar {
  position: relative;
  overflow: visible;
  width: min(1200px, 100% - 2rem);
  margin-inline: auto;
  display: flex; align-items: center; gap: 1rem;
  padding: .55rem .9rem;
  border-radius: 999px;
  transition: padding .3s var(--ease-out);
}
.bar::before {
  content: '';
  position: absolute;
  inset: 0 .9rem auto;
  height: 1px;
  border-radius: 999px;
  background: linear-gradient(90deg,
    transparent, var(--gold-300) 20%, var(--blue-300) 50%, var(--gold-300) 80%, transparent);
  opacity: .8;
  pointer-events: none;
}
.header.condensed .bar { padding: .35rem .9rem; }

.brand { display: flex; align-items: center; gap: .6rem; flex: none; }
.brand-mark {
  width: 2.75rem; height: 2.75rem; flex: none;
  display: grid; place-items: center;
  border-radius: 14px;
  background: linear-gradient(135deg, var(--blue-400), var(--blue-600) 60%, var(--gold-400));
  color: #fff; font-family: var(--font-serif); font-weight: 700; font-size: 1.15rem;
  box-shadow: 0 4px 14px -4px rgba(43, 131, 240, .65);
}
.brand-text { display: flex; flex-direction: column; line-height: 1.15; }
.brand-text strong { font-size: 1.02rem; }
.brand-text small { font-size: .875rem; letter-spacing: .12em; color: var(--ink-3); }

.nav { position: relative; display: flex; align-items: center; gap: .15rem; margin-inline: auto; }
.nav-item {
  position: relative; z-index: 1;
  display: inline-flex; align-items: center; gap: .3rem;
  min-height: 2.75rem;
  padding: .42rem .78rem; border-radius: 999px;
  font-size: .875rem; color: var(--ink-2);
  transition: all .22s var(--ease-out);
  white-space: nowrap;
}
.nav-item:hover { color: var(--blue-500); background: var(--glass-bg-2); }
.nav-item.router-link-exact-active {
  color: #fff;
  background: linear-gradient(135deg, var(--blue-400), var(--blue-600));
  box-shadow: 0 3px 10px -3px rgba(43, 131, 240, .6);
}
.nav-icon { font-size: .875rem; opacity: .85; }

.tools { display: flex; align-items: center; gap: .25rem; flex: none; }
.tool {
  min-width: 2.75rem; min-height: 2.75rem;
  display: grid; place-items: center;
  border-radius: 50%; font-size: .95rem;
  transition: all .22s var(--ease-out);
}
.tool:hover, .tool.on { background: var(--glass-bg-2); transform: translateY(-1px); }

.search-wrap { position: relative; }
.search-pop {
  position: absolute; top: calc(100% + .6rem); right: 0;
  display: flex; gap: .4rem; padding: .5rem;
  width: 17rem; border-radius: var(--radius-sm);
}
.search-pop input {
  flex: 1; min-width: 0; min-height: 2.75rem; padding: .4rem .7rem; border-radius: 8px;
  border: 1px solid var(--line); background: var(--glass-bg-2);
}
.search-pop input:focus { outline: none; border-color: var(--blue-400); }

.burger { display: none; flex-direction: column; gap: 3px; }
.burger span {
  display: block; width: 15px; height: 2px; border-radius: 2px;
  background: var(--ink-2); transition: transform .25s var(--ease-out), opacity .2s;
}
.burger.on span:nth-child(1) { transform: translateY(5px) rotate(45deg); }
.burger.on span:nth-child(2) { opacity: 0; }
.burger.on span:nth-child(3) { transform: translateY(-5px) rotate(-45deg); }

@media (max-width: 80rem) {
  .header { padding: .8rem 0; }
  .header.condensed { padding: .4rem 0; }

  .nav {
    position: absolute; top: calc(100% + .6rem); left: 0; right: 0;
    flex-direction: column; align-items: stretch; gap: .2rem;
    padding: .7rem; margin: 0;
    background: color-mix(in srgb, var(--bg) 96%, transparent);
    backdrop-filter: blur(var(--glass-blur)) saturate(160%);
    -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(160%);
    border: 1px solid var(--glass-border);
    border-radius: var(--radius);
    box-shadow: var(--glass-shadow);
    /* 用 grid-template-rows 做展开动画，比 max-height 精确 */
    display: none;
  }
  .nav.open { display: flex; }
  .burger { display: flex; }
  .brand-text { display: none; }
}
</style>
