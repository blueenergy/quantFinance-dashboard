<template>
  <div class="watchlist-data">
    <!-- 自选股管理区域 -->
    <div class="watchlist-header">
      <h3>⭐ 自选股管理</h3>
      
      <!-- 用户状态提示 -->
      <div class="user-status" v-if="!isAuthenticated">
        <span class="warning-tip">💡 未登录状态下的自选股仅保存在本地浏览器中</span>
      </div>
      
      <div class="user-status" v-if="isAuthenticated">
        <span class="success-tip">✅ 已登录，自选股已同步到服务器</span>
        <span v-if="useRealtimeData" class="realtime-badge">🔴 实时数据</span>
        <span v-else class="history-badge">📊 历史数据</span>
      </div>
      
      <!-- 迁移提示 -->
      <div class="migration-tip" v-if="migrationComplete">
        <span class="success-tip">🎉 本地自选股已成功迁移到服务器！</span>
      </div>
      
      <div class="add-stock">
        <div class="stock-input-wrapper">
          <StockSearchInput
            v-model="inputSymbol"
            input-id="watchlist-stock-input"
            label="股票代码/名称/拼音"
            placeholder="如: 000001, 平安银行, PAYH"
            density="comfortable"
            tone="on-light"
            @select="selectStockCandidate"
            @submit="addStock"
          />
        </div>
        <button @click="addStock" :disabled="loading" class="add-stock-btn">添加</button>
        <button @click="refreshAll" :disabled="loading" class="refresh-btn">
          {{ loading ? '刷新中...' : '🔄 刷新全部' }}
        </button>
        <span v-if="useRealtimeData" class="auto-refresh-hint">⏱ 每 60 秒自动刷新</span>
        <button @click="toggleDataSource" :disabled="loading" class="toggle-source-btn" v-if="isAuthenticated">
          {{ useRealtimeData ? '📊 切换到历史数据' : '🔴 切换到实时数据' }}
        </button>
        <button @click="addSampleStock" class="sample-btn">
          📊 添加示例(000001)
        </button>
        <div class="analysis-mode-toggle" v-if="isAuthenticated">
          <span class="analysis-mode-label">深度分析模式</span>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: deepAnalysisMode === 'classic' }"
            @click="setDeepAnalysisMode('classic')"
          >
            经典
          </button>
          <button
            type="button"
            class="mode-btn"
            :class="{ active: deepAnalysisMode === 'multi_expert_v1' }"
            @click="setDeepAnalysisMode('multi_expert_v1')"
          >
            多专家
          </button>
          <span class="analysis-mode-hint">
            {{ deepAnalysisMode === 'multi_expert_v1' ? '覆盖更全，但通常更慢' : '速度更快，沿用现有单分析师链路' }}
          </span>
        </div>
      </div>
    </div>

    <!-- 自选股数据表格 -->
    <div class="watchlist-table">
      <div v-if="showWatchlistLoading" class="empty-watchlist">
        <p>自选股加载中...</p>
      </div>
      <div v-else-if="watchList.length === 0" class="empty-watchlist">
        <p>暂无自选股，请添加股票代码</p>
      </div>
      
      <div v-else>
        <div class="watchlist-summary-panel">
          <div class="watchlist-summary">
            <span>共 {{ watchlistSummary.total }} 个</span>
            <span>股票 {{ watchlistSummary.stock }}</span>
            <span>ETF {{ watchlistSummary.etf }}</span>
            <span class="positive">上涨 {{ watchlistSummary.up }}</span>
            <span class="negative">下跌 {{ watchlistSummary.down }}</span>
            <span v-if="watchlistSummary.noData">暂无数据 {{ watchlistSummary.noData }}</span>
          </div>
          <div class="watchlist-filter-bar">
            <button
              v-for="option in watchlistFilterOptions"
              :key="option.value"
              type="button"
              class="filter-chip"
              :class="{ active: watchlistFilter === option.value }"
              @click="setWatchlistFilter(option.value)"
            >
              {{ option.label }} <span class="filter-count">{{ option.count }}</span>
            </button>
          </div>
          <div class="watchlist-display-meta">
            <span>
              当前显示 {{ visibleWatchlistCount }} / {{ filteredWatchlistCount }} 个
              <template v-if="watchlistCollapsed && hiddenWatchlistCount > 0">
                ，已折叠 {{ hiddenWatchlistCount }} 个
              </template>
            </span>
            <button
              v-if="filteredWatchlistCount > WATCHLIST_COLLAPSED_LIMIT"
              type="button"
              class="toggle-collapse-btn"
              @click="toggleWatchlistCollapsed"
            >
              {{ watchlistCollapsed ? '展开全部' : '收起列表' }}
            </button>
          </div>
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th>股票代码</th>
              <th>股票名称</th>
              <th>最新价格</th>
              <th>开盘</th>
              <th>最高</th>
              <th>最低</th>
              <th>涨跌额</th>
              <th>涨跌幅</th>
              <th>成交量</th>
              <th
                v-if="useRealtimeData"
                class="sortable-th"
                :title="volumeSortTitle"
                @click="cycleVolumeSort"
              >
                量比(同时刻)
                <span v-if="watchlistSort !== 'default'" class="sort-arrow">
                  {{ watchlistSort === 'volume_desc' ? '▼' : '▲' }}
                </span>
              </th>
              <th v-if="useRealtimeData">更新时间</th>
              <th>问答</th>
              <th style="min-width: 280px;">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="stock in visibleStocksData" :key="stock.symbol">
              <td>
                <span class="stock-symbol" @click="selectChart(stock.symbol)">
                  {{ stock.symbol }}
                </span>
              </td>
              <td class="stock-name">
                <span class="stock-name-text" :title="stock.name || stock.symbol">{{ stock.name || stock.symbol }}</span>
              </td>
              <td class="price">{{ formatPrice(stock.price || stock.close, stock) }}</td>
              <td class="price">{{ formatPrice(stock.open, stock) }}</td>
              <td class="price">{{ formatPrice(stock.high, stock) }}</td>
              <td class="price">{{ formatPrice(stock.low, stock) }}</td>
              <td :class="getPriceChangeClass(stock.change)">
                {{ formatChange(stock.change, stock) }}
              </td>
              <td :class="getPriceChangeClass(stock.change_percent || stock.change_pct)">
                {{ formatPercent(stock.change_percent || stock.change_pct) }}
              </td>
              <td>{{ formatVolume(stock.volume) }}</td>
              <td v-if="useRealtimeData" :class="volumeRatioClass(stock)">
                <span :title="volumeRatioTooltip(stock)">{{ formatVolumeRatio(stock) }}</span>
              </td>
              <td v-if="useRealtimeData" class="update-time">{{ formatUpdateTime(stock.update_time) }}</td>
              <td class="irm-cell">
                <span
                  v-if="irmQaMap[toTsCode(stock.symbol)]"
                  class="irm-chip"
                  :title="(irmQaMap[toTsCode(stock.symbol)].concerns || []).join('；')"
                >
                  💬 {{ irmQaMap[toTsCode(stock.symbol)].qa_count }}
                </span>
                <span v-else class="irm-empty">—</span>
              </td>
              <td style="white-space: nowrap;">
                  <div class="action-btn-group" style="white-space: nowrap;">
                    <button @click="selectChart(stock.symbol)" class="chart-btn">📈 K线</button>
                    <button @click="deepAnalyzeStock(stock)" class="deep-analyze-btn" :disabled="deepAnalyzingStock === stock.symbol" style="display: inline-block !important; visibility: visible !important; flex-shrink: 0;">
                      {{ deepAnalyzingStock === stock.symbol ? '提交中...' : getDeepAnalysisButtonText(stock) }}
                    </button>
                    <button @click="openHistoryModal(stock)" class="history-btn">
                      {{ isEtfAsset(stock) ? '🕑 分析结果' : '🕑 历史分析' }}
                    </button>
                    <button @click="removeStock(stock.symbol)" class="remove-btn">移除</button>
                  </div>
              </td>
            </tr>
            
            <!-- 显示还没有数据的股票 -->
            <tr v-for="symbol in visibleStocksWithoutData" :key="symbol" class="no-data-row">
              <td>
                <span class="stock-symbol" @click="selectChart(symbol)">
                  {{ symbol }}
                </span>
              </td>
              <td class="stock-name">
                <span class="stock-name-text" :title="getStockName(symbol) || symbol">{{ getStockName(symbol) || symbol }}</span>
              </td>
              <td colspan="7" class="no-data">暂无数据</td>
              <td v-if="useRealtimeData" class="no-data"></td>
              <td v-if="useRealtimeData" class="no-data"></td>
              <td class="irm-cell">
                <span
                  v-if="irmQaMap[toTsCode(symbol)]"
                  class="irm-chip"
                  :title="(irmQaMap[toTsCode(symbol)].concerns || []).join('；')"
                >
                  💬 {{ irmQaMap[toTsCode(symbol)].qa_count }}
                </span>
                <span v-else class="irm-empty">—</span>
              </td>
              <td>
                <button @click="selectChart(symbol)" class="chart-btn">📈 K线</button>
                <button @click="deepAnalyzeStock({ symbol })" class="deep-analyze-btn" :disabled="deepAnalyzingStock === symbol">
                  {{ deepAnalyzingStock === symbol ? '提交中...' : '🔬 深度分析' }}
                </button>
                <button @click="openHistoryModal({ symbol })" class="history-btn">🕑 历史分析</button>
                <button @click="removeStock(symbol)" class="remove-btn">移除</button>
              </td>
            </tr>
          </tbody>
        </table>
        <div
          v-if="watchlistCollapsed && hiddenWatchlistCount > 0"
          class="watchlist-more-footer"
        >
          还有 {{ hiddenWatchlistCount }} 个自选标的未显示。
          <button type="button" @click="toggleWatchlistCollapsed">展开全部</button>
        </div>
      </div>
    </div>



    <!-- 历史分析弹窗 -->
    <div v-if="showHistoryModal" class="modal-overlay" @click="closeHistoryModal">
      <div class="modal-content" :class="{ 'modal-content--maximized': historyModalMaximized }" @click.stop>
        <div class="modal-header">
          <h3>🕑 {{ historySymbol }} 历史AI分析</h3>
          <button @click="toggleHistoryModalMaximized" class="fullscreen-btn">
            {{ historyModalMaximized ? '退出全屏' : '全屏' }}
          </button>
          <button @click="closeHistoryModal" class="close-btn">×</button>
        </div>
        <div class="modal-body">
          <!-- 调试信息 -->
          <div v-if="!analysisHistory[historySymbol] || analysisHistory[historySymbol].length === 0" style="padding: 20px; text-align: center; color: #666;">
            <p>此股票还没有AI分析历史记录</p>
            <p style="font-size: 12px; margin-top: 10px;">请先点击“AI分析”按钮进行分析</p>
          </div>
          <HistoryAnalysis :history="analysisHistory[historySymbol]" />
        </div>
      </div>
    </div>

    <v-snackbar v-model="snackbar" :color="snackbarColor" :timeout="snackbarTimeout" location="top" multi-line>
      {{ snackbarMessage }}
    </v-snackbar>
  </div>
