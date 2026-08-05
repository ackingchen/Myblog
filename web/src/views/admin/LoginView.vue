<script setup>
import { onMounted, ref, useId } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const usernameId = `${useId()}-username`
const passwordId = `${useId()}-password`
const username = ref('')
const password = ref('')
const pending = ref(false)
const error = ref('')

function safeAdminRedirect(value) {
  if (typeof value !== 'string' || !value || value.startsWith('//') || value.includes('\\')) {
    return '/admin'
  }

  try {
    const target = new URL(value, 'https://buchuo.local')
    const adminPath = target.pathname === '/admin' || target.pathname.startsWith('/admin/')
    if (target.origin !== 'https://buchuo.local' || !adminPath) return '/admin'
    return `${target.pathname}${target.search}${target.hash}`
  } catch {
    return '/admin'
  }
}

async function submit() {
  if (pending.value) return
  pending.value = true
  error.value = ''

  try {
    await auth.login(username.value, password.value)
    await router.replace(safeAdminRedirect(route.query.redirect))
  } catch {
    error.value = '登录失败，请检查用户名和密码后重试。'
  } finally {
    pending.value = false
  }
}

onMounted(() => {
  if (auth.isLoggedIn) router.replace(safeAdminRedirect(route.query.redirect))
})
</script>

<template>
  <main class="admin-login">
    <section class="admin-login__card glass glass-lit" aria-labelledby="admin-login-title">
      <div class="admin-login__intro">
        <a class="admin-login__brand" href="/" aria-label="返回不辍首页">
          <span aria-hidden="true">辍</span>
          <strong>不辍·编辑部</strong>
        </a>
        <p class="eyebrow">EDITOR ACCESS</p>
        <h1 id="admin-login-title">回到创作台</h1>
        <p>用一段安静的验证，连接文章、数据与站点的日常。</p>
      </div>

      <form class="admin-login__form" novalidate @submit.prevent="submit">
        <p v-if="error" class="admin-login__error" role="alert">{{ error }}</p>

        <div class="field">
          <label :for="usernameId">用户名</label>
          <input
            :id="usernameId"
            v-model="username"
            name="username"
            type="text"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            :disabled="pending"
            autofocus
            required
          >
        </div>

        <div class="field">
          <label :for="passwordId">密码</label>
          <input
            :id="passwordId"
            v-model="password"
            name="password"
            type="password"
            autocomplete="current-password"
            :disabled="pending"
            required
          >
        </div>

        <button type="submit" class="btn admin-login__submit" :disabled="pending">
          {{ pending ? '正在验证…' : '进入后台' }}
        </button>
        <p v-if="pending" class="admin-login__pending" role="status" aria-live="polite">正在验证账号信息，请稍候。</p>
        <p class="admin-login__privacy">凭据只用于本次验证，密码不会写入网址或本地存储。</p>
      </form>
    </section>
  </main>
</template>

<style scoped>
.admin-login {
  display: grid;
  place-items: center;
  min-height: 100vh;
  min-width: 0;
  padding: 1rem;
  overflow-x: clip;
}
.admin-login__card {
  display: grid;
  width: min(100%, 58rem);
  min-width: 0;
  overflow: hidden;
}
.admin-login__intro,
.admin-login__form { min-width: 0; padding: clamp(1.25rem, 6vw, 2.75rem); }
.admin-login__intro {
  position: relative;
  display: grid;
  align-content: end;
  min-height: 16rem;
  background:
    radial-gradient(circle at 18% 15%, rgba(255, 246, 221, .72), transparent 35%),
    linear-gradient(145deg, rgba(43, 131, 240, .2), rgba(169, 155, 255, .12) 55%, rgba(232, 182, 76, .18));
}
.admin-login__intro::after {
  content: "不辍";
  position: absolute;
  right: -.45rem;
  top: -.8rem;
  color: color-mix(in srgb, var(--blue-500) 12%, transparent);
  font-family: var(--font-serif);
  font-size: clamp(6rem, 30vw, 11rem);
  font-weight: 900;
  line-height: 1;
  writing-mode: vertical-rl;
  pointer-events: none;
}
.admin-login__brand {
  position: absolute;
  z-index: 1;
  top: 1rem;
  left: 1rem;
  display: inline-flex;
  align-items: center;
  gap: .55rem;
  min-height: 2.75rem;
  color: var(--blue-700);
}
.admin-login__brand > span {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: .8rem;
  background: linear-gradient(145deg, var(--blue-400), var(--blue-700));
  color: #fff;
  font-family: var(--font-serif);
}
.admin-login__intro .eyebrow,
.admin-login__intro h1,
.admin-login__intro > p:last-child { position: relative; z-index: 1; }
.admin-login__intro .eyebrow { margin: 0 0 .35rem; }
.admin-login__intro h1 { font-size: clamp(2rem, 10vw, 3.4rem); }
.admin-login__intro > p:last-child { max-width: 38ch; margin: .65rem 0 0; color: var(--ink-2); }
.admin-login__form { display: grid; align-content: center; gap: 1rem; background: color-mix(in srgb, var(--glass-bg) 86%, transparent); }
.admin-login__error {
  margin: 0;
  padding: .8rem .9rem;
  border: 1px solid color-mix(in srgb, var(--coral) 45%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--coral) 12%, transparent);
  color: var(--ink-2);
  font-size: .875rem;
}
.admin-login__submit { width: 100%; margin-top: .2rem; }
.admin-login__pending,
.admin-login__privacy { margin: 0; color: var(--ink-3); font-size: .8rem; line-height: 1.6; }
.admin-login__pending { color: var(--blue-600); }

@media (min-width: 48rem) {
  .admin-login { padding: 2rem; }
  .admin-login__card { grid-template-columns: minmax(0, 1.12fr) minmax(19rem, .88fr); }
  .admin-login__intro { min-height: 34rem; }
}
</style>
