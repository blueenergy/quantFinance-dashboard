<template>
  <section class="portfolio-identity-card">
    <div class="identity-row">
      <div class="identity-main">
        <strong :title="portfolio.strategy_template_id">
          {{ displayName }}
        </strong>
        <span
          v-if="venueLabel"
          class="venue-badge"
          :class="`mode-${portfolio.execution_venue}`"
        >
          {{ venueLabel }}
        </span>
        <span v-if="portfolio.paused" class="paused-pill">已暂停</span>
        <span v-if="portfolio.model_id" class="meta model-id" :title="`模型 ${portfolio.model_id}`">
          模型 {{ portfolio.model_id }}
        </span>
        <span v-if="paramLine" class="meta">{{ paramLine }}</span>
        <span v-if="rangeText" class="meta">{{ rangeText }}</span>
        <span v-if="planCountText" class="meta">{{ planCountText }}</span>
      </div>
      <button
        type="button"
        class="copy-hash"
        :disabled="!portfolio.params_hash"
        :title="portfolio.params_hash || ''"
        @click="copyParamsHash"
      >
        {{ copyButtonLabel }}
      </button>
    </div>
    <p v-if="paperLine" class="paper-line">{{ paperLine }}</p>
    <div v-if="research" class="backtest-line">
      <span class="bt-label">回测</span>
      <span v-if="backtestWindow" class="bt-window">{{ backtestWindow }}</span>
      <span v-if="backtestMetrics.length" class="bt-metrics">
        <span v-for="metric in backtestMetrics" :key="metric.label" class="bt-metric">
          <em>{{ metric.label }}</em>
          <strong :class="metric.tone">{{ metric.value }}</strong>
        </span>
      </span>
      <span v-if="researchStatusLine" class="bt-status">{{ researchStatusLine }}</span>
      <span v-if="researchInvalid" class="bt-invalid">
        研究数据无效（{{ research.data_quality.label || 'invalid' }}）
      </span>
      <AppLink
        v-if="research.job_id"
        class="bt-link"
        tab="portfolio-research"
        :params="researchLinkParams"
        :title="research.job_name || research.job_id"
      >查看回测记录 →</AppLink>
      <span v-else-if="research.job_missing" class="bt-missing">回测报告已删除</span>
    </div>
    <div v-if="portfolio.paused" class="paused-banner">
      <span>该组合已暂停自动调仓（上次手动清仓或主动暂停）。</span>
      <button type="button" :disabled="resumeSubmitting" @click="$emit('resume-lineage')">
        恢复自动调仓
      </button>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import AppLink from '../common/AppLink.vue'
import { money } from '../../composables/usePortfolioPlanFormat'
import { copyTextToClipboard } from '../../utils/clipboard'
import { cardDisplayName, executionVenueLabel } from '../../utils/portfolioOverviewFormat'
import { num, pct } from '../../utils/portfolioResearchView'

const props = defineProps({
  portfolio: { type: Object, required: true },
  resumeSubmitting: { type: Boolean, default: false },
})

defineEmits(['resume-lineage'])

const copyState = ref('')
let copyTimer = null

const venueLabel = computed(() => executionVenueLabel(props.portfolio.execution_venue))

// 与组合总览卡片共用同一个显示名：narrative.title → model_id 派生名 → strategy_name。
const displayName = computed(() => (
  cardDisplayName(props.portfolio)
  || props.portfolio.strategy_template_id
  || ''
))

const hashShort = computed(() => {
  if (props.portfolio.params_hash_short) return props.portfolio.params_hash_short
  const hash = String(props.portfolio.params_hash || '')
  return hash ? hash.slice(0, 8) : ''
})

const copyButtonLabel = computed(() => {
  if (copyState.value === 'ok') return '已复制'
  if (copyState.value === 'fail') return '复制失败'
  return hashShort.value ? `#${hashShort.value} 复制` : '复制'
})

