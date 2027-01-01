<template>
  <StockDetailView
    v-if="selectedSymbol"
    :key="selectedSymbol"
    :symbol="selectedSymbol"
    @back="handleBack"
    @changed="handleStockChanged"
  />

  <div v-else class="page">
    <div class="page-head">
      <div>
        <h1>自选</h1>
        <p class="page-sub">{{ rows.length ? `${rows.length} 只自选股` : '我的自选股' }}</p>
      </div>
      <div class="head-actions">
        <button type="button" class="btn" :disabled="loading" @click="load">
          {{ loading ? '刷新中' : '刷新' }}
        </button>
        <button
          type="button"
          class="btn"
          :class="{ 'btn-primary': !showAdd }"
          @click="toggleAddPanel"
        >
          {{ showAdd ? '收起' : '添加' }}
        </button>
      </div>
    </div>

    <div v-if="notice" class="notice">{{ notice }}</div>
    <div v-if="error" class="error-box">{{ error }}</div>

    <section v-if="showAdd" class="card add-card">
      <div class="search-row">
        <input
          v-model="searchQuery"
          class="search-input"
          type="search"
          placeholder="代码 / 名称 / 拼音"
          enterkeyhint="search"
          @input="onSearchInput"
        />
        <button type="button" class="btn" :disabled="searchLoading" @click="runSearch">
          {{ searchLoading ? '搜索中' : '搜索' }}
        </button>
      </div>

      <div v-if="searchError" class="error-box search-error">{{ searchError }}</div>
      <div v-else-if="searchLoading && !searchResults.length" class="empty">搜索中…</div>
      <div v-else-if="searched && !searchResults.length" class="empty">没有找到匹配的股票</div>
      <div v-else-if="searchResults.length" class="search-results">
        <div
          v-for="item in searchResults"
          :key="item.symbol || item.ts_code"
          class="search-item"
        >
          <div class="list-main">
            <div class="list-title">{{ item.name || item.symbol }}</div>
            <div class="list-sub">
              {{ item.symbol || item.ts_code }}
              <template v-if="item.industry"> · {{ item.industry }}</template>
              <template v-if="item.is_etf"> · ETF</template>
            </div>
          </div>
          <button
            type="button"
            class="btn"
            :disabled="addingSymbol === item.symbol || inWatchlist(item.symbol)"
            @click="addStock(item)"
          >
            {{
              addingSymbol === item.symbol
                ? '添加中'
                : inWatchlist(item.symbol)
                  ? '已添加'
                  : '添加'
            }}
          </button>
        </div>
      </div>
      <p v-else class="search-hint">输入 1 个字符以上开始搜索</p>
    </section>

    <div v-if="loading && !rows.length" class="card">
      <div v-for="n in 5" :key="n" class="skeleton" style="height: 34px" />
    </div>
    <div v-else-if="!rows.length && !error" class="card empty">暂无自选股</div>
    <div v-else class="card list">
      <button
        v-for="row in rows"
        :key="row.symbol"
        type="button"
        class="list-row row-btn"
        @click="openStock(row.symbol)"
      >
        <div class="list-main">
          <div class="list-title">{{ row.name || row.symbol }}</div>
          <div class="list-sub">
            {{ row.symbol }}<template v-if="row.industry"> · {{ row.industry }}</template>
          </div>
        </div>
        <div class="list-right">
          <div class="list-value">{{ fmtNumber(row.price) }}</div>
          <div class="list-value-sub" :class="pnlClass(row.change_pct)">
            {{ fmtPct(row.change_pct) }}
          </div>
        </div>
        <span class="chevron" aria-hidden="true">›</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import StockDetailView from '../features/stock/StockDetailView.vue'
import { fetchWatchlistRealtime } from '../api.js'
import {
  addToWatchlist,
  searchStocks,
} from '../features/stock/api.js'
import { normalizeSymbol, sameSymbol } from '../features/stock/symbols.js'
import { setAssistantPage } from '../utils/assistantContext.js'
import { fmtNumber, fmtPct, pnlClass } from '../utils/format.js'
import {
  dismissSecondaryHistory,
  parseRouteQuery,
  pendingSecondary,
  pushSecondaryHistory,
  takePendingSecondary,
} from '../utils/route.js'

const rows = ref([])
const loading = ref(false)
const error = ref('')
const notice = ref('')

const selectedSymbol = ref('')
let scrollY = 0

const showAdd = ref(false)
const searchQuery = ref('')
const searchResults = ref([])
const searchLoading = ref(false)
const searchError = ref('')
const searched = ref(false)
const addingSymbol = ref('')
const addedKeys = ref([])
let searchTimer = null
let searchSeq = 0

async function load() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    rows.value = await fetchWatchlistRealtime()
    addedKeys.value = []
  } catch (err) {
    error.value = err?.message || '加载自选股失败'
  } finally {
    loading.value = false
  }
}

