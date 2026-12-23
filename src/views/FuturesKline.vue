<template>
  <div class="futures-kline-page">
    <h3 class="page-title">📉 期货 K 线</h3>
    <div v-if="commodityMoves.length" class="moves-strip">
      <span class="moves-strip__title">🛢️ 近期异动</span>
      <button
        v-for="m in commodityMoves"
        :key="`${m.ts_code}-${m.trade_date}`"
        type="button"
        class="move-chip"
        :class="{ active: activeCode === m.ts_code }"
        :title="moveChipTitle(m)"
        @click="selectMoveVariety(m)"
      >
        <span class="move-chip__name">{{ m.name }}</span>
        <strong :class="m.pct_chg >= 0 ? 'is-up' : 'is-down'">{{ formatSignedPct(m.pct_chg) }}</strong>
        <span v-if="m.move_days > 1" class="move-chip__days">×{{ m.move_days }}</span>
        <span class="move-chip__date">{{ shortDate(m.trade_date) }}</span>
      </button>
    </div>
    <div class="futures-layout">
      <aside class="futures-sidebar">
        <h4 class="sidebar-title">品种</h4>
        <div v-if="loadingVarieties" class="muted">加载品种…</div>
        <div v-else-if="varietiesError" class="error-msg">{{ varietiesError }}</div>
        <template v-else>
          <section v-if="indexVarieties.length" class="variety-group">
            <h5>股指期货</h5>
            <button
              v-for="item in indexVarieties"
              :key="item.ts_code"
              type="button"
              class="variety-btn"
              :class="{ active: activeCode === item.ts_code }"
              @click="selectVariety(item)"
            >
              <span class="name">{{ item.name }}</span>
              <code>{{ item.ts_code }}</code>
            </button>
          </section>
          <section v-if="commodityVarieties.length" class="variety-group">
            <h5>商品期货</h5>
            <button
              v-for="item in commodityVarieties"
              :key="item.ts_code"
              type="button"
              class="variety-btn"
              :class="{ active: activeCode === item.ts_code }"
              @click="selectVariety(item)"
            >
              <span class="name">{{ item.name }}</span>
              <code>{{ item.ts_code }}</code>
            </button>
          </section>
        </template>
        <p v-if="activeSpotCode" class="spot-hint">
          现货对照：<code>{{ activeSpotCode }}</code>
        </p>
      </aside>

      <section class="futures-main">
        <div class="toolbar">
          <div class="meta-line">
            <code v-if="activeCode">{{ activeCode }}</code>
            <span v-if="activeName" class="active-name">{{ activeName }}</span>
            <span v-if="latestContract" class="muted">主力合约 {{ latestContract }}</span>
            <span class="ma-legend" title="收盘价简单移动平均">
              <span class="ma-swatch ma-swatch--fast" aria-hidden="true"></span>
              黄线 MA{{ maPeriods.fast }}
              <span class="ma-swatch ma-swatch--slow" aria-hidden="true"></span>
              紫线 MA{{ maPeriods.slow }}
            </span>
          </div>
          <div class="date-row">
            <label>开始 <input v-model="startDate" type="date" :max="today" /></label>
            <label>结束 <input v-model="endDate" type="date" :max="today" /></label>
            <button class="btn-base btn-sm btn-gradient-blue" :disabled="!activeCode || klineLoading" @click="loadKline">
              加载
            </button>
          </div>
        </div>

        <div v-if="klineError" class="error-msg">{{ klineError }}</div>
        <div v-else-if="klineLoading" class="muted">加载 K 线…</div>
        <StockKLineChart
          v-else
          :records="klineRows"
          :tf="klineTf"
          tone="on-light"
          :chart-meta="{ showDecisionGs: false, showMa: true }"
        />
        <p v-if="!activeCode && !loadingVarieties" class="muted empty-hint">请在左侧选择期货品种。</p>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import request from '../utils/request'
import { getCommodityMoves, getFuturesVarieties } from '../api/futures'
import StockKLineChart from '../components/StockKLineChart.vue'
import { movingAveragePeriods } from '../utils/echarts/shenwanKlineOption'