</template>

<script setup>
import { ref, onMounted, computed, watch, onUnmounted, inject } from 'vue'
import request from '../utils/request'
import { useAuth } from '../services/auth.js'
import {
  watchlistService,
  mapRealtimeWatchlistRows,
  mapHistoryWatchlistRows,
  symbolsFromWatchlistRows,
} from '../services/watchlist.js'
import { useAnalysisHistory } from '../composables/useAnalysisHistory'
// checkUserLlmConfig import removed - old AI analysis feature deprecated
import HistoryAnalysis from './HistoryAnalysis.vue'
import StockSearchInput from './StockSearchInput.vue'
import { searchStocks } from '../api/stock'
import { fetchIrmQaSummary } from '../api/sentiment.js'
import { formatAssetChange, formatAssetPrice } from '../utils/assetPriceFormat.js'
import { useVisibilityAwarePolling } from '../composables/useVisibilityAwarePolling.js'

const emit = defineEmits(['select-chart', 'open-etf-analysis'])
const { isAuthenticated, user } = useAuth()
const { analysisHistory, loadHistory } = useAnalysisHistory()

// Shell 顶部 Tab（App.vue provide）：只有停留在「自选股」页时才轮询。
const shellActiveTab = inject('shellActiveTab', null)
const isWatchlistTabActive = computed(() => (
  shellActiveTab ? shellActiveTab.value === 'watchlist' : true
))

const inputSymbol = ref('')
const watchList = ref([])
const stocksData = ref([])
const irmQaMap = ref({})
const loading = ref(true)

function toTsCode(value) {
  const code = String(value || '').trim().toUpperCase()
  if (!code) return ''
  if (code.includes('.')) return code
  if (code.startsWith('6')) return `${code}.SH`
  if (code.startsWith('0') || code.startsWith('3')) return `${code}.SZ`
  if (code.startsWith('4') || code.startsWith('8') || code.startsWith('9')) return `${code}.BJ`
  return code
}

async function loadIrmQa() {
  try {
    const res = await fetchIrmQaSummary({ scope: 'all', limit: 200 })
    if (!res?.success) return
    const map = {}
    for (const item of res.summaries || []) {
      if (item?.ts_code) map[item.ts_code] = item
    }
    irmQaMap.value = map
  } catch {
    irmQaMap.value = {}
  }
}

function currentUsername() {
  return user?.value?.username || user?.value?.id || ''
}

function hydrateFromSessionCache() {
  if (!isAuthenticated?.value) return
  const snap = watchlistService.getSessionSnapshot(currentUsername())
  if (!snap) return
  if (snap.symbols.length) watchList.value = snap.symbols
  if (snap.stocks.length) stocksData.value = snap.stocks
}

function persistSessionSnapshot() {
  const username = currentUsername()
  if (!isAuthenticated?.value || !username) return
  watchlistService.setSessionSnapshot(username, {
    symbols: watchList.value,
    stocks: stocksData.value,
  })
}

hydrateFromSessionCache()

const showWatchlistLoading = computed(() => (
  loading.value && watchList.value.length === 0
))
const deepAnalyzingStock = ref('')
const snackbar = ref(false)
const snackbarMessage = ref('')
const snackbarColor = ref('success')
const snackbarTimeout = ref(5000)
const migrationComplete = ref(false)
const showHistoryModal = ref(false)
const historySymbol = ref('')
const useRealtimeData = ref(true)  // 默认使用实时数据
const historyModalMaximized = ref(false)

const DEEP_ANALYSIS_MODE_STORAGE_KEY = 'deep_analysis_mode'
const WATCHLIST_COLLAPSED_STORAGE_KEY = 'watchlist_collapsed'
const WATCHLIST_FILTER_STORAGE_KEY = 'watchlist_filter'
const WATCHLIST_SORT_STORAGE_KEY = 'watchlist_sort'
const WATCHLIST_COLLAPSED_LIMIT = 10

function readDeepAnalysisMode() {
  const mode = localStorage.getItem(DEEP_ANALYSIS_MODE_STORAGE_KEY)
  return mode === 'multi_expert_v1' ? mode : 'classic'
}

