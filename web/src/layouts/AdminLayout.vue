<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isNavigationFailure, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const drawerOpen = ref(false)
const desktop = ref(false)
const loggingOut = ref(false)
const menuButton = ref(null)
const sidebar = ref(null)
const mainContent = ref(null)
let desktopQuery = null

const navigation = [
  { to: { name: 'admin-dashboard' }, label: '仪表盘', mark: '◈' },
  { to: { name: 'admin-posts' }, label: '文章', mark: '文' },
  { to: { name: 'admin-moments' }, label: '动态', mark: '动' },
  { to: { name: 'admin-collection' }, label: '在追', mark: '追' },
  { to: { name: 'admin-music' }, label: '音乐', mark: '♫' },
  { to: { name: 'admin-media' }, label: '媒体', mark: '图' },
  { to: { name: 'admin-links' }, label: '友链', mark: '链' },
  { to: { name: 'admin-comments' }, label: '留言', mark: '言' },
  { to: { name: 'admin-settings' }, label: '设置', mark: '设' },
  { to: { name: 'admin-console' }, label: '控制台', mark: '终' },
]

const drawerVisible = computed(() => desktop.value || drawerOpen.value)
const mobileDrawerOpen = computed(() => drawerOpen.value && !desktop.value)
const currentUser = computed(() => (
  auth.user?.nickname || auth.user?.username || '管理员'
))

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function drawerFocusables() {
  return sidebar.value ? [...sidebar.value.querySelectorAll(focusableSelector)] : []
}

function syncBodyLock() {
  document.body.classList.toggle('admin-drawer-open', drawerOpen.value && !desktop.value)
}

async function openDrawer() {
  if (desktop.value) return
  drawerOpen.value = true
  await nextTick()
  ;(sidebar.value?.querySelector('nav a') || drawerFocusables()[0])?.focus()
}

async function closeDrawer(restoreFocus = false) {
  if (!drawerOpen.value) return
  drawerOpen.value = false
  if (restoreFocus) {
    await nextTick()
    menuButton.value?.focus()
  }
}

function toggleDrawer() {
  if (drawerOpen.value) closeDrawer(true)
  else openDrawer()
}

