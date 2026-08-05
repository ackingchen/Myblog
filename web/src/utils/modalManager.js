const modalStack = []
const isolatedElements = new Map()
let bodyLocked = false
let previousBodyOverflow = ''

function bodyLayer(element) {
  if (!element || typeof document === 'undefined') return null
  let layer = element
  while (layer.parentElement && layer.parentElement !== document.body) {
    layer = layer.parentElement
  }
  return layer.parentElement === document.body ? layer : null
}

function saveElementState(element) {
  return {
    ariaHidden: element.getAttribute('aria-hidden'),
    inertAttribute: element.getAttribute('inert'),
    inertProperty: 'inert' in element ? element.inert : undefined,
  }
}

function isolate(element) {
  if (!isolatedElements.has(element)) {
    isolatedElements.set(element, saveElementState(element))
  }
  element.setAttribute('aria-hidden', 'true')
  element.setAttribute('inert', '')
  if ('inert' in element) element.inert = true
}

function restore(element, state) {
  if (state.ariaHidden === null) element.removeAttribute('aria-hidden')
  else element.setAttribute('aria-hidden', state.ariaHidden)

  if (state.inertAttribute === null) element.removeAttribute('inert')
  else element.setAttribute('inert', state.inertAttribute)

  if (state.inertProperty !== undefined) element.inert = state.inertProperty
}

function refreshEnvironment() {
  if (typeof document === 'undefined') return

  if (modalStack.length > 0 && !bodyLocked) {
    previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    bodyLocked = true
  }

  const topLayer = bodyLayer(modalStack.at(-1)?.getElement())
  const shouldIsolate = new Set(
    [...document.body.children]
      .filter((element) => element instanceof HTMLElement && element !== topLayer),
  )

  isolatedElements.forEach((state, element) => {
    if (!shouldIsolate.has(element) || !element.isConnected) {
      restore(element, state)
      isolatedElements.delete(element)
    }
  })

  shouldIsolate.forEach(isolate)

  if (modalStack.length === 0) {
    isolatedElements.forEach((state, element) => restore(element, state))
    isolatedElements.clear()
    if (bodyLocked) document.body.style.overflow = previousBodyOverflow
    bodyLocked = false
    previousBodyOverflow = ''
  }
}

export function registerModal(entry) {
  const existingIndex = modalStack.indexOf(entry)
  if (existingIndex !== -1) modalStack.splice(existingIndex, 1)
  modalStack.push(entry)
  refreshEnvironment()
}

export function unregisterModal(entry) {
  const index = modalStack.indexOf(entry)
  if (index !== -1) modalStack.splice(index, 1)
  refreshEnvironment()
}

export function isTopModal(entry) {
  return modalStack.at(-1) === entry
}