const klineTf = '1d'
const maPeriods = movingAveragePeriods(klineTf)

const today = new Date().toISOString().slice(0, 10)
const startDate = ref((() => {
  const d = new Date()
  d.setFullYear(d.getFullYear() - 1)
  return d.toISOString().slice(0, 10)
})())
const endDate = ref(today)

const loadingVarieties = ref(false)
const varietiesError = ref('')
const indexVarieties = ref([])
const commodityVarieties = ref([])
const commodityMoves = ref([])

const activeCode = ref('')
const activeName = ref('')
const activeSpotCode = ref('')
const klineRows = ref([])
const klineLoading = ref(false)
const klineError = ref('')

const latestContract = computed(() => {
  const last = klineRows.value[klineRows.value.length - 1]
  return last?.contract || ''
})

async function loadVarieties() {
  loadingVarieties.value = true
  varietiesError.value = ''
  try {
    const body = await getFuturesVarieties()
    indexVarieties.value = body?.index || []
    commodityVarieties.value = body?.commodity || []
    let preselect = ''
    try {
      preselect = sessionStorage.getItem('futuresKlinePreselect') || ''
      if (preselect) sessionStorage.removeItem('futuresKlinePreselect')
    } catch {
      preselect = ''
    }
    const all = [...indexVarieties.value, ...commodityVarieties.value]
    const target = preselect ? all.find((v) => v.ts_code === preselect) : null
    const first = target || indexVarieties.value[0]
    if (first) {
      selectVariety(first)
    }
  } catch (e) {
    varietiesError.value = e?.response?.data?.detail || e.message || '品种列表加载失败'
  } finally {
    loadingVarieties.value = false
  }
}

async function loadCommodityMoves() {
  try {
    const body = await getCommodityMoves({ lookback_days: 5, move_threshold_pct: 3, top_n: 8 })
    commodityMoves.value = Array.isArray(body?.moves) ? body.moves : []
  } catch {
    commodityMoves.value = []
  }
}

function selectMoveVariety(move) {
  const target = commodityVarieties.value.find((v) => v.ts_code === move.ts_code)
  selectVariety(target || { ts_code: move.ts_code, name: move.name, spot_ts_code: '' })
}

