import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import SparkChart from './SparkChart.vue'

const sparkChartSource = readFileSync(resolve(process.cwd(), 'src/components/admin/SparkChart.vue'), 'utf8')

describe('SparkChart', () => {
  it('provides a visually hidden complete data table alongside the SVG', () => {
    const wrapper = mount(SparkChart, {
      props: {
        title: '每日阅读',
        data: [
          { day: '07-26', views: 3 },
          { day: '07-27', views: 8 },
          { day: '07-28', views: 5 },
        ],
        xKey: 'day',
        yKey: 'views',
      },
    })

    expect(wrapper.get('svg[role="img"]').exists()).toBe(true)
    const table = wrapper.get('table.spark-chart__data')
    expect(table.attributes('aria-hidden')).toBeUndefined()
    expect(table.attributes('hidden')).toBeUndefined()
    expect(table.get('caption').text()).toBe('每日阅读逐点数据')
    expect(table.findAll('thead th').map((cell) => cell.text())).toEqual(['标签', '数值'])
    expect(table.findAll('tbody tr').map((row) => row.findAll('th, td').map((cell) => cell.text())))
      .toEqual([
        ['07-26', '3'],
        ['07-27', '8'],
        ['07-28', '5'],
      ])

    const rule = sparkChartSource.match(/\.spark-chart__data\s*\{([^}]*)\}/s)?.[1] || ''
    expect(rule).toMatch(/position:\s*absolute/)
    expect(rule).toMatch(/width:\s*1px/)
    expect(rule).toMatch(/clip:/)
  })
})
