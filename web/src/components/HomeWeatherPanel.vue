<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { Icon } from '@iconify/vue'
import cloud from '@iconify-icons/lucide/cloud.js'
import cloudDrizzle from '@iconify-icons/lucide/cloud-drizzle.js'
import cloudFog from '@iconify-icons/lucide/cloud-fog.js'
import cloudLightning from '@iconify-icons/lucide/cloud-lightning.js'
import cloudRain from '@iconify-icons/lucide/cloud-rain.js'
import cloudSnow from '@iconify-icons/lucide/cloud-snow.js'
import cloudSun from '@iconify-icons/lucide/cloud-sun.js'
import droplets from '@iconify-icons/lucide/droplets.js'
import mapPin from '@iconify-icons/lucide/map-pin.js'
import moon from '@iconify-icons/lucide/moon.js'
import sun from '@iconify-icons/lucide/sun.js'
import umbrella from '@iconify-icons/lucide/umbrella.js'
import wind from '@iconify-icons/lucide/wind.js'
import { weatherApi } from '@/api'
import { useRequest } from '@/composables/useRequest'

const weatherState = useRequest(() => weatherApi.ganzhou(), null)
const WEATHER_POLL_INTERVAL = 30 * 60 * 1000
let weatherPollTimer = null

const current = computed(() => weatherState.data.value?.current || null)
const daily = computed(() => weatherState.data.value?.daily || null)

function firstValue(values) {
  return Array.isArray(values) ? values[0] : undefined
}

function formatNumber(value, suffix = '') {
  const number = Number(value)
  return Number.isFinite(number) ? `${Math.round(number)}${suffix}` : '—'
}

function weatherProfile(code, isDay) {
  if (code === 0) return { label: Number(isDay) === 0 ? '晴夜' : '晴朗', icon: Number(isDay) === 0 ? moon : sun }
  if ([1, 2].includes(code)) return { label: '多云', icon: cloudSun }
  if (code === 3) return { label: '阴天', icon: cloud }
  if ([45, 48].includes(code)) return { label: '有雾', icon: cloudFog }
  if ([51, 53, 55, 56, 57].includes(code)) return { label: '毛毛雨', icon: cloudDrizzle }
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: '有雨', icon: cloudRain }
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: '有雪', icon: cloudSnow }
  if ([95, 96, 99].includes(code)) return { label: '雷暴', icon: cloudLightning }
  return { label: '天气更新中', icon: cloud }
}

const profile = computed(() => weatherProfile(Number(current.value?.weather_code), current.value?.is_day))
const temperature = computed(() => formatNumber(current.value?.temperature_2m, '°'))
const feelsLike = computed(() => formatNumber(current.value?.apparent_temperature, '°'))
const humidity = computed(() => formatNumber(current.value?.relative_humidity_2m, '%'))
const windSpeed = computed(() => formatNumber(current.value?.wind_speed_10m, ' km/h'))
const high = computed(() => formatNumber(firstValue(daily.value?.temperature_2m_max), '°'))
const low = computed(() => formatNumber(firstValue(daily.value?.temperature_2m_min), '°'))
const rainChance = computed(() => formatNumber(firstValue(daily.value?.precipitation_probability_max), '%'))

function loadWeather() {
  return weatherState.run().catch(() => undefined)
}

function pollWeather() {
  if (!weatherState.loading.value) loadWeather()
}

onMounted(() => {
  loadWeather()
  weatherPollTimer = window.setInterval(pollWeather, WEATHER_POLL_INTERVAL)
})

onBeforeUnmount(() => {
  if (weatherPollTimer !== null) {
    window.clearInterval(weatherPollTimer)
    weatherPollTimer = null
  }
})
</script>

<template>
  <aside
    class="home-weather-panel"
    aria-label="赣州天气"
    aria-live="polite"
    data-home-weather-panel
    data-weather-surface="none"
  >
    <header class="home-weather-panel__header">
      <div class="home-weather-panel__location">
        <Icon :icon="mapPin" aria-hidden="true" />
        <span data-weather-city>赣州</span>
        <span class="home-weather-panel__district">江西</span>
      </div>
    </header>

    <div v-if="current" class="home-weather-panel__content">
      <div class="home-weather-panel__summary">
        <div class="home-weather-panel__condition-icon" aria-hidden="true">
          <Icon :icon="profile.icon" />
        </div>
        <div class="home-weather-panel__temperature-wrap">
          <strong data-weather-temperature>{{ temperature }}</strong>
          <div class="home-weather-panel__condition-row">
            <span class="home-weather-panel__condition" data-weather-condition>{{ profile.label }}</span>
            <span class="home-weather-panel__range">{{ low }} / {{ high }}</span>
          </div>
          <small>体感 {{ feelsLike }}</small>
        </div>
      </div>

      <dl class="home-weather-panel__details">
        <div>
          <dt><Icon :icon="droplets" aria-hidden="true" />湿度</dt>
          <dd>{{ humidity }}</dd>
        </div>
        <div>
          <dt><Icon :icon="wind" aria-hidden="true" />风速</dt>
          <dd>{{ windSpeed }}</dd>
        </div>
        <div>
          <dt><Icon :icon="umbrella" aria-hidden="true" />降水</dt>
          <dd>{{ rainChance }}</dd>
        </div>
      </dl>
    </div>

    <div v-else-if="weatherState.error.value" class="home-weather-panel__state home-weather-panel__state--error" role="alert">
      <Icon :icon="cloud" aria-hidden="true" />
      <p>{{ weatherState.error.value.message || '天气服务暂时不可用' }}</p>
      <button type="button" data-action="retry-weather" title="重新获取天气" @click="loadWeather">重试</button>
    </div>

    <div v-else class="home-weather-panel__state" role="status">
      <Icon :icon="cloudSun" class="is-spinning" aria-hidden="true" />
      <p>正在获取天气…</p>
    </div>

    <a class="home-weather-panel__source" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo</a>
  </aside>
