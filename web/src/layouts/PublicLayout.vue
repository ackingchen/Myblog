<script setup>
import { onMounted } from 'vue'
import AppHeader from '@/components/AppHeader.vue'
import AppFooter from '@/components/AppFooter.vue'
import MusicPlayer from '@/components/MusicPlayer.vue'
import BackTop from '@/components/BackTop.vue'
import { useSiteStore } from '@/stores/site'
import { useAuthStore } from '@/stores/auth'

const site = useSiteStore()
const auth = useAuthStore()

onMounted(() => {
  site.load()
  // 有本地 token 就顺手换回用户信息，头部才知道要不要显示后台入口
  auth.restore()
})
</script>

<template>
  <a class="skip-link" href="#main">跳到正文</a>
  <AppHeader />
  <main id="main">
    <RouterView />
  </main>
  <AppFooter />
  <MusicPlayer />
  <BackTop />
</template>

<style scoped>
main { min-height: 60vh; }
</style>
