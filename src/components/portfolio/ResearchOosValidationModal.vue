<template>
  <div v-if="open" class="modal-overlay" @click.self="$emit('close')">
    <section class="modal-panel" role="dialog" aria-modal="true" aria-label="创建 OOS 验证">
      <header class="modal-head">
        <div>
          <h3>创建 OOS 验证</h3>
          <p class="muted">源任务作为 selection 窗口；holdout 只跑选中的这一组参数，不再扫网格。</p>
        </div>
        <button type="button" class="link-btn" @click="$emit('close')">关闭 ✕</button>
      </header>

      <p class="combo-line">
        <span class="combo-label">组合</span>{{ comboLabel }}
      </p>

      <div class="date-grid">
        <label>
          holdout 起始日
          <input v-model="holdoutStart" type="date" />
        </label>
        <label>
          holdout 结束日
          <input v-model="holdoutEnd" type="date" />
        </label>
        <label>
          选择窗口
          <input :value="selectionWindowLabel" disabled />
        </label>
      </div>

      <p class="hint">
        源任务 = selection 窗口 {{ selectionStart || '-' }} → {{ selectionEnd || '-' }}。
        holdout 必须晚于源任务结束，且源任务不能已经看过 holdout 年份。
      </p>
      <p v-if="!hasHoldoutData" class="error">
        源任务已覆盖到最新可用数据，没有 holdout 窗口；请先创建一个提前截止的 selection 任务。
      </p>
      <p v-else-if="holdoutDays < 7" class="warn">
        holdout 样本不足 7 天，结果参考意义有限。
      </p>
      <p v-else-if="rebalanceDays && holdoutDays < rebalanceDays" class="warn">
        holdout 仅 {{ holdoutDays }} 天，短于该组合的调仓周期（{{ rebalanceDays }} 日），
        最多只能验证不到一个完整周期。
        如需长窗口验证，先「加载原参数」把 end_date 提前重跑一个 selection 任务，再从那个任务创建 OOS。
      </p>
      <p v-if="validationError" class="error">{{ validationError }}</p>
      <p v-if="error" class="error">{{ error }}</p>

      <footer class="modal-actions">
        <button type="button" class="secondary" @click="$emit('close')">取消</button>
        <button type="button" class="primary" :disabled="submitting || !canSubmit" @click="submit">
          {{ submitting ? '创建中…' : '创建 OOS 任务' }}
        </button>
      </footer>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  job: { type: Object, default: null },
  row: { type: Object, default: null },
  submitting: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close', 'submit'])

const holdoutStart = ref('')
const holdoutEnd = ref('')
const validationError = ref('')
const todayIso = new Date().toISOString().slice(0, 10)

const comboLabel = computed(() => {
  const row = props.row || {}
  const parts = []
  if (row.top_n != null) parts.push(`Top${row.top_n}`)
  if (row.rebalance_interval_days != null) parts.push(`${row.rebalance_interval_days} 日`)
  if (row.variant) parts.push(String(row.variant).replace('growth_cycle_active_', '').replace('growth_cycle_', ''))
  if (row.regime_mode) parts.push(String(row.regime_mode).includes('bull') ? 'bull' : String(row.regime_mode))
  if (row.trailing_stop_pct != null) parts.push(`${Math.round(Number(row.trailing_stop_pct) * 100)}% 止盈`)
  return parts.join(' · ') || row.combo_key || '选中组合'
})