const paramLine = computed(() => {
  const parts = []
  if (props.portfolio.param_summary) {
    parts.push(props.portfolio.param_summary)
  } else {
    if (props.portfolio.universe_index) parts.push(props.portfolio.universe_index)
    if (props.portfolio.top_n != null) parts.push(`Top${props.portfolio.top_n}`)
    if (props.portfolio.rebalance_days != null) parts.push(`${props.portfolio.rebalance_days}日调仓`)
    if (props.portfolio.construction_mode) parts.push(props.portfolio.construction_mode)
  }
  // param_summary 里没有 buffer（它只写了 construction_mode），补上持有缓冲。
  if (props.portfolio.holding_buffer_n != null) parts.push(`缓冲${props.portfolio.holding_buffer_n}`)
  return parts.join(' · ')
})

const rangeText = computed(() => {
  const start = props.portfolio.first_base_date
  const end = props.portfolio.last_base_date
  if (start && end) return `${start} → ${end}`
  return end || start || ''
})

const planCountText = computed(() => {
  if (props.portfolio.plan_count == null) return ''
  return `${props.portfolio.plan_count} 期`
})

const paperLine = computed(() => {
  if (props.portfolio.execution_venue !== 'paper') return ''
  const parts = [
    `快照 ${props.portfolio.paper_snapshot_date || '无快照'}`,
    `持仓 ${props.portfolio.paper_holding_count ?? 0} 只`,
    `权益 ${money(props.portfolio.paper_equity)}`,
  ]
  const mode = paperExecutionModeLabel(props.portfolio.paper_execution_mode)
  if (mode) parts.push(mode)
  return parts.join(' · ')
})

const research = computed(() => props.portfolio.research || null)
const researchInvalid = computed(() => (
  research.value?.data_quality?.status === 'invalid'
))

const researchStatusLine = computed(() => {
  const value = research.value
  if (!value) return ''
  const parts = []
  if (value.preset_status) parts.push(`预设 ${presetStatusLabel(value.preset_status)}`)
  if (value.job_status) parts.push(`任务 ${jobStatusLabel(value.job_status)}`)
  if (value.evaluation_protocol) parts.push(`协议 ${protocolLabel(value.evaluation_protocol)}`)
  return parts.join(' · ')
})

function presetStatusLabel(status) {
  return {
    draft: '草稿',
    enabled: '已启用',
    recommended: '推荐',
    disabled: '已停用',
  }[String(status || '')] || String(status || '')
}

function jobStatusLabel(status) {
  return {
    completed: '已完成',
    running: '运行中',
    pending: '排队',
    failed: '失败',
  }[String(status || '')] || String(status || '')
}

function protocolLabel(protocol) {
  return {
    in_sample: '样本内',
    walk_forward: '走查',
    oos_holdout: '样本外',
  }[String(protocol || '')] || String(protocol || '')
}

function formatDate(value) {
  const text = String(value || '').trim()
  if (/^\d{8}$/.test(text)) {
    return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  }
  return text
}

function signedPct(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  return `${number > 0 ? '+' : ''}${pct(number)}`
}

function metricTone(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number === 0) return ''
  return number > 0 ? 'up' : 'down'
}

const backtestWindow = computed(() => {
  const start = formatDate(research.value?.start_date)
  const end = formatDate(research.value?.end_date)
  if (start && end) return `${start} → ${end}`
  return start || end || ''
})

const backtestMetrics = computed(() => {
  const metrics = research.value?.metrics || {}
  const defs = [
    { key: 'cumulative_return', label: '累计', format: signedPct, tone: metricTone },
    { key: 'annualized_return', label: '年化', format: signedPct, tone: metricTone },
    { key: 'max_drawdown', label: '最大回撤', format: signedPct, tone: metricTone },
    { key: 'sharpe', label: 'Sharpe', format: (value) => num(value) },
    { key: 'index_excess_cumulative_return', label: '指数超额', format: signedPct, tone: metricTone },
  ]
  return defs
    .filter((def) => metrics[def.key] != null)
    .map((def) => ({
      label: def.label,
      value: def.format(metrics[def.key]),
      tone: def.tone ? def.tone(metrics[def.key]) : '',
    }))
})

