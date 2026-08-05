<script setup>
import { computed } from 'vue'
import { useWindowScroll, usePreferredReducedMotion } from '@vueuse/core'

const { y } = useWindowScroll()
const motion = usePreferredReducedMotion()
const show = computed(() => y.value > 500)

function up() {
  window.scrollTo({ top: 0, behavior: motion.value === 'reduce' ? 'auto' : 'smooth' })
}
</script>

<template>
  <Transition name="pop">
    <button v-if="show" class="back-top glass" title="回到顶部" aria-label="回到顶部" @click="up">↑</button>
  </Transition>
</template>

<style scoped>
.back-top {
  position: fixed; right: 1.2rem; bottom: 6.5rem; z-index: 89;
  width: 2.75rem; height: 2.75rem;
  display: grid; place-items: center;
  border-radius: 50%; font-size: 1rem; color: var(--blue-500);
  transition: transform .28s var(--ease-spring), color .2s;
}
.back-top:hover { transform: translateY(-4px); color: var(--gold-500); }

.pop-enter-active, .pop-leave-active { transition: opacity .25s, transform .25s var(--ease-spring); }
.pop-enter-from, .pop-leave-to { opacity: 0; transform: translateY(12px) scale(.85); }

@media (max-width: 768px) { .back-top { bottom: 5.2rem; right: .8rem; } }
</style>