const deepAnalysisMode = ref(readDeepAnalysisMode())
const watchlistCollapsed = ref(localStorage.getItem(WATCHLIST_COLLAPSED_STORAGE_KEY) !== 'false')
const watchlistFilter = ref(localStorage.getItem(WATCHLIST_FILTER_STORAGE_KEY) || 'all')
const watchlistSort = ref(
  ['default', 'volume_desc', 'volume_asc'].includes(localStorage.getItem(WATCHLIST_SORT_STORAGE_KEY))
    ? localStorage.getItem(WATCHLIST_SORT_STORAGE_KEY)
    : 'default'
)

function setDeepAnalysisMode(mode) {
  deepAnalysisMode.value = mode === 'multi_expert_v1' ? 'multi_expert_v1' : 'classic'
}

function formatAnalysisModeLabel(mode) {
  if (mode === 'etf') return 'ETF'
  return mode === 'multi_expert_v1' ? '多专家' : '经典'
}

function normalizeAssetType(stock) {
  return String(stock?.asset_type || stock?.security_type || '').toLowerCase()
}

function isEtfAsset(stock) {
  return normalizeAssetType(stock) === 'etf'
}

function getDeepAnalysisButtonText(stock) {
  return isEtfAsset(stock) ? '🔬 ETF分析' : '🔬 深度分析'
}

function getStockIndustryGroup(stock) {
  if (isEtfAsset(stock)) return 'ETF'
  const swName = stock?.sw_industry?.l1_name
  if (swName) return swName
  return stock?.industry || '未分类'
}

function getStockPctChange(stock) {
  const raw = stock?.change_percent ?? stock?.change_pct
  const n = Number(raw)
  return Number.isFinite(n) ? n : 0
}

function setWatchlistFilter(value) {
  watchlistFilter.value = value || 'all'
}

const volumeSortTitle = computed(() => {
  if (watchlistSort.value === 'volume_desc') return '当前：量比从高到低；点击切换为从低到高'
  if (watchlistSort.value === 'volume_asc') return '当前：量比从低到高；点击恢复默认顺序'
  return '点击按量比排序（从高到低）'
})

function cycleVolumeSort() {
  if (watchlistSort.value === 'default') {
    watchlistSort.value = 'volume_desc'
  } else if (watchlistSort.value === 'volume_desc') {
    watchlistSort.value = 'volume_asc'
  } else {
    watchlistSort.value = 'default'
  }
}

function sortByVolumeRatio(rows) {
  if (watchlistSort.value === 'default' || !useRealtimeData.value) return rows
  const direction = watchlistSort.value === 'volume_asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const aValue = Number(a?.volume_ratio)
    const bValue = Number(b?.volume_ratio)
    const aValid = a?.volume_ratio !== undefined && a?.volume_ratio !== null && Number.isFinite(aValue)
    const bValid = b?.volume_ratio !== undefined && b?.volume_ratio !== null && Number.isFinite(bValue)
    // 没有量比的（盘前 / 分钟未覆盖）永远排在最后，不随方向翻转。
    if (!aValid && !bValid) return 0
    if (!aValid) return 1
    if (!bValid) return -1
    return direction * (aValue - bValue)
  })
}

function toggleWatchlistCollapsed() {
  watchlistCollapsed.value = !watchlistCollapsed.value
}

function matchesWatchlistFilter(stock) {
  const filter = watchlistFilter.value
  if (filter === 'all') return true
  if (filter === 'etf') return isEtfAsset(stock)
  if (filter === 'up') return getStockPctChange(stock) > 0
  if (filter === 'down') return getStockPctChange(stock) < 0
  if (filter === 'no_data') return false
  if (filter.startsWith('industry:')) {
    return getStockIndustryGroup(stock) === filter.slice('industry:'.length)
  }
  return true
}

function selectStockCandidate(item) {
  inputSymbol.value = item?.symbol || item?.ts_code || ''
}

async function resolveStockInput(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const upper = raw.toUpperCase()
  if (/^\d{6}\.(SZ|SH|BJ)$/.test(upper)) return upper
  if (/^\d{6}$/.test(upper)) {
    if (upper.startsWith('6') || upper.startsWith('9')) return `${upper}.SH`
    if (upper.startsWith('0') || upper.startsWith('2') || upper.startsWith('3')) return `${upper}.SZ`
    if (upper.startsWith('4') || upper.startsWith('8')) return `${upper}.BJ`
  }
  const results = await searchStocks(raw)
  const exact = results.find((item) => {
    const symbol = String(item.symbol || item.ts_code || '').toUpperCase()
    const name = String(item.name || item.stock_name || '').toUpperCase()
    const pinyin = String(item.pinyin || '').toUpperCase()
    return symbol === upper || name === upper || pinyin === upper
  })
  const match = exact || results[0]
  return match ? String(match.symbol || match.ts_code || '').toUpperCase() : ''
}


// 计算没有数据的股票
const stocksWithoutData = computed(() => {
  const dataSymbols = stocksData.value.map(stock => stock.symbol)
  return watchList.value.filter(symbol => !dataSymbols.includes(symbol))
})

const watchlistSummary = computed(() => {
  const up = stocksData.value.filter(stock => getStockPctChange(stock) > 0).length
  const down = stocksData.value.filter(stock => getStockPctChange(stock) < 0).length
  const etf = stocksData.value.filter(stock => isEtfAsset(stock)).length
  return {
    total: watchList.value.length,
    stock: stocksData.value.filter(stock => normalizeAssetType(stock) === 'stock').length,
    etf,
    up,
    down,
    noData: stocksWithoutData.value.length,
  }
})

const watchlistFilterOptions = computed(() => {
  const options = [
    { value: 'all', label: '全部', count: watchList.value.length },
    { value: 'etf', label: 'ETF', count: watchlistSummary.value.etf },
    { value: 'up', label: '上涨', count: watchlistSummary.value.up },
    { value: 'down', label: '下跌', count: watchlistSummary.value.down },
  ]
  if (watchlistSummary.value.noData > 0) {
    options.push({ value: 'no_data', label: '暂无数据', count: watchlistSummary.value.noData })
  }

  const industryCounts = new Map()
  for (const stock of stocksData.value) {
    if (isEtfAsset(stock)) continue
    const group = getStockIndustryGroup(stock)
    industryCounts.set(group, (industryCounts.get(group) || 0) + 1)
  }
  for (const [group, count] of Array.from(industryCounts.entries()).sort((a, b) => b[1] - a[1])) {
    options.push({ value: `industry:${group}`, label: group, count })
  }
  return options
})

const filteredStocksData = computed(() => sortByVolumeRatio(
  stocksData.value.filter(matchesWatchlistFilter)
))

const filteredStocksWithoutData = computed(() => (
  watchlistFilter.value === 'all' || watchlistFilter.value === 'no_data'
    ? stocksWithoutData.value
    : []
))

const filteredWatchlistCount = computed(() => (
  filteredStocksData.value.length + filteredStocksWithoutData.value.length
))

const visibleStocksData = computed(() => {
  if (!watchlistCollapsed.value) return filteredStocksData.value
  return filteredStocksData.value.slice(0, WATCHLIST_COLLAPSED_LIMIT)
})

const visibleStocksWithoutData = computed(() => {
  if (!watchlistCollapsed.value) return filteredStocksWithoutData.value
  const remaining = Math.max(WATCHLIST_COLLAPSED_LIMIT - visibleStocksData.value.length, 0)
  return filteredStocksWithoutData.value.slice(0, remaining)
})

const visibleWatchlistCount = computed(() => (
  visibleStocksData.value.length + visibleStocksWithoutData.value.length
))

