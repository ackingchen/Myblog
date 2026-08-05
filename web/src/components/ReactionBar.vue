<script setup>
import { computed, ref, watch } from 'vue'
import { api } from '@/api'
import { useNoticesStore } from '@/stores/notices'
import {
  REACTION_KINDS,
  canReact,
  getReactedKinds,
  markReacted,
} from '@/utils/reactions'

const props = defineProps({
  slug: { type: String, required: true },
  counts: { type: Object, default: () => ({}) },
  storage: { type: Object, default: null },
})

const notices = useNoticesStore()
const localCounts = ref({})
const reactedKinds = ref(new Set())
const pendingKeys = ref(new Set())
const feedback = ref('')
const feedbackIsError = ref(false)

const storage = computed(() => {
  if (props.storage) return props.storage
  try { return window.localStorage } catch { return null }
})

function normalizedCounts(value) {
  return Object.fromEntries(REACTION_KINDS.map((kind) => {
    const count = Number(value?.[kind])
    return [kind, Number.isFinite(count) && count > 0 ? Math.floor(count) : 0]
  }))
}

function requestKey(slug) {
  return String(slug)
}

function isPending() {
  return pendingKeys.value.has(requestKey(props.slug))
}

function setPending(key, pending) {
  const next = new Set(pendingKeys.value)
  pending ? next.add(key) : next.delete(key)
  pendingKeys.value = next
}

function setReacted(kind) {
  reactedKinds.value = new Set([...reactedKinds.value, kind])
}

function say(message, isError = false) {
  feedback.value = message
  feedbackIsError.value = isError
}

async function react(kind) {
  const slug = props.slug
  const key = requestKey(slug)
  if (pendingKeys.value.has(key)) return

  if (reactedKinds.value.has(kind) || !canReact(slug, kind, storage.value)) {
    setReacted(kind)
    say('你已经表过态啦。')
    return
  }

  setPending(key, true)
  say('')
  try {
    const response = await api.react(slug, kind)
    const persisted = markReacted(slug, kind, storage.value)
    if (props.slug !== slug) return

    localCounts.value = normalizedCounts(response)
    setReacted(kind)
    const message = persisted
      ? '反应已送达，谢谢你的表态。'
      : '反应已送达，但浏览器未能保存本地记录。'
    say(message, !persisted)
    persisted ? notices.success(message) : notices.error(message)
  } catch (error) {
    if (props.slug !== slug) return
    const message = error?.message || '反应没能提交，请稍后再试。'
    say(message, true)
    notices.error(message)
  } finally {
    setPending(key, false)
  }
}

watch(
  () => props.counts,
  (counts) => { localCounts.value = normalizedCounts(counts) },
  { immediate: true, deep: true },
)

watch(
  () => props.slug,
  (slug) => {
    reactedKinds.value = new Set(getReactedKinds(slug, storage.value))
    feedback.value = ''
    feedbackIsError.value = false
  },
  { immediate: true },
)
</script>

<template>
  <section class="reaction-bar glass-soft" aria-labelledby="reaction-title">
    <div>
      <p class="eyebrow">AFTER READING</p>
      <h2 id="reaction-title">读完了？留个反应</h2>
    </div>
    <div class="reaction-bar__row">
      <button
        v-for="kind in REACTION_KINDS"
        :key="kind"
        type="button"
        class="reaction-bar__button"
        :class="{ 'reaction-bar__button--reacted': reactedKinds.has(kind) }"
        :data-kind="kind"
        :disabled="isPending()"
        :aria-pressed="reactedKinds.has(kind) ? 'true' : 'false'"
        :aria-label="`${kind}，${localCounts[kind] || 0} 次反应`"
        @click="react(kind)"
      >
        <span class="reaction-bar__emoji" aria-hidden="true">{{ kind }}</span>
        <span data-count>{{ localCounts[kind] || 0 }}</span>
      </button>
    </div>
    <p
      v-if="feedback"
      class="reaction-bar__feedback"
      :role="feedbackIsError ? 'alert' : 'status'"
      aria-live="polite"
    >{{ feedback }}</p>
  </section>
</template>

<style scoped>
.reaction-bar {
  display: grid;
  gap: 1rem;
  padding: 1.1rem;
  text-align: center;
}
.reaction-bar .eyebrow { margin: 0 0 .2rem; font-size: .72rem; }
.reaction-bar h2 { font-size: 1.05rem; }
.reaction-bar__row { display: flex; flex-wrap: wrap; justify-content: center; gap: .55rem; }
.reaction-bar__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .45rem;
  min-width: 4.25rem;
  min-height: 2.75rem;
  padding: .45rem .75rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--glass-bg-2);
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
  transition: transform .2s var(--ease-spring), border-color .2s, background .2s;
}
.reaction-bar__button:hover { transform: translateY(-2px); border-color: var(--gold-300); }
.reaction-bar__button--reacted {
  border-color: var(--gold-300);
  background: linear-gradient(135deg, var(--gold-100), var(--blue-50));
  color: var(--ink);
}
.reaction-bar__button:disabled { cursor: progress; opacity: .6; transform: none; }
.reaction-bar__emoji { font-size: 1.25rem; line-height: 1; }
.reaction-bar__feedback { margin: 0; color: var(--ink-3); font-size: .875rem; }
.reaction-bar__feedback[role="alert"] { color: var(--coral); }

@media (min-width: 48rem) {
  .reaction-bar { padding: 1.4rem; }
}
</style>
