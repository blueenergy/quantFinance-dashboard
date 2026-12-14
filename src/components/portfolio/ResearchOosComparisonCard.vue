<template>
  <section v-if="loading" class="oos-card muted">正在加载 OOS 对比…</section>
  <section v-else-if="error" class="oos-card error">{{ error }}</section>
  <section v-else-if="comparison?.source_missing" class="oos-card warning">
    来源任务或结果已删除，无法对比 selection 与 holdout。
  </section>
  <section v-else-if="comparison" class="oos-card">
    <header class="oos-head">
      <div>
        <h4>OOS 验证结果</h4>
        <p class="oos-sub">
          selection {{ selectionWindow }} → holdout {{ holdoutWindow }}
          <template v-if="holdoutPeriods">（{{ holdoutPeriods }} 期）</template>
        </p>
      </div>
      <span class="oos-badge" :class="verdict.tone">{{ verdict.label }}</span>
    </header>

    <p v-if="sourceInvalid" class="oos-warn">
      来源任务数据无效（{{ comparison.source_data_quality.label || 'invalid' }}），
      这组 OOS 对比只能作为口径检查，不能作为部署依据。
    </p>

    <p v-if="shortSample" class="oos-warn">
      holdout 只有 {{ holdoutPeriods }} 个调仓期（{{ holdoutSpanLabel }}），年化指标不可用，
      按调仓点计算的最大回撤也会低估；这组结果只能看方向。
      要当部署依据，先把 selection 结束日提前重跑，让 holdout 覆盖 3 期以上。
    </p>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>指标</th>
            <th>selection</th>
            <th>holdout</th>
            <th>Δ</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in metricRows" :key="row.key">
            <td>{{ row.label }}</td>
            <td :class="row.tone(row.selection)">{{ row.format(row.selection) }}</td>
            <td :class="row.tone(row.holdout)">{{ row.format(row.holdout) }}</td>
            <td :class="row.tone(row.delta)">{{ row.format(row.delta) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="oos-note">
      两列是同一组参数：selection 在源任务窗口、holdout 在 OOS 窗口。
      holdout 转负或大幅衰减时，不建议保存为可部署预设。
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { num, pct } from '../../utils/portfolioResearchView'

const props = defineProps({
  comparison: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const selection = computed(() => props.comparison?.selection || {})
const holdout = computed(() => props.comparison?.holdout || {})
const delta = computed(() => props.comparison?.delta || {})
const sourceInvalid = computed(() => (
  props.comparison?.source_data_quality?.status === 'invalid'
))
const selectionWindow = computed(() => windowLabel(props.comparison?.selection_window))
const holdoutWindow = computed(() => windowLabel(props.comparison?.holdout_window))
const holdoutPeriods = computed(() => {
  const value = Number(holdout.value.periods)
  return Number.isFinite(value) && value > 0 ? value : 0
})
const shortSample = computed(() => holdoutPeriods.value > 0 && holdoutPeriods.value < 3)
const holdoutSpanLabel = computed(() => {
  const years = Number(holdout.value.span_years)
  if (!Number.isFinite(years) || years <= 0) return '窗口很短'
  const days = Math.max(1, Math.round(years * 365))
  return `约 ${days} 天`
})

const metricRows = computed(() => [
  { key: 'cumulative_return', label: '累计收益', format: signedPct, tone: signTone },
  { key: 'index_excess_cumulative_return', label: '累计超额', format: signedPct, tone: signTone },
  { key: 'annualized_return', label: '年化收益', format: signedPct, tone: signTone },
  { key: 'annualized_excess', label: '年化超额', format: signedPct, tone: signTone },
  { key: 'max_drawdown', label: '最大回撤', format: signedPct, tone: signTone },
  { key: 'sharpe', label: 'Sharpe', format: (value) => num(value), tone: () => '' },
  { key: 'index_information_ratio', label: '指数 IR', format: (value) => num(value), tone: () => '' },
].map((def) => ({
  key: def.key,
  label: def.label,
  format: def.format,
  tone: def.tone,
  selection: selection.value[def.key],
  holdout: holdout.value[def.key],
  delta: delta.value[def.key],
})))

const verdict = computed(() => {
  const excess = Number(holdout.value.index_excess_cumulative_return)
  const annualizedRaw = holdout.value.annualized_excess
  const annualized = annualizedRaw == null ? null : Number(annualizedRaw)
  const annualizedUsable = Number.isFinite(annualized)
  if (shortSample.value) {
    if (Number.isFinite(excess) && excess > 0) {
      return { label: 'holdout 超额为正（样本过短）', tone: 'warning' }
    }
    if (Number.isFinite(excess)) {
      return { label: 'holdout 转负（样本过短）', tone: 'bad' }
    }
  }
  if (Number.isFinite(excess) && excess > 0 && annualizedUsable && annualized > 0) {
    return { label: 'holdout 仍为正', tone: 'good' }
  }
  if (Number.isFinite(excess) && excess <= 0) {
    return { label: 'holdout 转负', tone: 'bad' }
  }
  return { label: 'holdout 衰减/混合', tone: 'warning' }
})

function windowLabel(window) {
  if (!window?.start_date || !window?.end_date) return '-'
  return `${formatDate(window.start_date)} → ${formatDate(window.end_date)}`
}

function formatDate(value) {
  const text = String(value || '')
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  return text || '-'
}

function signedPct(value) {
  if (value == null) return '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  return `${number > 0 ? '+' : ''}${(number * 100).toFixed(2)}%`
}

function signTone(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number === 0) return ''
  return number > 0 ? 'pos' : 'neg'
}
</script>

<style scoped>
.oos-card {
  background: #f8fafc;
  border: 1px solid #e6eaf0;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 14px;
  padding: 12px 14px;
}

.oos-card.error {
  background: #fef2f2;
  border-color: #fecaca;
  color: #991b1b;
}

.oos-card.warning {
  background: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}

.oos-head {
  align-items: flex-start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.oos-head h4 {
  margin: 0 0 2px;
}

.oos-sub {
  color: #64748b;
  font-size: 11.5px;
  margin: 0;
}

.oos-badge {
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 9px;
  white-space: nowrap;
}

.oos-badge.good {
  background: #dcfce7;
  color: #166534;
}

.oos-badge.bad {
  background: #fee2e2;
  color: #991b1b;
}

.oos-badge.warning {
  background: #fef3c7;
  color: #92400e;
}

.oos-warn {
  background: #fee2e2;
  border-radius: 6px;
  color: #991b1b;
  font-size: 12px;
  line-height: 1.5;
  margin: 0;
  padding: 7px 9px;
}

.table-wrap {
  overflow-x: auto;
}

table {
  border-collapse: collapse;
  font-size: 12px;
  min-width: 100%;
}

th,
td {
  border-bottom: 1px solid #eef2f7;
  padding: 6px 10px;
  text-align: right;
  white-space: nowrap;
}

th {
  background: #f1f5f9;
  color: #334155;
  font-weight: 650;
}

th:first-child,
td:first-child {
  text-align: left;
}

.pos {
  color: #dc2626;
  font-weight: 650;
}

.neg {
  color: #16a34a;
  font-weight: 650;
}

.oos-note {
  color: #94a3b8;
  font-size: 11px;
  line-height: 1.5;
  margin: 0;
}

.muted {
  color: #64748b;
}
</style>
