<template>
  <div class="login-page" :class="{ 'login-page-overlay': sessionExpired }">
    <div class="brand">
      <img class="brand-icon" :src="brandIcon" alt="悟空量化" />
      <h1>悟空量化</h1>
      <p>连接你的 A 股量化系统</p>
    </div>

    <form class="login-card" @submit.prevent="submit">
      <div v-if="sessionExpired" class="session-notice">登录已过期，请重新登录</div>
      <div v-if="error" class="error-box">{{ error }}</div>

      <div class="field">
        <label for="username">用户名</label>
        <input
          id="username"
          v-model.trim="form.username"
          name="username"
          autocomplete="username"
          autocapitalize="off"
          autocorrect="off"
          placeholder="请输入用户名"
          :disabled="loading"
        />
      </div>

      <div class="field">
        <label for="password">密码</label>
        <input
          id="password"
          v-model="form.password"
          type="password"
          name="password"
          autocomplete="current-password"
          placeholder="请输入密码"
          :disabled="loading"
        />
      </div>

      <div class="field">
        <label for="captcha">验证码</label>
        <div class="captcha-row">
          <input
            id="captcha"
            v-model.trim="form.captchaCode"
            name="captcha"
            autocomplete="off"
            autocapitalize="characters"
            placeholder="请输入图形验证码"
            :disabled="loading"
          />
          <button
            type="button"
            class="captcha-img"
            :disabled="captchaLoading"
            aria-label="刷新验证码"
            @click="loadCaptcha"
          >
            <img v-if="captchaImage" :src="captchaImage" alt="图形验证码" />
            <span v-else>{{ captchaLoading ? '加载中...' : '点击加载' }}</span>
          </button>
        </div>
      </div>

      <button class="btn btn-primary btn-block" type="submit" :disabled="loading || captchaLoading">
        {{ loading ? '登录中...' : '登 录' }}
      </button>
    </form>

    <p class="login-foot">安装到主屏幕：Safari 分享 → 添加到主屏幕</p>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { fetchCaptcha, loginWithPassword, setSession } from '../api.js'

const emit = defineEmits(['login-success'])
const props = defineProps({
  sessionExpired: { type: Boolean, default: false },
  initialUsername: { type: String, default: '' },
})
const brandIcon = `${import.meta.env.BASE_URL}icons/icon-192-v2.png`

const form = reactive({
  username: props.initialUsername || '',
  password: '',
  captchaCode: '',
})
const captchaId = ref('')
const captchaImage = ref('')
const captchaLoading = ref(false)
const loading = ref(false)
const error = ref('')

async function loadCaptcha() {
  captchaLoading.value = true
  try {
    const data = await fetchCaptcha()
    if (!data?.captcha_id || !data?.image) {
      throw new Error('验证码数据异常')
    }
    captchaId.value = data.captcha_id
    captchaImage.value = data.image
    form.captchaCode = ''
  } catch (err) {
    captchaId.value = ''
    captchaImage.value = ''
    error.value = `验证码加载失败：${err?.message || '请稍后重试'}`
  } finally {
    captchaLoading.value = false
  }
}

async function submit() {
  if (loading.value) return
  error.value = ''
  if (!form.username || !form.password) {
    error.value = '请输入用户名和密码'
    return
  }
  if (!form.captchaCode) {
    error.value = '请输入图形验证码'
    return
  }
  if (!captchaId.value) {
    error.value = '验证码已失效，请点击图片刷新'
    return
  }
  loading.value = true
  try {
    const data = await loginWithPassword({
      username: form.username,
      password: form.password,
      captchaId: captchaId.value,
      captchaCode: form.captchaCode,
    })
    if (!data?.access_token) {
      throw new Error('登录响应异常，请稍后重试')
    }
    setSession(data)
    emit('login-success', data)
  } catch (err) {
    error.value = err?.message || '登录失败'
    await loadCaptcha()
  } finally {
    loading.value = false
  }
}

onMounted(loadCaptcha)
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  max-width: 440px;
  margin: 0 auto;
  padding: calc(56px + var(--safe-top)) 24px 32px;
  display: flex;
  flex-direction: column;
}

.login-page-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  max-width: none;
  overflow-y: auto;
  background: var(--bg);
  align-items: center;
  padding-top: calc(24px + var(--safe-top));
}

.login-page-overlay > * {
  width: 100%;
  max-width: 392px;
}

.session-notice {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 13px;
  text-align: center;
}

.brand {
  text-align: center;
  margin-bottom: 28px;
}

.brand-icon {
  width: 68px;
  height: 68px;
  border-radius: 16px;
  box-shadow: 0 8px 20px rgba(4, 102, 200, 0.22);
}

.brand h1 {
  margin: 12px 0 4px;
  font-size: 24px;
  font-weight: 800;
}

.brand p {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.login-card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 18px 16px;
}

.captcha-img {
  width: 112px;
  height: 46px;
  overflow: hidden;
}

.captcha-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.login-foot {
  margin-top: 18px;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
}
</style>
