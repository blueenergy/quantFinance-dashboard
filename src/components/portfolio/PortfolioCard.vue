<template>
  <article
    class="portfolio-card"
    role="button"
    tabindex="0"
    :aria-label="`打开组合 ${displayName}`"
    @click="$emit('select', card)"
    @keydown.enter.prevent="$emit('select', card)"
    @keydown.space.prevent="$emit('select', card)"
  >
    <header class="card-head">
      <span class="venue-badge" :class="`venue-${card.execution_venue}`">{{ venueLabel }}</span>
      <strong class="strategy-name" :title="nameTooltip">{{ displayName }}</strong>
      <span v-if="card.paused" class="state-badge paused">已暂停</span>
      <span v-if="statusBadge" class="state-badge" :class="statusBadge.tone">{{ statusBadge.label }}</span>
    </header>

    <p class="param-line">
      <span class="param-text">{{ card.param_summary || '-' }}</span>
      <span v-if="card.params_hash_short" class="hash">#{{ card.params_hash_short }}</span>
    </p>

    <div class="card-main">
      <div class="main-block">
        <span class="label">当前权益</span>
        <strong class="value">{{ moneyOrDash(card.equity) }}</strong>
      </div>
      <div class="main-block align-end">
        <span class="label">累计收益</span>
        <strong class="value" :class="tone(performance.cumulativeReturn)">
          {{ signedPct(performance.cumulativeReturn) }}
        </strong>
      </div>
    </div>

    <div class="card-meta">
      <span>持仓市值 <em>{{ moneyOrDash(card.market_value) }}</em></span>
      <span>持股 <em>{{ card.holding_count ?? '-' }}</em></span>
      <span>运行 <em>{{ durationDays ?? '-' }}</em> 天</span>
      <span>截至 <em>{{ formatCardDate(card.as_of_date) }}</em></span>
      <span v-if="rebalanceMeta" class="rebalance-meta" :title="rebalanceMeta.title">
        距调仓 <em>{{ rebalanceMeta.value }}</em>
      </span>
    </div>

    <div class="card-metrics">
      <div class="metric">
        <span>年化</span>
        <strong :class="tone(performance.annualizedReturn)">{{ signedPct(performance.annualizedReturn) }}</strong>
      </div>
      <div class="metric">
        <span>最大回撤</span>
        <strong :class="tone(performance.maxDrawdown)">{{ signedPct(performance.maxDrawdown) }}</strong>
      </div>
      <div class="metric">
        <span>Sharpe</span>
        <strong>{{ num(performance.sharpe) }}</strong>
      </div>
      <div class="metric">
        <span>Calmar</span>
        <strong>{{ num(performance.calmar) }}</strong>
      </div>
    </div>

    <div v-if="sparkline.coords.length" class="sparkline" :class="sparklineClass">
      <svg
        :viewBox="`0 0 ${sparkline.width} ${sparkline.height}`"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path v-if="sparkline.areaPath" class="spark-area" :d="sparkline.areaPath" />
        <polyline
          v-if="sparkline.coords.length > 1"
          class="spark-line"
          :points="sparkline.points"
        />
        <circle
          v-else
          class="spark-dot"
          :cx="sparkline.coords[0].x"
          :cy="sparkline.coords[0].y"
          r="2.5"
        />
      </svg>
    </div>

    <footer class="card-foot">
      <span>{{ card.plan_count || 0 }} 期</span>
      <span v-if="sourceBadge" class="source-badge" :class="sourceBadge.tone">{{ sourceBadge.label }}</span>
      <span
        v-if="card.research?.job_id"
        class="source-badge"
        :class="card.research?.data_quality?.status === 'invalid' ? 'invalid' : 'research'"
        :title="`研究：${card.research.job_name || card.research.job_id}`"
      >{{ card.research?.data_quality?.status === 'invalid' ? '研究无效' : '研究' }}</span>
      <span class="enter-hint">点击进入 →</span>
    </footer>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { money, num } from '../../composables/usePortfolioPlanFormat'
import { executionVenueLabel, cardDisplayName } from '../../utils/portfolioOverviewFormat'
import { computeEquityPerformance } from '../../utils/portfolioPerformance'
import {
  buildEquitySparkline,
  cardDurationDays,
  formatCardDate,
  rebalanceHint,
} from '../../utils/portfolioCardView'

const props = defineProps({
  card: { type: Object, required: true },
  displayName: { type: String, default: '' },
})

defineEmits(['select'])

