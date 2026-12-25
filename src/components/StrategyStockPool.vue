<template>
  <div class="strategy-pool">
    <div class="controls-card">
      <div class="control-group">
        <label>选择策略:</label>
        <select v-model="selectedStrategy">
          <option v-for="strat in strategies" :key="strat.key" :value="strat.key">
            {{ strat.name }}
          </option>
        </select>
      </div>
      
      <div class="control-group" v-if="availablePresets.length > 0">
        <label>参数风格:</label>
        <select v-model="selectedPreset">
          <option v-for="preset in availablePresets" :key="preset" :value="preset">
            {{ getPresetLabel(preset) }}
          </option>
        </select>
      </div>

      <p class="range-hint">{{ rankingHint }}</p>

      <div class="refresh-btn">
        <button @click="refreshData" :disabled="loading">
          <span v-if="loading">加载中...</span>
          <span v-else>刷新数据</span>
        </button>
      </div>
    </div>

    <details class="strategy-info-card" v-if="currentParams">
      <summary class="info-header">
        <span class="info-title">当前策略参数: {{ strategies.find(s => s.key === selectedStrategy)?.name }}</span>
      </summary>
      <div class="params-grid">
        <div v-for="(val, key) in currentParams" :key="key" class="param-item">
          <span class="param-label">{{ getParamLabel(key) }}:</span>
          <span class="param-value">{{ formatParamValue(key, val) }}</span>
        </div>
      </div>
    </details>

    <div v-if="error" class="error-msg">
      {{ error }}
    </div>

    <div class="pool-content">
      <div v-if="loading && stocks.length === 0" class="loading-state">
        正在获取策略信号...
      </div>
      <div v-else-if="rankedStocks.length === 0" class="empty-state">
        近 30 日暂无买入信号
      </div>
      <div v-else class="pool-workspace">
        <div class="pool-list">
          <table class="pool-table">
            <thead>
              <tr>
                <th class="col-rank">#</th>
                <th>信号日</th>
                <th>名称</th>
                <th>行业</th>
                <th class="col-num" title="信号日收盘后产生信号，最早在下一交易日（T+1）开盘价入场；涨停/停牌等不可买入情形会标注状态。">入场</th>
                <th class="col-num" title="从 T+1 开盘入场到平仓价（未平仓按最新收盘价估算）的价格收益，不含手续费。">信号收益</th>
                <th class="col-num" :title="priorMetricTitle('收益')">前期收益</th>
                <th class="col-num" :title="priorMetricTitle('胜率')">前期胜率</th>
                <th class="col-num" :title="priorMetricTitle('夏普')">前期夏普</th>
                <th class="col-action"></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="stock in rankedStocks"
                :key="`${stock.symbol}-${stock.date}`"
                class="pool-row"
                :class="{ selected: isSelected(stock) }"
                role="button"
                tabindex="0"
                @click="onSelectStock(stock)"
                @keydown.enter.prevent="onSelectStock(stock)"
              >
                <td class="col-rank">
                  <span class="rank-num">{{ stock.rank }}</span>
                </td>
                <td>{{ formatDisplayDate(stock.signal_date || stock.date) }}</td>
                <td>
                  <div class="name-cell">
                    <span class="stock-name">{{ stock.name || '未知' }}</span>
                    <span class="stock-symbol">{{ stock.symbol }}</span>
                  </div>
                </td>
                <td>
                  <span v-if="stockIndustry(stock)" class="industry-chip">{{ stockIndustry(stock) }}</span>
                  <span v-else class="muted-metric">—</span>
                </td>
                <td class="col-num" :title="entryTitle(stock)">
                  <div>{{ formatPrice(stock.entry_price) }}</div>
                  <div v-if="stock.entry_date" class="cell-sub">{{ formatDisplayDate(stock.entry_date) }}</div>
                  <div v-if="hasEntryStatusChip(stock.entry_status)" class="status-line">
                    <span class="status-chip" :class="entryStatusClass(stock.entry_status)">{{ entryStatusLabel(stock.entry_status) }}</span>
                  </div>
                </td>
                <td class="col-num" :title="signalReturnTitle(stock)">
                  <span :class="returnClass(stock.signal_return)">{{ formatSignedPct(stock.signal_return) }}</span>
                  <div v-if="hasSignalStatusChip(stock.signal_status)" class="status-line">
                    <span class="status-chip" :class="signalStatusClass(stock.signal_status)">{{ signalStatusLabel(stock.signal_status) }}</span>
                  </div>
                </td>
                <td class="col-num" :class="returnClass(stock.prior_return)" :title="priorMetricTitle('收益', stock)">{{ formatSignedPct(stock.prior_return) }}</td>
                <td class="col-num" :title="priorMetricTitle('胜率', stock)">{{ formatPercentage(stock.prior_win_rate) }}</td>
                <td class="col-num" :title="priorMetricTitle('夏普', stock)">{{ formatSharpe(stock.prior_sharpe_ratio) }}</td>
                <td class="col-action">
                  <button type="button" class="row-backtest-btn" @click.stop="openBacktestDetail(stock)">
                    回测
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <section class="pool-chart-pane">
          <header class="chart-pane-head">
            <div>
              <h2 class="chart-title">
                {{ selectedStock?.name || 'K 线验真' }}
                <span v-if="selectedStock?.symbol" class="chart-symbol">{{ selectedStock.symbol }}</span>
                <span
                  v-if="selectedIndustry"
                  class="industry-chip industry-chip-lg"
                  :title="'申万一级行业 ' + selectedIndustry"
                >申万L1 · {{ selectedIndustry }}</span>
              </h2>
              <p class="chart-disclaimer">{{ chartDisclaimer || '含信号日之后走势，仅供事后验证。' }}</p>
            </div>
            <div class="chart-pane-actions">
              <AppLink
                v-if="selectedStock?.symbol"
                class="chart-workbench-link"
                tab="stock-workbench"
                :params="{ symbol: selectedStock.symbol }"
              >
                个股工作台 →
              </AppLink>
              <button
                type="button"
                class="view-btn chart-backtest-btn"
                :disabled="!selectedStock"
                @click="selectedStock && openBacktestDetail(selectedStock)"
              >
                查看完整回测
              </button>
            </div>
          </header>

          <div v-if="forwardReturns?.horizons?.length" class="forward-strip">
            <span class="forward-label" :title="forwardLabelTitle">{{ forwardLabel }}</span>
            <span
              v-for="item in forwardReturns.horizons"
              :key="item.days"
              class="forward-item"
              :class="forwardClass(item)"
            >
              +{{ item.days }}日
              {{ formatForwardReturn(item) }}
            </span>
          </div>

          <div v-if="chartError" class="error-msg">{{ chartError }}</div>
          <div v-if="chartLoading" class="chart-loading">加载 K 线与买卖点…</div>
          <StockKLineChart
            v-else-if="chartRecords.length"
            tone="on-light"
            :records="chartRecords"
            :markers="chartMarkers"
            :chart-meta="chartMeta"
          />
          <div v-else class="chart-empty">选择左侧股票查看日 K 与历史买卖点</div>
        </section>
      </div>
    </div>

    <BacktestResultDetailModal
      :open="detailOpen"
      :title="detailTitle"
      :subtitle="detailSubtitle"
      :result="detailResult"
      :meta="detailMeta"
      :loading="detailLoading"
      :loading-message="detailLoadingMessage"
      :error="detailError"
      :trade-limit="STRATEGY_POOL_TRADE_PREVIEW_LIMIT"
      @close="closeBacktestDetail"
    >
      <template #actions>
        <BacktestDeployActions :payload="detailDeployPayload" />
        <button type="button" class="action-close-btn" @click="closeBacktestDetail">关闭</button>
      </template>
    </BacktestResultDetailModal>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { loadStrategyPoolBacktestDetail, fetchStrategyPoolStocks, STRATEGY_POOL_TRADE_PREVIEW_LIMIT } from '../api/strategyPool'