function inWatchlist(symbol) {
  if (!symbol) return false
  return (
    rows.value.some((row) => sameSymbol(row.symbol, symbol)) ||
    addedKeys.value.some((item) => sameSymbol(item, symbol))
  )
}

function toggleAddPanel() {
  if (showAdd.value) closeAddPanel()
  else showAdd.value = true
}

function closeAddPanel() {
  showAdd.value = false
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = null
  searchSeq += 1
  searchQuery.value = ''
  searchResults.value = []
  searchError.value = ''
  searchLoading.value = false
  searched.value = false
}

function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer)
  const q = searchQuery.value.trim()
  if (!q) {
    searchSeq += 1
    searchResults.value = []
    searchError.value = ''
    searched.value = false
    searchLoading.value = false
    return
  }
  searchTimer = setTimeout(runSearch, 300)
}

async function runSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = null
  const q = searchQuery.value.trim()
  if (!q) return
  const seq = ++searchSeq
  searchLoading.value = true
  searchError.value = ''
  try {
    const result = await searchStocks(q)
    if (seq !== searchSeq) return
    searchResults.value = Array.isArray(result) ? result : []
    searched.value = true
  } catch (err) {
    if (seq !== searchSeq) return
    searchResults.value = []
    searchError.value = err?.message || '搜索股票失败'
    searched.value = true
  } finally {
    if (seq === searchSeq) searchLoading.value = false
  }
}

async function addStock(item) {
  const rawSymbol = String(item?.symbol || item?.ts_code || '').trim()
  if (!rawSymbol || addingSymbol.value || inWatchlist(rawSymbol)) return
  const target = normalizeSymbol(rawSymbol) || rawSymbol
  addingSymbol.value = rawSymbol
  searchError.value = ''
  notice.value = ''
  try {
    await addToWatchlist(target)
    addedKeys.value = [...addedKeys.value, target]
    await load()
    notice.value = `已添加 ${item.name || target}`
  } catch (err) {
    searchError.value = err?.message || '添加自选失败'
  } finally {
    addingSymbol.value = ''
  }
}

function openStock(symbol, { pushHistory = true } = {}) {
  if (!symbol || selectedSymbol.value) return
  if (pushHistory) {
    scrollY = window.scrollY || 0
    pushSecondaryHistory({ tab: 'watchlist', view: 'stock', symbol })
  }
  selectedSymbol.value = symbol
  nextTick(() => {
    try {
      window.scrollTo(0, 0)
    } catch {
      // ignore
    }
  })
}

function closeStock() {
  selectedSymbol.value = ''
  nextTick(() => {
    try {
      window.scrollTo(0, scrollY || 0)
    } catch {
      // ignore
    }
  })
}

function handleBack() {
  const pushed = dismissSecondaryHistory()
  closeStock()
  void pushed
}

function handleStockChanged() {
  void load()
}

function handlePopState() {
  const route = parseRouteQuery(window.location.search)
  if (route.view === 'stock' && route.symbol) {
    if (!selectedSymbol.value) openStock(route.symbol, { pushHistory: false })
    return
  }
  if (selectedSymbol.value) closeStock()
}

function handlePendingRoute() {
  const route = takePendingSecondary('stock')
  if (route?.symbol) openStock(route.symbol, { pushHistory: false })
}

watch(pendingSecondary, (route) => {
  if (route?.view === 'stock') handlePendingRoute()
})

function syncAssistantContext() {
  if (selectedSymbol.value) setAssistantPage('stock', { symbol: selectedSymbol.value })
  else setAssistantPage('watchlist')
}

watch(selectedSymbol, syncAssistantContext)

onMounted(() => {
  window.addEventListener('popstate', handlePopState)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', handlePopState)
  if (searchTimer) clearTimeout(searchTimer)
})

onDeactivated(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

onActivated(() => {
  syncAssistantContext()
  handlePendingRoute()
  if (!rows.value.length) void load()
})
</script>

<style scoped>
.head-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.head-actions .btn {
  padding: 7px 10px;
  font-size: 13px;
}

.add-card {
  padding: 12px;
}

.search-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.search-input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 9px 11px;
  font: inherit;
  font-size: 16px;
  background: var(--card-alt);
  outline: none;
}

.search-input:focus {
  border-color: var(--primary);
  background: #fff;
}

.search-error {
  margin: 8px 0 0;
}

.search-results {
  margin-top: 8px;
}

.search-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid var(--border);
}

.search-item:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.search-item .btn {
  padding: 6px 10px;
  font-size: 13px;
  flex-shrink: 0;
}

.search-hint {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.row-btn {
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  text-align: left;
  padding: 11px 0;
  font: inherit;
  color: inherit;
}

.row-btn:last-child {
  border-bottom: 0;
}

.chevron {
  color: var(--muted);
  font-size: 18px;
  line-height: 1;
  flex-shrink: 0;
}
</style>