const hiddenWatchlistCount = computed(() => (
  Math.max(filteredWatchlistCount.value - visibleWatchlistCount.value, 0)
))

// 勿使用 immediate: true，否则与下方 onMounted 重复触发 handleUserLogin（双份请求）；
// 且默认 Tab 为自选股时，未进该页也会因误挂载而拉数（见 App.vue activeTab 初始化）
watch(isAuthenticated, async (newValue, oldValue) => {
  if (newValue && !oldValue) {
    await handleUserLogin()
  } else if (!newValue && oldValue) {
    await handleUserLogout()
  }
})

watch(deepAnalysisMode, (mode) => {
  localStorage.setItem(DEEP_ANALYSIS_MODE_STORAGE_KEY, mode)
})

watch(watchlistCollapsed, (collapsed) => {
  localStorage.setItem(WATCHLIST_COLLAPSED_STORAGE_KEY, collapsed ? 'true' : 'false')
})

watch(watchlistFilter, (filter) => {
  localStorage.setItem(WATCHLIST_FILTER_STORAGE_KEY, filter)
})

watch(watchlistSort, (sort) => {
  localStorage.setItem(WATCHLIST_SORT_STORAGE_KEY, sort)
})

// 处理用户登录
async function handleUserLogin() {
  try {
    loading.value = true

    const migrated = await watchlistService.migrateFromLocalStorage()
    if (migrated) {
      migrationComplete.value = true
      setTimeout(() => {
        migrationComplete.value = false
      }, 3000)
    }

    await refreshAll({ force: migrated })
  } catch (error) {
    console.error('处理用户登录失败:', error)
    await loadLocalWatchlist()
  } finally {
    loading.value = false
  }
}

async function handleUserLogout() {
  watchlistService.clearSessionSnapshot()
  watchList.value = []
  stocksData.value = []
  await loadLocalWatchlist()
}

async function loadLocalWatchlist() {
  watchList.value = watchlistService.getLocalWatchlist()
  if (watchList.value.length > 0) {
    await refreshAll()
    return
  }
  loading.value = false
}

// 添加股票到自选
async function addStock() {
  let symbol = await resolveStockInput(inputSymbol.value)
  if (!symbol) return

  if (!/^\d{6}\.(SZ|SH|BJ)$/.test(symbol)) {
    alert('请输入有效的股票代码（如 000001 或 000001.SZ）')
    return
  }
  
  if (watchList.value.includes(symbol)) {
    alert('股票已在自选列表中')
    inputSymbol.value = '' 
    return
  }
  
  try {
    loading.value = true
    
    if (isAuthenticated?.value) {
      // 用户已登录，添加到服务器
      await watchlistService.addToWatchlist(symbol)
      watchList.value.push(symbol)
    } else {
      // 未登录，添加到本地
      watchList.value.push(symbol)
      watchlistService.setLocalWatchlist(watchList.value)
    }
    
    inputSymbol.value = ''
    await fetchStockData(symbol)
    persistSessionSnapshot()
    
  } catch (error) {
    console.error('添加股票失败:', error)
    alert(error.message || '添加股票失败')
  } finally {
    loading.value = false
  }
}

// 添加示例股票
async function addSampleStock() {
  const sampleSymbol = '000001'
  if (watchList.value.includes(sampleSymbol)) {
    alert('示例股票已在自选列表中')
    return
  }
  
  try {
    loading.value = true
    
    if (isAuthenticated?.value) {
      // 用户已登录，添加到服务器
      await watchlistService.addToWatchlist(sampleSymbol)
      watchList.value.push(sampleSymbol)
    } else {
      // 未登录，添加到本地
      watchList.value.push(sampleSymbol)
      watchlistService.setLocalWatchlist(watchList.value)
    }
    
    await fetchStockData(sampleSymbol)
    persistSessionSnapshot()
    
  } catch (error) {
    console.error('添加示例股票失败:', error)
    alert(error.message || '添加示例股票失败')
  } finally {
    loading.value = false
  }
}

// 移除股票
// 移除股票
async function removeStock(symbol) {
  console.log('准备移除股票:', symbol)
  
  // 安全检查：确保isAuthenticated存在
  const isAuthenticatedValue = isAuthenticated?.value || false
  const currentUserValue = user?.value || null
  
  console.log('当前认证状态:', isAuthenticatedValue)
  console.log('当前用户:', currentUserValue)
  
  // 检查token
  const token = localStorage.getItem('access_token')
  console.log('存储的token:', token ? '存在' : '不存在')
  
  try {
    if (isAuthenticatedValue) {
      // 用户已登录，从服务器移除
      console.log('从服务器移除股票:', symbol)
      
      // Check if the stock has any active strategies
      const authHeaders = watchlistService.getAuthHeaders()
      try {
        const body = await request.get('/user/watchlist/strategies')
        
        if (body.success) {
          const activeStrategies = body.data
            .filter(s => s.symbol === symbol && s.enabled === true)
          
          if (activeStrategies.length > 0) {
            const strategyNames = activeStrategies.map(s => s.strategy_key).join(', ')
            alert(`❌ 无法删除：该股票还有 ${activeStrategies.length} 个策略处于激活状态 (${strategyNames})\n\n请先在“策略配置”页面停用相关策略，然后再删除股票。`)
            return
          }
        }
      } catch (err) {
        console.warn('检查策略状态失败，继续删除操作:', err)
      }
      
      // 检查watchlistService的认证头
      console.log('认证头:', authHeaders)
      
      const result = await watchlistService.removeFromWatchlist(symbol)
      console.log('服务器移除结果:', result)
    } else {
      // 未登录，从本地移除
      console.log('从本地移除股票:', symbol)
      const newList = watchList.value.filter(s => s !== symbol)
      watchlistService.setLocalWatchlist(newList)
    }
    
    // 更新本地状态
    watchList.value = watchList.value.filter(s => s !== symbol)
    stocksData.value = stocksData.value.filter(s => s.symbol !== symbol)
    persistSessionSnapshot()

    console.log('股票移除成功:', symbol)
    
  } catch (error) {
    console.error('移除股票失败:', error)
    console.error('错误详情:', {
      message: error.message,
      code: error.code,
      response: error.response?.data
    })
    
    // 如果是认证错误，可能需要重新登录
    if (error.response?.status === 401 || error.response?.status === 403) {
      console.log('认证失败，可能需要重新登录')
      alert('认证失败，请重新登录')
    } else {
      alert(error.message || '移除股票失败，请重试')
    }
  }
}

function getChartNavSymbols() {
  return [
    ...filteredStocksData.value.map((stock) => stock.symbol),
    ...filteredStocksWithoutData.value,
  ].filter(Boolean)
}

// 选择股票查看K线图。带上当前列表，供 K 线右上角 ▲▼ 在自选股间切换。
function selectChart(symbol) {
  emit('select-chart', { symbol, symbols: getChartNavSymbols() })
}

// 获取股票名称
function getStockName(symbol) {
  const stockData = stocksData.value.find((stock) => stock.symbol === symbol)
  return stockData?.name || symbol
}

/** 用于提示：有名称时「名称（代码）」，否则仅代码 */
function formatStockLabel(symbol) {
  const name = getStockName(symbol)
  if (name && name !== symbol) {
    return `${name}（${symbol}）`
  }
  return symbol
}

const activeDeepTaskPolls = new Map()

function showAppSnackbar(message, color = 'success', timeout = 5000) {
  snackbarMessage.value = message
  snackbarColor.value = color
  snackbarTimeout.value = timeout
  snackbar.value = true
}

/**
 * 轮询任务直到完成/失败/超时，完成后用 Snackbar 提醒（带股票名与代码）。
 */
