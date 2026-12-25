<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1>自选</h1>
        <p class="page-sub">{{ rows.length ? `${rows.length} 只自选股` : '我的自选股' }}</p>
      </div>
      <button class="btn" :disabled="loading" @click="load">{{ loading ? '刷新中' : '刷新' }}</button>
    </div>

    <div v-if="error" class="error-box">{{ error }}</div>

    <div v-if="loading && !rows.length" class="card">
      <div v-for="n in 5" :key="n" class="skeleton" style="height: 34px" />
    </div>
    <div v-else-if="!rows.length && !error" class="card empty">暂无自选股</div>
    <div v-else class="card list">
      <template v-for="row in rows" :key="row.symbol">
        <button type="button" class="list-row row-btn" @click="toggle(row.symbol)">
          <div class="list-main">
            <div class="list-title">{{ row.name || row.symbol }}</div>
            <div class="list-sub">
              {{ row.symbol }}<template v-if="row.industry"> · {{ row.industry }}</template>
            </div>
          </div>
          <div class="list-right">
            <div class="list-value">{{ fmtNumber(row.price) }}</div>
            <div class="list-value-sub" :class="pnlClass(row.change_pct)">{{ fmtPct(row.change_pct) }}</div>
          </div>
        </button>
        <div v-if="expanded === row.symbol" class="expand-body">
          <span>涨跌额：<b :class="pnlClass(row.change)">{{ fmtSignedNumber(row.change) }}</b></span>
          <span>量比：{{ fmtNumber(row.volume_ratio) }}</span>
          <span>今开：{{ fmtNumber(row.open) }}</span>
          <span>最高：{{ fmtNumber(row.high) }}</span>
          <span>最低：{{ fmtNumber(row.low) }}</span>
          <span>成交量：{{ fmtVolume(row.volume) }}</span>
          <span v-if="row.update_time">更新：{{ fmtTimeLabel(row.update_time) }}</span>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { onActivated, ref } from 'vue'
import { fetchWatchlistRealtime } from '../api.js'
import {
  fmtNumber,
  fmtPct,
  fmtSignedNumber,
  fmtTimeLabel,
  fmtVolume,
  pnlClass,
} from '../utils/format.js'

const rows = ref([])
const loading = ref(false)
const error = ref('')
const expanded = ref('')

function toggle(symbol) {
  expanded.value = expanded.value === symbol ? '' : symbol
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    rows.value = await fetchWatchlistRealtime()
  } catch (err) {
    error.value = err?.message || '加载自选股失败'
  } finally {
    loading.value = false
  }
}

onActivated(load)
</script>

<style scoped>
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

.row-btn:last-of-type {
  border-bottom: 0;
}

.list-row:last-child {
  border-bottom: 0;
}
</style>
