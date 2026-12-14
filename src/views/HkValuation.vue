<template>
  <div class="hk-valuation">
    <header class="hk-head">
      <div>
        <h2>🇭🇰 港股估值筛选</h2>
        <p class="muted">
          全市场 PE TTM 升序。数据来自腾讯港股批量报价（主源）或东财快照（fallback），
          仅在港股收盘后更新；低 PE 不等于买入信号，需再叠加财报质量与流动性。
        </p>
      </div>
      <div class="hk-status" :class="{ 'is-stale': !status.found }">
        <template v-if="status.found">
          快照日 <strong>{{ status.asOf }}</strong> · {{ status.documents }} 只 ·
          正 PE {{ status.pePositive }}
        </template>
        <template v-else>暂无港股估值快照，等待 18:30 同步任务</template>
      </div>
    </header>

    <section class="hk-filters" aria-label="筛选条件">
      <label>
        市值下限
        <select v-model.number="filters.minMarketCap">
          <option :value="0">不限</option>
          <option :value="5e9">50 亿 HKD</option>
          <option :value="1e10">100 亿 HKD</option>
          <option :value="5e10">500 亿 HKD</option>
        </select>
      </label>
      <label>
        PE TTM 上限
        <input v-model.number="filters.peMax" type="number" min="0" step="1" placeholder="不限">
      </label>
      <label>
        排序
        <select v-model="filters.sort">
          <option value="pe_ttm">PE TTM</option>
          <option value="total_mv">总市值</option>
          <option value="pct_chg">涨跌幅</option>
        </select>
      </label>
      <label>
        方向
        <select v-model="filters.order">
          <option value="asc">升序</option>
          <option value="desc">降序</option>
        </select>
      </label>
      <label class="hk-check">
        <input v-model="filters.excludeLoss" type="checkbox">
        剔除亏损/PE 缺失
      </label>
      <button type="button" class="hk-btn" :disabled="loading" @click="load">
        {{ loading ? '加载中…' : '筛选' }}
      </button>
    </section>

    <div v-if="error" class="hk-error">{{ error }}</div>

    <div class="hk-table-wrap">
      <table class="hk-table">
        <thead>
          <tr>
            <th>#</th>
            <th>代码</th>
            <th>名称</th>
            <th class="num">收盘</th>
            <th class="num">涨跌幅</th>
            <th class="num">PE TTM</th>
            <th class="num">PB</th>
            <th class="num">总市值(亿)</th>
            <th>说明</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading && !rows.length">
            <td colspan="9" class="center muted">加载中…</td>
          </tr>
          <tr v-else-if="!rows.length">
            <td colspan="9" class="center muted">没有符合条件的港股</td>
          </tr>
          <tr v-for="(row, idx) in rows" :key="row.ts_code">
            <td class="muted">{{ offset + idx + 1 }}</td>
            <td><code>{{ row.ts_code }}</code></td>
            <td>{{ row.name }}</td>
            <td class="num">{{ fmt(row.close, 2) }}</td>
            <td class="num" :class="pctClass(row.pct_chg)">{{ fmt(row.pct_chg, 2) }}%</td>
            <td class="num" :class="{ 'pe-low': isLowPe(row.pe_ttm) }">{{ fmt(row.pe_ttm, 2) }}</td>
            <td class="num">{{ row.pb == null ? '—' : fmt(row.pb, 2) }}</td>
            <td class="num">{{ fmt(row.total_mv, 9, 1e8) }}</td>
            <td class="muted small">{{ rowNote(row) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="hk-foot">
      <span class="muted">共 {{ total }} 条 · 第 {{ offset + 1 }}–{{ Math.min(offset + limit, total) }} 条</span>
      <div class="hk-pager">
        <button type="button" class="hk-btn" :disabled="offset <= 0 || loading" @click="prev">上一页</button>
        <button type="button" class="hk-btn" :disabled="offset + limit >= total || loading" @click="next">下一页</button>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import request from '../utils/request'

const rows = ref([])
const total = ref(0)
const offset = ref(0)
const limit = 100
const loading = ref(false)
const error = ref('')
const status = reactive({ found: false, asOf: null, documents: 0, pePositive: 0 })
const filters = reactive({
  minMarketCap: 5e9,
  peMax: null,
  sort: 'pe_ttm',
  order: 'asc',
  excludeLoss: true,
})

function fmt(value, digits = 2, divisor = 1) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return (Number(value) / divisor).toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function pctClass(value) {
  if (value == null) return ''
  return value > 0 ? 'up' : value < 0 ? 'down' : ''
}

function isLowPe(value) {
  return value != null && value > 0 && value <= 5
}

function rowNote(row) {
  if (row.pe_ttm == null) return 'PE 缺失'
  if (row.pe_ttm <= 0) return '亏损'
  if (row.pe_ttm <= 3) return '极低 PE，先查一次性收益/周期高点'
  if (row.pe_ttm <= 5) return '低 PE，需复核盈利质量'
  return ''
}

async function loadStatus() {
  try {
    const body = await request.get('/hk-valuation/latest')
    const data = body?.data || {}
    status.found = Boolean(data.data_status?.found)
    status.asOf = data.trade_date
    status.documents = data.documents || 0
    status.pePositive = data.pe_positive || 0
  } catch (err) {
    status.found = false
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const params = {
      limit,
      offset: offset.value,
      sort: filters.sort,
      order: filters.order,
      exclude_loss: filters.excludeLoss,
    }
    if (filters.minMarketCap > 0) params.min_market_cap = filters.minMarketCap
    if (filters.peMax != null && filters.peMax !== '') params.pe_ttm_max = filters.peMax
    const body = await request.get('/hk-valuation/screen', { params })
    const data = body?.data || {}
    rows.value = data.rows || []
    total.value = data.total || 0
    if (data.trade_date) status.asOf = data.trade_date
  } catch (err) {
    error.value = err?.response?.data?.detail || err?.message || '加载失败'
    rows.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function prev() {
  offset.value = Math.max(offset.value - limit, 0)
  load()
}

function next() {
  offset.value += limit
  load()
}

const currentStart = computed(() => (total.value ? offset.value + 1 : 0))

onMounted(async () => {
  await loadStatus()
  await load()
})
</script>

<style scoped>
.hk-valuation {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 22px 28px;
}
.hk-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.hk-head h2 { margin: 0 0 6px; font-size: 20px; }
.muted { color: var(--text-secondary, #8a8f99); }
.small { font-size: 12px; }
.hk-status {
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 13px;
  background: var(--surface-subtle, rgba(255, 255, 255, 0.06));
}
.hk-status.is-stale { color: #d97706; }
.hk-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
  border-radius: 10px;
}
.hk-filters label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--text-secondary, #8a8f99);
}
.hk-filters select,
.hk-filters input[type="number"] {
  min-width: 120px;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.12));
  background: var(--surface-input, transparent);
  color: inherit;
}
.hk-check { flex-direction: row; align-items: center; gap: 6px; }
.hk-btn {
  padding: 7px 14px;
  border-radius: 6px;
  border: 1px solid var(--border-color, rgba(255, 255, 255, 0.12));
  background: var(--surface-subtle, rgba(255, 255, 255, 0.06));
  color: inherit;
  cursor: pointer;
}
.hk-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.hk-error { color: #dc2626; }
.hk-table-wrap { overflow-x: auto; }
.hk-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.hk-table th, .hk-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-color, rgba(255, 255, 255, 0.08));
  text-align: left;
  white-space: nowrap;
}
.hk-table th { font-weight: 600; color: var(--text-secondary, #8a8f99); }
.hk-table .num { text-align: right; font-variant-numeric: tabular-nums; }
.center { text-align: center; }
.up { color: #dc2626; }
.down { color: #16a34a; }
.pe-low { color: #d97706; font-weight: 600; }
.hk-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.hk-pager { display: flex; gap: 8px; }
</style>
