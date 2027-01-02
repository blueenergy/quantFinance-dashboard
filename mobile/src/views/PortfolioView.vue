<template>
  <StockDetailView
    v-if="selectedSymbol"
    :key="selectedSymbol"
    :symbol="selectedSymbol"
    @back="closeStock"
  />
  <div v-else class="page">
    <div class="page-head">
      <div>
        <h1>持仓</h1>
        <p class="page-sub">证券账户 · 点击股票查看详情与交易</p>
      </div>
      <button class="btn" :disabled="loading" @click="reload">{{ loading ? '刷新中' : '刷新' }}</button>
    </div>

    <div v-if="notice" class="notice">{{ notice }}</div>
    <div v-if="error" class="error-box">{{ error }}</div>

    <div class="holding-view-switch" role="tablist" aria-label="持仓展示方式">
      <button
        type="button"
        class="chip holding-view-tab"
        :class="{ 'chip-primary': holdingView === 'account' }"
        data-test="holding-view-account"
        @click="setHoldingView('account')"
      >
        账户持仓
      </button>
      <button
        type="button"
        class="chip holding-view-tab"
        :class="{ 'chip-primary': holdingView === 'strategies' }"
        data-test="holding-view-strategies"
        @click="setHoldingView('strategies')"
      >
        按策略组合
      </button>
    </div>

    <div v-if="accounts.length" class="account-chips">
      <button
        v-for="acc in accounts"
        :key="acc.id"
        type="button"
        class="chip account-chip"
        :class="{ 'chip-primary': acc.id === selectedId }"
        @click="selectAccount(acc.id)"
      >
        {{ formatAccountLabel(acc) }}<template v-if="acc.account_type === 'simulated'"> · 模拟</template>
      </button>
    </div>

    <div v-if="loading && !hasLoaded" class="card">
      <div class="skeleton skeleton-lg" />
      <div class="skeleton" />
    </div>

    <template v-else-if="!accounts.length && !error">
      <div class="card empty">暂未绑定证券账户</div>
    </template>

    <template v-else>
      <!-- 账户概览 -->
      <section class="card">
        <div class="card-title">
          <span>账户概览</span>
          <span v-if="account?.broker" class="chip">{{ account.broker }}</span>
        </div>
        <template v-if="account">
          <div class="stat-label">总资产</div>
          <div class="stat-main">{{ fmtMoney(account.total_assets) }}</div>
          <div class="stat-grid" style="margin-top: 10px">
            <div class="stat">
              <div class="stat-label">当日盈亏</div>
              <div class="stat-value" :class="pnlClass(account.daily_pnl)">
                {{ fmtSignedMoney(account.daily_pnl) }}
                <small v-if="isFiniteNumber(account.daily_pnl_ratio)" :class="pnlClass(account.daily_pnl_ratio)">
                  {{ fmtPct(account.daily_pnl_ratio) }}
                </small>
              </div>
            </div>
            <div class="stat">
              <div class="stat-label">持仓市值</div>
              <div class="stat-value">{{ fmtMoney(account.market_value) }}</div>
            </div>
            <div class="stat">
              <div class="stat-label">可用资金</div>
              <div class="stat-value">{{ fmtMoney(account.available_cash) }}</div>
            </div>
            <div class="stat">
              <div class="stat-label">同步时间</div>
              <div class="stat-value small">{{ fmtTimeLabel(account.synced_at) }}</div>
            </div>
          </div>
        </template>
        <div v-else class="empty">暂无账户快照</div>
      </section>

      <!-- 下单入口 -->
      <section v-if="selectedAccount" class="card trade-entry-card">
        <div class="card-title">
          <span>交易操作</span>
          <span v-if="selectedAccount.trading_ready === false" class="chip chip-warn">未就绪</span>
          <span v-else-if="selectedAccount.live_trading_enabled" class="chip chip-primary">实盘已开启</span>
        </div>
        <p class="trade-entry-hint">
          {{ selectedAccount.trading_status_reason || '下单将创建交易信号，由 quantTrader 执行，QMT 为最终下单闸门。' }}
        </p>
        <div class="trade-entry-actions">
          <button
            type="button"
            class="btn btn-primary"
            data-test="open-buy"
            :disabled="tradeBlocked"
            @click="openTrade('buy')"
          >
            买入
          </button>
          <button
            type="button"
            class="btn btn-danger"
            data-test="open-sell"
            :disabled="tradeBlocked"
            @click="openTrade('sell')"
          >
            卖出
          </button>
        </div>
      </section>

      <!-- 资金曲线 -->
      <section v-if="series.points.length >= 2" class="card">
        <div class="card-title">
          <span>账户资金曲线</span>
          <span class="chip" :class="pnlClass(series.changePct)">{{ fmtPct(series.changePct) }}</span>
        </div>
        <svg
          class="equity-svg"
          :viewBox="`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`"
          preserveAspectRatio="none"
          role="img"
          aria-label="账户资金曲线"
        >
          <polyline
            :points="polyline"
            fill="none"
            :stroke="series.changePct >= 0 ? '#e53935' : '#16a34a'"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
          />
        </svg>
        <div class="equity-axis">
          <span>{{ fmtDateLabel(series.points[0]?.date) }}</span>
          <span>{{ fmtMoney(series.min) }} ~ {{ fmtMoney(series.max) }}</span>
          <span>
            {{ fmtDateLabel(series.points[series.points.length - 1]?.date) }}{{ series.points[series.points.length - 1]?.is_intraday ? ' 实时' : '' }}
          </span>
        </div>
      </section>

      <!-- 持仓明细 -->
      <section v-if="holdingView === 'account'" class="card">
        <div class="card-title">
          <span>持仓明细</span>
          <span class="chip">{{ positions.length }} 只</span>
        </div>
        <div v-if="!positions.length" class="empty">暂无持仓</div>
        <div v-else class="list">
          <div v-for="pos in positions" :key="pos.symbol" class="list-row position-row">
            <button
              type="button"
              class="position-open-btn"
              data-test="open-position"
              @click="openStock(pos.symbol)"
            >
              <div class="list-main">
                <div class="list-title">
                  {{ positionTitle(pos) }}
                  <span class="symbol">{{ pos.symbol }}</span>
                </div>
                <div class="list-sub">
                  {{ pos.quantity }} 股 · 成本 {{ fmtNumber(pos.cost_price) }} · 现价 {{ fmtNumber(pos.current_price) }}
                  <template v-if="pos.price_is_stale"> · 价格延迟</template>
                </div>
              </div>
              <div class="list-right">
                <div class="list-value">{{ fmtMoney(pos.market_value) }}</div>
                <div class="list-value-sub" :class="pnlClass(pos.unrealized_pnl)">
                  {{ fmtSignedMoney(pos.unrealized_pnl) }} ({{ fmtPct(pos.unrealized_pnl_pct) }})
                </div>
              </div>
              <span class="chevron" aria-hidden="true">›</span>
            </button>
            <button
              type="button"
              class="btn position-sell-btn"
              data-test="open-position-sell"
              :disabled="tradeBlocked"
              @click="openTrade('sell', pos)"
            >
              卖出
            </button>
          </div>
        </div>
      </section>

      <section v-if="holdingView === 'strategies'" class="card" data-test="strategy-holdings">
        <div class="card-title">
          <span>策略组合持仓</span>
          <span class="chip">{{ strategyGroups.length }} 组</span>
        </div>
        <div v-if="strategyLoading" class="strategy-loading">
          <div class="skeleton" />
          <div class="skeleton" style="width: 70%" />
        </div>
        <div v-else-if="strategyError" class="error-box strategy-error">
          {{ strategyError }}
          <button type="button" class="btn" @click="loadLineageHoldings(selectedId)">
            重试
          </button>
        </div>
        <div v-else-if="!strategyGroups.length" class="empty">
          暂无绑定当前账户的策略组合持仓
        </div>
        <div v-else class="strategy-groups">
          <article v-for="group in strategyGroups" :key="group.key" class="strategy-group">
            <div class="strategy-group-head">
              <div class="list-main">
                <div class="list-title">{{ lineageDisplayName(group) }}</div>
                <div class="list-sub">
                  {{ group.holdings.length }} 只持仓 · {{ group.totalShares }} 股
                </div>
              </div>
              <span v-if="group.paused" class="chip chip-warn">已暂停</span>
            </div>
            <button
              v-for="holding in group.holdings"
              :key="`${group.key}-${holding.symbol}`"
              type="button"
              class="strategy-position-row"
              data-test="strategy-position"
              @click="openStock(holding.symbol)"
            >
              <span class="list-main">
                <strong>{{ holding.stock_name || holding.symbol }}</strong>
                <span class="list-sub">{{ holding.symbol }}</span>
              </span>
              <span class="strategy-position-shares">{{ holding.shares }} 股</span>
              <span class="chevron" aria-hidden="true">›</span>
            </button>
          </article>
        </div>
        <p v-if="positions.length" class="strategy-note">
          手工/未归因持仓只在「账户持仓」中显示。
        </p>
      </section>
    </template>

    <TradeSheet
      :open="tradeOpen"
      :account="selectedAccount"
      :positions="positions"
      :initial-action="tradeAction"
      :initial-position="tradePosition"
      @close="tradeOpen = false"
      @submitted="handleTradeSubmitted"
    />
  </div>
