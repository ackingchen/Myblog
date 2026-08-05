<script setup>
defineProps({
  tag: { type: String, default: 'div' },
  lit: { type: Boolean, default: true },   // 顶部那道蓝金高光
  hover: { type: Boolean, default: false },
  padded: { type: [Boolean, String], default: true },
})
</script>

<template>
  <component
    :is="tag"
    class="glass"
    :class="[{ 'glass-lit': lit, hoverable: hover }, padded === true ? 'pad' : padded ? `pad-${padded}` : '']"
  >
    <slot />
  </component>
</template>

<style scoped>
.pad { padding: 1.5rem; }
.pad-sm { padding: 1rem; }
.pad-lg { padding: 2.2rem; }
@media (max-width: 768px) {
  .pad { padding: 1.1rem; }
  .pad-lg { padding: 1.4rem; }
}
</style>
