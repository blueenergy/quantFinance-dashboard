<template>
  <NotificationCenterView v-if="showNotifications" @back="showNotifications = false" />

  <div v-else class="page">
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

    <button type="button" class="card notif-entry" @click="showNotifications = true">
      <span class="notif-entry-icon" aria-hidden="true">🔔</span>
      <span class="notif-entry-main">
        <span class="notif-entry-title">通知中心</span>
        <span class="notif-entry-sub">{{ unreadCount ? `${unreadCount} 条未读通知` : '暂无未读通知' }}</span>
      </span>
      <span v-if="unreadCount" class="notif-badge">{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
      <span class="notif-arrow" aria-hidden="true">›</span>
    </button>

    <section class="card">
      <div class="card-title">
        <span>通知设置</span>
        <span class="chip" :class="pushActive ? 'chip-primary' : ''">{{ pushStatusLabel }}</span>
      </div>

      <div v-if="environmentIssue" class="notice">{{ environmentIssue.message }}</div>
      <div v-else-if="!pushConfig.available" class="notice">服务端尚未配置推送服务，暂不可开启。</div>

      <div class="setting-row">
        <div>
          <div class="setting-label">移动端推送通知</div>
          <div class="setting-sub">通知会同步到本机通知栏；站内通知中心始终保留</div>
        </div>
        <button
          type="button"
          class="switch"
          :class="{ on: pushActive }"
          role="switch"
          :aria-checked="pushActive"
          :disabled="pushBusy || (!pushActive && !canEnablePush)"
          @click="togglePush"
        >
          <span class="switch-knob" />
        </button>
      </div>

      <div v-if="permission === 'denied'" class="setting-tip">
        浏览器通知权限已被拒绝，请到系统/浏览器设置中允许「悟空量化」的通知后重试。
      </div>
      <div v-else-if="pushState.status === 'unauthorized'" class="setting-tip">
        系统层面尚未授权：点右侧开关重新开启，并在 iOS 弹出的权限框中点「允许」。
        （设置 → 通知 里出现「悟空量化」才算生效）
      </div>

      <div class="setting-group">
        <div class="setting-group-title">推送类别</div>
        <label class="check-row">
          <input
            type="checkbox"
            :checked="settings.push_signal_enabled"
            :disabled="!pushActive"
            @change="updateField('push_signal_enabled', $event.target.checked)"
          />
          <span>交易信号与执行</span>
        </label>
        <label class="check-row">
          <input
            type="checkbox"
            :checked="settings.push_system_enabled"
            :disabled="!pushActive"
            @change="updateField('push_system_enabled', $event.target.checked)"
          />
          <span>系统告警</span>
        </label>
        <label class="check-row">
          <input
            type="checkbox"
            :checked="settings.push_report_enabled"
            :disabled="!pushActive"
            @change="updateField('push_report_enabled', $event.target.checked)"
          />
          <span>日报与研究</span>
        </label>
        <label class="check-row">
          <input
            type="checkbox"
            :checked="settings.push_other_enabled"
            :disabled="!pushActive"
            @change="updateField('push_other_enabled', $event.target.checked)"
          />
          <span>其他通知</span>
        </label>
      </div>

      <div class="setting-group">
        <label class="check-row">
          <input
            type="checkbox"
            :checked="settings.push_quiet_enabled"
            :disabled="!pushActive"
            @change="updateField('push_quiet_enabled', $event.target.checked)"
          />
          <span>免打扰时段（高优先级告警不受限）</span>
        </label>
        <div v-if="settings.push_quiet_enabled" class="quiet-row">
          <input
            type="time"
            class="time-input"
            :value="settings.push_quiet_start"
            :disabled="!pushActive"
            @change="updateField('push_quiet_start', $event.target.value)"
          />
          <span class="muted">至</span>
          <input
            type="time"
            class="time-input"
            :value="settings.push_quiet_end"
            :disabled="!pushActive"
            @change="updateField('push_quiet_end', $event.target.value)"
          />
        </div>
      </div>

      <div v-if="pushMessage" class="setting-ok">{{ pushMessage }}</div>
      <div v-if="pushError" class="error-box setting-error">{{ pushError }}</div>

      <button
        type="button"
        class="btn btn-block"
        :disabled="testBusy || !pushReadyForTest"
        @click="handleTestPush"
      >
        {{ testBusy ? '发送中...' : '发送测试通知' }}
      </button>
    </section>

    <section v-if="!standalone" class="card">
      <div class="card-title"><span>安装到主屏幕</span></div>
      <ol class="steps">
        <li>用 Safari 打开本页面</li>
        <li>点击底部「分享」按钮</li>
        <li>选择「添加到主屏幕」</li>
      </ol>
      <p class="muted" style="font-size: 12px; margin: 6px 0 0">
        安装后全屏独立打开，弱网下也能看到上次加载的内容。iOS 需安装到主屏后才能开启推送。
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
import { computed, onActivated, onBeforeUnmount, onMounted, ref } from 'vue'
import { setAssistantPage } from '../utils/assistantContext.js'
import NotificationCenterView from './NotificationCenterView.vue'
import {
  clearSession,
  fetchNotificationSettings,
  fetchPushConfig,
  getStoredUser,
  registerPushSubscription,
  revokeRefreshToken,
  sendTestPush,
  unregisterPushSubscription,
  updateNotificationSettings,
} from '../api.js'
import {
  PUSH_SETTING_DEFAULTS,
  describePushState,
  pickPushSettings,
  pushErrorMessage,
  withPushDefaults,
} from '../utils/notifications.js'
import { unreadCount, refreshUnreadCount } from '../utils/notificationsStore.js'
import {
  PushError,
  getPushSubscription,
  notificationPermission,
  pushEnvironmentIssue,
  subscribePush,
  unsubscribePush,
} from '../utils/push.js'

const SERVICE_LEVEL_LABELS = {
  free: '免费版',
  basic: '基础版',
  vip: 'VIP',
  premium: '高级版',
}

const user = ref(getStoredUser())
const standalone = ref(false)
const showNotifications = ref(false)

const settings = ref(withPushDefaults({ ...PUSH_SETTING_DEFAULTS }))
const pushConfig = ref({ available: false, public_key: null, subscription_count: 0 })
const permission = ref('default')
const hasBrowserSubscription = ref(false)
const pushBusy = ref(false)
const testBusy = ref(false)
const pushMessage = ref('')
const pushError = ref('')

const avatarText = computed(() => {
  const name = String(user.value?.username || '?').trim()
  return name.slice(0, 1).toUpperCase() || '?'
})

const serviceLevelLabel = computed(() => {
  const level = String(user.value?.service_level || '').trim()
  return SERVICE_LEVEL_LABELS[level] || level || '未知'
})

const environmentIssue = computed(() => pushEnvironmentIssue())
const pushState = computed(() =>
  describePushState({
    available: pushConfig.value.available,
    environmentIssue: environmentIssue.value,
    serverEnabled: Boolean(settings.value.web_push_enabled),
    permission: permission.value,
    hasSubscription: hasBrowserSubscription.value,
  }),
)
const pushActive = computed(() => pushState.value.active)
const canEnablePush = computed(() => pushConfig.value.available && !environmentIssue.value)
const pushStatusLabel = computed(() => pushState.value.label)
const pushReadyForTest = computed(
  () =>
    pushConfig.value.available &&
    !environmentIssue.value &&
    (hasBrowserSubscription.value || settings.value.web_push_enabled),
)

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

async function loadSettings() {
  pushError.value = ''
  try {
    const [raw, cfg] = await Promise.allSettled([
      fetchNotificationSettings(),
      fetchPushConfig(),
    ])
    if (raw.status === 'fulfilled') settings.value = withPushDefaults(raw.value)
    if (cfg.status === 'fulfilled') pushConfig.value = cfg.value
    permission.value = notificationPermission()
    hasBrowserSubscription.value = Boolean(await getPushSubscription())
  } catch (err) {
    pushError.value = err?.message || '加载通知设置失败'
  }
}

async function togglePush() {
  if (pushBusy.value) return
  pushBusy.value = true
  pushMessage.value = ''
  pushError.value = ''
  const turningOff = pushActive.value
  try {
    if (!turningOff) {
      if (environmentIssue.value) {
        throw new PushError(environmentIssue.value.message, environmentIssue.value.code)
      }
      if (!pushConfig.value.available) {
        throw new PushError('服务端未配置推送公钥', 'server_unavailable')
      }
      const payload = await subscribePush(pushConfig.value.public_key)
      if (!payload) throw new Error('未能获取推送订阅')
      await registerPushSubscription(payload)
      await updateNotificationSettings({ web_push_enabled: true })
      settings.value.web_push_enabled = true
      hasBrowserSubscription.value = true
      permission.value = notificationPermission()
      pushMessage.value = '推送已开启，可发送一条测试通知验证'
    } else {
      await updateNotificationSettings({ web_push_enabled: false })
      settings.value.web_push_enabled = false
      pushMessage.value = '推送已关闭（站内通知仍会保留）'
    }
  } catch (err) {
    pushError.value = pushErrorMessage(err)
  } finally {
    pushBusy.value = false
  }
}

async function updateField(key, value) {
  const previous = settings.value[key]
  settings.value[key] = value
  pushError.value = ''
  try {
    await updateNotificationSettings(pickPushSettings({ [key]: value }))
  } catch (err) {
    settings.value[key] = previous
    pushError.value = err?.message || '保存设置失败'
  }
}

async function handleTestPush() {
  if (testBusy.value) return
  testBusy.value = true
  pushMessage.value = ''
  pushError.value = ''
  try {
    const body = await sendTestPush()
    const sent = body?.data?.sent ?? 1
    pushMessage.value = `测试通知已发送（${sent} 台设备）`
  } catch (err) {
    pushError.value = pushErrorMessage(err)
  } finally {
    testBusy.value = false
  }
}

async function logout() {
  try {
    const old = await unsubscribePush()
    if (old?.endpoint) await unregisterPushSubscription(old.endpoint)
  } catch {
    // Best-effort cleanup; logout must always succeed.
  }
  await revokeRefreshToken()
  clearSession()
  window.dispatchEvent(new Event('mobile:logged-out'))
}

function handleOpenNotifications() {
  showNotifications.value = true
}

/** Re-read permission and the browser subscription, e.g. after the user came
 * back from iOS Settings or re-granted permission in a system dialog. */
async function refreshSystemState() {
  permission.value = notificationPermission()
  try {
    hasBrowserSubscription.value = Boolean(await getPushSubscription())
  } catch {
    hasBrowserSubscription.value = false
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') refreshSystemState()
}

onMounted(() => {
  window.addEventListener('mobile:open-notifications', handleOpenNotifications)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})
onBeforeUnmount(() => {
  window.removeEventListener('mobile:open-notifications', handleOpenNotifications)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})

onActivated(() => {
  setAssistantPage('me')
  user.value = getStoredUser()
  updateStandalone()
  loadSettings()
  refreshUnreadCount()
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

.notif-entry {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  text-align: left;
}

.notif-entry-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--primary-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  flex-shrink: 0;
}

.notif-entry-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.notif-entry-title {
  font-size: 15px;
  font-weight: 700;
}

.notif-entry-sub {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}

.notif-badge {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--danger);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.notif-arrow {
  color: var(--muted);
  font-size: 20px;
  line-height: 1;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0 10px;
}

.setting-label {
  font-size: 14px;
  font-weight: 600;
}

.setting-sub {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}

.switch {
  width: 46px;
  height: 27px;
  border-radius: 999px;
  border: 0;
  background: #cfd8e6;
  position: relative;
  flex-shrink: 0;
  transition: background 0.18s ease;
  padding: 0;
}

.switch.on {
  background: var(--primary);
}

.switch:disabled {
  opacity: 0.55;
}

.switch-knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 3px rgba(23, 32, 51, 0.25);
  transition: transform 0.18s ease;
}

.switch.on .switch-knob {
  transform: translateX(19px);
}

.setting-group {
  border-top: 1px solid var(--border);
  padding: 10px 0 2px;
  margin-top: 4px;
}

.setting-group-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.check-row input {
  width: 17px;
  height: 17px;
  accent-color: var(--primary);
  flex-shrink: 0;
}

.quiet-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0 6px 25px;
}

.time-input {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px 8px;
  background: #fff;
  font-size: 13px;
}

.setting-tip {
  font-size: 12px;
  color: var(--warn);
  background: var(--warn-soft);
  border-radius: 8px;
  padding: 7px 10px;
  margin-bottom: 8px;
}

.setting-ok {
  font-size: 12px;
  color: var(--down);
  background: var(--down-soft);
  border-radius: 8px;
  padding: 7px 10px;
  margin: 8px 0;
}

.setting-error {
  margin: 8px 0;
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
