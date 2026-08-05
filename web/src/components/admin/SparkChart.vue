<script setup>
import { computed, useId } from 'vue'

const props = defineProps({
  data: { type: Array, default: () => [] },
  xKey: { type: String, default: 'label' },
  yKey: { type: String, default: 'value' },
  title: { type: String, required: true },
  type: {
    type: String,
    default: 'line',
    validator: (value) => ['line', 'bars'].includes(value),
  },
  summary: { type: String, default: '' },
})

const chartId = useId()
const titleId = `${chartId}-title`
const descriptionId = `${chartId}-description`
const width = 640
const height = 220
const inset = { top: 18, right: 18, bottom: 34, left: 28 }
const innerWidth = width - inset.left - inset.right
const innerHeight = height - inset.top - inset.bottom

const rows = computed(() => props.data.map((row, index) => ({
  label: String(row?.[props.xKey] ?? index + 1),
  value: Math.max(0, Number(row?.[props.yKey]) || 0),
})))
const maximum = computed(() => Math.max(1, ...rows.value.map((row) => row.value)))
const total = computed(() => rows.value.reduce((sum, row) => sum + row.value, 0))

function xAt(index) {
  if (rows.value.length <= 1) return inset.left + innerWidth / 2
  return inset.left + (index / (rows.value.length - 1)) * innerWidth
}

function yAt(value) {
  return inset.top + innerHeight - (value / maximum.value) * innerHeight
}

const points = computed(() => rows.value.map((row, index) => ({
  ...row,
  x: xAt(index),
  y: yAt(row.value),
})))

const linePath = computed(() => points.value
  .map((point, index) => `${index ? 'L' : 'M'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
  .join(' '))

const areaPath = computed(() => {
  if (!points.value.length) return ''
  const first = points.value[0]
  const last = points.value.at(-1)
  return `${linePath.value} L ${last.x.toFixed(2)} ${(inset.top + innerHeight).toFixed(2)} L ${first.x.toFixed(2)} ${(inset.top + innerHeight).toFixed(2)} Z`
})

const barWidth = computed(() => {
  if (!rows.value.length) return 0
  return Math.max(3, Math.min(24, (innerWidth / rows.value.length) * .62))
})

const textualSummary = computed(() => {
  if (props.summary) return props.summary
  if (!rows.value.length) return `${props.title}：暂无数据。`
  const peak = points.value.reduce((current, point) => (
    point.value > current.value ? point : current
  ), points.value[0])
  return `${props.title}：共 ${rows.value.length} 个数据点，合计 ${total.value}，峰值 ${peak.value}（${peak.label}）。`
})

const labelIndexes = computed(() => {
  const last = rows.value.length - 1
  if (last < 0) return []
  return [...new Set([0, Math.floor(last / 2), last])]
})
</script>

<template>
  <figure class="spark-chart">
    <svg
      role="img"
      :viewBox="`0 0 ${width} ${height}`"
      :aria-labelledby="`${titleId} ${descriptionId}`"
      preserveAspectRatio="none"
    >
      <title :id="titleId">{{ title }}</title>
      <desc :id="descriptionId">{{ textualSummary }}</desc>

      <g class="spark-chart__grid" aria-hidden="true">
        <line v-for="step in [0, 1, 2]" :key="step"
          :x1="inset.left" :x2="width - inset.right"
          :y1="inset.top + (innerHeight / 2) * step"
          :y2="inset.top + (innerHeight / 2) * step"
        />
      </g>

      <template v-if="type === 'line' && points.length">
        <path class="spark-chart__area" :d="areaPath" aria-hidden="true" />
        <path data-series-line class="spark-chart__line" :d="linePath" />
        <circle
          v-for="point in points"
          :key="`${point.label}-${point.x}`"
          class="spark-chart__point"
          :cx="point.x"
          :cy="point.y"
          r="3.25"
        />
      </template>

      <g v-else-if="type === 'bars'" aria-hidden="true">
        <rect
          v-for="(point, index) in points"
          :key="`${point.label}-${index}`"
          data-series-bar
          class="spark-chart__bar"
          :x="inset.left + (innerWidth / points.length) * index + ((innerWidth / points.length) - barWidth) / 2"
          :y="point.y"
          :width="barWidth"
          :height="Math.max(point.value ? 2 : 0, inset.top + innerHeight - point.y)"
          :rx="Math.min(5, barWidth / 2)"
        />
      </g>

      <g class="spark-chart__labels" aria-hidden="true">
        <text
          v-for="index in labelIndexes"
          :key="index"
          :x="xAt(index)"
          :y="height - 8"
          :text-anchor="index === 0 ? 'start' : index === rows.length - 1 ? 'end' : 'middle'"
        >{{ rows[index]?.label }}</text>
      </g>
    </svg>
    <figcaption data-chart-summary>{{ textualSummary }}</figcaption>
    <table class="spark-chart__data">
      <caption>{{ title }}逐点数据</caption>
      <thead>
        <tr>
          <th scope="col">标签</th>
          <th scope="col">数值</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.label">
          <th scope="row">{{ row.label }}</th>
          <td>{{ row.value }}</td>
        </tr>
      </tbody>
    </table>
  </figure>
</template>

<style scoped>
.spark-chart {
  position: relative;
  display: grid;
  gap: .65rem;
  min-width: 0;
  margin: 0;
}
.spark-chart svg {
  display: block;
  width: 100%;
  height: clamp(10.5rem, 36vw, 13.75rem);
  overflow: visible;
}
.spark-chart__grid line {
  stroke: var(--line);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}
.spark-chart__area { fill: color-mix(in srgb, var(--blue-400) 18%, transparent); }
.spark-chart__line {
  fill: none;
  stroke: var(--blue-500);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
.spark-chart__point {
  fill: var(--gold-300);
  stroke: var(--bg);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}
.spark-chart__bar { fill: url(#spark-gradient); fill: var(--blue-400); opacity: .88; }
.spark-chart__labels text {
  fill: var(--ink-3);
  font-family: var(--font-sans);
  font-size: 13px;
}
.spark-chart figcaption {
  color: var(--ink-3);
  font-size: .875rem;
  line-height: 1.55;
}
.spark-chart__data {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
</style>
