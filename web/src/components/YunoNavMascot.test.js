import { describe, expect, it } from 'vitest'
import YunoNavMascotSource from './YunoNavMascot.vue?raw'

describe('YunoNavMascot', () => {
  it('uses only populated idle frames and the jumping row for the dance interaction', () => {
    expect(YunoNavMascotSource).toMatch(/\.nav-yuno--idle \.nav-yuno__sheet\s*\{\s*animation: yuno-cycle-6/)
    expect(YunoNavMascotSource).toContain('.nav-yuno--dance { --yuno-row-offset: -36.363636%; }')
    expect(YunoNavMascotSource).toMatch(/\.nav-yuno--dance \.nav-yuno__sheet\s*\{\s*animation: yuno-cycle-5/)
    expect(YunoNavMascotSource).toContain('@media (max-width: 80rem)')
  })
})
