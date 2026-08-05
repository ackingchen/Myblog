<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import logOut from '@iconify-icons/lucide/log-out.js'
import qrCode from '@iconify-icons/lucide/qr-code.js'
import refreshCw from '@iconify-icons/lucide/refresh-cw.js'
import shieldCheck from '@iconify-icons/lucide/shield-check.js'
import { adminApi } from '@/api'
import ModalDialog from '@/components/ModalDialog.vue'

const session = ref({ connected: false })
const loading = ref(true)
const binding = ref(false)
const removing = ref(false)
const error = ref('')
const qrOpen = ref(false)
const qrImage = ref('')
const qrState = ref('idle')

let pollTimer
let pollVersion = 0

const connected = computed(() => Boolean(session.value?.connected))
const sessionLabel = computed(() => (connected.value ? '已绑定' : '未绑定'))
const qrStatusLabel = computed(() => ({
  waiting: '等待网易云音乐扫描',
  scanned: '已扫码，请在网易云音乐中确认',
  expired: '二维码已过期，请重新生成',
}[qrState.value] || '正在准备二维码'))

function stopPolling() {
  window.clearTimeout(pollTimer)
  pollTimer = undefined
}

function schedulePoll(version) {
  stopPolling()
  pollTimer = window.setTimeout(() => pollAuthorization(version), 1600)
}

async function loadSession() {
  loading.value = true
  error.value = ''
  try {
    session.value = await adminApi.musicSession()
  } catch (cause) {
    error.value = cause?.message || '无法读取网易云授权状态。'
  } finally {
    loading.value = false
  }
}

async function beginBinding() {
  stopPolling()
  const version = ++pollVersion
  binding.value = true
  error.value = ''
  qrState.value = 'idle'

  try {
    const result = await adminApi.createMusicQRCode()
    if (version !== pollVersion) return
    if (!result?.qrImage) throw new Error('无法生成网易云登录二维码。')

    qrImage.value = result.qrImage
    qrState.value = 'waiting'
    qrOpen.value = true
    schedulePoll(version)
  } catch (cause) {
    if (version !== pollVersion) return
    error.value = cause?.message || '无法生成网易云登录二维码。'
  } finally {
    if (version === pollVersion) binding.value = false
  }
}

async function pollAuthorization(version) {
  if (version !== pollVersion || !qrOpen.value) return

  try {
    const result = await adminApi.musicQRCodeStatus()
    if (version !== pollVersion) return

    qrState.value = result?.state || 'idle'
    if (result?.connected || result?.state === 'authorized') {
      session.value = { connected: true }
      qrOpen.value = false
      qrImage.value = ''
      stopPolling()
      return
    }
    if (result?.state === 'expired') {
      stopPolling()
      return
    }
    schedulePoll(version)
  } catch (cause) {
    if (version !== pollVersion) return
    error.value = cause?.message || '无法检查网易云登录状态。'
    stopPolling()
  }
}

function closeQRCode() {
  pollVersion += 1
  stopPolling()
  qrOpen.value = false
  qrImage.value = ''
  qrState.value = 'idle'
}

async function removeSession() {
  if (!connected.value || removing.value) return
  removing.value = true
  error.value = ''
  try {
    await adminApi.removeMusicSession()
    session.value = { connected: false }
    closeQRCode()
  } catch (cause) {
    error.value = cause?.message || '无法移除本机网易云授权。'
  } finally {
    removing.value = false
  }
}

onMounted(loadSession)
onBeforeUnmount(() => {
  pollVersion += 1
  stopPolling()
})
</script>

<template>
  <section class="ncm-session glass" aria-labelledby="ncm-session-title">
    <header class="ncm-session__header">
      <div>
        <p class="eyebrow">NETEASE CLOUD</p>
        <h2 id="ncm-session-title">网易云会员账号</h2>
      </div>
      <span class="ncm-session__state" :class="{ 'is-connected': connected }" data-session-state>
        <Icon :icon="shieldCheck" aria-hidden="true" />
        {{ loading ? '读取中' : sessionLabel }}
      </span>
    </header>

    <p class="ncm-session__hint">仅用于当前后台账号的播放请求。</p>
    <p v-if="error" class="ncm-session__error" role="alert">{{ error }}</p>

    <div class="ncm-session__actions">
      <button
        type="button"
        class="btn btn-gold"
        data-action="connect-ncm"
        :disabled="loading || binding || removing"
        @click="beginBinding"
      >
        <Icon :icon="binding ? refreshCw : qrCode" aria-hidden="true" :class="{ 'is-spinning': binding }" />
        {{ binding ? '生成中…' : connected ? '重新绑定' : '绑定网易云' }}
      </button>
      <button
        v-if="connected"
        type="button"
        class="btn btn-ghost"
        data-action="remove-ncm-session"
        :disabled="removing || binding"
        @click="removeSession"
      >
        <Icon :icon="logOut" aria-hidden="true" />
        {{ removing ? '移除中…' : '移除本机授权' }}
      </button>
    </div>
  </section>

  <ModalDialog
    v-model="qrOpen"
    title="连接网易云音乐"
    :locked="binding"
    :close-on-backdrop="!binding"
    :close-on-escape="!binding"
    @close="closeQRCode"
  >
    <div class="ncm-qr">
      <img v-if="qrImage" :src="qrImage" alt="网易云音乐登录二维码" data-qr-image>
      <p role="status">{{ qrStatusLabel }}</p>
    </div>
    <template #footer>
      <button type="button" class="btn btn-ghost" :disabled="binding || removing" @click="beginBinding">
        <Icon :icon="refreshCw" aria-hidden="true" :class="{ 'is-spinning': binding }" />
        重新生成
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.ncm-session { display: grid; gap: .85rem; margin-bottom: 2rem; padding: 1rem; }
.ncm-session__header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; }
.ncm-session__header .eyebrow { margin: 0 0 .2rem; }
.ncm-session__header h2 { font-size: 1.25rem; }
.ncm-session__state { display: inline-flex; align-items: center; gap: .35rem; min-height: 2.75rem; color: var(--ink-3); font-size: .875rem; font-weight: 700; }
.ncm-session__state.is-connected { color: var(--blue-600); }
.ncm-session__state :deep(svg), .ncm-session__actions :deep(svg) { width: 1rem; height: 1rem; }
.ncm-session__hint { margin: 0; color: var(--ink-3); font-size: .875rem; }
.ncm-session__error { margin: 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }
.ncm-session__actions { display: flex; flex-wrap: wrap; gap: .6rem; }
.ncm-session__actions .btn { min-height: 2.75rem; }
.is-spinning { animation: ncm-spin 1s linear infinite; }

.ncm-qr { display: grid; justify-items: center; gap: 1rem; text-align: center; }
.ncm-qr img { width: min(16rem, 100%); aspect-ratio: 1; padding: .65rem; background: #fff; border-radius: .5rem; image-rendering: pixelated; }
.ncm-qr p { margin: 0; color: var(--ink-2); font-size: .875rem; }

@keyframes ncm-spin { to { transform: rotate(360deg); } }

@media (min-width: 48rem) {
  .ncm-session { padding: 1.25rem; }
}
</style>