</template>

<script setup>
import { computed, onActivated, ref, watch } from 'vue'
import { setAssistantPage } from '../utils/assistantContext.js'
import {
  fetchAccountLineageHoldings,
  fetchSecuritiesAccounts,
  fetchTraderAccount,
  fetchTraderEquity,
  fetchTraderPositions,
  readStorage,
  writeStorage,
} from '../api.js'
import StockDetailView from '../features/stock/StockDetailView.vue'
import TradeSheet from '../features/portfolio/TradeSheet.vue'
import {
  groupLineageHoldings,
  lineageDisplayName,
} from '../features/portfolio/lineageHoldings.js'
import {
  buildEquitySeries,
  fmtDateLabel,
  fmtMoney,
  fmtNumber,
  fmtPct,
  fmtSignedMoney,
  fmtTimeLabel,
  formatAccountLabel,
  isFiniteNumber,
  pnlClass,
  positionTitle,
  projectEquityPoints,
} from '../utils/format.js'

const ACCOUNT_KEY = 'mobile_securities_account_id'
const CHART_WIDTH = 320
const CHART_HEIGHT = 96

const accounts = ref([])
const selectedId = ref(readStorage(ACCOUNT_KEY) || '')
const account = ref(null)
const positions = ref([])
const equityRows = ref([])
const loading = ref(false)
const hasLoaded = ref(false)
const error = ref('')
const notice = ref('')
const tradeOpen = ref(false)
const tradeAction = ref('buy')
const tradePosition = ref(null)
const selectedSymbol = ref('')
const holdingView = ref('account')
const lineageHoldings = ref([])
const strategyLoading = ref(false)
const strategyError = ref('')
let lineageSeq = 0
let loadSeq = 0