const researchLinkParams = computed(() => ({
  job_id: research.value?.job_id,
  result_id: research.value?.result_id,
  combo_key: research.value?.combo_key,
  row_metric: research.value?.metrics?.cumulative_return,
}))

function paperExecutionModeLabel(mode) {
  if (mode === 'auto_shadow') return '自动跟跑'
  if (mode === 'manual_review') return '人工审核'
  return ''
}

async function copyParamsHash() {
  const hash = props.portfolio.params_hash
  if (!hash) return
  const ok = await copyTextToClipboard(hash)
  copyState.value = ok ? 'ok' : 'fail'
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => { copyState.value = '' }, 2000)
}

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<style scoped>
.portfolio-identity-card {
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  margin-bottom: 16px;
  padding: 10px 14px;
}

.identity-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  justify-content: space-between;
}

.identity-main {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 10px;
  min-width: 0;
}

.identity-main strong {
  color: #0f172a;
  font-size: 15px;
}

.meta {
  color: #64748b;
  font-size: 13px;
}

.venue-badge,
.paused-pill {
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
}

.venue-badge.mode-live {
  background: #dbeafe;
  color: #1d4ed8;
}

.venue-badge.mode-paper {
  background: #f1f5f9;
  color: #334155;
}

.paused-pill {
  background: #ffedd5;
  color: #9a3412;
}

.paper-line {
  color: #64748b;
  font-size: 12px;
  margin: 6px 0 0;
}

.backtest-line {
  align-items: center;
  border-top: 1px dashed #e5e7eb;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 9px;
  padding-top: 9px;
}

.bt-label {
  background: #eef2ff;
  border-radius: 3px;
  color: #3730a3;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
}

.bt-window {
  color: #64748b;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}

.bt-metrics {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  min-width: 0;
}

.bt-status {
  color: #94a3b8;
  font-size: 11px;
  white-space: nowrap;
}

.bt-invalid {
  background: #fee2e2;
  border-radius: 3px;
  color: #991b1b;
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  white-space: nowrap;
}

.bt-metric {
  align-items: baseline;
  display: inline-flex;
  gap: 4px;
  white-space: nowrap;
}

.bt-metric em {
  color: #94a3b8;
  font-size: 11px;
  font-style: normal;
}

.bt-metric strong {
  color: #334155;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}

.bt-metric strong.up {
  color: #dc2626;
}

.bt-metric strong.down {
  color: #16a34a;
}

.bt-link,
.bt-missing {
  font-size: 12px;
  margin-left: auto;
  white-space: nowrap;
}

.bt-link {
  color: #4f46e5;
  font-weight: 600;
  text-decoration: underline;
  text-decoration-style: dotted;
  text-underline-offset: 3px;
}

.bt-link:hover,
.bt-link:focus-visible {
  text-decoration-style: solid;
}

.bt-link:focus-visible {
  outline: 2px solid #4f46e5;
  outline-offset: 3px;
}

.bt-missing {
  color: #94a3b8;
}

@media (max-width: 640px) {
  .bt-link,
  .bt-missing {
    margin-left: 0;
  }
}

.copy-hash {
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  color: #334155;
  cursor: pointer;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  padding: 4px 8px;
}

.copy-hash:disabled {
  color: #9ca3af;
  cursor: not-allowed;
}

.paused-banner {
  align-items: center;
  background: #fff7ed;
  border: 1px solid #fed7aa;
  border-radius: 8px;
  display: flex;
  gap: 12px;
  justify-content: space-between;
  margin-top: 10px;
  padding: 10px 12px;
}

.paused-banner button {
  background: #fff;
  border: 1px solid #111827;
  border-radius: 4px;
  color: #111827;
  cursor: pointer;
  font-weight: 500;
  padding: 8px 10px;
}

.paused-banner button:disabled {
  border-color: #9ca3af;
  color: #6b7280;
  cursor: not-allowed;
}
</style>