function startDeepAnalysisTaskPoll(taskId, symbol, assetType = 'stock') {
  if (activeDeepTaskPolls.has(taskId)) {
    clearInterval(activeDeepTaskPolls.get(taskId))
  }
  const label = formatStockLabel(symbol)
  const maxAttempts = 200
  let attempts = 0

  const run = async () => {
    attempts += 1
    if (attempts > maxAttempts) {
      const i = activeDeepTaskPolls.get(taskId)
      if (i) clearInterval(i)
      activeDeepTaskPolls.delete(taskId)
      showAppSnackbar(`「${label}」分析等待超时，请稍后在「历史分析」中查看。`, 'warning', 6000)
      return
    }
    try {
      const data = await request.get(`/analyze/task/${taskId}`)
      const st = (data.status || '').toLowerCase()
      if (st === 'pending' || st === 'processing') {
        if (attempts === 1 || attempts % 4 === 0) {
          const queueText = st === 'pending'
            ? `前方 ${data.queue_ahead ?? '?'} 个任务，${data.wait_hint || '预计等待时间计算中'}`
            : (data.wait_hint || '正在分析，LLM 响应时间可能有波动')
          showAppSnackbar(`「${label}」${queueText}`, 'info', 3500)
        }
        return
      }
      const intervalId = activeDeepTaskPolls.get(taskId)
      if (intervalId) clearInterval(intervalId)
      activeDeepTaskPolls.delete(taskId)

      if (st === 'completed') {
        const ok = data.success !== false
        const modeText = data.task_type === 'etf_analysis' || assetType === 'etf'
          ? 'ETF'
          : formatAnalysisModeLabel(data.analysis_mode)
        const completionHint = modeText === 'ETF' ? '可在 ETF 智能分析中查看。' : '可在历史分析中查看。'
        if (ok) {
          showAppSnackbar(`「${label}」${modeText}深度分析已完成，${completionHint}`, 'success', 6000)
        } else {
          showAppSnackbar(`「${label}」${modeText}深度分析已结束，但结果异常，${completionHint}`, 'warning', 6000)
        }
      } else if (st === 'completed_with_parse_error') {
        const modeText = data.task_type === 'etf_analysis' || assetType === 'etf'
          ? 'ETF'
          : formatAnalysisModeLabel(data.analysis_mode)
        showAppSnackbar(`「${label}」${modeText}深度分析已完成，解析异常，请查看历史分析。`, 'warning', 6000)
      } else if (st === 'failed') {
        const err = data.error || '分析失败'
        const modeText = data.task_type === 'etf_analysis' || assetType === 'etf'
          ? 'ETF'
          : formatAnalysisModeLabel(data.analysis_mode)
        showAppSnackbar(`「${label}」${modeText}深度分析失败：${err}`, 'error', 8000)
      } else {
        showAppSnackbar(`「${label}」分析状态：${st}`, 'info', 5000)
      }
    } catch (e) {
      if (e.response?.status === 401) {
        const i = activeDeepTaskPolls.get(taskId)
        if (i) clearInterval(i)
        activeDeepTaskPolls.delete(taskId)
        return
      }
      if (e.response?.status === 404) {
        const i = activeDeepTaskPolls.get(taskId)
        if (i) clearInterval(i)
        activeDeepTaskPolls.delete(taskId)
        showAppSnackbar(`无法查询「${label}」的任务状态。`, 'error', 5000)
      }
    }
  }

  const intervalId = setInterval(run, 3000)
  activeDeepTaskPolls.set(taskId, intervalId)
  run()
}

onUnmounted(() => {
  for (const id of activeDeepTaskPolls.values()) {
    clearInterval(id)
  }
  activeDeepTaskPolls.clear()
})

// 深度分析股票
async function deepAnalyzeStock(stock) {
  const symbol = typeof stock === 'string' ? stock : stock?.symbol
  const assetType = isEtfAsset(stock) ? 'etf' : 'stock'
  if (!isAuthenticated?.value) {
    alert('请先登录后再进行深度分析')
    return
  }
  if (!symbol) {
    showAppSnackbar('提交失败: 标的代码为空', 'error', 5000)
    return
  }
  
  try {
    deepAnalyzingStock.value = symbol
    const analysisMode = deepAnalysisMode.value

    const body = assetType === 'etf'
      ? await request.post('/etf/analyze', {
        symbol: symbol,
        force: true
      })
      : await request.post('/analyze/deep-analysis', {
        symbol: symbol,
        priority: 30,
        analysis_mode: analysisMode
      })
    
    if (body && body.success) {
      const remaining = body.quota_remaining
      const ahead = body.queue_ahead
      const waitHint = body.wait_hint
      const label = formatStockLabel(symbol)
      const modeText = assetType === 'etf'
        ? 'ETF'
        : (analysisMode === 'multi_expert_v1' ? '多专家' : '经典')
      const quotaText = remaining === undefined ? '' : `剩余配额 ${remaining}，`
      const queueText = ahead === undefined
        ? (waitHint || '等待分析')
        : `前方 ${ahead ?? '?'} 个任务，${waitHint || '等待分析'}`
      showAppSnackbar(
        `已提交「${label}」${modeText}深度分析。${quotaText}${queueText}。`,
        'success',
        7000
      )
      const taskId = body.task_id
      if (taskId) {
        startDeepAnalysisTaskPoll(taskId, symbol, assetType)
      }
    } else {
      showAppSnackbar(`提交失败: ${body?.message || '未知错误'}`, 'error', 5000)
    }
    
  } catch (error) {
    console.error('深度分析请求失败:', error)
    const status = error.response?.status
    const detail = error.response?.data?.detail
    
    if (status === 403) {
      showAppSnackbar(`提交失败: ${detail || '配额不足或权限不够'}`, 'error', 6000)
    } else if (status === 401) {
      showAppSnackbar('登录已过期，请重新登录', 'error', 5000)
    } else {
      showAppSnackbar(`系统错误: ${detail || error.message || '请稍后重试'}`, 'error', 5000)
    }
  } finally {
    deepAnalyzingStock.value = ''
  }
}



// 打开历史分析模态框
function openHistoryModal(stock) {
  const symbol = typeof stock === 'string' ? stock : stock?.symbol
  if (!symbol || symbol === 'undefined') {
    console.warn('历史分析弹窗打开时 symbol 无效:', symbol)
    return
  }
  if (isEtfAsset(stock)) {
    emit('open-etf-analysis', {
      symbol,
      name: stock?.name || getStockName(symbol),
    })
    return
  }
  console.log('打开历史分析弹窗:', symbol)
  console.log('analysisHistory:', analysisHistory.value)
  console.log(`analysisHistory[${symbol}]:`, analysisHistory.value[symbol])
  
  historySymbol.value = symbol
  historyModalMaximized.value = false
  loadHistory(symbol)
  showHistoryModal.value = true
}

// 关闭历史分析模态框
function closeHistoryModal() {
  showHistoryModal.value = false
  historySymbol.value = ''
  historyModalMaximized.value = false
}

function toggleHistoryModalMaximized() {
  historyModalMaximized.value = !historyModalMaximized.value
}

// 获取单个股票的最新数据
async function fetchStockData(symbol) {
  try {
    const records = await request.get(`/records/?symbol=${symbol}&limit=2&sort=-trade_date&adjust=qfq`)
    
    if (records.length > 0) {
      const latest = records[0]
      const previous = records[1]
      
      let change = 0
      let changePercent = 0
      
      if (previous) {
        change = latest.close - previous.close
        changePercent = (change / previous.close) * 100
      }
      
      const stockData = {
        symbol: symbol,
        close: latest.close,
        change: change,
        changePercent: changePercent,
        volume: latest.volume,
        turnover: latest.turnover,
        date: latest.trade_date
      }
      
      // 更新或添加股票数据
      const existingIndex = stocksData.value.findIndex(s => s.symbol === symbol)
      if (existingIndex >= 0) {
        stocksData.value[existingIndex] = stockData
      } else {
        stocksData.value.push(stockData)
      }
    }
  } catch (error) {
    console.error(`获取股票 ${symbol} 数据失败:`, error)
  }
}

