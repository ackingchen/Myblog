import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adminApi } from '@/api'
import NcmSessionPanel from './NcmSessionPanel.vue'

vi.mock('@/api', () => ({
  adminApi: {
    musicSession: vi.fn(),
    createMusicQRCode: vi.fn(),
    musicQRCodeStatus: vi.fn(),
    removeMusicSession: vi.fn(),
  },
}))

const ModalDialogStub = {
  props: ['modelValue'],
  emits: ['update:modelValue', 'close'],
  template: `
    <section v-if="modelValue" data-qr-dialog>
      <slot />
      <slot name="footer" />
    </section>
  `,
}

function mountPanel() {
  return mount(NcmSessionPanel, {
    global: { stubs: { ModalDialog: ModalDialogStub } },
  })
}

describe('NcmSessionPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    adminApi.musicSession.mockResolvedValue({ connected: false })
    adminApi.createMusicQRCode.mockResolvedValue({ qrImage: 'data:image/png;base64,cXI=' })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows only a server-generated QR image while waiting for account authorization', async () => {
    const wrapper = mountPanel()
    await flushPromises()

    await wrapper.get('[data-action="connect-ncm"]').trigger('click')
    await flushPromises()

    expect(adminApi.createMusicQRCode).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-qr-image]').attributes('src')).toBe('data:image/png;base64,cXI=')
    expect(wrapper.text()).not.toContain('MUSIC_U')
  })

  it('reflects completed authorization and allows the local session to be removed', async () => {
    adminApi.musicQRCodeStatus.mockResolvedValue({ state: 'authorized', connected: true })
    adminApi.removeMusicSession.mockResolvedValue()

    const wrapper = mountPanel()
    await flushPromises()
    await wrapper.get('[data-action="connect-ncm"]').trigger('click')
    await flushPromises()

    await vi.advanceTimersByTimeAsync(1600)
    await flushPromises()

    expect(wrapper.get('[data-session-state]').text()).toContain('已绑定')
    await wrapper.get('[data-action="remove-ncm-session"]').trigger('click')
    await flushPromises()

    expect(adminApi.removeMusicSession).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-session-state]').text()).toContain('未绑定')
  })
})
