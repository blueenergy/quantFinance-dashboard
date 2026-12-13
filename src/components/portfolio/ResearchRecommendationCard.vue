<template>
  <section v-if="loading" class="recommendation-card muted">
    正在计算推荐组合…
  </section>
  <section v-else-if="error" class="recommendation-card error">
    {{ error }}
  </section>
  <section v-else-if="recommendation" class="recommendation-card" :class="statusTone">
    <header class="rec-head">
      <div>
        <h4>推荐组合</h4>
        <p class="rec-sub">按“结构簇中位”推荐，不是 best_row</p>
      </div>
      <span class="rec-badge" :class="deployBadge.tone">{{ deployBadge.label }}</span>
    </header>

    <template v-if="recommendation.status === 'recommended' && recommendation.row">
      <p class="rec-combo">{{ comboLabel }}</p>
      <div v-if="yearlyRows.length" class="rec-yearly">
        <span class="rec-yearly-label">逐年超额（样本内）</span>
        <span
          v-for="item in yearlyRows"
          :key="item.year"
          class="rec-year"
          :class="item.value > 0 ? 'pos' : 'neg'"
        >{{ item.year }} {{ signedPct(item.value) }}</span>
        <span v-if="lateHalf" class="rec-yearly-late">
          后段 {{ lateHalf.positive }}/{{ lateHalf.total }} 年为正
        </span>
      </div>
      <p v-if="yearlyRows.length" class="rec-oos-note">
        这是样本内逐年表现，不能替代真正的样本外验证；要验证后段，需要单独的 OOS 运行。
      </p>
      <div class="rec-metrics">
        <span><em>簇中位年化超额</em>{{ signedPct(group.annualized_excess_median) }}</span>
        <span><em>簇中位 IR</em>{{ num(group.ir_median) }}</span>
        <span><em>簇中位 MDD</em>{{ pctOrDash(group.mdd_median) }}</span>
        <span><em>簇内正比例</em>{{ pctOrDash(group.positive_ratio) }}</span>
        <span><em>簇样本</em>{{ group.size }} 组</span>
        <span><em>推荐分</em>{{ num(recommendation.score, 1) }}</span>
      </div>
      <p v-if="verdictReasons.length" class="rec-reasons">
        <strong>先别上实盘：</strong>{{ verdictReasons.join('；') }}
      </p>
      <p v-if="warnings.length" class="rec-warnings">{{ warnings.join('；') }}</p>
      <div class="rec-actions">
        <button type="button" class="rec-use" @click="$emit('select', recommendation.row)">
          采用推荐组合（选为候选）
        </button>
        <button
          type="button"
          class="rec-oos"
          @click="$emit('create-oos', recommendation.row)"
        >
          创建 OOS 验证
        </button>
        <span class="rec-hint">选中后可继续保存为预设；不会自动部署</span>
      </div>
    </template>
    <p v-else class="rec-empty">{{ recommendation.reason || '当前任务没有稳定推荐的组合' }}</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { num, pct } from '../../utils/portfolioResearchView'

const props = defineProps({
  recommendation: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  error: { type: String, default: '' },
  job: { type: Object, default: null },
})

defineEmits(['select', 'create-oos'])

const group = computed(() => props.recommendation?.group || {})
const verdictReasons = computed(() => props.recommendation?.verdict_reasons || [])
const warnings = computed(() => props.recommendation?.warnings || [])

const yearlyRows = computed(() => {
  const values = props.recommendation?.row?.yearly_index_excess || {}
  return Object.entries(values)
    .map(([year, value]) => ({ year, value: Number(value) }))
    .filter((item) => Number.isFinite(item.value))
    .sort((left, right) => left.year.localeCompare(right.year))
})

const lateHalf = computed(() => {
  if (!yearlyRows.value.length) return null
  const cut = Math.ceil(yearlyRows.value.length / 2)
  const later = yearlyRows.value.slice(-cut)
  return {
    total: later.length,
    positive: later.filter((item) => item.value > 0).length,
  }
})

const statusTone = computed(() => {
  if (!props.recommendation) return ''
  if (props.recommendation.status === 'blocked') return 'blocked'
  if (props.recommendation.status !== 'recommended') return 'observe'
  return props.recommendation.deployable ? 'deployable' : 'observe'
})

const deployBadge = computed(() => {
  if (!props.recommendation) return { label: '-', tone: 'muted' }
  if (props.recommendation.status === 'blocked') return { label: '数据无效', tone: 'bad' }
  if (props.recommendation.status !== 'recommended') {
    return { label: '无稳定簇', tone: 'warning' }
  }
  return props.recommendation.deployable
    ? { label: '可部署候选', tone: 'good' }
    : { label: '仅观察', tone: 'warning' }
})