function handleKeydown(event) {
  if (!drawerOpen.value || desktop.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closeDrawer(true)
    return
  }
  if (event.key !== 'Tab') return

  const focusable = drawerFocusables()
  if (!focusable.length) {
    event.preventDefault()
    sidebar.value?.focus()
    return
  }
  const first = focusable[0]
  const last = focusable.at(-1)
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function handleDesktopChange(event) {
  desktop.value = event.matches
  if (event.matches) drawerOpen.value = false
}

async function logout() {
  if (loggingOut.value) return
  loggingOut.value = true
  try {
    const failure = await router.replace({ name: 'login' })
    if (isNavigationFailure(failure)) return
    drawerOpen.value = false
    auth.logout()
  } finally {
    loggingOut.value = false
  }
}

watch(drawerOpen, syncBodyLock)
watch(() => route.fullPath, async () => {
  await closeDrawer(false)
  await nextTick()
  mainContent.value?.focus()
})

onMounted(() => {
  desktopQuery = window.matchMedia?.('(min-width: 64rem)') || null
  if (desktopQuery) {
    desktop.value = desktopQuery.matches
    if (desktopQuery.addEventListener) desktopQuery.addEventListener('change', handleDesktopChange)
    else desktopQuery.addListener?.(handleDesktopChange)
  }
  window.addEventListener('keydown', handleKeydown)
  syncBodyLock()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  if (desktopQuery?.removeEventListener) desktopQuery.removeEventListener('change', handleDesktopChange)
  else desktopQuery?.removeListener?.(handleDesktopChange)
  document.body.classList.remove('admin-drawer-open')
})
</script>

<template>
  <a class="skip-link" href="#admin-main">跳到主内容</a>

  <div class="admin-shell">
    <header class="admin-mobile-bar glass-soft" :inert="mobileDrawerOpen ? '' : undefined">
      <button
        ref="menuButton"
        type="button"
        class="admin-menu-button"
        data-action="toggle-admin-drawer"
        aria-controls="admin-sidebar"
        :aria-expanded="String(drawerOpen)"
        @click="toggleDrawer"
      >
        <span class="admin-menu-button__icon" aria-hidden="true"><i></i><i></i><i></i></span>
        <span>后台导航</span>
      </button>
      <RouterLink class="admin-mobile-brand" :to="{ name: 'admin-dashboard' }">不辍·编辑部</RouterLink>
    </header>

    <Transition name="admin-backdrop">
      <button
        v-if="mobileDrawerOpen"
        type="button"
        class="admin-drawer-backdrop"
        data-action="close-admin-drawer"
        aria-label="关闭后台导航"
        @click="closeDrawer(true)"
      ></button>
    </Transition>

    <div class="admin-layout">
      <aside
        id="admin-sidebar"
        ref="sidebar"
        class="admin-sidebar glass glass-lit"
        :class="{ 'is-open': drawerOpen }"
        :role="mobileDrawerOpen ? 'dialog' : undefined"
        :aria-modal="mobileDrawerOpen ? 'true' : undefined"
        :aria-label="mobileDrawerOpen ? '后台导航' : undefined"
        :aria-hidden="drawerVisible ? undefined : 'true'"
        :inert="drawerVisible ? undefined : ''"
        tabindex="-1"
      >
        <div class="admin-sidebar__brand">
          <RouterLink :to="{ name: 'admin-dashboard' }" @click="closeDrawer(false)">
            <span class="admin-sidebar__seal" aria-hidden="true">辍</span>
            <span><strong>不辍</strong><small>BLUE &amp; GOLD STUDIO</small></span>
          </RouterLink>
        </div>

        <nav aria-label="后台导航">
          <RouterLink
            v-for="item in navigation"
            :key="item.label"
            :to="item.to"
            @click="closeDrawer(false)"
          >
            <span class="admin-nav-mark" aria-hidden="true">{{ item.mark }}</span>
            <span>{{ item.label }}</span>
          </RouterLink>
        </nav>

        <footer class="admin-sidebar__footer">
          <div class="admin-user">
            <span class="admin-user__avatar" aria-hidden="true">{{ currentUser.slice(0, 1) }}</span>
            <span><small>当前用户</small><strong>{{ currentUser }}</strong></span>
          </div>
          <div class="admin-sidebar__utilities">
            <a href="/" target="_blank" rel="noopener">查看站点 <span aria-hidden="true">↗</span></a>
            <button type="button" data-action="logout" :disabled="loggingOut" @click="logout">
              {{ loggingOut ? '退出中…' : '退出登录' }}
            </button>
          </div>
        </footer>
      </aside>

      <main
        id="admin-main"
        ref="mainContent"
        class="admin-main"
        tabindex="-1"
        :inert="mobileDrawerOpen ? '' : undefined"
      >
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  min-width: 0;
  min-height: 100vh;
  overflow-x: clip;
}
.admin-mobile-bar {
  position: sticky;
  z-index: 120;
  top: .55rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
  width: calc(100% - 1.1rem);
  min-height: 3.5rem;
  margin: .55rem auto 0;
  padding: .35rem .45rem;
  border-radius: 999px;
}
.admin-menu-button {
  display: inline-flex;
  align-items: center;
  gap: .55rem;
  min-height: 2.75rem;
  padding: .45rem .75rem;
  border-radius: 999px;
  color: var(--ink-2);
  font-size: .875rem;
  font-weight: 800;
}
.admin-menu-button__icon { display: grid; gap: .22rem; width: 1rem; }
.admin-menu-button__icon i { display: block; height: 2px; border-radius: 99px; background: var(--blue-500); }
.admin-mobile-brand {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  min-height: 2.75rem;
  padding-right: .65rem;
  overflow: hidden;
  color: var(--blue-600);
  font-family: var(--font-serif);
  font-weight: 800;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
}
.admin-sidebar {
  position: fixed;
  z-index: 160;
  inset: .75rem auto .75rem .75rem;
  display: flex;
  flex-direction: column;
  width: min(19rem, calc(100vw - 1.5rem));
  min-width: 0;
  padding: 1rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  transform: translateX(calc(-100% - 1.5rem));
  transition: transform .28s var(--ease-out);
}
.admin-sidebar.is-open { transform: translateX(0); }
.admin-sidebar__brand { padding: .25rem .3rem 1rem; border-bottom: 1px solid var(--line); }
.admin-sidebar__brand a { display: flex; align-items: center; gap: .75rem; min-height: 3rem; }
.admin-sidebar__brand a > span:last-child { display: grid; min-width: 0; }
.admin-sidebar__brand strong { font-family: var(--font-serif); font-size: 1.25rem; }
.admin-sidebar__brand small { color: var(--ink-3); font-size: .65rem; letter-spacing: .12em; }
.admin-sidebar__seal,
.admin-user__avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: .9rem;
  background: linear-gradient(145deg, var(--blue-400), var(--blue-700));
  color: #fff;
  box-shadow: 0 .4rem 1rem -.5rem rgba(43, 131, 240, .8);
  font-family: var(--font-serif);
  font-weight: 900;
}
.admin-sidebar nav { display: grid; gap: .25rem; padding: 1rem 0; }
.admin-sidebar nav a {
  display: flex;
  align-items: center;
  gap: .7rem;
  min-height: 2.75rem;
  padding: .45rem .6rem;
  border-radius: .8rem;
  color: var(--ink-2);
  font-size: .9rem;
  font-weight: 700;
  transition: color .2s, background .2s, transform .2s;
}
.admin-sidebar nav a:hover { transform: translateX(.15rem); background: var(--line-soft); color: var(--blue-600); }
.admin-sidebar nav a.router-link-exact-active {
  background: linear-gradient(120deg, var(--blue-100), color-mix(in srgb, var(--gold-100) 70%, transparent));
  color: var(--blue-700);
}
.admin-nav-mark {
  display: grid;
  place-items: center;
  flex: none;
  width: 2rem;
  height: 2rem;
  border-radius: .65rem;
  background: var(--glass-bg-2);
  color: var(--blue-500);
  font-size: .8rem;
  font-weight: 900;
}
.admin-sidebar__footer { display: grid; gap: .75rem; margin-top: auto; padding-top: 1rem; border-top: 1px solid var(--line); }
.admin-user { display: flex; align-items: center; gap: .65rem; min-width: 0; }
.admin-user__avatar { width: 2.6rem; height: 2.6rem; border-radius: 50%; background: linear-gradient(145deg, var(--gold-300), var(--gold-500)); color: #2b1e02; }
.admin-user > span:last-child { display: grid; min-width: 0; }
.admin-user small { color: var(--ink-3); font-size: .72rem; }
.admin-user strong { overflow: hidden; font-size: .9rem; text-overflow: ellipsis; white-space: nowrap; }
.admin-sidebar__utilities { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
.admin-sidebar__utilities :is(a, button) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.75rem;
  padding: .4rem .55rem;
  border: 1px solid var(--line);
  border-radius: .75rem;
  color: var(--ink-3);
  font-size: .8rem;
  font-weight: 700;
}
.admin-sidebar__utilities :is(a, button):hover { border-color: var(--blue-300); color: var(--blue-600); }
.admin-main {
  min-width: 0;
  width: 100%;
  padding: 1.25rem .8rem 3rem;
}
.admin-drawer-backdrop {
  position: fixed;
  z-index: 150;
  inset: 0;
  width: 100%;
  height: 100%;
  background: rgba(7, 13, 26, .54);
  backdrop-filter: blur(.25rem);
  cursor: default;
}
.admin-backdrop-enter-active, .admin-backdrop-leave-active { transition: opacity .2s; }
.admin-backdrop-enter-from, .admin-backdrop-leave-to { opacity: 0; }

@media (min-width: 48rem) {
  .admin-main { padding: 1.75rem 1.5rem 4rem; }
}

@media (min-width: 64rem) {
  .admin-mobile-bar { display: none; }
  .admin-layout {
    grid-template-columns: 17rem minmax(0, 1fr);
    gap: 1rem;
    width: min(100% - 2rem, 96rem);
    margin-inline: auto;
    padding-block: 1rem;
  }
  .admin-sidebar {
    position: sticky;
    z-index: 20;
    inset: auto;
    top: 1rem;
    width: 17rem;
    height: calc(100vh - 2rem);
    transform: none;
  }
  .admin-main { padding: 1rem 1rem 4rem; }
}
</style>

<style>
body.admin-drawer-open { overflow: hidden; }
</style>
