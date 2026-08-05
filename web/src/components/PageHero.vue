<script setup>
defineProps({
  eyebrow: { type: String, default: '' },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  align: { type: String, default: 'center' },
  titleId: { type: String, default: '' },
})
</script>

<template>
  <header class="page-hero" :class="`page-hero--${align}`">
    <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
    <h1 :id="titleId || undefined" class="text-gradient">{{ title }}</h1>
    <p v-if="description" class="page-hero__description">{{ description }}</p>
    <div v-if="$slots.actions" class="page-hero__actions">
      <slot name="actions" />
    </div>
    <slot />
  </header>
</template>

<style scoped>
.page-hero {
  width: min(100%, 52rem);
  margin-inline: auto;
  padding: 2.5rem 0 2rem;
  text-align: center;
}
.page-hero--left { margin-inline: 0; text-align: left; }
.page-hero .eyebrow { margin: 0 0 .5rem; }
.page-hero h1 { font-size: clamp(2rem, 9vw, 3.25rem); }
.page-hero__description {
  max-width: 62ch;
  margin: .75rem auto 0;
  color: var(--ink-3);
  font-size: .95rem;
}
.page-hero--left .page-hero__description { margin-inline: 0; }
.page-hero__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: .75rem;
  margin-top: 1.25rem;
}
.page-hero--left .page-hero__actions { justify-content: flex-start; }

@media (min-width: 768px) {
  .page-hero { padding-block: 3.5rem 2.5rem; }
}
</style>