const series = computed(() => buildEquitySeries(equityRows.value, 60))
const chartCoords = computed(() =>
  projectEquityPoints(series.value.values, { width: CHART_WIDTH, height: CHART_HEIGHT, pad: 6 }),
)
const polyline = computed(() =>
  chartCoords.value.map((point) => `${point.x},${point.y}`).join(' '),
)
const selectedAccount = computed(() =>
  accounts.value.find((acc) => String(acc.id || acc._id || '') === String(selectedId.value)) || null,
)
const tradeBlocked = computed(() => {
  const acc = selectedAccount.value
  if (!acc) return true
  if (!acc.live_trading_enabled) return true
  return acc.trading_ready === false
})
const strategyGroups = computed(() => groupLineageHoldings(lineageHoldings.value))

async function loadAccounts() {
  const list = await fetchSecuritiesAccounts()
  accounts.value = list
  if (!list.some((acc) => acc.id === selectedId.value)) {
    selectedId.value = list[0]?.id || ''
  }
}

async function loadLineageHoldings(accountId = selectedId.value) {
  const id = accountId
  const seq = ++lineageSeq
  if (id) selectedId.value = id
  if (!id) {
    lineageHoldings.value = []
    strategyLoading.value = false
    strategyError.value = ''
    return
  }
  strategyLoading.value = true
  strategyError.value = ''
  try {
    const rows = await fetchAccountLineageHoldings(id)
    if (seq !== lineageSeq) return
    lineageHoldings.value = rows
  } catch (err) {
    if (seq !== lineageSeq) return
    strategyError.value = err?.message || '加载策略组合持仓失败'
  } finally {
    if (seq === lineageSeq) strategyLoading.value = false
  }
}

function setHoldingView(view) {
  const next = view === 'strategies' ? 'strategies' : 'account'
  if (holdingView.value === next) {
    if (next === 'strategies' && !strategyLoading.value) loadLineageHoldings(selectedId.value)
    return
  }
  holdingView.value = next
  if (next === 'strategies' && !strategyLoading.value) {
    loadLineageHoldings(selectedId.value)
  }
}

