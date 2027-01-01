<template>
  <div class="page stock-detail-page">
    <div class="page-head">
      <div class="head-left">
        <button type="button" class="back-btn" aria-label="返回自选" @click="$emit('back')">←</button>
        <div class="head-title">
          <h1>{{ displayName }}</h1>
          <p class="page-sub">
            {{ displaySymbol }}<template v-if="industry"> · {{ industry }}</template>
          </p>
        </div>
      </div>
      <button type="button" class="btn" :disabled="loading" @click="load">
        {{ loading ? '刷新中' : '刷新' }}
      </button>
    </div>

    <div v-if="error" class="error-box">{{ error }}</div>

    <template v-if="loading && !intraday && !info">
      <div class="card">
        <div class="skeleton skeleton-lg" />
        <div class="skeleton" style="width: 70%" />
      </div>
      <div class="card">
        <div class="skeleton" style="width: 45%" />
        <div class="skeleton skeleton-lg" />
      </div>
    </template>

    <template v-else>
      <section class="card quote-card">
        <div class="quote-top">
          <div>
            <div class="quote-price" :class="pnlClass(changePct)">{{ fmtPrice(lastPrice) }}</div>
            <div class="quote-change" :class="pnlClass(changePct)">
              {{ fmtSignedNumber(change, priceDigits) }}
              <span>{{ fmtPct(changePct) }}</span>
            </div>
          </div>
          <div class="quote-side">
            <span class="chip" :class="directionChipClass">{{ directionText }}</span>
            <div class="quote-date">{{ sessionDateLabel }}</div>
            <div v-if="summary.count" class="quote-time">分时 {{ summary.count }} 分钟</div>
          </div>
        </div>

        <div class="stat-grid quote-grid">
          <div class="stat">
            <div class="stat-label">昨收</div>
            <div class="stat-value">{{ fmtPrice(preClose) }}</div>
          </div>
          <div class="stat">
            <div class="stat-label">均价</div>
            <div class="stat-value">{{ fmtPrice(summary.avg) }}</div>
          </div>
          <div class="stat">
            <div class="stat-label">最高</div>
            <div class="stat-value up">{{ fmtPrice(summary.high) }}</div>
          </div>
          <div class="stat">
            <div class="stat-label">最低</div>
            <div class="stat-value down">{{ fmtPrice(summary.low) }}</div>
          </div>
          <div class="stat">
            <div class="stat-label">成交量</div>
            <div class="stat-value">{{ fmtVolume(summary.volume) }}</div>
          </div>
          <div class="stat">
            <div class="stat-label">成交额</div>
            <div class="stat-value">{{ fmtMoney(summary.amount) }}</div>
          </div>
        </div>

        <div class="stock-actions">
          <button
            type="button"
            class="btn btn-primary stock-action-btn"
            data-test="stock-buy-sell"
            :disabled="!canonicalSymbol || loading"
            @click="openActionSheet"
          >
            买入 / 卖出
          </button>
          <button
            type="button"
            class="btn stock-action-btn"
            :class="{ 'btn-primary': !inWatchlist }"
            :disabled="watchBusy || loading || !canonicalSymbol"
            @click="toggleWatchlist"
          >
            {{ watchBusy ? '处理中...' : inWatchlist ? '移除自选' : '+ 加入自选' }}
          </button>
        </div>
        <div v-if="watchError" class="error-box action-msg">{{ watchError }}</div>
        <div v-if="watchNotice" class="notice action-msg">{{ watchNotice }}</div>
      </section>

      <section class="card">
        <div class="card-title">
          <span>走势</span>
          <div class="chart-tabs">
            <button
              type="button"
              class="chip chart-tab"
              :class="{ 'chip-primary': chartMode === 'intraday' }"
              @click="setChartMode('intraday')"
            >
              分时
            </button>
            <button
              type="button"
              class="chip chart-tab"
              :class="{ 'chip-primary': chartMode === 'daily' }"
              @click="setChartMode('daily')"
            >
              日K
            </button>
          </div>
        </div>

        <template v-if="chartMode === 'intraday'">
          <template v-if="intradayChart">
            <svg
              class="chart-svg"
              :viewBox="`0 0 ${INTRADAY_CHART_W} ${INTRADAY_CHART_H}`"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <line
                v-if="intradayChart.preY != null"
                x1="0"
                :x2="INTRADAY_CHART_W"
                :y1="intradayChart.preY"
                :y2="intradayChart.preY"
                class="pre-line"
              />
              <polyline
                v-if="intradayChart.avg"
                :points="intradayChart.avg"
                class="avg-line"
                fill="none"
              />
              <polyline
                v-if="intradayChart.price"
                :points="intradayChart.price"
                class="price-line"
                fill="none"
              />
            </svg>
            <div class="chart-axis">
              <span>09:30</span>
              <span>11:30 / 13:00</span>
              <span>15:00</span>
            </div>
            <div class="chart-legend">
              <span><i class="dot price"></i>价格</span>
              <span><i class="dot avg"></i>均价</span>
              <span v-if="preClose != null"><i class="dot pre"></i>昨收 {{ fmtPrice(preClose) }}</span>
            </div>
          </template>
          <div v-else class="empty">暂无分时数据</div>
        </template>

        <template v-else>
          <div v-if="dailyLoading" class="empty">日K加载中…</div>
          <template v-else-if="dailyError">
            <div class="error-box">{{ dailyError }}</div>
            <button type="button" class="btn btn-block" @click="loadDaily">重试加载日K</button>
          </template>
          <template v-else-if="dailyChart">
            <svg
              class="chart-svg daily-svg"
              :viewBox="`0 0 ${dailyChart.width} ${dailyChart.height}`"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <template v-for="(candle, idx) in dailyChart.candles" :key="idx">
                <line
                  :x1="candle.x"
                  :x2="candle.x"
                  :y1="candle.highY"
                  :y2="candle.lowY"
                  :class="candle.up ? 'wick-up' : 'wick-down'"
                />
                <rect
                  :x="candle.x - dailyChart.bodyW / 2"
                  :y="candle.top"
                  :width="dailyChart.bodyW"
                  :height="Math.max(1, candle.bottom - candle.top)"
                  :class="candle.up ? 'body-up' : 'body-down'"
                  rx="0.5"
                />
              </template>
            </svg>
            <div class="chart-axis">
              <span>{{ fmtDateLabel(dailyChart.startDate) }}</span>
              <span>前复权 · 最近 {{ dailyChart.candles.length }} 日</span>
              <span>{{ fmtDateLabel(dailyChart.endDate) }}</span>
            </div>
            <div class="chart-range">
              <span>区间高 {{ fmtPrice(dailyChart.max) }}</span>
              <span>区间低 {{ fmtPrice(dailyChart.min) }}</span>
            </div>
          </template>
          <div v-else class="empty">暂无日K数据</div>
        </template>
      </section>

      <StockHistorySection :symbol="canonicalSymbol" />

      <section v-if="infoRows.length" class="card">
        <div class="card-title">
          <span>基本信息</span>
          <span class="muted card-hint">只读快照</span>
        </div>
        <div class="info-grid">
          <div v-for="row in infoRows" :key="row.label" class="info-item">
            <span class="info-label">{{ row.label }}</span>
            <span class="info-value">{{ row.value }}</span>
          </div>
        </div>
      </section>
    </template>

    <StockActionSheet
      :open="actionSheetOpen"
      :symbol="canonicalSymbol"
      :name="displayName"
      @close="actionSheetOpen = false"
      @select="handleActionSelect"
    />
    <TradeSheet
      :open="tradeSheetOpen"
      :account="tradingAccount"
      :positions="positions"
      :initial-symbol="canonicalSymbol"
      :initial-name="displayName"
      :initial-price="tradeReferencePrice"
      :initial-action="tradeAction"
      :initial-position="selectedPosition"
      @close="tradeSheetOpen = false"
      @submitted="handleTradeSubmitted"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import {
  fetchSecuritiesAccounts,
  fetchTraderPositions,
  readStorage,
} from '../../api.js'
import {
  fetchStockDailyKline,
  fetchStockInfo,
  fetchStockIntradayLine,
  fetchWatchlistSymbols,
  addToWatchlist,
  removeFromWatchlist,
} from './api.js'
import StockActionSheet from '../portfolio/StockActionSheet.vue'
import StockHistorySection from '../portfolio/StockHistorySection.vue'
import TradeSheet from '../portfolio/TradeSheet.vue'
import { findStoredSymbol, normalizeSymbol, sameSymbol } from './symbols.js'
import { setAssistantStockName } from '../../utils/assistantContext.js'
import {
  DAILY_CHART_H,
  DAILY_CHART_W,
  INTRADAY_CHART_H,
  INTRADAY_CHART_W,
  buildDailyCandles,
  buildIntradayChart,
} from './chart.js'
import {
  fmtDateLabel,
  fmtMoney,
  fmtNumber,
  fmtPct,
  fmtSignedNumber,
  fmtVolume,
  isFiniteNumber,
  pnlClass,
} from '../../utils/format.js'