const selectionStart = computed(() => toIsoDate(props.job?.start_date))
const selectionEnd = computed(() => toIsoDate(props.job?.end_date))
const selectionWindowLabel = computed(() => {
  if (!selectionStart.value || !selectionEnd.value) return '-'
  return `${selectionStart.value} → ${selectionEnd.value}`
})
const holdoutDays = computed(() => {
  if (!holdoutStart.value || !holdoutEnd.value) return 0
  const start = Date.parse(`${holdoutStart.value}T00:00:00Z`)
  const end = Date.parse(`${holdoutEnd.value}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  return Math.round((end - start) / 86400000)
})
const rebalanceDays = computed(() => {
  const value = Number(props.row?.rebalance_interval_days)
  return Number.isFinite(value) && value > 0 ? value : 0
})
const hasHoldoutData = computed(() => (
  Boolean(holdoutStart.value)
  && Boolean(holdoutEnd.value)
  && holdoutStart.value <= todayIso
  && holdoutEnd.value <= todayIso
))

const canSubmit = computed(() => (
  Boolean(holdoutStart.value)
  && Boolean(holdoutEnd.value)
  && Boolean(selectionEnd.value)
  && holdoutStart.value > selectionEnd.value
  && holdoutEnd.value >= holdoutStart.value
  && hasHoldoutData.value
))

watch(
  () => [props.open, props.job?.job_id],
  () => {
    if (!props.open) return
    const end = toIsoDate(props.job?.end_date)
    holdoutStart.value = end ? addDays(end, 1) : ''
    holdoutEnd.value = todayIso
    validationError.value = ''
  },
  { immediate: true },
)

function toIsoDate(value) {
  const text = String(value || '').trim()
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  return ''
}

function addDays(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return ''
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function submit() {
  validationError.value = ''
  if (!holdoutStart.value || !holdoutEnd.value) {
    validationError.value = '请填写 holdout 起止日'
    return
  }
  if (holdoutStart.value <= selectionEnd.value) {
    validationError.value = 'holdout 起始日必须晚于选择窗口结束日'
    return
  }
  if (holdoutEnd.value < holdoutStart.value) {
    validationError.value = 'holdout 结束日必须晚于起始日'
    return
  }
  emit('submit', {
    selection_start_date: selectionStart.value,
    selection_end_date: selectionEnd.value,
    holdout_start_date: holdoutStart.value,
    holdout_end_date: holdoutEnd.value,
  })
}
</script>

<style scoped>
.modal-overlay {
  align-items: center;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  inset: 0;
  justify-content: center;
  position: fixed;
  z-index: 3000;
}

.modal-panel {
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 18px 50px rgba(15, 23, 42, 0.30);
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 560px;
  padding: 18px 20px;
  width: calc(100% - 32px);
}

.modal-head {
  align-items: flex-start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.modal-head h3 {
  margin: 0 0 3px;
}

.modal-head .muted {
  color: #64748b;
  font-size: 12px;
  margin: 0;
}

.link-btn {
  background: transparent;
  border: none;
  color: #0f6bdc;
  cursor: pointer;
  font-size: 12px;
  padding: 0;
}

.combo-line {
  background: #f8fafc;
  border: 1px solid #e6eaf0;
  border-radius: 8px;
  color: #172033;
  font-size: 13px;
  margin: 0;
  padding: 8px 10px;
}

.combo-label {
  color: #94a3b8;
  font-size: 11px;
  font-weight: 700;
  margin-right: 8px;
}

.date-grid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
}

.date-grid label {
  color: #334155;
  display: flex;
  flex-direction: column;
  font-size: 12px;
  gap: 5px;
}

.date-grid input {
  border: 1px solid #d7dde7;
  border-radius: 7px;
  font-size: 13px;
  padding: 7px 8px;
}

.hint {
  color: #94a3b8;
  font-size: 11.5px;
  line-height: 1.55;
  margin: 0;
}

.error {
  color: #991b1b;
  font-size: 12px;
  margin: 0;
}

.warn {
  color: #92400e;
  font-size: 12px;
  margin: 0;
}

.modal-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

.primary,
.secondary {
  border-radius: 7px;
  cursor: pointer;
  font-weight: 600;
  padding: 8px 12px;
}

.primary {
  background: #111827;
  border: 1px solid #111827;
  color: #fff;
}

.primary:disabled {
  background: #9ca3af;
  border-color: #9ca3af;
  cursor: not-allowed;
}

.secondary {
  background: #fff;
  border: 1px solid #cbd5e1;
  color: #334155;
}
</style>
