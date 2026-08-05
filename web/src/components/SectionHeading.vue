<script setup>
defineProps({
  number: { type: String, default: '' },
  eyebrow: { type: String, default: '' },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  titleId: { type: String, default: '' },
})
</script>

<template>
  <header class="section-heading">
    <div class="section-heading__title">
      <span v-if="number" class="section-heading__number" aria-hidden="true">{{ number }}</span>
      <div>
        <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
        <h2 :id="titleId || undefined">{{ title }}</h2>
      </div>
    </div>
    <p v-if="description" class="section-heading__description">{{ description }}</p>
    <div v-if="$slots.actions" class="section-heading__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.section-heading {
  display: grid;
  gap: .75rem;
  align-items: end;
  margin-bottom: 1.25rem;
  padding: .25rem 0;
}
.section-heading__title {
  display: flex;
  align-items: flex-start;
  gap: .75rem;
  min-width: 0;
}
.section-heading__number {
  color: var(--gold-600);
  font-family: var(--font-serif);
  font-size: 1.1rem;
  line-height: 1.2;
}
.section-heading .eyebrow { margin: 0 0 .25rem; }
.section-heading h2 { font-family: var(--font-serif); font-size: clamp(1.5rem, 5vw, 2.2rem); }
.section-heading__description {
  max-width: 54ch;
  margin: 0;
  color: var(--ink-3);
  font-size: .9rem;
}
.section-heading__actions { display: flex; flex-wrap: wrap; gap: .65rem; }
@media (min-width: 48rem) {
  .section-heading { grid-template-columns: minmax(0, 1fr) auto; }
  .section-heading__description { grid-column: 1; }
  .section-heading__actions { grid-column: 2; grid-row: 1 / span 2; justify-content: flex-end; }
}
</style>
