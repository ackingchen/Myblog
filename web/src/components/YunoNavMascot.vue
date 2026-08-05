<script setup>
import yunoSpritesheet from '@/assets/yuno-spritesheet.webp'

defineProps({
  mode: { type: String, default: 'idle' },
  x: { type: Number, default: 0 },
})
</script>

<template>
  <div
    class="nav-yuno"
    :class="`nav-yuno--${mode}`"
    :style="{ left: `${x}px` }"
    aria-hidden="true"
    data-yuno-mascot
  >
    <img
      class="nav-yuno__sheet"
      :src="yunoSpritesheet"
      alt=""
      draggable="false"
      decoding="async"
    >
  </div>
</template>

<style scoped>
.nav-yuno {
  position: absolute;
  bottom: calc(100% - .28rem);
  z-index: 3;
  width: 3.15rem;
  aspect-ratio: 192 / 208;
  overflow: hidden;
  pointer-events: none;
  transform: translateX(-50%);
  transition: left .58s var(--ease-spring);
  will-change: left, transform;
}

.nav-yuno__sheet {
  position: absolute;
  inset: 0 auto auto 0;
  width: 800%;
  max-width: none;
  height: auto;
  user-select: none;
  transform: translate(0, var(--yuno-row-offset));
}

.nav-yuno--idle { --yuno-row-offset: 0%; }
.nav-yuno--walk-right { --yuno-row-offset: -9.090909%; }
.nav-yuno--walk-left { --yuno-row-offset: -18.181818%; }
.nav-yuno--dance { --yuno-row-offset: -36.363636%; }

.nav-yuno--idle .nav-yuno__sheet {
  animation: yuno-cycle-6 1.1s steps(6) infinite;
}

.nav-yuno--walk-right .nav-yuno__sheet,
.nav-yuno--walk-left .nav-yuno__sheet {
  animation: yuno-cycle-8 1.08s steps(8) infinite;
}

.nav-yuno--dance {
  animation: yuno-dance .48s ease-in-out infinite alternate;
}
.nav-yuno--dance .nav-yuno__sheet {
  animation: yuno-cycle-5 .84s steps(5) infinite;
}

.nav-yuno--walk-right { animation: yuno-walk-right .2s ease-in-out infinite alternate; }
.nav-yuno--walk-left { animation: yuno-walk-left .2s ease-in-out infinite alternate; }

@keyframes yuno-cycle-8 {
  from { transform: translate(0, var(--yuno-row-offset)); }
  to { transform: translate(-100%, var(--yuno-row-offset)); }
}

@keyframes yuno-cycle-6 {
  from { transform: translate(0, var(--yuno-row-offset)); }
  to { transform: translate(-75%, var(--yuno-row-offset)); }
}

@keyframes yuno-cycle-5 {
  from { transform: translate(0, var(--yuno-row-offset)); }
  to { transform: translate(-62.5%, var(--yuno-row-offset)); }
}

@keyframes yuno-dance {
  from { transform: translateX(-50%) translateY(0) rotate(-3deg); }
  to { transform: translateX(-50%) translateY(-.2rem) rotate(3deg); }
}

@keyframes yuno-walk-right {
  from { transform: translateX(-50%) translateY(0) rotate(-2deg); }
  to { transform: translateX(-50%) translate(.12rem, -.08rem) rotate(2deg); }
}

@keyframes yuno-walk-left {
  from { transform: translateX(-50%) translateY(0) rotate(2deg); }
  to { transform: translateX(-50%) translate(-.12rem, -.08rem) rotate(-2deg); }
}

@media (max-width: 80rem) {
  .nav-yuno { display: none; }
}
</style>
