<script setup>
import { onMounted } from 'vue'
import NoticeStack from '@/components/NoticeStack.vue'
import summerPoster from '@/assets/miku-summer.jpg'
import summerWallpaper from '@/assets/summer-anime-girl.mp4'
import { useSiteStore } from '@/stores/site'

const site = useSiteStore()
// 主题要在首屏渲染前定下来，否则会闪一下白底
site.initTheme()
onMounted(() => site.load())
</script>

<template>
  <div class="aurora" aria-hidden="true">
    <video
      class="aurora__video"
      autoplay
      muted
      loop
      playsinline
      preload="metadata"
      :poster="summerPoster"
    >
      <source :src="summerWallpaper" type="video/mp4" />
    </video>
  </div>
  <RouterView />
  <NoticeStack />
</template>
