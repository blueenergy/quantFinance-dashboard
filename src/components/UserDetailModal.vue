<template>
  <div v-if="user" class="modal-overlay" @click="emitClose">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h3>👤 用户详情</h3>
        <button @click="emitClose" class="close-btn">×</button>
      </div>
      <div class="modal-body">
        <div class="user-info">
          <p><strong>用户名:</strong> {{ user.username }}</p>
          <p><strong>邮箱:</strong> {{ user.email }}</p>
          <p><strong>姓名:</strong> {{ user.full_name || '未设置' }}</p>
          <p><strong>状态:</strong> {{ user.is_active ? '激活' : '禁用' }}</p>
          <p><strong>权限:</strong> {{ user.is_admin ? '管理员' : '普通用户' }}</p>
          <p><strong>注册时间:</strong> {{ formatDate(user.created_at) }}</p>
          <p><strong>最后登录:</strong> {{ formatDate(user.last_login) || '从未' }}</p>
        </div>

        <div class="notify-section">
          <h4>📣 飞书通知</h4>
          <p v-if="loading" class="notify-hint">加载中…</p>
          <template v-else>
            <p v-if="feishuBinding && feishuBinding.status === 'active'">
              已绑定：<code>{{ feishuBinding.external_id }}</code>
              <span class="notify-meta">量化助手 · {{ formatDate(feishuBinding.bound_at) }}</span>
            </p>
            <p v-else class="notify-hint">未绑定</p>
            <div class="notify-form">
              <input v-model="openId" type="text" placeholder="ou_..." class="notify-input" />
              <button @click="saveBinding" :disabled="saving" class="btn-save">
                {{ saving ? '保存中…' : (feishuBinding && feishuBinding.status === 'active' ? '更新绑定' : '绑定') }}
              </button>
              <button
                v-if="feishuBinding && feishuBinding.status === 'active'"
                @click="revokeBinding"
                class="btn-revoke"
                :disabled="saving"
              >解绑</button>
            </div>
            <p v-if="error" class="notify-error">{{ error }}</p>
            <p class="notify-tip">open_id 必须是“量化助手”应用下的 ou_...；不要填其他应用的 ID。</p>
          </template>
        </div>

        <div class="notify-section">
          <h4>📧 邮件通知</h4>
          <p v-if="loading" class="notify-hint">加载中…</p>
          <template v-else>
            <p v-if="emailBinding && emailBinding.status === 'active'">
              已绑定：<code>{{ emailBinding.external_id }}</code>
              <span class="notify-meta">邮件 · {{ formatDate(emailBinding.bound_at) }}</span>
            </p>
            <p v-else class="notify-hint">未绑定</p>
            <div class="notify-form">
              <input v-model="emailAddress" type="email" placeholder="name@example.com" class="notify-input" />
              <button @click="saveEmailBinding" :disabled="saving" class="btn-save">
                {{ saving ? '保存中…' : (emailBinding && emailBinding.status === 'active' ? '更新绑定' : '绑定') }}
              </button>
              <button
                v-if="emailBinding && emailBinding.status === 'active'"
                @click="revokeEmailBinding"
                class="btn-revoke"
                :disabled="saving"
              >解绑</button>
            </div>
            <p v-if="error" class="notify-error">{{ error }}</p>
            <p class="notify-tip">飞书发送失败时自动降级到邮件；没有飞书绑定时直接用邮件。</p>
          </template>
        </div>

        <div v-if="stats" class="user-stats">
          <h4>📊 用户统计</h4>
          <p><strong>自选股数量:</strong> {{ stats.watchlist_count }}</p>
          <h4>🔐 最近登录记录</h4>
          <div class="recent-logins">
            <div v-for="login in stats.recent_logins" :key="login._id" class="login-record">
              <span class="login-time">{{ formatDate(login.login_time) }}</span>
              <span class="login-ip">{{ login.ip_address }}</span>
              <span :class="login.success ? 'tag tag-status-success' : 'tag tag-status-failed'">{{ login.success ? '成功' : '失败' }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import request from '../utils/request'

const props = defineProps({
  user: { type: Object, default: null },
  stats: { type: Object, default: null },
  formatDate: { type: Function, required: true }
})
const emit = defineEmits(['close'])
const emitClose = () => emit('close')

const bindings = ref([])
const loading = ref(false)
const openId = ref('')
const emailAddress = ref('')
const saving = ref(false)
const error = ref('')

const feishuBinding = computed(() => {
  const rows = bindings.value.filter((item) => item.channel === 'feishu' && item.app_key === 'advisor')
  return rows.find((item) => item.status === 'active') || rows[0] || null
})

const emailBinding = computed(() => {
  const rows = bindings.value.filter((item) => item.channel === 'email' && item.app_key === 'smtp')
  return rows.find((item) => item.status === 'active') || rows[0] || null
})

const loadBindings = async () => {
  if (!props.user?.id) return
  loading.value = true
  error.value = ''
  try {
    const body = await request({
      method: 'get',
      url: `/admin/users/${props.user.id}/notify-bindings`,
    })
    bindings.value = body?.bindings || []
    openId.value = feishuBinding.value?.external_id || ''
    emailAddress.value = emailBinding.value?.external_id || ''
  } catch (e) {
    error.value = '加载绑定失败: ' + (e.response?.data?.detail || e.message)
  } finally {
    loading.value = false
  }
}

watch(() => props.user?.id, loadBindings, { immediate: true })

const saveBinding = async () => {
  const value = (openId.value || '').trim()
  if (!value) {
    error.value = '请输入 open_id'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await request({
      method: 'put',
      url: `/admin/users/${props.user.id}/notify-bindings/feishu`,
      data: { app_key: 'advisor', external_id: value },
    })
    await loadBindings()
  } catch (e) {
    error.value = '保存失败: ' + (e.response?.data?.detail || e.message)
  } finally {
    saving.value = false
  }
}

const revokeBinding = async () => {
  if (!confirm('确定撤销该用户的飞书通知绑定？')) return
  saving.value = true
  error.value = ''
  try {
    await request({
      method: 'delete',
      url: `/admin/users/${props.user.id}/notify-bindings/feishu/advisor`,
    })
    await loadBindings()
  } catch (e) {
    error.value = '撤销失败: ' + (e.response?.data?.detail || e.message)
  } finally {
    saving.value = false
  }
}

const saveEmailBinding = async () => {
  const value = (emailAddress.value || '').trim()
  if (!value) {
    error.value = '请输入邮箱地址'
    return
  }
  saving.value = true
  error.value = ''
  try {
    await request({
      method: 'put',
      url: `/admin/users/${props.user.id}/notify-bindings/email`,
      data: { app_key: 'smtp', external_id: value },
    })
    await loadBindings()
  } catch (e) {
    error.value = '保存失败: ' + (e.response?.data?.detail || e.message)
  } finally {
    saving.value = false
  }
}

const revokeEmailBinding = async () => {
  if (!confirm('确定撤销该用户的邮件通知绑定？')) return
  saving.value = true
  error.value = ''
  try {
    await request({
      method: 'delete',
      url: `/admin/users/${props.user.id}/notify-bindings/email/smtp`,
    })
    await loadBindings()
  } catch (e) {
    error.value = '撤销失败: ' + (e.response?.data?.detail || e.message)
  } finally {
    saving.value = false
  }
}
</script>
<style scoped>
.modal-content { max-width: 600px; }
.login-record { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 10px; background: rgba(0, 0, 0, 0.04); border-radius: 6px; }
.recent-logins { display: flex; flex-direction: column; gap: 8px; }
.notify-section { margin-top: 16px; padding-top: 12px; border-top: 1px solid rgba(0, 0, 0, 0.08); }
.notify-section h4 { margin: 0 0 8px; }
.notify-hint { color: #888; font-size: 13px; }
.notify-meta { margin-left: 8px; color: #888; font-size: 12px; }
.notify-form { display: flex; gap: 8px; margin-top: 8px; }
.notify-input { flex: 1; padding: 6px 8px; border: 1px solid #ddd; border-radius: 6px; font-family: monospace; font-size: 12px; }
.btn-save, .btn-revoke { padding: 6px 10px; border-radius: 6px; cursor: pointer; }
.btn-save { border: 1px solid #1976d2; background: #1976d2; color: #fff; }
.btn-save:disabled, .btn-revoke:disabled { opacity: 0.6; cursor: default; }
.btn-revoke { border: 1px solid #f0c0c0; background: #fff; color: #c62828; }
.notify-error { color: #c62828; font-size: 12px; margin-top: 6px; }
.notify-tip { color: #888; font-size: 11px; margin-top: 6px; }
@media (max-width: 768px) { .modal-content { width: 95%; } }
</style>
