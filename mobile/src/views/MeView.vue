<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1>我的</h1>
        <p class="page-sub">账号与安装</p>
      </div>
    </div>

    <section class="card">
      <div class="user-row">
        <div class="avatar">{{ avatarText }}</div>
        <div class="user-meta">
          <div class="list-title">{{ user?.username || '未登录' }}</div>
          <div class="list-sub">{{ user?.email || '-' }}</div>
        </div>
      </div>
      <div class="chip-row" style="margin-top: 10px">
        <span class="chip chip-primary">{{ serviceLevelLabel }}</span>
        <span v-if="user?.is_admin" class="chip chip-warn">管理员</span>
        <span class="chip">ID {{ user?.id ?? '-' }}</span>
      </div>
    </section>

    <section v-if="!standalone" class="card">
      <div class="card-title"><span>安装到主屏幕</span></div>
      <ol class="steps">
        <li>用 Safari 打开本页面</li>
        <li>点击底部「分享」按钮</li>
        <li>选择「添加到主屏幕」</li>
      </ol>
      <p class="muted" style="font-size: 12px; margin: 6px 0 0">
        安装后全屏独立打开，弱网下也能看到上次加载的内容。
      </p>
    </section>
    <div v-else class="notice">已作为独立 App 运行（PWA 模式）</div>

    <section class="card">
      <div class="card-title"><span>快捷</span></div>
      <a class="btn btn-block link-btn" href="/">打开桌面版</a>
      <button type="button" class="btn btn-block" style="margin-top: 8px" @click="reloadPage">刷新页面</button>
    </section>

    <button type="button" class="btn btn-block btn-logout" @click="logout">退出登录</button>
    <p class="foot">悟空量化移动端 · www.wukongquant.top/m/</p>
  </div>
</template>

<script setup>
import { computed, onActivated, ref } from 'vue'
import { clearSession, getStoredUser } from '../api.js'

const SERVICE_LEVEL_LABELS = {
  free: '免费版',
  basic: '基础版',
  vip: 'VIP',
  premium: '高级版',
}

const user = ref(getStoredUser())
const standalone = ref(false)

const avatarText = computed(() => {
  const name = String(user.value?.username || '?').trim()
  return name.slice(0, 1).toUpperCase() || '?'
})

const serviceLevelLabel = computed(() => {
  const level = String(user.value?.service_level || '').trim()
  return SERVICE_LEVEL_LABELS[level] || level || '未知'
})

function updateStandalone() {
  try {
    standalone.value =
      Boolean(window.navigator?.standalone) ||
      Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
  } catch {
    standalone.value = false
  }
}

function reloadPage() {
  window.location.reload()
}

function logout() {
  clearSession()
  window.dispatchEvent(new Event('mobile:unauthorized'))
}

onActivated(() => {
  user.value = getStoredUser()
  updateStandalone()
})
</script>

<style scoped>
.user-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.avatar {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: var(--primary);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 19px;
  font-weight: 700;
  flex-shrink: 0;
}

.user-meta {
  min-width: 0;
}

.steps {
  margin: 0;
  padding-left: 20px;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.9;
}

.link-btn {
  text-align: center;
  display: block;
  color: var(--text);
}

.btn-logout {
  color: var(--danger);
  border-color: #f5c2c2;
  background: #fff;
}

.foot {
  margin: 16px 0 0;
  text-align: center;
  font-size: 11px;
  color: var(--muted);
}
</style>