import { useStrategyPoolChart } from '../composables/useStrategyPoolChart'
import {
  poolTableRange,
  rankPoolStocks,
  rankingCaption,
} from '../utils/strategyPoolRank'
import request from '../utils/request'
import BacktestDeployActions from './BacktestDeployActions.vue'
import BacktestResultDetailModal from './BacktestResultDetailModal.vue'
import AppLink from './common/AppLink.vue'
import StockKLineChart from './StockKLineChart.vue'

// 监听来自App的策略上下文恢复事件
const restoreContext = (event) => {
  const { strategy, preset, date } = event.detail || {}
  if (strategy) {
    selectedStrategy.value = strategy
  }
  if (preset) {
    selectedPreset.value = preset
  }
  pendingRestore.value = { date: date || '' }
  fetchPresets().then(() => fetchParams()).then(() => fetchStocks())
}

// 组件挂载时添加事件监听器
onMounted(() => {
  window.addEventListener('restore-strategy-context', restoreContext)

  // Make loading observable immediately (important for UX + unit tests)
  loading.value = true

  ;(async () => {
    try {
      await fetchPresets()
      await fetchParams()
      await fetchStocks()
    } finally {
      loading.value = false
      ready.value = true
    }
  })()
})

// 组件卸载时移除事件监听器
onUnmounted(() => {
  window.removeEventListener('restore-strategy-context', restoreContext)
})

