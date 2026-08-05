import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter, isNavigationFailure, NavigationFailureType } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import * as requestComposables from './useRequest'

const { useRequest } = requestComposables

function deferred() {
  let resolve
  let reject
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

describe('useRequest', () => {
  it('returns the latest result and resolves an older success as undefined', async () => {
    const first = deferred()
    const second = deferred()
    const request = vi.fn((key) => (key === 'first' ? first.promise : second.promise))
    const state = useRequest(request)

    const firstRun = state.run('first')
    const secondRun = state.run('second')
    second.resolve('newest')
    await expect(secondRun).resolves.toBe('newest')
    first.resolve('stale')
    await expect(firstRun).resolves.toBeUndefined()

    expect(state.data.value).toBe('newest')
    expect(state.loading.value).toBe(false)
    expect(state.error.value).toBeNull()
  })

  it('captures and throws the current request error', async () => {
    const failure = new Error('current failed')
    const state = useRequest(() => Promise.reject(failure))

    await expect(state.run()).rejects.toBe(failure)
    expect(state.error.value).toBe(failure)
    expect(state.loading.value).toBe(false)
  })

  it('swallows an older error after a newer request succeeds', async () => {
    const first = deferred()
    const second = deferred()
    const state = useRequest((key) => (key === 'first' ? first.promise : second.promise))
    const firstRun = state.run('first')
    const secondRun = state.run('second')

    second.resolve('newest')
    await secondRun
    first.reject(new Error('late failure'))

    await expect(firstRun).resolves.toBeUndefined()
    expect(state.data.value).toBe('newest')
    expect(state.error.value).toBeNull()
  })

  it('swallows a late error after reset and keeps the reset state', async () => {
    const pending = deferred()
    const state = useRequest(() => pending.promise, 'initial')
    const run = state.run()

    state.reset('reset value')
    pending.reject(new Error('late after reset'))

    await expect(run).resolves.toBeUndefined()
    expect(state.data.value).toBe('reset value')
    expect(state.loading.value).toBe(false)
    expect(state.error.value).toBeNull()
  })

  it('keeps loading true until the newest request settles', async () => {
    const first = deferred()
    const second = deferred()
    const state = useRequest((key) => (key === 'first' ? first.promise : second.promise))
    const firstRun = state.run('first')
    const secondRun = state.run('second')

    first.resolve('old')
    await firstRun
    expect(state.loading.value).toBe(true)

    second.resolve('new')
    await secondRun
    expect(state.loading.value).toBe(false)
  })

  it('invalidates pending work when its component scope is disposed', async () => {
    const pending = deferred()
    let state
    let run
    const Host = defineComponent({
      setup() {
        state = useRequest(() => pending.promise, 'initial')
        run = state.run()
        return {}
      },
      template: '<div />',
    })
    const wrapper = mount(Host)

    wrapper.unmount()
    pending.resolve('after unmount')

    await expect(run).resolves.toBeUndefined()
    expect(state.data.value).toBe('initial')
    expect(state.loading.value).toBe(false)
  })
})

describe('useMutationScope', () => {
  it('blocks SPA route leave globally until the pending mutation settles', async () => {
    expect(requestComposables.hasPendingMutations).toBeDefined()
    expect(requestComposables.guardPendingMutationNavigation).toBeTypeOf('function')
    const Page = defineComponent({ template: '<div />' })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/settings', component: Page },
        { path: '/elsewhere', component: Page },
      ],
    })
    router.beforeEach(requestComposables.guardPendingMutationNavigation)
    await router.push('/settings')
    await router.isReady()

    const pending = deferred()
    const mutation = requestComposables.useMutationScope()
    const run = mutation.run('save', () => pending.promise)
    expect(requestComposables.hasPendingMutations.value).toBe(true)

    const failure = await router.push('/elsewhere')
    expect(isNavigationFailure(failure, NavigationFailureType.aborted)).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe('/settings')

    pending.resolve('saved')
    await run
    expect(requestComposables.hasPendingMutations.value).toBe(false)
    await router.push('/elsewhere')
    expect(router.currentRoute.value.fullPath).toBe('/elsewhere')
  })

  it('runs only one operation at a time and exposes its pending operation', async () => {
    expect(requestComposables.useMutationScope).toBeTypeOf('function')
    const pending = deferred()
    const ignoredRequest = vi.fn()
    let state
    let stateCheck
    const Host = defineComponent({
      setup() {
        state = requestComposables.useMutationScope()
        return {}
      },
      template: '<div />',
    })
    const wrapper = mount(Host)

    const run = state.run('save', (isCurrent) => {
      stateCheck = isCurrent
      return pending.promise
    })
    expect(state.pending.value).toBe(true)
    expect(state.operation.value).toBe('save')
    await expect(state.run('delete', ignoredRequest)).resolves.toBeUndefined()
    expect(ignoredRequest).not.toHaveBeenCalled()

    pending.resolve('saved')
    await expect(run).resolves.toBe('saved')
    expect(state.pending.value).toBe(false)
    expect(state.operation.value).toBe('')
    expect(stateCheck()).toBe(false)
    wrapper.unmount()
  })

  it('invalidates pending mutation work when its component scope is disposed', async () => {
    expect(requestComposables.useMutationScope).toBeTypeOf('function')
    const pending = deferred()
    let state
    let run
    const Host = defineComponent({
      setup() {
        state = requestComposables.useMutationScope()
        run = state.run('save', () => pending.promise)
        return {}
      },
      template: '<div />',
    })
    const wrapper = mount(Host)

    wrapper.unmount()
    expect(requestComposables.hasPendingMutations.value).toBe(true)
    pending.reject(new Error('late mutation failure'))

    await expect(run).resolves.toBeUndefined()
    expect(requestComposables.hasPendingMutations.value).toBe(false)
    expect(state.pending.value).toBe(false)
    expect(state.operation.value).toBe('')
  })

  it('provides a scope check for guarded work between mutation stages', async () => {
    const pending = deferred()
    let isCurrent
    let state
    const Host = defineComponent({
      setup() {
        state = requestComposables.useMutationScope()
        return {}
      },
      template: '<div />',
    })
    const wrapper = mount(Host)
    const run = state.run('save', (current) => {
      isCurrent = current
      return pending.promise
    })

    expect(isCurrent).toBeTypeOf('function')
    expect(isCurrent()).toBe(true)
    wrapper.unmount()
    expect(isCurrent()).toBe(false)
    pending.resolve('late')
    await expect(run).resolves.toBeUndefined()
  })
})
