<script setup>
defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], default: 0 },
  detail: { type: String, default: '' },
  tone: {
    type: String,
    default: 'blue',
    validator: (value) => ['blue', 'gold', 'mint', 'lilac', 'coral'].includes(value),
  },
})
</script>

<template>
  <article class="admin-stat glass glass-lit" :class="`admin-stat--${tone}`">
    <p class="admin-stat__label">{{ label }}</p>
    <strong class="admin-stat__value">{{ value }}</strong>
    <p v-if="detail" class="admin-stat__detail">{{ detail }}</p>
  </article>
</template>

<style scoped>
.admin-stat {
  display: grid;
  align-content: start;
  gap: .35rem;
  min-width: 0;
  min-height: 8.75rem;
  padding: 1rem;
  overflow: hidden;
}
.admin-stat::after {
  content: "";
  position: absolute;
  right: -2.3rem;
  bottom: -2.9rem;
  width: 7rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--tile-glow, var(--blue-300));
  filter: blur(1.35rem);
  opacity: .22;
  pointer-events: none;
}
.admin-stat--gold { --tile-glow: var(--gold-400); }
.admin-stat--mint { --tile-glow: var(--mint); }
.admin-stat--lilac { --tile-glow: var(--lilac); }
.admin-stat--coral { --tile-glow: var(--coral); }
.admin-stat__label,
.admin-stat__detail { margin: 0; }
.admin-stat__label {
  color: var(--ink-3);
  font-size: .875rem;
  font-weight: 700;
}
.admin-stat__value {
  min-width: 0;
  overflow: hidden;
  color: var(--ink);
  font-family: var(--font-serif);
  font-size: clamp(1.75rem, 8vw, 2.65rem);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  text-overflow: ellipsis;
}
.admin-stat__detail {
  color: var(--ink-3);
  font-size: .875rem;
  line-height: 1.55;
}

@media (min-width: 48rem) {
  .admin-stat { padding: 1.15rem; }
}
</style>
