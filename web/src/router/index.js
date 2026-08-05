import { createRouter, createWebHistory } from 'vue-router'
import NProgress from 'nprogress'
import 'nprogress/nprogress.css'
import { useAuthStore } from '@/stores/auth'
import { guardPendingMutationNavigation } from '@/composables/useRequest'

// 前台页面按需加载，首屏只带首页那一块
const routes = [
  {
    path: '/',
    component: () => import('@/layouts/PublicLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { title: '首页' } },
      { path: 'posts', name: 'posts', component: () => import('@/views/PostsView.vue'), meta: { title: '文章' } },
      { path: 'post/:slug', name: 'post', component: () => import('@/views/PostDetailView.vue') },
      { path: 'moments', name: 'moments', component: () => import('@/views/MomentsView.vue'), meta: { title: '碎碎念' } },
      { path: 'collection', name: 'collection', component: () => import('@/views/CollectionView.vue'), meta: { title: '在追' } },
      { path: 'archive', name: 'archive', component: () => import('@/views/ArchiveView.vue'), meta: { title: '归档' } },
      { path: 'tags', name: 'tags', component: () => import('@/views/TagsView.vue'), meta: { title: '标签' } },
      { path: 'links', name: 'links', component: () => import('@/views/LinksView.vue'), meta: { title: '朋友' } },
      { path: 'about', name: 'about', component: () => import('@/views/AboutView.vue'), meta: { title: '关于' } },
      { path: 'search', name: 'search', component: () => import('@/views/SearchView.vue'), meta: { title: '搜索' } },
    ],
  },
  {
    path: '/admin/login',
    name: 'login',
    component: () => import('@/views/admin/LoginView.vue'),
    meta: { title: '登录' },
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', name: 'admin-dashboard', component: () => import('@/views/admin/DashboardView.vue'), meta: { title: '数据台' } },
      { path: 'posts', name: 'admin-posts', component: () => import('@/views/admin/PostsAdmin.vue'), meta: { title: '文章管理' } },
      { path: 'posts/new', name: 'admin-post-new', component: () => import('@/views/admin/PostEditor.vue'), meta: { title: '写文章' } },
      { path: 'posts/:id/edit', name: 'admin-post-edit', component: () => import('@/views/admin/PostEditor.vue'), meta: { title: '编辑文章' } },
      { path: 'moments', name: 'admin-moments', component: () => import('@/views/admin/MomentsAdmin.vue'), meta: { title: '动态' } },
      { path: 'collection', name: 'admin-collection', component: () => import('@/views/admin/CollectionAdmin.vue'), meta: { title: '在追' } },
      { path: 'music', name: 'admin-music', component: () => import('@/views/admin/MusicAdmin.vue'), meta: { title: '音乐' } },
      { path: 'media', name: 'admin-media', component: () => import('@/views/admin/MediaAdmin.vue'), meta: { title: '媒体库' } },
      { path: 'links', name: 'admin-links', component: () => import('@/views/admin/LinksAdmin.vue'), meta: { title: '友链' } },
      { path: 'comments', name: 'admin-comments', component: () => import('@/views/admin/CommentsAdmin.vue'), meta: { title: '留言' } },
      { path: 'settings', name: 'admin-settings', component: () => import('@/views/admin/SettingsAdmin.vue'), meta: { title: '设置' } },
      { path: 'console', name: 'admin-console', component: () => import('@/views/admin/ConsoleView.vue'), meta: { title: '控制台' } },
    ],
  },
  { path: '/:pathMatch(.*)*', name: 'notfound', component: () => import('@/views/NotFoundView.vue') },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
})

NProgress.configure({ showSpinner: false, trickleSpeed: 120 })

router.beforeEach(guardPendingMutationNavigation)

router.beforeEach(async (to) => {
  NProgress.start()
  if (to.meta.requiresAuth) {
    const auth = useAuthStore()
    // 刷新页面后 store 是空的，先拿本地 token 换一次用户信息
    await auth.restore()
    if (!auth.isLoggedIn) {
      NProgress.done()
      return { name: 'login', query: { redirect: to.fullPath } }
    }
  }
  return true
})

router.afterEach((to) => {
  NProgress.done()
  const base = '不辍'
  document.title = to.meta.title ? `${to.meta.title} · ${base}` : base
})

export default router
