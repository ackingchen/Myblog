import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ModalDialog from './ModalDialog.vue'

const mountedWrappers = []

function trackMount(component) {
  const wrapper = mount(component, { attachTo: document.body })
  mountedWrappers.push(wrapper)
  return wrapper
}

function singleDialogHost() {
  return defineComponent({
    components: { ModalDialog },
    setup() {
      const open = ref(false)
      const showDialog = ref(true)
      return { open, showDialog }
    },
    template: `
      <main class="app-content">
        <button id="dialog-trigger" type="button" @click="open = true">打开对话框</button>
      </main>
      <ModalDialog v-if="showDialog" v-model="open" title="确认操作">
        <button id="initial-action" type="button" autofocus>确认</button>
        <a id="last-action" href="/help">帮助</a>
      </ModalDialog>
    `,
  })
}

async function openSingleDialog(wrapper) {
  const trigger = wrapper.get('#dialog-trigger')
  trigger.element.focus()
  await trigger.trigger('click')
  await nextTick()
  await nextTick()
  return document.body.querySelector('.modal-backdrop')
}

function bodyChildContaining(selector) {
  return [...document.body.children].find((element) => element.querySelector(selector))
}

beforeEach(() => {
  document.body.innerHTML = ''
  document.body.style.cssText = ''
})

afterEach(() => {
  while (mountedWrappers.length) mountedWrappers.pop().unmount()
  document.body.innerHTML = ''
  document.body.style.cssText = ''
})

describe('ModalDialog', () => {
  it('blocks close button, backdrop and Escape while a pending action locks the dialog', async () => {
    const Host = defineComponent({
      components: { ModalDialog },
      setup() {
        const open = ref(true)
        const locked = ref(true)
        return { open, locked }
      },
      template: `
        <ModalDialog v-model="open" title="正在提交" :locked="locked">
          <p>请求尚未结束</p>
        </ModalDialog>
      `,
    })
    const wrapper = trackMount(Host)
    await nextTick()
    await nextTick()

    const closeButton = document.body.querySelector('button[aria-label="关闭对话框"]')
    const backdrop = document.body.querySelector('.modal-backdrop')
    expect(closeButton.disabled).toBe(true)

    closeButton.click()
    backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await nextTick()

    expect(wrapper.vm.open).toBe(true)

    wrapper.vm.locked = false
    await nextTick()
    expect(closeButton.disabled).toBe(false)
    closeButton.click()
    await nextTick()
    expect(wrapper.vm.open).toBe(false)
  })

  it('teleports to body, isolates the background and restores focus and scroll through v-model', async () => {
    document.body.style.overflow = 'clip'
    const wrapper = trackMount(singleDialogHost())
    const backgroundRoot = bodyChildContaining('#dialog-trigger')
    backgroundRoot.setAttribute('aria-hidden', 'false')

    const backdrop = await openSingleDialog(wrapper)
    const closeButton = document.body.querySelector('button[aria-label="关闭对话框"]')

    expect(document.body.contains(backdrop)).toBe(true)
    expect(backgroundRoot.contains(backdrop)).toBe(false)
    expect(document.activeElement?.id).toBe('initial-action')
    expect(document.body.style.overflow).toBe('hidden')
    expect(backgroundRoot.getAttribute('aria-hidden')).toBe('true')
    expect(backgroundRoot.hasAttribute('inert')).toBe(true)

    closeButton.click()
    await nextTick()
    await nextTick()

    expect(wrapper.vm.open).toBe(false)
    expect(document.body.querySelector('.modal-backdrop')).toBeNull()
    expect(document.body.style.overflow).toBe('clip')
    expect(backgroundRoot.getAttribute('aria-hidden')).toBe('false')
    expect(backgroundRoot.hasAttribute('inert')).toBe(false)
    expect(document.activeElement?.id).toBe('dialog-trigger')
  })

  it('cycles Tab and Shift+Tab within the top dialog', async () => {
    const wrapper = trackMount(singleDialogHost())
    await openSingleDialog(wrapper)
    const closeButton = document.body.querySelector('button[aria-label="关闭对话框"]')
    const lastAction = document.body.querySelector('#last-action')

    lastAction.focus()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(closeButton)

    closeButton.focus()
    window.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Tab', shiftKey: true, bubbles: true, cancelable: true,
    }))
    expect(document.activeElement).toBe(lastAction)
  })

  it('allows only the top dialog to handle Escape and restores the lower dialog', async () => {
    const Host = defineComponent({
      components: { ModalDialog },
      setup() {
        const firstOpen = ref(false)
        const secondOpen = ref(false)
        return { firstOpen, secondOpen }
      },
      template: `
        <button id="first-trigger" type="button" @click="firstOpen = true">打开第一层</button>
        <ModalDialog v-model="firstOpen" title="第一层">
          <button id="second-trigger" type="button" @click="secondOpen = true">打开第二层</button>
        </ModalDialog>
        <ModalDialog v-model="secondOpen" title="第二层">
          <button id="second-action" type="button" autofocus>第二层操作</button>
        </ModalDialog>
      `,
    })
    const wrapper = trackMount(Host)

    await wrapper.get('#first-trigger').trigger('click')
    await nextTick()
    const secondTrigger = document.body.querySelector('#second-trigger')
    secondTrigger.focus()
    secondTrigger.click()
    await nextTick()
    await nextTick()

    const [lowerBackdrop, topBackdrop] = document.body.querySelectorAll('.modal-backdrop')
    expect(lowerBackdrop.closest('[inert]')).not.toBeNull()
    expect(lowerBackdrop.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(topBackdrop.closest('[inert]')).toBeNull()

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await nextTick()
    await nextTick()

    expect(wrapper.vm.firstOpen).toBe(true)
    expect(wrapper.vm.secondOpen).toBe(false)
    expect(document.body.querySelectorAll('.modal-backdrop')).toHaveLength(1)
    expect(document.body.querySelector('.modal-backdrop').closest('[inert]')).toBeNull()
    expect(document.activeElement?.id).toBe('second-trigger')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await nextTick()
    expect(wrapper.vm.firstOpen).toBe(false)
  })

  it('restores global state and trigger focus when an open dialog is unmounted', async () => {
    document.body.style.overflow = 'auto'
    const wrapper = trackMount(singleDialogHost())
    const backgroundRoot = bodyChildContaining('#dialog-trigger')
    await openSingleDialog(wrapper)

    wrapper.vm.showDialog = false
    await nextTick()
    await nextTick()

    expect(document.body.querySelector('.modal-backdrop')).toBeNull()
    expect(document.body.style.overflow).toBe('auto')
    expect(backgroundRoot.hasAttribute('inert')).toBe(false)
    expect(backgroundRoot.hasAttribute('aria-hidden')).toBe(false)
    expect(document.activeElement?.id).toBe('dialog-trigger')
  })
})