const strategies = ref([
  { key: 'hidden_dragon', name: '潜龙低吸' },
  { key: 'turtle', name: '海龟交易' },
  { key: 'single_yang', name: '单阳不破' },
  { key: 'k_regime', name: '量价择时' },
])

const selectedStrategy = ref('hidden_dragon')
const selectedPreset = ref('')  // Will be populated when presets are fetched
const availablePresets = ref([])
const stocks = ref([])
const loading = ref(false)
const error = ref(null)
const ready = ref(false)
const pendingRestore = ref(null)

const rankedStocks = computed(() => rankPoolStocks(stocks.value, selectedStrategy.value))
const rankingHint = computed(() => rankingCaption(selectedStrategy.value))

const {
  selectedStock,
  loading: chartLoading,
  error: chartError,
  records: chartRecords,
  markers: chartMarkers,
  forwardReturns,
  disclaimer: chartDisclaimer,
  chartMeta,
  selectStock,
  clear: clearChart,
} = useStrategyPoolChart()

const backendParams = ref(null)

const currentParams = computed(() => {
  if (!backendParams.value) return null
  if (typeof backendParams.value !== 'object') return null
  if (Array.isArray(backendParams.value)) return null
  if (Object.keys(backendParams.value).length === 0) return null
  return backendParams.value
})

// 回测详情（本地弹窗，不再跳转回测管理）
const detailOpen = ref(false)
const detailLoading = ref(false)
const detailLoadingMessage = ref('加载回测结果…')
const detailError = ref('')
const detailResult = ref(null)
const detailMeta = ref({})

const detailTitle = computed(() => {
  const symbol = detailMeta.value.symbol || detailResult.value?.symbol
  return symbol ? `回测结果 · ${symbol}` : '回测结果'
})

const detailSubtitle = computed(() => {
  const parts = [detailMeta.value.strategy_key, detailMeta.value.preset].filter(Boolean)
  return parts.join(' · ')
})

const detailDeployPayload = computed(() => ({
  symbol: detailMeta.value.symbol,
  strategy_key: detailMeta.value.strategy_key,
  strategy_params: detailMeta.value.strategy_params || {},
  asset_type: detailMeta.value.asset_type || 'stock',
}))

async function openBacktestDetail(stock) {
  if (!stock) return
  detailOpen.value = true
  detailLoading.value = true
  detailLoadingMessage.value = '加载回测结果…'
  detailError.value = ''
  detailResult.value = null
  detailMeta.value = {
    symbol: stock.symbol,
    strategy_key: stock.strategy || selectedStrategy.value,
    preset: stock.preset || selectedPreset.value || '',
  }

  try {
    const { result, meta } = await loadStrategyPoolBacktestDetail({
      symbol: stock.symbol,
      strategy: stock.strategy || selectedStrategy.value,
      preset: stock.preset || selectedPreset.value,
      signalDate: stock.signal_date || stock.date,
    })
    detailResult.value = result
    detailMeta.value = meta
  } catch (err) {
    detailError.value = err?.response?.data?.detail || err?.message || '加载回测结果失败'
  } finally {
    detailLoading.value = false
  }
}

function closeBacktestDetail() {
  detailOpen.value = false
  detailLoading.value = false
  detailError.value = ''
  detailResult.value = null
  detailMeta.value = {}
}