const props = defineProps({
  symbol: { type: String, default: '' },
})
const emit = defineEmits(['back', 'changed'])

const info = ref(null)
const intraday = ref(null)
const watchlistSymbols = ref([])
const loading = ref(false)
const error = ref('')
const watchBusy = ref(false)
const watchError = ref('')
const watchNotice = ref('')
const actionSheetOpen = ref(false)
const tradeSheetOpen = ref(false)
const tradeAction = ref('buy')
const accounts = ref([])
const positions = ref([])
const selectedAccountId = ref(readStorage('mobile_securities_account_id') || '')

const chartMode = ref('intraday')
const dailyRows = ref([])
const dailyLoaded = ref(false)
const dailyLoading = ref(false)
const dailyError = ref('')

const canonicalSymbol = computed(() => normalizeSymbol(props.symbol) || String(props.symbol || ''))

const displayName = computed(
  () => String(info.value?.name || intraday.value?.name || props.symbol || '').trim() || canonicalSymbol.value,
)
const displaySymbol = computed(() => canonicalSymbol.value || String(props.symbol || ''))
const industry = computed(() => String(info.value?.industry || info.value?.sw_l1 || '').trim())

watch(
  [canonicalSymbol, displayName],
  ([sym, name]) => setAssistantStockName(sym, name),
  { immediate: true },
)