function applyServerWatchlistRows(rows, mapper) {
  const mapped = mapper(rows)
  watchList.value = symbolsFromWatchlistRows(mapped)
  stocksData.value = mapped
  persistSessionSnapshot()
}

// 最近一次拉取的时刻。初始化成「组件创建的瞬间」，这样自动刷新第一次触发时
// 会判定为「刚拉过」而跳过，避免挂载时多打一次请求。
let lastFetchAt = Date.now()
// 是否有请求在飞，用于挡掉并发的重复拉取。
let inflight = false

async function refreshAll({ force = false, silent = false } = {}) {
  const authenticated = !!isAuthenticated?.value
  if (!authenticated && watchList.value.length === 0) {
    if (!silent) loading.value = false
    return
  }
  // 已有请求在飞就不再打一次（自动刷新与手动刷新可能撞在一起）
  if (inflight) return
  inflight = true
  lastFetchAt = Date.now()
  if (!silent) loading.value = true

  try {
    if (authenticated) {
      if (useRealtimeData.value) {
        const response = await watchlistService.getUserWatchlistRealtime({ force })
        applyServerWatchlistRows(response, mapRealtimeWatchlistRows)
      } else {
        const response = await watchlistService.getUserWatchlistStocks()
        applyServerWatchlistRows(response, mapHistoryWatchlistRows)
      }
      return
    }

    const symbolsStr = watchList.value.join(',')
    const body = await request.get(`/watchlist-stocks?symbols=${symbolsStr}`)

    if (body && body.success) {
      stocksData.value = mapHistoryWatchlistRows(body.data)
    } else {
      console.error('获取自选股数据失败:', body?.message)
      const promises = watchList.value.map(symbol => fetchStockData(symbol))
      await Promise.all(promises)
    }
  } catch (error) {
    console.error('刷新自选股数据失败:', error)
    try {
      if (authenticated && watchList.value.length === 0) {
        const symbols = await watchlistService.getUserWatchlist()
        watchList.value = symbols
      }
      const promises = watchList.value.map(symbol => fetchStockData(symbol))
      await Promise.all(promises)
    } catch (fallbackError) {
      console.error('Fallback请求也失败:', fallbackError)
    }
  } finally {
    inflight = false
    if (!silent) loading.value = false
  }
}

// 切换数据源
function toggleDataSource() {
  useRealtimeData.value = !useRealtimeData.value
  refreshAll({ force: true })
}

// 格式化函数
function formatDate(dateStr) {
  if (!dateStr) return '-'
  return dateStr.substring(0, 10)
}

function formatPrice(price, stock) {
  return formatAssetPrice(price, stock?.asset_type)
}

function formatChange(change, stock) {
  return formatAssetChange(change, stock?.asset_type)
}

function formatUpdateTime(timeStr) {
  if (!timeStr) return '-'
  // timeStr 格式: "2025-12-16 14:30:00"
  // 只显示时间部分
  if (typeof timeStr === 'string' && timeStr.includes(' ')) {
    return timeStr.split(' ')[1]  // 返回 "14:30:00"
  }
  return timeStr
}

function formatPE(val) {
  if (val === undefined || val === null) return '-';
  return Number(val).toFixed(2);
  }

function formatMarketCap(val) {
  if (!val) return '-';
  if (val >= 1e8) return (val / 1e8).toFixed(2) + '亿';
  if (val >= 1e4) return (val / 1e4).toFixed(2) + '万';
  return val.toLocaleString();
}

function formatPercent(val) {
  if (val === undefined || val === null) return '-';
  return Number(val).toFixed(2) + '%';
}

function formatVolume(volume) {
  if (!volume) return '-'
  if (volume >= 100000000) {
    return (volume / 100000000).toFixed(2) + '亿'
  } else if (volume >= 10000) {
    return (volume / 10000).toFixed(2) + '万'
  }
  return volume.toString()
}

function formatTurnover(val) {
  if (!val) return '-';
  if (val >= 1e8) return (val / 1e8).toFixed(2) + '亿';
  if (val >= 1e4) return (val / 1e4).toFixed(2) + '万';
  return val.toLocaleString();
}

function getPriceChangeClass(value) {
  if (value === undefined || value === null) return ''
  return value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral'
}

// 盘中量比：主值是「同时刻 / 过去20日同时刻中位数」，传统量比（5日均速折算）
// 作为副值放在 tooltip 里，方便和券商行情软件对账。
function formatVolumeRatio(stock) {
  const value = stock?.volume_ratio
  if (value === undefined || value === null) return '-'
  return Number(value).toFixed(2)
}

function volumeRatioClass(stock) {
  const value = stock?.volume_ratio
  if (value === undefined || value === null) return 'vr-none'
  if (value >= 2.5) return 'vr-hot'
  if (value >= 1.5) return 'vr-high'
  if (value <= 0.8) return 'vr-low'
  return 'vr-normal'
}

function volumeRatioTooltip(stock) {
  if (!stock) return ''
  const lines = []
  if (stock.volume_ratio_basis === 'same_time') {
    lines.push(`同时刻量比 ${Number(stock.volume_ratio).toFixed(2)}×`)
    lines.push('口径：今日累计成交量 ÷ 过去 20 个交易日同一时刻累计量的中位数')
  } else if (stock.volume_ratio_basis === 'traditional') {
    lines.push(`传统量比 ${Number(stock.volume_ratio).toFixed(2)}×`)
    lines.push('口径：今日累计量 ÷（5 日全日均速 × 已开盘分钟）')
    lines.push('分钟数据未覆盖，暂用传统口径')
  } else {
    lines.push('量比：数据不足（盘前 / 分钟未覆盖）')
  }
  if (stock.volume_ratio_traditional !== undefined && stock.volume_ratio_traditional !== null) {
    lines.push(`传统量比 ${Number(stock.volume_ratio_traditional).toFixed(2)}×`)
  }
  if (stock.volume_ratio_prev_day !== undefined && stock.volume_ratio_prev_day !== null) {
    lines.push(`较昨日同时刻 ${Number(stock.volume_ratio_prev_day).toFixed(2)}×`)
  }
  if (stock.volume_ratio_avg5 !== undefined && stock.volume_ratio_avg5 !== null) {
    lines.push(`较5日同时刻均值 ${Number(stock.volume_ratio_avg5).toFixed(2)}×`)
  }
  if (stock.volume_ratio_samples) {
    lines.push(`样本 ${stock.volume_ratio_samples} 日`)
  }
  if (stock.volume_ratio_at) {
    lines.push(`截至 ${stock.volume_ratio_at}`)
  }
  return lines.join('\n')
}



// 组件挂载时初始化
onMounted(async () => {
  if (isAuthenticated?.value) {
    await handleUserLogin()
  } else {
    await loadLocalWatchlist()
  }
  await loadIrmQa()
})

const AUTO_REFRESH_INTERVAL_MS = 60 * 1000