function isSelected(stock) {
  return Boolean(
    stock?.symbol
    && selectedStock.value?.symbol === stock.symbol
    && selectedStock.value?.date === stock.date,
  )
}

function onSelectStock(stock) {
  selectStock(stock, {
    strategy: selectedStrategy.value,
    preset: selectedPreset.value,
  })
}

function stockIndustry(stock) {
  if (!stock) return ''
  return String(stock.industry || stock.sw_l1 || '').trim()
}

const selectedIndustry = computed(() => stockIndustry(selectedStock.value))

function formatForwardReturn(item) {
  if (!item?.available || item.return == null) return '—'
  const pct = item.return * 100
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct.toFixed(1)}%`
}

function forwardClass(item) {
  if (!item?.available || item.return == null) return 'forward-na'
  if (item.return > 0) return 'forward-pos'
  if (item.return < 0) return 'forward-neg'
  return 'forward-flat'
}

const getParamLabel = (key) => {
  const labels = {
    limit_up_rate: '涨停阈值',
    min_boom_days: '最少爆发天数',
    max_callback_days: '最大回调天数',
    entry_ma_period: '入场参考均线',
    ma_proximity_pct: '贴近均线比例',
    volume_shrink_pct: '缩量比例',
    stop_loss_pct: '止损比例',
    stop_loss_mode: '止损模式',
    take_profit_pct: '止盈比例',
    trailing_stop_pct: '移动止损比例',
    ma_break_tolerance: '破位容忍度',
    ma_break_days: '破位确认天数',
    exit_ma_period: '离场参考均线',
    big_yang_rate: '大阳涨幅阈值',
    vol_expand_rate: '放量倍数',
    max_consolidate_days: '最大整理天数',
    breakout_vol_rate: '突破放量倍数',
    position_pct: '单笔仓位',
    entry_window: '入场突破窗口',
    exit_window: '离场突破窗口',
    risk_pct: '风险比例',
    atr_window: 'ATR回看周期',
    max_units: '最大加仓单元',
    add_step_mult: '加仓步长(ATR倍数)',
    trailing_stop_mult: '移动止损(ATR倍数)',
    exit_mode: '离场模式',
    regime_rule: '择时规则',
    confirm_days: '入场确认天数',
    exit_confirm_days: '离场确认天数',
    fast_alpha: 'K快线 alpha',
    slow_alpha: 'K慢线 alpha',
    industries: '扫描行业',
    price_adjust: '复权',
  }
  return labels[key] || key
}

const formatParamValue = (key, val) => {
  if (key.includes('pct') || key.includes('rate')) {
    return (val * 100).toFixed(1) + '%'
  }
  if (key.endsWith('_days')) {
    return val + '日'
  }
  if (key.includes('ma_period') || key.includes('window')) {
    return val + '日'
  }
  return val
}

const formatDisplayDate = (dateStr) => {
  if (!dateStr || dateStr.length !== 8) return dateStr
  return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`
}

const formatPercentage = (val) => {
  if (val === null || val === undefined || val === '') return '—'
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  return (n * 100).toFixed(1) + '%'
}