const priceDigits = computed(() => {
  const type = String(info.value?.asset_type || info.value?.type || '').toLowerCase()
  if (type === 'etf' || type === 'fund') return 3
  return info.value ? 2 : 3
})

const summary = computed(() => intraday.value?.summary || {})
const preClose = computed(() =>
  isFiniteNumber(intraday.value?.pre_close) ? Number(intraday.value.pre_close) : null,
)
const intradayChart = computed(() =>
  buildIntradayChart(intraday.value?.bars, preClose.value),
)
const lastPrice = computed(() => {
  if (isFiniteNumber(summary.value.last)) return Number(summary.value.last)
  return intradayChart.value?.last ?? null
})
const change = computed(() =>
  isFiniteNumber(lastPrice.value) && isFiniteNumber(preClose.value)
    ? lastPrice.value - preClose.value
    : null,
)
const changePct = computed(() => {
  if (isFiniteNumber(summary.value.pct)) return Number(summary.value.pct)
  if (isFiniteNumber(change.value) && preClose.value) {
    return (change.value / preClose.value) * 100
  }
  return null
})
const directionText = computed(() => {
  const cls = pnlClass(changePct.value)
  if (cls === 'up') return '上涨'
  if (cls === 'down') return '下跌'
  return '平盘'
})
const directionChipClass = computed(() => {
  const cls = pnlClass(changePct.value)
  return cls === 'up' ? 'chip-up' : cls === 'down' ? 'chip-down' : ''
})
const sessionDateLabel = computed(() => {
  const date = intraday.value?.session_date
  return date ? fmtDateLabel(date) : '暂无分时'
})

const storedSymbol = computed(() => findStoredSymbol(watchlistSymbols.value, canonicalSymbol.value))
const inWatchlist = computed(() => Boolean(storedSymbol.value))