async function loadAccountData() {
  const id = selectedId.value
  if (!id) {
    account.value = null
    positions.value = []
    equityRows.value = []
    lineageHoldings.value = []
    strategyError.value = ''
    loading.value = false
    hasLoaded.value = true
    return
  }
  const seq = ++loadSeq
  loading.value = true
  error.value = ''
  try {
    const [accountBody, posRows, eqRows] = await Promise.all([
      fetchTraderAccount(id),
      fetchTraderPositions(id),
      fetchTraderEquity(id),
    ])
    if (seq !== loadSeq) return
    account.value = accountBody?.data || null
    positions.value = posRows
    equityRows.value = eqRows
  } catch (err) {
    if (seq !== loadSeq) return
    error.value = err?.message || '加载持仓失败'
  } finally {
    if (seq === loadSeq) {
      loading.value = false
      hasLoaded.value = true
    }
  }
  if (holdingView.value === 'strategies') {
    await loadLineageHoldings(id)
  }
}

async function reload() {
  if (loading.value) return
  hasLoaded.value = false
  loading.value = true
  error.value = ''
  try {
    await loadAccounts()
  } catch (err) {
    error.value = err?.message || '加载账户失败'
    loading.value = false
    hasLoaded.value = true
    return
  }
  await loadAccountData()
}

function selectAccount(id) {
  if (id === selectedId.value) return
  selectedId.value = id
  writeStorage(ACCOUNT_KEY, id)
  lineageHoldings.value = []
  strategyError.value = ''
  loadAccountData()
}

function openStock(symbol) {
  if (!symbol) return
  selectedSymbol.value = symbol
}

function closeStock() {
  selectedSymbol.value = ''
}

function openTrade(action = 'buy', position = null) {
  if (tradeBlocked.value) return
  tradeAction.value = action === 'sell' ? 'sell' : 'buy'
  tradePosition.value = position || (tradeAction.value === 'sell' ? positions.value[0] || null : null)
  tradeOpen.value = true
}

function handleTradeSubmitted(result) {
  const orderId = result?.order_id || '已进入执行队列'
  notice.value = `订单已提交：${orderId}`
  tradeOpen.value = false
  reload()
}

function syncAssistantContext() {
  if (selectedSymbol.value) {
    setAssistantPage('stock', { symbol: selectedSymbol.value })
    return
  }
  setAssistantPage('portfolio', {
    details: selectedId.value
      ? { securities_account_id: selectedId.value }
      : {},
  })
}

watch([selectedSymbol, selectedId], syncAssistantContext)

onActivated(() => {
  syncAssistantContext()
  reload()
})
</script>

<style scoped>
.account-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.account-chip {
  border: 1px solid var(--border);
  background: #fff;
  color: var(--text-secondary);
  padding: 6px 12px;
}

.account-chip.chip-primary {
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
}

.stat-value.small {
  font-size: 13px;
  font-weight: 600;
  margin-top: 5px;
}

.stat-value small {
  font-size: 12px;
  font-weight: 600;
}

.equity-svg {
  display: block;
  width: 100%;
  height: 96px;
  overflow: visible;
}

.equity-axis {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  margin-top: 6px;
  font-size: 11px;
  color: var(--muted);
}

.symbol {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
}

.trade-entry-card {
  margin-bottom: 12px;
}

.trade-entry-hint {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}

.trade-entry-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.btn-danger {
  background: var(--danger);
  border-color: var(--danger);
  color: #fff;
}
.position-row {
  align-items: stretch;
  gap: 8px;
}

.position-open-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 1;
  min-width: 0;
  gap: 8px;
  border: 0;
  background: transparent;
  padding: 0;
  text-align: left;
}

.position-sell-btn {
  flex-shrink: 0;
  padding: 8px 10px;
  font-size: 13px;
  color: var(--danger);
}

.chevron {
  color: var(--muted);
  font-size: 18px;
  line-height: 1;
}
.holding-view-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 0 0 12px;
}

.holding-view-tab {
  border: 1px solid var(--border);
  background: #fff;
  color: var(--text-secondary);
  padding: 8px 10px;
  font-weight: 600;
}

.holding-view-tab.chip-primary {
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
}

.strategy-loading {
  padding-top: 4px;
}

.strategy-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.strategy-groups {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.strategy-group {
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 12px;
  background: var(--card-alt);
}

.strategy-group-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border);
}

.strategy-position-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  border: 0;
  border-bottom: 1px solid var(--border);
  background: transparent;
  padding: 9px 0;
  text-align: left;
}

.strategy-position-row:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.strategy-position-row .list-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.strategy-position-shares {
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.strategy-note {
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 11px;
}
</style>