function formatSignedPct(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-'
  const n = Number(value)
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`
}

function moveChipTitle(move) {
  const bits = [
    `${move.trade_date} ${move.name}(${move.ts_code})`,
    `最新 ${formatSignedPct(move.pct_chg)}`,
  ]
  if (move.move_days > 1) {
    bits.push(`近5日异动 ${move.move_days} 次（最大单日波动 ${Number(move.max_abs_pct_chg).toFixed(2)}%）`)
  }
  if (move.window_cum_pct !== null && move.window_cum_pct !== undefined) {
    bits.push(`近5日累计 ${formatSignedPct(move.window_cum_pct)}`)
  }
  return bits.join(' · ')
}

function shortDate(value) {
  const text = String(value || '')
  if (/^\d{8}$/.test(text)) return `${text.slice(4, 6)}-${text.slice(6, 8)}`
  return text
}

function selectVariety(item) {
  activeCode.value = item.ts_code
  activeName.value = item.name
  activeSpotCode.value = item.spot_ts_code || ''
  loadKline()
}

async function loadKline() {
  if (!activeCode.value) return
  klineLoading.value = true
  klineError.value = ''
  try {
    const sd = startDate.value.replace(/-/g, '')
    const ed = endDate.value.replace(/-/g, '')
    const body = await request({
      method: 'get',
      url: `/kline-series?symbol=${encodeURIComponent(activeCode.value)}&start_date=${sd}&end_date=${ed}&limit=2000`,
    })
    klineRows.value = body?.data || []
    if (!klineRows.value.length) {
      klineError.value = '暂无 K 线数据，请确认数据引擎已同步 fut_daily'
    }
  } catch (e) {
    klineError.value = e?.response?.data?.detail || e.message || 'K 线加载失败'
    klineRows.value = []
  } finally {
    klineLoading.value = false
  }
}

onMounted(() => {
  loadVarieties()
  loadCommodityMoves()
})
</script>

<style scoped>
.futures-kline-page {
  background: var(--surface-bg, #fff);
  border-radius: 12px;
  color: var(--text-primary, #1e293b);
  padding: 16px 18px 20px;
}

.page-title {
  margin: 0 0 14px;
}

.moves-strip {
  align-items: center;
  background: var(--surface-bg-muted, #f8fafc);
  border: 1px solid var(--border-subtle, #e2e8f0);
  border-radius: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
  padding: 8px 10px;
}

.moves-strip__title {
  color: var(--text-muted, #64748b);
  font-size: 12px;
  font-weight: 600;
  margin-right: 2px;
}

.move-chip {
  align-items: baseline;
  background: var(--surface-bg, #fff);
  border: 1px solid var(--border-subtle, #e2e8f0);
  border-radius: 999px;
  color: var(--text-primary, #1e293b);
  cursor: pointer;
  display: inline-flex;
  font-size: 12px;
  gap: 5px;
  padding: 4px 10px;
}

.move-chip.active {
  border-color: #3b82f6;
  box-shadow: 0 0 0 1px #3b82f6 inset;
}

.move-chip__name {
  font-weight: 600;
}

.move-chip__date {
  color: var(--text-muted, #64748b);
  font-size: 11px;
}

.move-chip__days {
  color: #b45309;
  font-size: 10px;
  font-weight: 600;
}

.move-chip .is-up {
  color: #dc2626;
}

.move-chip .is-down {
  color: #16a34a;
}

.futures-layout {
  display: grid;
  gap: 16px;
  grid-template-columns: 240px minmax(0, 1fr);
}

.futures-sidebar {
  background: var(--surface-bg-muted, #f8fafc);
  border: 1px solid var(--border-subtle, #e2e8f0);
  border-radius: 10px;
  max-height: 72vh;
  overflow: auto;
  padding: 12px;
}

.sidebar-title {
  margin: 0 0 10px;
}

.variety-group {
  margin-bottom: 14px;
}

.variety-group h5 {
  color: var(--text-muted, #64748b);
  font-size: 12px;
  margin: 0 0 6px;
}

.variety-btn {
  align-items: flex-start;
  background: #fff;
  border: 1px solid var(--border-subtle, #e2e8f0);
  border-radius: 8px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 6px;
  padding: 8px 10px;
  text-align: left;
  width: 100%;
}

.variety-btn.active {
  border-color: #3b82f6;
  box-shadow: 0 0 0 1px #3b82f6 inset;
}

.variety-btn .name {
  font-weight: 600;
}

.variety-btn code {
  color: var(--text-muted, #64748b);
  font-size: 11px;
}

.spot-hint {
  color: var(--text-muted, #64748b);
  font-size: 12px;
  margin: 8px 0 0;
}

.futures-main {
  min-width: 0;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: space-between;
  margin-bottom: 12px;
}

.meta-line {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.active-name {
  font-weight: 600;
}

.ma-legend {
  align-items: center;
  color: var(--text-muted, #64748b);
  display: inline-flex;
  flex-wrap: wrap;
  font-size: 12px;
  gap: 6px;
}

.ma-swatch {
  border-radius: 999px;
  display: inline-block;
  height: 3px;
  width: 16px;
}

.ma-swatch--fast {
  background: #facc15;
}

.ma-swatch--slow {
  background: #a855f7;
}

.date-row {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.date-row label {
  align-items: center;
  display: flex;
  gap: 4px;
}

.error-msg {
  color: #dc2626;
  margin-bottom: 8px;
}

.muted {
  color: var(--text-muted, #64748b);
}

.empty-hint {
  margin-top: 12px;
}

@media (max-width: 960px) {
  .futures-layout {
    grid-template-columns: 1fr;
  }
}
</style>