const dailyChart = computed(() => buildDailyCandles(dailyRows.value))

const tradingAccount = computed(() =>
  accounts.value.find((acc) => String(acc.id || acc._id || '') === String(selectedAccountId.value))
  || accounts.value[0]
  || null,
)
const selectedPosition = computed(() =>
  positions.value.find((position) => sameSymbol(position?.symbol, canonicalSymbol.value)) || null,
)
const tradeReferencePrice = computed(() => {
  const value = selectedPosition.value?.current_price ?? lastPrice.value
  return Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null
})

function openActionSheet() {
  if (!canonicalSymbol.value) return
  actionSheetOpen.value = true
}

function handleActionSelect(action) {
  tradeAction.value = action === 'sell' ? 'sell' : 'buy'
  actionSheetOpen.value = false
  tradeSheetOpen.value = true
}

function handleTradeSubmitted(result) {
  const orderId = result?.order_id || '已进入执行队列'
  watchNotice.value = `订单已提交：${orderId}`
  tradeSheetOpen.value = false
}

async function loadTradingContext() {
  if (!canonicalSymbol.value) return
  const [accountsRes, positionsRes] = await Promise.allSettled([
    fetchSecuritiesAccounts(),
    fetchTraderPositions(selectedAccountId.value || ''),
  ])
  if (accountsRes.status === 'fulfilled') {
    accounts.value = accountsRes.value || []
    if (!accounts.value.some((acc) => String(acc.id || acc._id || '') === String(selectedAccountId.value))) {
      selectedAccountId.value = String(accounts.value[0]?.id || accounts.value[0]?._id || '')
    }
  }
  if (positionsRes.status === 'fulfilled') positions.value = positionsRes.value || []
}

const infoRows = computed(() => {
  const data = info.value
  if (!data) return []
  const rows = []
  const add = (label, value) => {
    if (value !== null && value !== undefined && String(value).trim() !== '') {
      rows.push({ label, value: String(value) })
    }
  }
  add('行业', data.industry)
  const sw = [data.sw_l1, data.sw_l2, data.sw_l3].filter(Boolean).join(' / ')
  add('申万行业', sw)
  if (isFiniteNumber(data.pe)) add('市盈率 PE', fmtNumber(data.pe, 2))
  if (isFiniteNumber(data.pb)) add('市净率 PB', fmtNumber(data.pb, 2))
  if (isFiniteNumber(data.eps)) add('每股收益 EPS', fmtNumber(data.eps, 2))
  if (isFiniteNumber(data.bvps)) add('每股净资产', fmtNumber(data.bvps, 2))
  if (data.list_date) add('上市日期', fmtDateLabel(data.list_date))
  add('市场', data.market && data.market !== 'A' ? data.market : '')
  return rows
})

function fmtPrice(value) {
  return fmtNumber(value, priceDigits.value)
}

function applyWatchlistRemoval(target) {
  watchlistSymbols.value = watchlistSymbols.value.filter((item) => !sameSymbol(item, target))
}

function applyWatchlistAddition(target) {
  if (!watchlistSymbols.value.some((item) => sameSymbol(item, target))) {
    watchlistSymbols.value = [...watchlistSymbols.value, target]
  }
}

async function toggleWatchlist() {
  if (watchBusy.value || !canonicalSymbol.value) return
  watchBusy.value = true
  watchError.value = ''
  watchNotice.value = ''
  const wasIn = inWatchlist.value
  const stored = storedSymbol.value
  const target = wasIn ? stored : canonicalSymbol.value
  const previous = [...watchlistSymbols.value]

  // Optimistic update; roll back on failure.
  if (wasIn) applyWatchlistRemoval(target)
  else applyWatchlistAddition(target)

  try {
    if (wasIn) await removeFromWatchlist(target)
    else await addToWatchlist(target)
    watchNotice.value = wasIn ? '已移除自选' : '已加入自选'
    emit('changed')
  } catch (err) {
    watchlistSymbols.value = previous
    watchError.value = err?.message || '操作失败，请重试'
  } finally {
    watchBusy.value = false
  }
}