</template>

<style scoped>
.home-weather-panel {
  --weather-ink: #083b77;
  --weather-muted: #285576;
  --weather-accent: #80500b;
  --weather-line: rgba(8, 59, 119, .28);
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: .75rem;
  min-height: 14.5rem;
  padding: 1rem;
  color: var(--weather-ink);
}
html[data-theme="dark"] .home-weather-panel {
  --weather-ink: #f8fbff;
  --weather-muted: rgba(235, 246, 255, .8);
  --weather-accent: #fef1c3;
  --weather-line: rgba(218, 238, 255, .28);
}
.home-weather-panel__header { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
.home-weather-panel__location { display: inline-flex; align-items: center; min-width: 0; gap: .4rem; font-family: var(--font-mono); font-size: 1rem; font-weight: 800; letter-spacing: .08em; }
.home-weather-panel__location :deep(svg) { flex: none; width: 1rem; height: 1rem; color: var(--weather-accent); }
.home-weather-panel__district { overflow: hidden; color: var(--weather-muted); font-size: .875rem; font-weight: 600; letter-spacing: .04em; text-overflow: ellipsis; white-space: nowrap; }
.home-weather-panel__state button:focus-visible { outline: 2px solid var(--weather-ink); outline-offset: 2px; }
.home-weather-panel__content { display: grid; align-content: center; gap: .9rem; }
.home-weather-panel__summary { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: .85rem; }
.home-weather-panel__condition-icon { display: grid; place-items: center; width: 4rem; height: 4rem; color: var(--weather-accent); }
.home-weather-panel__condition-icon :deep(svg) { width: 2.25rem; height: 2.25rem; }
.home-weather-panel__temperature-wrap { display: grid; min-width: 0; }
.home-weather-panel__temperature-wrap strong { overflow: hidden; font-family: var(--font-serif); font-size: 3.2rem; font-variant-numeric: tabular-nums; line-height: .9; text-overflow: ellipsis; white-space: nowrap; }
.home-weather-panel__condition-row { display: flex; flex-wrap: wrap; align-items: center; gap: .2rem .75rem; margin-top: .38rem; }
.home-weather-panel__condition { color: var(--weather-accent); font-size: 1rem; font-weight: 800; }
.home-weather-panel__range { color: var(--weather-muted); font-family: var(--font-mono); font-size: .9375rem; font-weight: 700; white-space: nowrap; }
.home-weather-panel__temperature-wrap small { margin-top: .2rem; color: var(--weather-muted); font-size: .9375rem; }
.home-weather-panel__details { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .75rem; margin: 0; padding-top: .9rem; border-top: 1px solid var(--weather-line); }
.home-weather-panel__details div { min-width: 0; }
.home-weather-panel__details dt { display: flex; align-items: center; gap: .35rem; color: var(--weather-muted); font-size: .875rem; font-weight: 600; white-space: nowrap; }
.home-weather-panel__details dt :deep(svg) { width: 1rem; height: 1rem; color: var(--weather-accent); }
.home-weather-panel__details dd { margin: .2rem 0 0; overflow: hidden; color: var(--weather-ink); font-family: var(--font-mono); font-size: 1rem; font-variant-numeric: tabular-nums; font-weight: 800; text-overflow: ellipsis; white-space: nowrap; }
.home-weather-panel__state { display: grid; place-items: center; align-content: center; gap: .6rem; min-height: 9rem; padding: 1rem; text-align: center; }
.home-weather-panel__state :deep(svg) { width: 2.5rem; height: 2.5rem; color: var(--weather-accent); }
.home-weather-panel__state p { margin: 0; color: var(--weather-muted); font-size: 1rem; }
.home-weather-panel__state--error p { max-width: 25ch; }
.home-weather-panel__state button { min-height: 2.75rem; padding: .45rem .85rem; border: 1px solid var(--weather-line); border-radius: .5rem; color: var(--weather-ink); font-size: .875rem; }
.home-weather-panel__state button:hover { background: color-mix(in srgb, var(--weather-ink) 10%, transparent); }
.home-weather-panel__source { align-self: end; color: var(--weather-muted); font-size: .875rem; letter-spacing: .04em; text-decoration: none; }
.home-weather-panel__source:hover { color: var(--weather-ink); text-decoration: underline; }
.is-spinning { animation: home-weather-spin 1s linear infinite; }

@keyframes home-weather-spin { to { transform: rotate(360deg); } }

@media (min-width: 48rem) {
  .home-weather-panel { min-height: 16rem; padding: 1.15rem; }
  .home-weather-panel__condition-icon { width: 4.5rem; height: 4.5rem; }
  .home-weather-panel__condition-icon :deep(svg) { width: 2.5rem; height: 2.5rem; }
  .home-weather-panel__temperature-wrap strong { font-size: 3.4rem; }
  .home-weather-panel__details { gap: 1rem; }
}

@media (prefers-reduced-motion: reduce) {
  .is-spinning { animation: none; }
}
</style>
