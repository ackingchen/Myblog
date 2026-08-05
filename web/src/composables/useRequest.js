import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'

const globalPendingMutationCount = ref(0)

export const hasPendingMutations = computed(() => globalPendingMutationCount.value > 0)

export function guardPendingMutationNavigation() {
  return hasPendingMutations.value ? false : true
}

/**
 * Tracks one logical request stream.
 *
 * Contract: only the newest run may publish or return a value. A run made stale
 * by a newer run, reset, or scope disposal always resolves to `undefined`, even
 * when its underlying promise rejects. The newest rejection is still rethrown.
 */
export function useRequest(request, initialData = null) {
  if (typeof request !== 'function') {
    throw new TypeError('useRequest requires a request function')
  }

  const data = ref(initialData)
  const loading = ref(false)
  const error = ref(null)
  let sequence = 0
  let disposed = false

  const isCurrent = (requestSequence) => !disposed && requestSequence === sequence

  async function run(...args) {
    if (disposed) return undefined
    const requestSequence = ++sequence
    loading.value = true
    error.value = null

    try {
      const result = await request(...args)
      if (!isCurrent(requestSequence)) return undefined
      data.value = result
      return result
    } catch (cause) {
      if (!isCurrent(requestSequence)) return undefined
      error.value = cause
      throw cause
    } finally {
      if (isCurrent(requestSequence)) loading.value = false
    }
  }

  function reset(nextData = initialData) {
    sequence += 1
    data.value = nextData
    loading.value = false
    error.value = null
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      sequence += 1
      loading.value = false
    })
  }

  return { data, loading, error, run, reset }
}

/**
 * Serializes page-scoped mutations and invalidates late completions on dispose.
 * A stale success or failure resolves to `undefined`, matching useRequest.
 */
export function useMutationScope() {
  const pending = ref(false)
  const operation = ref('')
  let sequence = 0
  let disposed = false

  const isCurrent = (mutationSequence) => !disposed && pending.value && mutationSequence === sequence

  async function run(name, request) {
    if (typeof request !== 'function') {
      throw new TypeError('useMutationScope.run requires a request function')
    }
    if (disposed || pending.value) return undefined

    const mutationSequence = ++sequence
    globalPendingMutationCount.value += 1
    pending.value = true
    operation.value = String(name || '')

    try {
      const result = await request(() => isCurrent(mutationSequence))
      if (!isCurrent(mutationSequence)) return undefined
      return result
    } catch (cause) {
      if (!isCurrent(mutationSequence)) return undefined
      throw cause
    } finally {
      globalPendingMutationCount.value = Math.max(0, globalPendingMutationCount.value - 1)
      if (isCurrent(mutationSequence)) {
        pending.value = false
        operation.value = ''
      }
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      sequence += 1
      pending.value = false
      operation.value = ''
    })
  }

  return { pending, operation, run }
}