/**
 * 盘中自动刷新：实时模式下每 60s 静默拉一次自选股。
 *
 * - 静默（silent）：不翻 loading 态，刷新按钮不会每分钟闪一次「刷新中...」。
 * - 页面隐藏 / 切到别的 Shell Tab 时自动暂停，切回来立刻补一次（useVisibilityAwarePolling）。
 * - 历史模式不轮询：日线盘中不会变。
 * - 上游 miniQMT 桥 120s 推一次，所以 60s 已是数据允许的最快节奏。
 */
async function autoRefreshWatchlist() {
  if (!useRealtimeData.value) return
  if (inflight) return
  if (Date.now() - lastFetchAt < 10000) return
  await refreshAll({ silent: true })
}

useVisibilityAwarePolling(autoRefreshWatchlist, AUTO_REFRESH_INTERVAL_MS, isWatchlistTabActive)
</script>

<style scoped>
.watchlist-data {
  padding: 20px;
  color: var(--text-primary);
  background: var(--surface-bg);
  border-radius: 12px;
  border: 1px solid var(--surface-border);
  box-shadow: var(--surface-shadow);
}

.action-btn-group {
  display: flex;
  flex-wrap: nowrap;
  gap: 4px;
  justify-content: flex-start;
  align-items: center;
  overflow-x: auto;
}
.action-btn-group button {
  margin-right: 0;
  margin-bottom: 4px;
}

.watchlist-header {
  margin-bottom: 20px;
}

.watchlist-header h3 {
  margin: 0 0 15px 0;
  color: var(--text-primary);
  font-size: 20px;
}

/* 用户状态提示样式 */
.user-status {
  margin-bottom: 10px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 14px;
  backdrop-filter: blur(10px);
}

.warning-tip {
  color: #fbbf24;
  background: linear-gradient(135deg, rgba(251, 191, 36, 0.1), rgba(245, 158, 11, 0.1));
  border: 1px solid rgba(251, 191, 36, 0.3);
  padding: 8px 12px;
  border-radius: 8px;
  display: inline-block;
  box-shadow: 0 2px 8px rgba(251, 191, 36, 0.2);
}

.success-tip {
  color: #34d399;
  background: linear-gradient(135deg, rgba(52, 211, 153, 0.1), rgba(16, 185, 129, 0.1));
  border: 1px solid rgba(52, 211, 153, 0.3);
  padding: 8px 12px;
  border-radius: 8px;
  display: inline-block;
  box-shadow: 0 2px 8px rgba(52, 211, 153, 0.2);
  margin-right: 8px;
}

.realtime-badge {
  color: #ef4444;
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(220, 38, 38, 0.1));
  border: 1px solid rgba(239, 68, 68, 0.3);
  padding: 4px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: bold;
  display: inline-block;
  margin-left: 8px;
}

.history-badge {
  color: #60a5fa;
  background: linear-gradient(135deg, rgba(96, 165, 250, 0.1), rgba(59, 130, 246, 0.1));
  border: 1px solid rgba(96, 165, 250, 0.3);
  padding: 4px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: bold;
  display: inline-block;
  margin-left: 8px;
}

.migration-tip {
  margin-bottom: 10px;
  animation: fadeInOut 3s ease-in-out;
}

@keyframes fadeInOut {
  0% { opacity: 0; transform: translateY(-10px); }
  20% { opacity: 1; transform: translateY(0); }
  80% { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-10px); }
}

.add-stock {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-bottom: 20px;
}

.add-stock button {
  padding: 10px 16px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.3s;
  font-weight: 500;
}

.add-stock-btn {
  background: linear-gradient(135deg, #8a2be2 0%, #9370db 100%);
  color: white;
  box-shadow: 0 4px 15px rgba(138, 43, 226, 0.3);
}

.add-stock-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #9370db 0%, #ba55d3 100%);
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(138, 43, 226, 0.5);
}

.refresh-btn {
  background: linear-gradient(135deg, #00d4aa 0%, #00b894 100%);
  color: white;
  box-shadow: 0 4px 15px rgba(0, 212, 170, 0.3);
}

.refresh-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #00b894 0%, #00a085 100%);
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(0, 212, 170, 0.5);
}

.refresh-btn:disabled {
  background: linear-gradient(135deg, #6b7280 0%, #4b5563 100%);
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.auto-refresh-hint {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  align-self: center;
}

.sample-btn {
  background: linear-gradient(135deg, #ff6b35 0%, #f7931e 100%);
  color: white;
  box-shadow: 0 4px 15px rgba(255, 107, 53, 0.3);
}

.sample-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #f7931e 0%, #e67e22 100%);
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(255, 107, 53, 0.5);
}

.analysis-mode-toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 10px;
  background: var(--surface-bg-muted);
  border: 1px solid var(--surface-border);
}

.analysis-mode-label {
  color: var(--text-subtle);
  font-size: 13px;
  white-space: nowrap;
}

.analysis-mode-hint {
  color: var(--color-primary);
  font-size: 12px;
  white-space: nowrap;
}

.mode-btn {
  min-width: 72px;
  padding: 8px 12px;
  background: var(--surface-bg);
  color: var(--text-subtle);
  border: 1px solid var(--border-subtle);
  box-shadow: none;
}

.mode-btn:not(.active):hover:not(:disabled) {
  transform: none;
  background: var(--surface-bg-muted);
  box-shadow: none;
}

.mode-btn.active {
  background: linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%);
  color: #eff6ff;
  border-color: rgba(125, 211, 252, 0.55);
  box-shadow: 0 4px 14px rgba(14, 165, 233, 0.25);
}

.toggle-source-btn {
  background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
  border: 1px solid rgba(245, 158, 11, 0.3);
  color: white;
  margin-left: 8px;
  box-shadow: 0 4px 15px rgba(245, 158, 11, 0.3);
}

.toggle-source-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #d97706 0%, #f59e0b 100%);
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(245, 158, 11, 0.5);
}

.update-time {
  color: var(--text-muted);
  font-size: 12px;
}

.empty-watchlist {
  text-align: center;
  padding: 40px;
  color: var(--text-muted);
  background: var(--surface-bg-muted);
  border-radius: 8px;
  border: 1px dashed var(--border-subtle);
}

.watchlist-summary-panel {
  background: var(--surface-bg-muted);
  border: 1px solid var(--surface-border);
  border-radius: 12px;
  padding: 12px;
  margin-bottom: 12px;
  box-shadow: none;
}

.watchlist-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--text-subtle);
  font-size: 13px;
  margin-bottom: 10px;
}

.watchlist-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.filter-chip {
  border: 1px solid var(--surface-border);
  background: var(--surface-bg);
  color: var(--text-subtle);
  border-radius: 999px;
  padding: 5px 10px;
  cursor: pointer;
  transition: all 0.2s;
}

.filter-chip:hover,
.filter-chip.active {
  background: linear-gradient(135deg, #8a2be2 0%, #9370db 100%);
  border-color: rgba(138, 43, 226, 0.35);
  color: #ffffff;
  transform: translateY(-1px);
}

.filter-count {
  color: var(--text-muted);
  margin-left: 3px;
}

.filter-chip.active .filter-count {
  color: #ffffff;
}

.watchlist-display-meta,
.watchlist-more-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--text-muted);
  font-size: 13px;
}

.toggle-collapse-btn,
.watchlist-more-footer button {
  border: 1px solid var(--surface-border);
  background: var(--surface-bg);
  color: var(--color-primary);
  border-radius: 8px;
  padding: 5px 10px;
  cursor: pointer;
}

.watchlist-more-footer {
  background: var(--surface-bg-muted);
  border: 1px solid var(--surface-border);
  border-radius: 0 0 12px 12px;
  padding: 10px 12px;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  background: var(--surface-bg);
  border-radius: 12px;
  box-shadow: none;
  border: 1px solid var(--surface-border);
}

.watchlist-table {
  overflow-x: auto;
}

