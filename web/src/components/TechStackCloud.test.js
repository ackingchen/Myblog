import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import TechStackCloud from './TechStackCloud.vue'
import TechStackCloudSource from './TechStackCloud.vue?raw'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('TechStackCloud', () => {
  it('repeats four alternating marquee rows continuously without scheduling an animation frame', () => {
    const requestAnimationFrame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
    const wrapper = mount(TechStackCloud)

    expect(wrapper.findAll('[data-tech-row]')).toHaveLength(4)
    expect(wrapper.findAll('[data-tech-row="left"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-tech-row="right"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-tech-loop-set]')).toHaveLength(8)
    expect(wrapper.findAll('.tech-stack-cloud__item')).toHaveLength(108)
    expect(wrapper.findAll('[data-tech-icon]')).toHaveLength(18)
    expect(wrapper.get('[data-tech-icon="nodejs"]').attributes('aria-label')).toBe('Node.js')
    expect(TechStackCloudSource).toContain('tech-stack-scroll-left 20s linear infinite')
    expect(TechStackCloudSource).toContain('tech-stack-scroll-right 22s linear infinite')
    expect(requestAnimationFrame).not.toHaveBeenCalled()

    wrapper.unmount()
  })
})
