<script setup>
import { onMounted, reactive, ref } from 'vue'
import { adminApi } from '@/api'
import { useMutationScope, useRequest } from '@/composables/useRequest'
import { useNoticesStore } from '@/stores/notices'
import { useSiteStore } from '@/stores/site'
import { buildSettingsPayload } from '@/utils/adminForms'
import AdminPageHeader from '@/components/admin/AdminPageHeader.vue'
import MediaPicker from '@/components/admin/MediaPicker.vue'
import PageState from '@/components/PageState.vue'

const DEFAULT_SETTINGS = {
  site_title: '', site_subtitle: '', site_description: '', author_name: '',
  author_bio: '', footer_note: '', mascot_hint: '', icp: '',
  home_notice_title: '', home_notice_content: '',
  site_banner: '', author_avatar: '', mascot_image: '', default_cover: '',
}
const textFields = [
  { key: 'site_title', label: '站点标题', placeholder: '不辍' },
  { key: 'site_subtitle', label: '站点副标题', placeholder: 'A PERSONAL JOURNAL' },
  { key: 'site_description', label: '站点描述', multiline: true },
  { key: 'home_notice_title', label: '公告标题', placeholder: '公告' },
  { key: 'home_notice_content', label: '公告内容', multiline: true, placeholder: '首页公告内容。' },
  { key: 'author_name', label: '作者名称' },
  { key: 'author_bio', label: '作者简介', multiline: true },
  { key: 'footer_note', label: '页脚说明', multiline: true },
  { key: 'mascot_hint', label: '看板娘提示语' },
  { key: 'icp', label: 'ICP备案信息' },
]
const imageFields = [
  { key: 'site_banner', label: '站点横幅', hint: '首页与页面头图使用的横幅 URL。' },
  { key: 'author_avatar', label: '作者头像', hint: '关于页与作者信息使用的图片 URL。' },
  { key: 'mascot_image', label: '看板娘图片', hint: '站点看板娘使用的图片 URL。' },
  { key: 'default_cover', label: '默认文章封面', hint: '文章没有封面时使用的图片 URL。' },
]

const notices = useNoticesStore()
const site = useSiteStore()
const settings = reactive({ ...DEFAULT_SETTINGS })
const settingsError = ref('')
const passwordError = ref('')
const passwords = reactive({ current: '', next: '', confirm: '' })
const { loading, error, run } = useRequest(() => adminApi.settings(), null)
const { pending: settingsSaving, run: runSettingsMutation } = useMutationScope()
const { pending: passwordSaving, run: runPasswordMutation } = useMutationScope()

async function load() {
  try {
    const response = await run()
    if (response) Object.assign(settings, DEFAULT_SETTINGS, buildSettingsPayload(response))
  } catch { /* PageState owns the load error. */ }
}

async function saveSettings() {
  if (settingsSaving.value) return
  const submittedSettings = buildSettingsPayload(settings)
  settingsError.value = ''
  try {
    const result = await runSettingsMutation('settings', async () => {
      const response = await adminApi.updateSettings(submittedSettings)
      return { response }
    })
    if (result === undefined) return
    const { response } = result
    if (response && typeof response === 'object') {
      const savedSettings = buildSettingsPayload(response)
      for (const [key, value] of Object.entries(savedSettings)) {
        if (settings[key] === submittedSettings[key]) settings[key] = value
      }
      Object.assign(site.settings, savedSettings)
    }
    notices.success('站点设置已保存。')
  } catch (cause) {
    settingsError.value = cause?.message || '设置保存失败，请稍后重试。'
    notices.error(settingsError.value)
  }
}

async function changePassword() {
  if (passwordSaving.value) return
  passwordError.value = ''
  if (!passwords.current) {
    passwordError.value = '请输入当前密码。'
    return
  }
  if (passwords.next.length < 8) {
    passwordError.value = '新密码至少 8 位。'
    return
  }
  if (passwords.next !== passwords.confirm) {
    passwordError.value = '两次输入的新密码不一致。'
    return
  }

  try {
    const result = await runPasswordMutation('password', async () => {
      await adminApi.changePassword(passwords.current, passwords.next)
      return true
    })
    if (result === undefined) return
    passwords.current = ''
    passwords.next = ''
    passwords.confirm = ''
    notices.success('管理员密码已修改。')
  } catch (cause) {
    passwordError.value = cause?.message || '密码修改失败，请稍后重试。'
    notices.error(passwordError.value)
  }
}

onMounted(load)
</script>

