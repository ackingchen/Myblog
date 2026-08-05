<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { isTopModal, registerModal, unregisterModal } from '@/utils/modalManager'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, required: true },
  closeLabel: { type: String, default: '关闭对话框' },
  closeOnBackdrop: { type: Boolean, default: true },
  closeOnEscape: { type: Boolean, default: true },
  locked: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'close'])
const titleId = `${useId()}-title`
const backdrop = ref(null)
const dialog = ref(null)
let previousFocus = null
let activationSequence = 0
let disposed = false

const modalEntry = {
  getElement: () => backdrop.value,
}

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function focusableElements() {
  if (!dialog.value) return []
  return [...dialog.value.querySelectorAll(focusableSelector)]
    .filter((element) => element.getAttribute('aria-hidden') !== 'true')
}

function focusInitialElement() {
  const preferred = dialog.value?.querySelector('[autofocus], [data-autofocus]')
  const target = preferred || focusableElements()[0] || dialog.value
  target?.focus()
}

function restoreTriggerFocus() {
  if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
    previousFocus.focus()
  }
  previousFocus = null
}

async function activate() {
  const currentActivation = ++activationSequence
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  await nextTick()

  if (disposed || !props.modelValue || currentActivation !== activationSequence) return
  registerModal(modalEntry)
  focusInitialElement()
}

function deactivate() {
  activationSequence += 1
  unregisterModal(modalEntry)
  restoreTriggerFocus()
}

function close(reason = 'close') {
  if (props.locked || !isTopModal(modalEntry)) return
  emit('update:modelValue', false)
  emit('close', reason)
}

function handleBackdrop() {
  if (props.closeOnBackdrop) close('backdrop')
}

function trapFocus(event) {
  const focusable = focusableElements()
  if (focusable.length === 0) {
    event.preventDefault()
    dialog.value?.focus()
    return
  }

  const first = focusable[0]
  const last = focusable.at(-1)
  const active = document.activeElement

  if (event.shiftKey && (active === first || !dialog.value?.contains(active))) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

function handleKeydown(event) {
  if (!props.modelValue || !isTopModal(modalEntry)) return

  if (event.key === 'Escape' && props.closeOnEscape) {
    event.preventDefault()
    close('escape')
  } else if (event.key === 'Tab') {
    trapFocus(event)
  }
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) activate()
    else deactivate()
  },
  { immediate: true },
)

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => {
  disposed = true
  activationSequence += 1
  window.removeEventListener('keydown', handleKeydown)
  unregisterModal(modalEntry)
  restoreTriggerFocus()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-fade">
      <div v-if="modelValue" ref="backdrop" class="modal-backdrop" @click.self="handleBackdrop">
        <section
          ref="dialog"
          class="modal-dialog glass glass-lit"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          :aria-labelledby="titleId"
          :aria-busy="locked ? 'true' : undefined"
        >
          <header class="modal-dialog__header">
            <h2 :id="titleId">{{ title }}</h2>
            <button
              type="button"
              class="modal-dialog__close"
              :aria-label="closeLabel"
              :disabled="locked"
              @click="close('button')"
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <div class="modal-dialog__body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="modal-dialog__footer">
            <slot name="footer" :close="close" />
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  z-index: 220;
  inset: 0;
  display: grid;
  place-items: end center;
  padding: .75rem;
  background: rgba(7, 13, 26, .55);
  backdrop-filter: blur(.4rem);
}
.modal-dialog {
  display: flex;
  flex-direction: column;
  width: min(100%, 38rem);
  max-height: min(88vh, 48rem);
  overflow: hidden;
  background: color-mix(in srgb, var(--bg) 78%, transparent);
}
.modal-dialog__header,
.modal-dialog__footer {
  display: flex;
  align-items: center;
  gap: .75rem;
  padding: 1rem 1.1rem;
}
.modal-dialog__header { justify-content: space-between; border-bottom: 1px solid var(--line); }
.modal-dialog__header h2 { font-size: 1.1rem; }
.modal-dialog__close {
  display: grid;
  place-items: center;
  flex: none;
  min-width: 2.75rem;
  min-height: 2.75rem;
  border-radius: 50%;
  background: var(--glass-bg-2);
  color: var(--ink-3);
  font-size: 1.45rem;
  transition: color .2s, background .2s, transform .2s var(--ease-spring);
}
.modal-dialog__close:hover { transform: rotate(6deg); background: var(--blue-100); color: var(--blue-600); }
.modal-dialog__body { min-height: 0; padding: 1.1rem; overflow-y: auto; }
.modal-dialog__footer { justify-content: flex-end; flex-wrap: wrap; border-top: 1px solid var(--line); }

.modal-fade-enter-active, .modal-fade-leave-active { transition: opacity .2s var(--ease-out); }
.modal-fade-enter-active .modal-dialog, .modal-fade-leave-active .modal-dialog { transition: transform .25s var(--ease-out), opacity .2s; }
.modal-fade-enter-from, .modal-fade-leave-to { opacity: 0; }
.modal-fade-enter-from .modal-dialog, .modal-fade-leave-to .modal-dialog { opacity: 0; transform: translateY(1rem) scale(.98); }

@media (min-width: 640px) {
  .modal-backdrop { place-items: center; padding: 1.5rem; }
  .modal-dialog__header, .modal-dialog__footer { padding-inline: 1.4rem; }
  .modal-dialog__body { padding: 1.4rem; }
}
</style>