const venueLabel = computed(() => executionVenueLabel(props.card.execution_venue))
const displayName = computed(() => (
  props.displayName
  || cardDisplayName(props.card)
))
const nameTooltip = computed(() => {
  const parts = []
  if (props.card.strategy_name) parts.push(`策略：${props.card.strategy_name}`)
  if (props.card.model_id) parts.push(`模型：${props.card.model_id}`)
  if (props.card.param_summary) parts.push(`参数：${props.card.param_summary}`)
  if (props.card.params_hash) parts.push(`血缘：#${props.card.params_hash}`)
  return parts.join('\n')
})
const rebalanceMeta = computed(() => rebalanceHint(props.card))
const performance = computed(() => computeEquityPerformance(
  props.card.equity_rows || [],
  { initialCapital: props.card.initial_capital },
))
const durationDays = computed(() => cardDurationDays(props.card.first_base_date))
const sparkline = computed(() => buildEquitySparkline(props.card.equity_rows, {
  width: 280,
  height: 44,
}))
const sparklineClass = computed(() => {
  const value = Number(performance.value.cumulativeReturn)
  if (!Number.isFinite(value) || value === 0) return 'flat'
  return value > 0 ? 'up' : 'down'
})
const statusBadge = computed(() => {
  const status = String(props.card.latest_plan_status || '')
  if (status === 'needs_review') return { label: '待审批', tone: 'attention' }
  if (status === 'approved') return { label: '已批准', tone: 'info' }
  return null
})
const sourceBadge = computed(() => {
  const source = String(props.card.equity_source || '')
  if (source === 'error') return { label: '数据异常', tone: 'error' }
  if (source === 'portfolio_live_equity_legacy') return { label: '旧快照', tone: '' }
  if (source === 'paper_position_snapshot') return { label: '单点快照', tone: '' }
  return null
})

function moneyOrDash(value) {
  if (value === null || value === undefined || value === '') return '-'
  return money(value)
}

function signedPct(value) {
  if (value === null || value === undefined || value === '') return '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  return `${number > 0 ? '+' : ''}${(number * 100).toFixed(2)}%`
}

function tone(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number === 0) return ''
  return number > 0 ? 'positive' : 'negative'
}
</script>

<style scoped>
.portfolio-card {
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

.portfolio-card:hover,
.portfolio-card:focus-visible {
  border-color: #94a3b8;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.10);
  outline: none;
  transform: translateY(-1px);
}

.card-head {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  min-width: 0;
}

.venue-badge,
.state-badge {
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  padding: 1px 7px;
  white-space: nowrap;
}

.venue-live {
  background: #dbeafe;
  color: #1d4ed8;
}

.venue-paper {
  background: #f1f5f9;
  color: #334155;
}

.state-badge.paused {
  background: #ffedd5;
  color: #9a3412;
}

.state-badge.attention {
  background: #fef3c7;
  color: #92400e;
}

.state-badge.info {
  background: #e0e7ff;
  color: #3730a3;
}

.strategy-name {
  color: #0f172a;
  flex: 1 1 auto;
  font-size: 15px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.param-line {
  color: #64748b;
  display: flex;
  flex-wrap: wrap;
  font-size: 12px;
  gap: 4px 10px;
  margin: 0;
}

.param-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hash {
  color: #94a3b8;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.card-main {
  align-items: flex-start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.main-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.main-block.align-end {
  align-items: flex-end;
  text-align: right;
}

.label {
  color: #64748b;
  font-size: 11px;
}

.value {
  color: #111827;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  white-space: nowrap;
}

.value.positive,
.metric strong.positive {
  color: #dc2626;
}

.value.negative,
.metric strong.negative {
  color: #16a34a;
}

.card-meta {
  color: #64748b;
  display: flex;
  flex-wrap: wrap;
  font-size: 11.5px;
  gap: 3px 12px;
}

.card-meta em {
  color: #334155;
  font-style: normal;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.card-metrics {
  background: #f8fafc;
  border-radius: 6px;
  display: grid;
  gap: 6px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 8px 10px;
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.metric span {
  color: #94a3b8;
  font-size: 10.5px;
  white-space: nowrap;
}

.metric strong {
  color: #334155;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
  white-space: nowrap;
}

.sparkline {
  height: 44px;
  margin-top: auto;
  overflow: hidden;
  width: 100%;
}

.sparkline svg {
  display: block;
  height: 100%;
  width: 100%;
}

.spark-line {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.8;
  vector-effect: non-scaling-stroke;
}

.sparkline.up .spark-line,
.sparkline.up .spark-dot {
  fill: #dc2626;
  stroke: #dc2626;
}

.sparkline.down .spark-line,
.sparkline.down .spark-dot {
  fill: #16a34a;
  stroke: #16a34a;
}

.sparkline.flat .spark-line,
.sparkline.flat .spark-dot {
  fill: #94a3b8;
  stroke: #94a3b8;
}

.spark-area {
  opacity: 0.10;
}

.sparkline.up .spark-area {
  fill: #dc2626;
}

.sparkline.down .spark-area {
  fill: #16a34a;
}

.sparkline.flat .spark-area {
  fill: #94a3b8;
}

.card-foot {
  align-items: center;
  border-top: 1px dashed #e5e7eb;
  color: #94a3b8;
  display: flex;
  flex-wrap: wrap;
  font-size: 11px;
  gap: 4px 10px;
  padding-top: 8px;
}

.source-badge {
  background: #f1f5f9;
  border-radius: 3px;
  color: #64748b;
  padding: 0 5px;
}

.source-badge.error {
  background: #fee2e2;
  color: #991b1b;
}

.source-badge.research {
  background: #eef2ff;
  color: #3730a3;
}

.source-badge.invalid {
  background: #fee2e2;
  color: #991b1b;
}

.enter-hint {
  color: #4f46e5;
  margin-left: auto;
  white-space: nowrap;
}
</style>