const formatSignedPct = (val) => {
  if (val === null || val === undefined || val === '') return '—'
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  const pct = n * 100
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct.toFixed(1)}%`
}

const formatPrice = (val) => {
  const n = Number(val)
  if (!Number.isFinite(n) || n <= 0) return '—'
  return n.toFixed(2)
}

const formatSharpe = (val) => {
  const n = Number(val)
  if (!Number.isFinite(n)) return '—'
  return n.toFixed(2)
}

const ENTRY_STATUS_META = {
  pending_entry: { label: '待入场', cls: 'status-pending' },
  filled: { label: '已入场', cls: 'status-filled' },
  unbuyable_limit_up: { label: '涨停未买到', cls: 'status-warn' },
  unbuyable_suspended: { label: '停牌未买到', cls: 'status-warn' },
  no_price: { label: '无价格', cls: 'status-warn' },
}

const SIGNAL_STATUS_META = {
  pending_entry: { label: '待入场', cls: 'status-pending' },
  open: { label: '持仓', cls: 'status-open' },
  closed: { label: '已平仓', cls: 'status-closed' },
  unbuyable: { label: '未成交', cls: 'status-warn' },
}

function hasEntryStatusChip(status) {
  return Boolean(status) && status !== 'filled'
}

function entryStatusLabel(status) {
  return ENTRY_STATUS_META[status]?.label || status || ''
}

function entryStatusClass(status) {
  return ENTRY_STATUS_META[status]?.cls || 'status-closed'
}

function hasSignalStatusChip(status) {
  return Boolean(status) && status !== 'closed'
}

function signalStatusLabel(status) {
  return SIGNAL_STATUS_META[status]?.label || status || ''
}

function signalStatusClass(status) {
  return SIGNAL_STATUS_META[status]?.cls || 'status-closed'
}

function entryTitle(stock) {
  const status = stock?.entry_status
  if (status === 'unbuyable_limit_up') return 'T+1 开盘一字涨停或无法买入，视为未成交'
  if (status === 'unbuyable_suspended') return 'T+1 停牌，无法买入'
  if (status === 'no_price') return '缺少 T+1 开盘价，无法计算入场'
  if (status === 'pending_entry') return '信号日之后尚未到 T+1 入场日'
  if (stock?.entry_price != null) return 'T+1 开盘价入场'
  return '暂无入场信息'
}

function priorMetricTitle(metric, stock) {
  const base = `信号日前冻结的历史回测${metric}（不含信号日及之后走势，仅供复盘参考，不是预测）`
  if (!stock) return base
  const parts = []
  if (stock.prior_window_start || stock.prior_window_end) {
    parts.push(`窗口 ${formatDisplayDate(stock.prior_window_start || '')}~${formatDisplayDate(stock.prior_window_end || '')}`)
  }
  if (stock.prior_total_trades != null) {
    parts.push(`${stock.prior_total_trades} 笔交易`)
  }
  return parts.length ? `${base}（${parts.join('，')}）` : base
}

const forwardLabel = computed(() => {
  const returns = forwardReturns.value
  const base = Number(returns?.base_price)
  if (Number.isFinite(base) && base > 0) {
    return `T+1 入场后收益（基准 ${formatPrice(base)}）`
  }
  return 'T+1 入场后收益'
})

const forwardLabelTitle = computed(() => {
  const returns = forwardReturns.value
  const entryDate = formatDisplayDate(returns?.entry_date || '')
  return entryDate
    ? `以 ${entryDate} 开盘价（或快照入场价）为基准，向后第 1/3/5/10/20 个交易日收盘价估算，含事后数据，仅供验证`
    : '以 T+1 开盘价为基准，向后第 1/3/5/10/20 个交易日收盘价估算，含事后数据，仅供验证'
})

function signalReturnTitle(stock) {
  const value = stock?.signal_return
  const hasValue = value !== null && value !== undefined && Number.isFinite(Number(value))
  const date = formatDisplayDate(stock?.signal_exit_date || '')
  const net = stock?.signal_return_net
  const hasNet = net !== null && net !== undefined && Number.isFinite(Number(net))
  const netText = hasNet ? `，扣费后 ${formatSignedPct(net)}` : ''
  if (stock?.signal_status === 'unbuyable') {
    return 'T+1 无法买入（涨停/停牌/无价格），未成交'
  }
  if (stock?.signal_status === 'pending_entry') {
    return '信号已产生，等待 T+1 开盘入场'
  }
  if (!hasValue) {
    return stock?.signal_status === 'open' ? '持仓中（暂无最新收盘价）' : '暂无信号收益数据'
  }
  if (stock?.signal_status === 'closed') {
    return date
      ? `已平仓（${date}）：T+1 开盘入场价 → 平仓价的价格收益${netText}`
      : `已平仓：T+1 开盘入场价 → 平仓价的价格收益${netText}`
  }
  if (stock?.signal_status === 'open') {
    return date
      ? `持仓中：按 ${date} 收盘价估算，从 T+1 开盘入场价起算${netText}`
      : `持仓中：按最新收盘价估算，从 T+1 开盘入场价起算${netText}`
  }
  return `T+1 开盘入场价 → 平仓价的价格收益${netText}`
}

const returnClass = (val) => {
  const n = Number(val)
  if (!Number.isFinite(n) || n === 0) return 'return-flat'
  return n > 0 ? 'return-pos' : 'return-neg'
}

const getPresetLabel = (preset) => {
  const labels = {
    'default': '标准',
    'conservative': '保守（高胜率）',
    'aggressive': '激进（高频交易）',
    'dragon_conservative': '保守',
    'dragon_default': '标准',
    'dragon_aggressive': '激进',
    'yang_conservative': '保守',
    'yang_default': '标准',
    'yang_aggressive': '激进',
    'turtle_conservative': '保守',
    'turtle_standard': '标准',
    'turtle_classic': '经典',
    'turtle_aggressive': '激进',
    'k_regime_default': '标准',
  }
  return labels[preset] || preset
}

const fetchParams = async () => {
  if (!selectedStrategy.value) {
    backendParams.value = null
    return
  }

  try {
    console.log('[StrategyPool] Fetching params for:', { strategy: selectedStrategy.value, preset: selectedPreset.value })
    let url = `/strategy-pool/params?strategy=${selectedStrategy.value}`
    if (selectedPreset.value) {
      url += `&preset=${selectedPreset.value}`
    }

    const body = await request({ method: 'get', url })
    console.log('[StrategyPool] Params response:', body)

    if (body && body.success && body.found && body.params) {
      backendParams.value = body.params
    } else {
      backendParams.value = null
    }
  } catch (err) {
    console.error('Failed to fetch params:', err)
    backendParams.value = null
  }
}

const fetchPresets = async () => {
  if (!selectedStrategy.value) return
  
  try {
    console.log('[StrategyPool] Fetching presets for strategy:', selectedStrategy.value)
    const body = await request({
      method: 'get',
      url: `/strategy-pool/presets?strategy=${selectedStrategy.value}`,
    })
    console.log('[StrategyPool] Presets response:', body)
    if (body.success) {
      availablePresets.value = body.presets || []
      // Ensure selectedPreset is always a valid choice for the current strategy.
      if (availablePresets.value.length === 0) {
        selectedPreset.value = ''
        return
      }

      if (!selectedPreset.value || !availablePresets.value.includes(selectedPreset.value)) {
        selectedPreset.value = availablePresets.value[0]
      }
    }
  } catch (err) {
    console.error('Failed to fetch presets:', err)
    availablePresets.value = []
    selectedPreset.value = ''
  }
}

const fetchStocks = async () => {
  try {
    loading.value = true
    error.value = null
    const range = poolTableRange()
    console.log('[StrategyPool] Fetching stocks for:', {
      strategy: selectedStrategy.value,
      preset: selectedPreset.value,
      startDate: range.startDate,
      endDate: range.endDate,
    })
    const body = await fetchStrategyPoolStocks({
      strategy: selectedStrategy.value,
      preset: selectedPreset.value,
      startDate: range.startDate,
      endDate: range.endDate,
    })
    console.log('[StrategyPool] Stocks response:', body)
    stocks.value = Array.isArray(body?.stocks) ? body.stocks : []
  } catch (err) {
    console.error('Failed to fetch stocks:', err)
    error.value = '获取选股池数据失败，请检查网络或登录状态'
    stocks.value = []
  } finally {
    loading.value = false
  }
}

const refreshData = async () => {
  await fetchPresets()
  await fetchParams()
  await fetchStocks()
}

const onStrategyChange = async () => {
  if (!ready.value) return
  loading.value = true
  stocks.value = []
  await fetchPresets()
  await fetchParams()
  await fetchStocks()
}

watch(rankedStocks, (list) => {
  if (!Array.isArray(list) || list.length === 0) {
    clearChart()
    return
  }
  const restoreDate = pendingRestore.value?.date
  if (restoreDate) {
    pendingRestore.value = null
    const restored = list.find((stock) => stock.date === restoreDate)
    if (restored) {
      onSelectStock(restored)
      return
    }
  }
  const current = selectedStock.value
  const match = current && list.find((stock) => (
    stock.symbol === current.symbol && stock.date === current.date
  ))
  onSelectStock(match || list[0])
})

watch(selectedStrategy, onStrategyChange)

watch(selectedPreset, async () => {
  if (!ready.value) return
  await fetchParams()
  await fetchStocks()
})
</script>

<style scoped>
.strategy-pool {
  padding: 24px;
  color: var(--text-primary);
}

.controls-card {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 20px;
  background: var(--surface-bg);
  padding: 20px;
  border-radius: 12px;
  margin-bottom: 15px;
  border: 1px solid var(--surface-border);
  align-items: center;
}

.range-hint {
  flex: 1 1 280px;
  margin: 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
}

.strategy-info-card {
  background: #faf5ff;
  border: 1px solid #e9d5ff;
  border-radius: 12px;
  padding: 15px 20px;
  margin-bottom: 25px;
}

.info-header {
  margin-bottom: 12px;
  border-bottom: 1px solid #e9d5ff;
  padding-bottom: 8px;
  cursor: pointer;
  list-style: none;
}

.strategy-info-card summary::-webkit-details-marker {
  display: none;
}

.info-title {
  color: #6d28d9;
  font-weight: 600;
  font-size: 15px;
}

.params-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 15px;
}

.param-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.param-label {
  font-size: 12px;
  color: var(--text-muted);
}

.param-value {
  font-size: 14px;
  color: var(--text-primary);
  font-weight: 600;
}

.control-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.control-group label {
  font-weight: 600;
  color: #6d28d9;
}

select {
  padding: 8px 12px;
  background: var(--field-bg);
  border: 1px solid var(--field-border);
  border-radius: 6px;
  color: var(--field-fg);
  outline: none;
}

.refresh-btn button {
  padding: 8px 20px;
  background: linear-gradient(135deg, #8a2be2 0%, #9370db 100%);
  border: none;
  border-radius: 6px;
  color: white;
  cursor: pointer;
  transition: all 0.3s;
}

.refresh-btn button:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(138, 43, 226, 0.4);
}

.refresh-btn button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.pool-workspace {
  display: grid;
  grid-template-columns: minmax(560px, 720px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}

.pool-list {
  max-height: 640px;
  overflow: auto;
  border: 1px solid var(--surface-border);
  border-radius: 10px;
  background: var(--surface-bg);
}

.pool-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.pool-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--surface-bg-muted);
  color: var(--text-primary);
  font-weight: 600;
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--surface-border);
  white-space: nowrap;
}

.pool-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-subtle);
  vertical-align: middle;
}

.col-rank { width: 52px; white-space: nowrap; }
.col-num { text-align: right; font-variant-numeric: tabular-nums; }
.col-action { width: 56px; text-align: right; }

.rank-num {
  font-weight: 700;
  color: var(--text-primary);
}

.cell-sub {
  font-size: 10px;
  color: var(--text-muted);
  line-height: 1.3;
}

.status-line {
  margin-top: 2px;
  line-height: 1.2;
}

.status-chip {
  display: inline-flex;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}

.status-pending {
  background: #fffbeb;
  border: 1px solid #fcd34d;
  color: #b45309;
}

.status-filled,
.status-open {
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1d4ed8;
}

.status-closed {
  background: var(--surface-bg-muted);
  border: 1px solid var(--surface-border);
  color: var(--text-muted);
}

.status-warn {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
}

.pool-table .stock-name {
  font-size: 14px;
}

.pool-table .stock-symbol {
  font-size: 11px;
  background: transparent;
  padding: 0;
}

.pool-row {
  text-align: left;
  color: inherit;
  cursor: pointer;
}

.pool-row:hover td {
  background: #f5f3ff;
}

.pool-row.selected td {
  background: #ede9fe;
}

.return-pos { color: #dc2626; font-weight: 700; }
.return-neg { color: #15803d; font-weight: 700; }
.return-flat { color: var(--text-muted); }

.muted-metric {
  color: var(--text-muted);
}

.row-backtest-btn {
  margin: 0;
  width: auto;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  color: var(--text-primary);
  cursor: pointer;
  font-size: 12px;
}

.pool-chart-pane {
  background: var(--surface-bg);
  border: 1px solid var(--surface-border);
  border-radius: 12px;
  padding: 12px;
  min-height: 480px;
}

.chart-pane-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 10px;
}

.chart-title {
  margin: 0;
  font-size: 18px;
  color: var(--text-primary);
}

.chart-symbol {
  margin-left: 8px;
  font-family: monospace;
  font-size: 13px;
  color: #6d28d9;
}

.industry-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1d4ed8;
  font-size: 11px;
  line-height: 1.4;
  white-space: nowrap;
}

.industry-chip-lg {
  margin-left: 10px;
  vertical-align: middle;
  font-size: 12px;
  font-weight: 500;
}

.chart-disclaimer {
  margin: 4px 0 0;
  color: #b45309;
  font-size: 12px;
}

.chart-pane-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.chart-workbench-link {
  display: inline-flex;
  align-items: center;
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid #c4b5fd;
  background: #f5f3ff;
  color: #6d28d9;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.chart-workbench-link:hover {
  background: #8a2be2;
  border-color: #8a2be2;
  color: #fff;
}

.chart-backtest-btn {
  width: auto;
  padding: 8px 14px;
}

.forward-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-bottom: 10px;
  font-size: 13px;
}

.forward-label {
  color: var(--text-muted);
}

.forward-pos { color: #dc2626; font-weight: 700; }
.forward-neg { color: #15803d; font-weight: 700; }
.forward-flat, .forward-na { color: var(--text-muted); }

.chart-loading,
.chart-empty {
  min-height: 380px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6d28d9;
}

@media (max-width: 960px) {
  .pool-workspace {
    grid-template-columns: 1fr;
  }
  .pool-list {
    max-height: 360px;
  }
}

.stock-card {
  background: var(--surface-bg);
  border-radius: 12px;
  border: 1px solid var(--surface-border);
  padding: 15px;
  transition: all 0.3s;
  cursor: pointer;
  display: flex;
  flex-direction: column;
}

.stock-card:hover {
  transform: translateY(-5px);
  border-color: #8a2be2;
  box-shadow: var(--surface-shadow);
  background: var(--surface-bg-muted);
}

.stock-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 15px;
  border-bottom: 1px solid #e9d5ff;
  padding-bottom: 10px;
}

.stock-name {
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary);
}

.stock-symbol {
  font-family: monospace;
  background: #f5f3ff;
  padding: 2px 8px;
  border-radius: 4px;
  color: #6d28d9;
}

.stock-body {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.info-row {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
}

.label {
  color: var(--text-muted);
}

.value {
  font-weight: 500;
}

.price-tag {
  color: #b45309;
  font-weight: 700;
  font-size: 16px;
}

.analysis-section {
  margin-top: 15px;
  background: #faf5ff;
  padding: 12px;
  border-radius: 6px;
  border-left: 3px solid #7c3aed;
}

.hist-metrics {
  margin-top: 12px;
  background: #f0fdfa;
  padding: 10px;
  border-radius: 6px;
  border: 1px solid #99f6e4;
}

.metrics-title {
  font-size: 12px;
  color: #0f766e;
  font-weight: 600;
  margin-bottom: 8px;
}

.metrics-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.metric-item {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
}

.metric-label {
  color: var(--text-muted);
}

.metric-value {
  font-weight: 600;
  color: var(--text-primary);
}

.metric-excellent {
  color: #059669 !important;
}

.metric-good {
  color: #2563eb !important;
}

.metric-fair {
  color: #b45309 !important;
}

.metric-poor {
  color: #dc2626 !important;
}

.analysis-section {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed #e9d5ff;
}

.analysis-label {
  font-size: 12px;
  color: #6d28d9;
  margin-bottom: 4px;
}

.analysis-text {
  font-size: 13px;
  color: var(--text-primary);
  line-height: 1.5;
  background: #faf5ff;
  padding: 8px;
  border-radius: 4px;
}

.action-buy {
  color: #15803d;
  font-weight: 700;
}

.stock-footer {
  margin-top: 15px;
  text-align: center;
}

.view-btn {
  width: 100%;
  padding: 8px;
  background: #f5f3ff;
  border: 1px solid #c4b5fd;
  border-radius: 6px;
  color: #6d28d9;
  cursor: pointer;
  transition: all 0.2s;
}

.stock-card:hover .view-btn {
  background: #8a2be2;
  color: white;
  border-color: #8a2be2;
}

.empty-state, .loading-state {
  text-align: center;
  padding: 100px;
  background: var(--surface-bg-muted);
  border-radius: 12px;
  color: var(--text-muted);
  font-size: 18px;
}

.error-msg {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
  padding: 12px;
  border-radius: 8px;
  margin-bottom: 20px;
}


.action-close-btn {
  padding: 10px 20px;
  background: #f4f4f5;
  color: #606266;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.action-close-btn:hover {
  background: #e9e9eb;
}
</style>
