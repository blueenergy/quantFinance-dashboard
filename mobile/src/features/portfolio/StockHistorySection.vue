<template>
  <section class="card stock-history-card" data-test="stock-trade-history">
    <div class="card-title">
      <span>历史交易</span>
      <button type="button" class="btn history-retry" :disabled="loading" @click="load">
        {{ loading ? '刷新中…' : '刷新' }}
      </button>
    </div>

    <div v-if="loading && !rows.length" class="history-loading">
      <div class="skeleton" />
      <div class="skeleton" style="width: 72%" />
      <div class="skeleton" style="width: 58%" />
    </div>
    <div v-else-if="error" class="error-box history-error">
      {{ error }}
      <button type="button" class="btn" @click="load">重试</button>
    </div>
    <div v-else-if="!rows.length" class="empty">暂无历史交易记录</div>
    <div v-else class="list">
      <div v-for="row in rows" :key="row.order_id || row._id || `${row.timeLabel}-${row.side}-${row.filledPrice}`" class="list-row history-row">
        <div class="list-main">
          <div class="history-top">
            <span class="chip" :class="historySideChipClass(row)">{{ row.sideLabel }}</span>
            <span class="history-status">{{ row.statusLabel }}</span>
          </div>
          <div class="list-sub">
            {{ row.timeLabel || '-' }}<template v-if="row.strategy"> · {{ row.strategy }}</template>
          </div>
          <div v-if="row.order_id" class="list-sub">订单 {{ row.order_id }}</div>
        </div>
        <div class="list-right">
          <div class="list-value">{{ fmtNumber(row.filledPrice, 3) }}</div>
          <div class="list-value-sub">{{ fmtNumber(row.filledSize, 0) }} 股</div>
        </div>
      </div>
    </div>
    <div v-if="loaded" class="history-foot">
      最近 30 天 · 最近 50 条
    </div>
  </section>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'
import { fetchTradeHistoryBySymbol } from '../../api.js'
import { fmtNumber } from '../../utils/format.js'
import {
  historySideChipClass,
  normalizeTradeHistoryRows,
} from './stockActions.js'

const props = defineProps({
  symbol: { type: String, default: '' },
})

const rows = ref([])
const loading = ref(false)
const loaded = ref(false)
const error = ref('')

async function load() {
  if (!props.symbol || loading.value) return
  loading.value = true
  error.value = ''
  try {
    const data = await fetchTradeHistoryBySymbol(props.symbol, { limit: 50 })
    rows.value = normalizeTradeHistoryRows(data)
    loaded.value = true
  } catch (err) {
    error.value = err?.message || '加载历史交易失败'
    loaded.value = true
  } finally {
    loading.value = false
  }
}

watch(() => props.symbol, (value, previous) => {
  if (value && value !== previous) {
    rows.value = []
    loaded.value = false
    error.value = ''
    load()
  }
})

onMounted(load)

defineExpose({ load, rows, loading, error, loaded })
</script>

<style scoped>
.stock-history-card {
  margin-bottom: 12px;
}

.history-retry {
  padding: 5px 9px;
  font-size: 12px;
}

.history-loading {
  padding-top: 4px;
}

.history-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.history-top {
  display: flex;
  align-items: center;
  gap: 6px;
}

.history-status {
  color: var(--muted);
  font-size: 12px;
}

.history-foot {
  margin-top: 8px;
  color: var(--muted);
  font-size: 11px;
}
</style>