const comboLabel = computed(() => {
  const row = props.recommendation?.row || {}
  const parts = []
  if (row.top_n != null) parts.push(`Top${row.top_n}`)
  if (row.rebalance_interval_days != null) parts.push(`${row.rebalance_interval_days} 日调仓`)
  if (row.variant) parts.push(variantLabel(row.variant))
  if (row.regime_mode) parts.push(regimeLabel(row.regime_mode))
  if (row.trailing_stop_pct != null) parts.push(trailingLabel(row.trailing_stop_pct))
  if (row.max_industry_weight != null) parts.push(`行业帽 ${Math.round(row.max_industry_weight * 100)}%`)
  return parts.join(' · ') || row.combo_key || '推荐组合'
})

function variantLabel(value) {
  if (value === 'growth_cycle_neutral') return '中性'
  if (value.includes('cap')) return value.replace('growth_cycle_active_', '')
  if (value.includes('topn')) return 'TopN'
  return value
}

function regimeLabel(value) {
  if (value.includes('bull')) return 'bull 满仓'
  if (value === 'off') return 'regime off'
  return value
}

function trailingLabel(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return '无止损'
  return `${Math.round(number * 100)}% 止盈`
}

function signedPct(value) {
  if (value == null) return '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  return `${number > 0 ? '+' : ''}${(number * 100).toFixed(2)}%`
}

function pctOrDash(value) {
  if (value == null) return '-'
  return pct(value)
}
</script>

<style scoped>
.recommendation-card {
  background: #f8fafc;
  border: 1px solid #e6eaf0;
  border-radius: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 14px;
  padding: 12px 14px;
}

.recommendation-card.deployable {
  border-color: #bbf7d0;
  background: #f0fdf4;
}

.recommendation-card.observe {
  border-color: #fde68a;
  background: #fffbeb;
}

.recommendation-card.blocked {
  border-color: #fecaca;
  background: #fef2f2;
}

.recommendation-card.error {
  border-color: #fecaca;
  background: #fef2f2;
  color: #991b1b;
  font-size: 13px;
}

.rec-head {
  align-items: flex-start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.rec-head h4 {
  margin: 0 0 2px;
}

.rec-sub {
  color: #64748b;
  font-size: 11.5px;
  margin: 0;
}

.rec-badge {
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 9px;
  white-space: nowrap;
}

.rec-badge.good {
  background: #dcfce7;
  color: #166534;
}

.rec-badge.warning {
  background: #fef3c7;
  color: #92400e;
}

.rec-badge.bad {
  background: #fee2e2;
  color: #991b1b;
}

.rec-badge.muted {
  background: #f1f5f9;
  color: #64748b;
}

.rec-combo {
  color: #172033;
  font-size: 15px;
  font-weight: 650;
  margin: 0;
}

.rec-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
}

.rec-yearly {
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
}

.rec-yearly-label {
  color: #94a3b8;
  font-size: 11px;
  font-weight: 600;
}

.rec-year {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}

.rec-year.pos {
  color: #dc2626;
}

.rec-year.neg {
  color: #16a34a;
}

.rec-yearly-late {
  background: #f1f5f9;
  border-radius: 3px;
  color: #475569;
  font-size: 11px;
  padding: 0 6px;
}

.rec-oos-note {
  color: #94a3b8;
  font-size: 11px;
  line-height: 1.5;
  margin: 0;
}

.rec-metrics span {
  color: #64748b;
  font-size: 12px;
  white-space: nowrap;
}

.rec-metrics em {
  color: #94a3b8;
  font-size: 11px;
  font-style: normal;
  margin-right: 4px;
}

.rec-reasons {
  color: #92400e;
  font-size: 12px;
  line-height: 1.5;
  margin: 0;
}

.rec-warnings {
  color: #94a3b8;
  font-size: 11.5px;
  line-height: 1.5;
  margin: 0;
}

.rec-actions {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.rec-use {
  background: #111827;
  border: 1px solid #111827;
  border-radius: 6px;
  color: #fff;
  cursor: pointer;
  font-weight: 600;
  padding: 7px 12px;
}

.rec-oos {
  background: #fff;
  border: 1px solid #0f6bdc;
  border-radius: 6px;
  color: #0f6bdc;
  cursor: pointer;
  font-weight: 600;
  padding: 7px 12px;
}

.rec-hint {
  color: #94a3b8;
  font-size: 11px;
}

.rec-empty {
  color: #64748b;
  font-size: 12.5px;
  margin: 0;
}

.muted {
  color: #64748b;
}
</style>
