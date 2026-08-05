<script setup>
defineProps({
  eyebrow: { type: String, default: 'ADMIN STUDIO' },
  title: { type: String, required: true },
  description: { type: String, default: '' },
})
</script>

<template>
  <header class="admin-page-header">
    <div class="admin-page-header__copy">
      <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
      <h1>{{ title }}</h1>
      <p v-if="description" class="admin-page-header__description">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="admin-page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped>
.admin-page-header {
  display: grid;
  gap: 1rem;
  min-width: 0;
  margin-bottom: clamp(1.25rem, 4vw, 2rem);
}
.admin-page-header__copy { min-width: 0; }
.admin-page-header .eyebrow { margin: 0 0 .35rem; }
.admin-page-header h1 {
  overflow-wrap: anywhere;
  font-size: clamp(1.8rem, 8vw, 3rem);
}
.admin-page-header__description {
  max-width: 62ch;
  margin: .55rem 0 0;
  color: var(--ink-3);
  font-size: .95rem;
}
.admin-page-header__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .65rem;
}

@media (min-width: 48rem) {
  .admin-page-header {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
  }
  .admin-page-header__actions { justify-content: flex-end; }
}
</style>
