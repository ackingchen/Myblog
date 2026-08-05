import { describe, expect, it } from 'vitest'
import PublicLayoutSource from './PublicLayout.vue?raw'

describe('PublicLayout route rendering', () => {
  it('mounts route content without a fading parent that changes glass opacity', () => {
    expect(PublicLayoutSource).toMatch(/<RouterView\s*\/>/)
    expect(PublicLayoutSource).not.toMatch(/<Transition\b/)
    expect(PublicLayoutSource).not.toMatch(/name="fade"/)
  })
})