<template>
  <section class="settings-admin">
    <AdminPageHeader
      eyebrow="HOUSE STYLE"
      title="站点设置"
      description="编辑公开站点文案、首页公告与四个图片槽位；空字符串会作为“清空该设置”保存。"
    />

    <PageState
      :loading="loading"
      :error="error"
      loading-text="正在读取站点设置…"
      error-title="设置加载失败"
      @retry="load"
    >
      <form class="settings-form glass glass-lit" data-form="settings" @submit.prevent="saveSettings">
        <header><div><p class="eyebrow">SITE COPY</p><h2>站点文字</h2></div><span>10 TEXT KEYS</span></header>
        <div v-for="field in textFields" :key="field.key" class="field" :class="{ 'settings-form__wide': field.multiline }">
          <label :for="`setting-${field.key}`">{{ field.label }}</label>
          <textarea
            v-if="field.multiline"
            :id="`setting-${field.key}`"
            v-model="settings[field.key]"
            :name="field.key"
            :placeholder="field.placeholder"
          ></textarea>
          <input
            v-else
            :id="`setting-${field.key}`"
            v-model="settings[field.key]"
            :name="field.key"
            :placeholder="field.placeholder"
          >
        </div>

        <section class="settings-images settings-form__wide" aria-labelledby="settings-images-title">
          <header><div><p class="eyebrow">IMAGE SLOTS</p><h2 id="settings-images-title">站点图片</h2></div><span>4 IMAGE KEYS</span></header>
          <div class="settings-images__grid">
            <MediaPicker
              v-for="field in imageFields"
              :key="field.key"
              v-model="settings[field.key]"
              :label="field.label"
              :hint="field.hint"
            />
          </div>
        </section>

        <p v-if="settingsError" class="module-error settings-form__wide" data-error="settings" role="alert">{{ settingsError }}</p>
        <div class="settings-form__actions settings-form__wide">
          <button type="submit" class="btn btn-gold" data-action="save-settings" :disabled="settingsSaving">
            {{ settingsSaving ? '保存设置中…' : '保存站点设置' }}
          </button>
        </div>
      </form>

      <form class="password-form glass glass-lit" data-form="password" @submit.prevent="changePassword">
        <header><div><p class="eyebrow">SECURITY</p><h2>修改管理员密码</h2></div><span>独立提交</span></header>
        <p class="password-form__intro">新密码至少 8 位。密码操作与站点设置保存互不锁定，也不会把密码混入设置 payload。</p>
        <div class="password-form__fields">
          <div class="field">
            <label for="current-password">当前密码</label>
            <input id="current-password" v-model="passwords.current" name="currentPassword" type="password" autocomplete="current-password" required>
          </div>
          <div class="field">
            <label for="next-password">新密码</label>
            <input id="next-password" v-model="passwords.next" name="nextPassword" type="password" autocomplete="new-password" minlength="8" required>
          </div>
          <div class="field">
            <label for="confirm-password">确认新密码</label>
            <input id="confirm-password" v-model="passwords.confirm" name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required>
          </div>
        </div>
        <p v-if="passwordError" class="module-error" data-error="password" role="alert">{{ passwordError }}</p>
        <div class="password-form__actions">
          <button type="submit" class="btn btn-gold" data-action="change-password" :disabled="passwordSaving">
            {{ passwordSaving ? '修改中…' : '修改密码' }}
          </button>
        </div>
      </form>
    </PageState>
  </section>
</template>

<style scoped>
.settings-admin { min-width: 0; }
.settings-form, .password-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; margin-bottom: 1rem; padding: 1rem; }
.settings-form > header, .settings-images > header, .password-form > header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: .75rem; }
.settings-form > header { grid-column: 1 / -1; padding-bottom: .8rem; border-bottom: 1px solid var(--line); }
.settings-form .eyebrow, .password-form .eyebrow { margin: 0 0 .2rem; }
.settings-form h2, .password-form h2 { font-size: 1.25rem; }
.settings-form header > span, .password-form header > span { color: var(--gold-600); font-family: var(--font-mono); font-size: .875rem; font-weight: 800; }
.settings-images { display: grid; gap: 1rem; margin-top: .5rem; padding-top: 1rem; border-top: 1px solid var(--line); }
.settings-images__grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
.settings-form__actions, .password-form__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .6rem; }
.module-error { margin: 0; padding: .75rem; border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent); border-radius: var(--radius-sm); color: #c6324a; font-size: .875rem; }
.password-form { margin-top: 1rem; }
.password-form__intro { margin: 0; color: var(--ink-3); font-size: .875rem; }
.password-form__fields { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }

@media (min-width: 48rem) {
  .settings-form, .password-form { padding: 1.25rem; }
  .settings-form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .settings-form__wide { grid-column: 1 / -1; }
  .settings-images__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .password-form__fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