.data-table th,
.data-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid var(--border-subtle);
  color: var(--text-primary);
  overflow: visible;
}

.data-table th {
  background: linear-gradient(135deg, #8a2be2 0%, #9370db 100%);
  font-weight: 600;
  color: #ffffff;
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);
}

.stock-symbol {
  color: #60a5fa;
  cursor: pointer;
  font-weight: 600;
  text-decoration: none;
  transition: all 0.2s;
}

.stock-symbol:hover {
  color: #93c5fd;
  text-decoration: underline;
  text-shadow: 0 0 8px rgba(96, 165, 250, 0.5);
}

.stock-name {
  color: var(--text-subtle);
  font-weight: 500;
  max-width: 11em;
}

.data-table td.stock-name {
  max-width: 11em;
  overflow: hidden;
}

.stock-name-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.price {
  font-weight: 600;
  color: #fbbf24;
  font-family: 'Courier New', monospace;
  white-space: nowrap;
}

.positive {
  color: #f87171;
  font-weight: 600;
  text-shadow: 0 0 8px rgba(248, 113, 113, 0.3);
}

.negative {
  color: #34d399;
  font-weight: 600;
  text-shadow: 0 0 8px rgba(52, 211, 153, 0.3);
}

.neutral {
  color: var(--text-muted);
}

/* 盘中量比 */
.vr-none {
  color: var(--text-muted);
  font-family: 'Courier New', monospace;
}

.vr-low {
  color: var(--text-muted);
  font-family: 'Courier New', monospace;
}

.vr-normal {
  color: #fbbf24;
  font-family: 'Courier New', monospace;
  font-weight: 600;
}

.vr-high {
  color: #f87171;
  font-family: 'Courier New', monospace;
  font-weight: 600;
}

.vr-hot {
  color: #fb7185;
  font-family: 'Courier New', monospace;
  font-weight: 700;
  text-shadow: 0 0 8px rgba(251, 113, 133, 0.4);
}

.sortable-th {
  cursor: pointer;
  user-select: none;
}

.sortable-th:hover {
  background: linear-gradient(135deg, #7c3aed 0%, #8b5cf6 100%);
}

.sort-arrow {
  display: inline-block;
  margin-left: 4px;
  font-size: 0.75em;
  opacity: 0.9;
}

.chart-btn {
  background: linear-gradient(135deg, #8b5cf6 0%, #a855f7 100%);
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  margin-right: 5px;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(139, 92, 246, 0.3);
}

.chart-btn:hover {
  background: linear-gradient(135deg, #a855f7 0%, #c084fc 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(139, 92, 246, 0.5);
}

.analyze-btn {
  background: linear-gradient(135deg, #06b6d4 0%, #0891b2 100%);
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  margin-right: 5px;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(6, 182, 212, 0.3);
}

.analyze-btn:hover:not(:disabled) {
  background: linear-gradient(135deg, #0891b2 0%, #0e7490 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(6, 182, 212, 0.5);
}

.analyze-btn:disabled {
  background: linear-gradient(135deg, #6b7280 0%, #4b5563 100%);
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.remove-btn {
  background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(239, 68, 68, 0.3);
}

.remove-btn:hover {
  background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(239, 68, 68, 0.5);
}

.no-data-row {
  background: rgba(251, 191, 36, 0.1);
  border: 1px solid rgba(251, 191, 36, 0.2);
}

.no-data {
  color: #fbbf24;
  font-style: italic;
}

/* 模态框样式 */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.8);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: var(--surface-bg);
  border-radius: 16px;
  width: 90%;
  max-width: 600px;
  max-height: 80vh;
  overflow-y: auto;
  box-shadow: var(--surface-shadow);
  border: 1px solid var(--surface-border);
}

.modal-content--maximized {
  width: 96vw;
  max-width: none;
  height: 92vh;
  max-height: none;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px;
  border-bottom: 1px solid rgba(138, 43, 226, 0.2);
  background: linear-gradient(135deg, #8a2be2 0%, #9370db 100%);
  border-radius: 16px 16px 0 0;
}

.modal-header h3 {
  margin: 0;
  color: #ffffff;
  font-size: 18px;
  text-shadow: 0 1px 2px rgba(0,0,0,0.3);
}

.fullscreen-btn {
  background: linear-gradient(135deg, #0891b2 0%, #0f766e 100%);
  color: white;
  border: none;
  padding: 8px 14px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 13px;
  margin-left: auto;
  margin-right: 10px;
  transition: all 0.2s ease;
}

.fullscreen-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(8, 145, 178, 0.35);
}

.close-btn {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: rgba(255, 255, 255, 0.8);
  padding: 0;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: all 0.2s;
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.2);
  color: #ffffff;
}

.modal-body {
  padding: 20px;
  background: var(--surface-bg);
  color: var(--text-primary);
}

.analysis-section {
  margin-bottom: 20px;
}

.analysis-section h4 {
  margin: 0 0 10px 0;
  color: var(--text-subtle);
  font-size: 16px;
  font-weight: 600;
}

.analysis-section p {
  margin: 0;
  color: var(--text-primary);
  line-height: 1.6;
  white-space: pre-wrap;
}

.risk-section {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(220, 38, 38, 0.1));
  border: 1px solid rgba(239, 68, 68, 0.3);
  border-radius: 8px;
  padding: 16px;
}

.risk-section h4 {
  color: #f87171;
}

.risk-section p {
  color: #fca5a5;
}

.analysis-meta {
  margin-top: 20px;
  padding-top: 15px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
  font-size: 12px;
  color: var(--text-muted);
}

/* 表格悬停效果 */
.data-table tr:hover {
  background: var(--surface-bg-muted);
}

/* 滚动条样式 */
.modal-content::-webkit-scrollbar {
  width: 8px;
}

.modal-content::-webkit-scrollbar-track {
  background: var(--surface-bg-muted);
}

.modal-content::-webkit-scrollbar-thumb {
  background: linear-gradient(135deg, #8a2be2, #9370db);
  border-radius: 4px;
}

.modal-content::-webkit-scrollbar-thumb:hover {
  background: linear-gradient(135deg, #9370db, #ba55d3);
}

@media (max-width: 768px) {
  .modal-content--maximized {
    width: 100vw;
    height: 100vh;
    border-radius: 0;
  }

  .modal-header {
    flex-wrap: wrap;
    gap: 8px;
  }
}

.history-btn {
  background: linear-gradient(135deg, #6366f1 0%, #818cf8 100%);
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  margin-right: 5px;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(99, 102, 241, 0.3);
}

.history-btn:hover {
  background: linear-gradient(135deg, #818cf8 0%, #a5b4fc 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.5);
}

.deep-analyze-btn {
  background: linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%);
  color: white;
  border: none;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  margin-right: 5px;
  transition: all 0.2s;
  box-shadow: 0 2px 8px rgba(14, 165, 233, 0.3);
  display: inline-block !important;
  visibility: visible !important;
  opacity: 1 !important;
  min-width: 70px;
  text-align: center;
}
.deep-analyze-btn:hover {
  background: linear-gradient(135deg, #2563eb 0%, #1e40af 100%);
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.5);
}

.stock-input-wrapper {
  min-width: 300px;
  position: relative;
  z-index: 10;
}

.irm-cell {
  white-space: nowrap;
  text-align: center;
}

.irm-chip {
  display: inline-block;
  font-size: 11px;
  color: #6b46c1;
  background: #faf5ff;
  border: 1px solid #e9d8fd;
  border-radius: 999px;
  padding: 1px 6px;
  cursor: default;
}

.irm-empty {
  color: #cbd5e0;
  font-size: 11px;
}

</style>
