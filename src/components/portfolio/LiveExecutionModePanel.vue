<template>
  <section class="live-execution-card">
    <div class="card-header">
      <div>
        <h3>实盘自动换仓</h3>
        <p class="summary-text">
          <template v-if="!ready">正在读取开关状态…</template>
          <template v-else-if="enabled">
            调仓日计划自动批准，并在 19:35–22:00 自动 dry-run 后发布实盘信号；
            风控拦截时只发钉钉告警、不下单。
          </template>
          <template v-else>
            关闭：调仓日计划仍需人工批准，再手动做实盘预检与发布。
          </template>
        </p>
      </div>
      <span v-if="ready" class="status-badge" :class="enabled ? 'safe' : 'off'">
        {{ enabled ? '已开启' : '已关闭' }}
      </span>
    </div>

    <div v-if="ready" class="settings-row">
      <div class="settings-copy">
        <span class="settings-label">发布账户</span>
        <span>{{ accountLabel }}</span>
        <span v-if="updatedLabel" class="muted"> · {{ updatedLabel }}</span>
        <span class="muted"> · 修改后从下一个生成的调仓计划起生效</span>
      </div>
      <div class="settings-controls">
        <button
          type="button"
          class="primary"
          :disabled="saving || !planId || (!enabled && !canEnable)"
          @click="toggle"
        >
          {{ saving ? '保存中…' : (enabled ? '关闭自动换仓' : '开启自动换仓') }}
        </button>
      </div>
      <p v-if="saveError" class="error-text">{{ saveError }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { updatePortfolioPlanLiveExecutionMode } from '../../api/portfolioPlans'

const props = defineProps({
  setting: { type: Object, default: null },
  planId: { type: String, default: '' },
})

const emit = defineEmits(['setting-updated'])

const saving = ref(false)
const saveError = ref('')

const ready = computed(() => Boolean(props.setting))
const enabled = computed(() => Boolean(props.setting?.enabled))
const accountId = computed(() => String(props.setting?.securities_account_id || ''))
const canEnable = computed(() => accountId.value !== '')
const accountLabel = computed(() => (
  accountId.value ? `账户 …${accountId.value.slice(-6)}` : '未绑定账户'
))

function formatUpdatedAt(value) {
  if (!value) return ''
  const raw = String(value)
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const date = new Date(iso.endsWith('Z') ? iso : `${iso}Z`)
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleString('zh-CN', { hour12: false })
}

const updatedLabel = computed(() => {
  if (!props.setting?.updated_at) return ''
  const when = formatUpdatedAt(props.setting.updated_at)
  if (props.setting?.updated_source === 'db_backfill') {
    return `初始启用（运维直写） · ${when}`
  }
  const operator = String(props.setting?.updated_by || '')
  const suffix = operator ? ` · 用户 …${operator.slice(-6)}` : ''
  return `最近修改 ${when}${suffix}`
})

async function toggle() {
  if (!props.planId || saving.value) return
  if (!enabled.value) {
    if (!canEnable.value) {
      saveError.value = '该血缘未绑定实盘账户，无法开启自动换仓。'
      return
    }
    const ok = window.confirm(
      '开启后，调仓日计划会自动批准，并在当晚 19:35–22:00 自动发布实盘信号。\n'
      + '风控拦截时会停手并钉钉告警，不会自动下单。确定开启？'
    )
    if (!ok) return
  }

  saving.value = true
  saveError.value = ''
  try {
    await updatePortfolioPlanLiveExecutionMode(props.planId, {
      live_execution_mode: enabled.value ? 'manual_review' : 'auto_publish',
    })
    emit('setting-updated')
  } catch (error) {
    const detail = error?.response?.data?.detail
    saveError.value = (detail && (detail.message || detail)) || error?.message || '保存失败'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.live-execution-card {
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  margin-bottom: 16px;
  padding: 14px 16px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}

.card-header h3 {
  margin: 0 0 4px;
  font-size: 16px;
}

.summary-text {
  margin: 0;
  color: #475569;
  font-size: 13px;
  line-height: 1.5;
}

.status-badge {
  border-radius: 999px;
  font-size: 12px;
  padding: 2px 10px;
  white-space: nowrap;
}

.status-badge.safe {
  background: #dcfce7;
  color: #166534;
}

.status-badge.off {
  background: #e2e8f0;
  color: #475569;
}

.settings-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
}

.settings-copy {
  color: #334155;
  font-size: 13px;
}

.settings-label {
  color: #64748b;
  margin-right: 6px;
}

.settings-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.primary {
  background: #2563eb;
  border: 0;
  border-radius: 6px;
  color: #fff;
  cursor: pointer;
  font-size: 13px;
  padding: 6px 12px;
}

.primary:disabled {
  background: #94a3b8;
  cursor: not-allowed;
}

.muted {
  color: #64748b;
}

.error-text {
  color: #b91c1c;
  font-size: 13px;
  flex-basis: 100%;
  margin: 0;
}
</style>