async function loadDaily() {
  if (dailyLoading.value || !canonicalSymbol.value) return
  dailyLoading.value = true
  dailyError.value = ''
  try {
    dailyRows.value = await fetchStockDailyKline(canonicalSymbol.value, { limit: 60 })
    dailyLoaded.value = true
  } catch (err) {
    dailyError.value = err?.message || '日K加载失败'
  } finally {
    dailyLoading.value = false
  }
}

function setChartMode(mode) {
  chartMode.value = mode
  if (mode === 'daily' && !dailyLoaded.value && !dailyLoading.value) {
    loadDaily()
  }
}

async function load() {
  if (loading.value || !canonicalSymbol.value) return
  loading.value = true
  error.value = ''
  watchError.value = ''
  watchNotice.value = ''

  const [infoRes, lineRes, watchlistRes] = await Promise.allSettled([
    fetchStockInfo(canonicalSymbol.value),
    fetchStockIntradayLine(canonicalSymbol.value),
    fetchWatchlistSymbols(),
  ])
  await loadTradingContext()

  if (infoRes.status === 'fulfilled') info.value = infoRes.value
  else info.value = null

  if (lineRes.status === 'fulfilled') {
    intraday.value = lineRes.value
  } else {
    intraday.value = null
    error.value = lineRes.reason?.message || '加载个股行情失败'
  }

  if (watchlistRes.status === 'fulfilled') {
    watchlistSymbols.value = watchlistRes.value
  } else if (!error.value) {
    watchError.value = watchlistRes.reason?.message || '自选状态加载失败'
  }

  if (!error.value && infoRes.status === 'rejected' && !intraday.value?.name) {
    error.value = infoRes.reason?.message || '加载个股信息失败'
  }
  loading.value = false
}

onMounted(load)
</script>

<style scoped>
.head-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.head-title {
  min-width: 0;
}

.head-title h1 {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.back-btn {
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 10px;
  width: 34px;
  height: 34px;
  font-size: 17px;
  line-height: 1;
  flex-shrink: 0;
}

.quote-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
}

.quote-price {
  font-size: 30px;
  line-height: 1.15;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.quote-change {
  margin-top: 4px;
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.quote-side {
  text-align: right;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.quote-date,
.quote-time {
  font-size: 11px;
  color: var(--muted);
}

.quote-grid {
  margin: 12px 0;
}

.stock-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.stock-action-btn {
  width: 100%;
}

.action-msg {
  margin: 8px 0 0;
}

.chart-tabs {
  display: inline-flex;
  gap: 4px;
}

.chart-tab {
  border: 0;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
}

.chart-svg {
  display: block;
  width: 100%;
  height: 120px;
  margin-top: 2px;
}

.daily-svg {
  height: 150px;
}

.pre-line {
  stroke: #94a3b8;
  stroke-width: 1;
  stroke-dasharray: 4 3;
}

.price-line {
  stroke: var(--primary);
  stroke-width: 2;
  vector-effect: non-scaling-stroke;
}

.avg-line {
  stroke: var(--warn);
  stroke-width: 1.5;
  vector-effect: non-scaling-stroke;
}

.wick-up,
.wick-down {
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

.wick-up {
  stroke: var(--up);
}

.wick-down {
  stroke: var(--down);
}

.body-up {
  fill: var(--up);
}

.body-down {
  fill: var(--down);
}

.chart-axis {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--muted);
  margin-top: 4px;
}

.chart-legend,
.chart-range {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--muted);
  margin-top: 4px;
}

.chart-legend span {
  display: inline-flex;
  align-items: center;
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 4px;
}

.dot.price {
  background: var(--primary);
}

.dot.avg {
  background: var(--warn);
}

.dot.pre {
  background: #94a3b8;
}

.card-hint {
  font-size: 12px;
  font-weight: 400;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.info-item {
  background: var(--card-alt);
  border-radius: 10px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.info-label {
  font-size: 11px;
  color: var(--muted);
}

.info-value {
  font-size: 13px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
</style>
