<template>
  <section v-if="loading" class="swing-card swing-card--loading">
    <div class="swing-loading-title">1–5 日波段决策</div>
    <div class="swing-loading-line"></div>
    <div class="swing-loading-line swing-loading-line--short"></div>
  </section>

  <section
    v-else-if="data && data.success"
    class="swing-card"
    :class="`swing-card--${data.action || 'wait'}`"
  >
    <div class="swing-head">
      <div class="swing-head-main">
        <span class="swing-kicker">1–5 日波段决策</span>
        <span class="swing-mode">{{ data.mode === 'holding' ? '持仓' : '空仓' }}</span>
        <span class="swing-confidence">置信度 {{ confidenceLabel }}</span>
      </div>
      <div class="swing-head-action">
        <span class="swing-action">{{ data.action_label }}</span>
        <span class="swing-score">{{ data.score }} 分</span>
      </div>
    </div>

    <p class="swing-summary">{{ data.summary }}</p>

    <div v-if="data.edge" class="swing-edge">
      <span class="swing-edge-kicker">历史同类</span>
      <span>次日净 {{ fmtPct(edgeMetric('1')) }}</span>
      <span>3 日净 {{ fmtPct(edgeMetric('3')) }}</span>
      <span>5 日净 {{ fmtPct(edgeMetric('5')) }}</span>
      <span>n={{ data.edge.n }}</span>
    </div>
    <div v-else class="swing-edge swing-edge--empty">
      历史同类样本不足，当前结论主要来自规则评分
    </div>

    <div class="swing-grid">
      <div class="swing-block">
        <h4>为什么</h4>
        <ul>
          <li v-for="(reason, index) in data.reasons || []" :key="`reason-${index}`">{{ reason }}</li>
        </ul>
      </div>

      <div v-if="data.risks && data.risks.length" class="swing-block swing-block--risk">
        <h4>风险</h4>
        <ul>
          <li v-for="(risk, index) in data.risks" :key="`risk-${index}`">{{ risk }}</li>
        </ul>
      </div>

      <div class="swing-block">
        <h4>执行计划</h4>
        <div class="swing-plan-row" v-if="data.plan?.entry_zone">
          <span>入场参考</span>
          <strong>{{ fmtPrice(data.plan.entry_zone[0]) }} – {{ fmtPrice(data.plan.entry_zone[1]) }}</strong>
        </div>
        <div class="swing-plan-row" v-if="data.plan?.stop_loss">
          <span>止损</span>
          <strong :class="{ 'swing-plan-triggered': data.plan.stop_triggered }">
            {{ fmtPrice(data.plan.stop_loss) }}
            <em v-if="data.plan.stop_triggered">已触发</em>
          </strong>
        </div>
        <div class="swing-plan-row" v-if="data.plan?.target">
          <span>目标</span>
          <strong>{{ fmtPrice(data.plan.target) }}</strong>
        </div>
        <div class="swing-plan-row" v-if="data.plan?.max_position_pct">
          <span>单票上限</span>
          <strong>{{ data.plan.max_position_pct }}%</strong>
        </div>
        <div class="swing-plan-row" v-if="data.plan?.trim_ratio">
          <span>减仓比例</span>
          <strong>{{ Math.round(data.plan.trim_ratio * 100) }}%</strong>
        </div>
        <div class="swing-plan-empty" v-if="!hasPlan">暂无执行价位</div>
      </div>
    </div>

    <div v-if="data.invalidation && data.invalidation.length" class="swing-footer-line">
      <span>失效条件</span>
      {{ data.invalidation.join('；') }}
    </div>
    <div v-if="data.watch_conditions && data.watch_conditions.length" class="swing-footer-line">
      <span>接下来看</span>
      {{ data.watch_conditions.join('；') }}
    </div>
    <div v-if="warnings.length" class="swing-warning">
      {{ warnings.join('；') }}
    </div>
  </section>

  <section v-else-if="error" class="swing-card swing-card--error">
    <div class="swing-kicker">1–5 日波段决策</div>
    <p>{{ error }}</p>
    <button type="button" class="swing-retry" @click="load">重试</button>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { getStockWorkbenchSwingDecision } from '../../api/stock'

const props = defineProps({
  symbol: { type: String, default: '' },
})

const loading = ref(false)
const error = ref('')
const data = ref(null)
let requestToken = 0

const confidenceLabel = computed(() => {
  const value = data.value?.confidence
  return { high: '高', medium: '中', low: '低' }[value] || '中'
})

const warnings = computed(() => data.value?.data_status?.warnings || [])

const hasPlan = computed(() => {
  const plan = data.value?.plan || {}
  return Boolean(plan.entry_zone || plan.stop_loss || plan.target || plan.max_position_pct || plan.trim_ratio)
})

function fmtPrice(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number.toFixed(2) : '—'
}

function fmtPct(value) {
  const number = Number(value)
  return Number.isFinite(number) ? `${number >= 0 ? '+' : ''}${(number * 100).toFixed(2)}%` : '—'
}

function edgeMetric(horizon) {
  const metrics = data.value?.edge?.metrics?.[horizon] || {}
  return metrics.net_median_abs ?? metrics.net_median ?? metrics.net_rel
}

async function load() {
  const symbol = String(props.symbol || '').trim()
  if (!symbol) {
    data.value = null
    error.value = ''
    return
  }
  const token = ++requestToken
  loading.value = true
  error.value = ''
  try {
    const result = await getStockWorkbenchSwingDecision(symbol)
    if (token === requestToken) {
      if (result && result.success === false) {
        data.value = null
        error.value = result.error || '波段决策暂不可用'
      } else {
        data.value = result || null
      }
    }
  } catch (err) {
    if (token === requestToken) {
      data.value = null
      error.value = err?.response?.data?.detail || err?.message || '波段决策加载失败'
    }
  } finally {
    if (token === requestToken) loading.value = false
  }
}

watch(() => props.symbol, load, { immediate: true })
</script>

<style scoped>
.swing-card {
  margin: 0 0 12px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 14px;
  background: #fff;
}

.swing-card--loading {
  color: #a0aec0;
}

.swing-loading-title {
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 8px;
}

.swing-loading-line {
  height: 8px;
  border-radius: 4px;
  background: #edf2f7;
  margin-top: 6px;
}

.swing-loading-line--short {
  width: 45%;
}

.swing-card--error {
  border-color: #fed7d7;
  background: #fff5f5;
  color: #c53030;
  font-size: 12px;
}

.swing-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.swing-head-main {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
}

.swing-kicker {
  font-size: 12px;
  font-weight: 600;
  color: #2d3748;
}

.swing-mode,
.swing-confidence {
  font-size: 10px;
  color: #718096;
  background: #f7fafc;
  border-radius: 999px;
  padding: 2px 8px;
}

.swing-head-action {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.swing-action {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.2;
  color: #2d3748;
}

.swing-score {
  font-size: 11px;
  color: #718096;
}

.swing-summary {
  margin: 6px 0 10px;
  font-size: 12px;
  line-height: 1.6;
  color: #4a5568;
}

.swing-edge {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: -2px 0 10px;
  font-size: 11px;
  color: #4a5568;
  background: #f7fafc;
  border-radius: 6px;
  padding: 5px 10px;
}

.swing-edge-kicker {
  font-weight: 600;
  color: #2d3748;
}

.swing-edge--empty {
  color: #a0aec0;
}

.swing-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
}

.swing-block {
  background: #f8fafc;
  border-radius: 8px;
  padding: 8px 10px;
}

.swing-block h4 {
  margin: 0 0 4px;
  font-size: 11px;
  font-weight: 600;
  color: #4a5568;
}

.swing-block ul {
  margin: 0;
  padding-left: 16px;
  font-size: 11px;
  line-height: 1.6;
  color: #4a5568;
}

.swing-block--risk {
  background: #fffaf0;
}

.swing-block--risk h4 {
  color: #c05621;
}

.swing-plan-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  line-height: 1.8;
  color: #4a5568;
}

.swing-plan-row strong {
  color: #2d3748;
  font-weight: 600;
}

.swing-plan-triggered {
  color: #c53030 !important;
}

.swing-plan-triggered em {
  font-style: normal;
  font-size: 9px;
  margin-left: 4px;
}

.swing-plan-empty {
  font-size: 11px;
  color: #a0aec0;
}

.swing-footer-line {
  margin-top: 8px;
  font-size: 11px;
  line-height: 1.6;
  color: #4a5568;
}

.swing-footer-line span {
  font-weight: 600;
  color: #2d3748;
  margin-right: 6px;
}

.swing-warning {
  margin-top: 8px;
  font-size: 10px;
  line-height: 1.5;
  color: #b7791f;
}

.swing-retry {
  margin-top: 6px;
  border: 1px solid #fc8181;
  background: #fff;
  color: #c53030;
  border-radius: 6px;
  padding: 3px 10px;
  font-size: 11px;
  cursor: pointer;
}

.swing-card--chase .swing-action {
  color: #2f855a;
}

.swing-card--wait .swing-action,
.swing-card--trim .swing-action {
  color: #b7791f;
}

.swing-card--avoid .swing-action {
  color: #718096;
}

.swing-card--hold .swing-action {
  color: #2b6cb0;
}

.swing-card--sell .swing-action {
  color: #c53030;
}

.swing-card--chase {
  border-color: #c6f6d5;
  background: #f0fff4;
}

.swing-card--sell {
  border-color: #fed7d7;
  background: #fff5f5;
}

.swing-card--trim {
  border-color: #feebc8;
  background: #fffaf0;
}

@media (max-width: 640px) {
  .swing-head {
    flex-direction: column;
    gap: 4px;
  }

  .swing-grid {
    grid-template-columns: 1fr;
  }
}
</style>
