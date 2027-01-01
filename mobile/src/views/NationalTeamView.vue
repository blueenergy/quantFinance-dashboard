<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1>国家队</h1>
        <p class="page-sub">国家队 ETF 量价信号 · 分批买点</p>
      </div>
      <button class="btn" :disabled="loading" @click="load">{{ loading ? '刷新中' : '刷新' }}</button>
    </div>

    <div v-if="error" class="error-box">{{ error }}</div>

    <template v-if="loading && !snapshot">
      <div class="card">
        <div class="skeleton" style="width: 40%" />
        <div class="skeleton skeleton-lg" />
      </div>
      <div class="card">
        <div class="skeleton" style="width: 50%" />
        <div class="skeleton" />
        <div class="skeleton" style="width: 70%" />
      </div>
    </template>

    <template v-else-if="snapshot">
      <!-- 今日量价态势 -->
      <section class="card level-card" :class="'level-' + snapshot.level">
        <div class="level-row">
          <div>
            <div class="stat-label">今日量价态势</div>
            <div class="level-value">{{ snapshot.level_label }}</div>
          </div>
          <div class="level-meta">
            <div>基准日 {{ fmtDate(snapshot.trade_date) }}</div>
            <div>时点 {{ asOfLabel }}</div>
            <div>份额 {{ fmtDate(snapshot.share?.date) }}</div>
          </div>
        </div>
        <p class="foot-note" style="margin: 8px 0 0">
          首次观察 {{ fmtTime(snapshot.first_signal?.watch) }} · 首次疑似 {{ fmtTime(snapshot.first_signal?.suspect) }}
        </p>
      </section>

      <!-- 池子信号 -->
      <section class="card">
        <div class="card-title">
          <span>池子信号</span>
          <span v-if="snapshot.share?.direction" class="chip" :class="directionClass(snapshot.share.direction)">
            {{ snapshot.share.direction_label }}
          </span>
        </div>
        <div class="stat-grid">
          <div class="stat">
            <div class="stat-label">池子总量 / 20日基线</div>
            <div class="stat-value">{{ fmtRatio(snapshot.pool?.ratio) }}</div>
            <div class="stat-sub">{{ fmtYi(snapshot.pool?.amount_yuan) }} / {{ fmtYi(snapshot.pool?.baseline_yuan) }}</div>
            <div class="stat-sub">较昨 {{ fmtRatio(snapshot.pool?.prev_day_ratio) }} · 较5日 {{ fmtRatio(snapshot.pool?.avg5_ratio) }}</div>
          </div>
          <div class="stat">
            <div class="stat-label">放量广度</div>
            <div class="stat-value">{{ snapshot.breadth?.ratio2 ?? '-' }} / {{ snapshot.breadth?.pool_size ?? '-' }}</div>
            <div class="stat-sub">≥2.5x：{{ snapshot.breadth?.ratio25 ?? '-' }} 只</div>
          </div>
          <div class="stat">
            <div class="stat-label">尾盘 14:30–15:00</div>
            <div class="stat-value">{{ fmtPct(snapshot.tail?.share) }}</div>
            <div class="stat-sub">基线 {{ fmtPct(snapshot.tail?.baseline) }} · {{ fmtRatio(snapshot.tail?.ratio) }}</div>
          </div>
          <div class="stat">
            <div class="stat-label">份额确认（T+1）</div>
            <div class="stat-value" :class="pnlClass(snapshot.share?.avg_chg_1d)">{{ fmtPct(snapshot.share?.avg_chg_1d) }}</div>
            <div class="stat-sub">5 日 {{ fmtPct(snapshot.share?.avg_chg_5d) }}</div>
            <div class="stat-sub">净申赎 {{ fmtPct(snapshot.share?.pool_flow) }}</div>
          </div>
        </div>
      </section>

      <!-- 分批买点 -->
      <section v-if="ladder" class="card">
        <div class="card-title">
          <span>分批买点</span>
          <span class="chip" :class="ladderBadgeClass">{{ ladderBadge }}</span>
        </div>
        <div class="chip-row index-tabs">
          <button
            v-for="item in LADDER_INDICES"
            :key="item.code"
            type="button"
            class="chip index-tab"
            :class="{ 'chip-primary': item.code === ladderIndex }"
            @click="selectLadderIndex(item.code)"
          >
            {{ item.name }}
          </button>
        </div>
        <div class="ladder-meta">
          <template v-if="ladder.episode?.start">
            起点 {{ fmtDate(ladder.episode.start) }}（{{ fmtNumber(ladder.episode.start_close, 1) }}）
            · 第 {{ ladder.episode.days }} 日
            · {{ ladder.index?.name || '指数' }} {{ fmtNumber(ladder.index?.close, 1) }}（距起点 {{ fmtPct(ladder.episode.drawdown) }}）
          </template>
          <template v-else>当前没有确认中的增仓段</template>
        </div>
        <div class="ladder-meta">
          近60日净申购 {{ fmtPct(ladder.episode?.flow60) }}
          <template v-if="ladder.episode?.start && ladder.episode?.cum_flow != null">
            · 本轮累计 {{ fmtPct(ladder.episode.cum_flow) }}（{{ ladder.episode.days }} 日）
          </template>
        </div>
        <div class="tier-grid">
          <div
            v-for="tier in ladder.tiers || []"
            :key="tier.id"
            class="tier"
            :class="'tier-' + tier.status"
          >
            <div class="tier-head">
              <span class="tier-label">{{ tier.id }} · {{ tier.label }}</span>
              <span class="tier-status">{{ tier.status_label }}</span>
            </div>
            <strong class="tier-price">
              {{ tier.price != null ? fmtNumber(tier.price, 1) : 'flow60 < 5%' }}
            </strong>
            <span v-if="tier.distance_pct != null" class="tier-sub">
              低于当前 {{ Math.abs(tier.distance_pct).toFixed(2) }}%
            </span>
            <span v-else-if="tier.trigger_date" class="tier-sub">触发 {{ fmtDate(tier.trigger_date) }}</span>
            <span v-else-if="tier.status === 'triggered'" class="tier-sub">已到价</span>
            <span class="tier-sub">仓位 {{ Math.round(tier.weight * 100) }}% · 历史到达 {{ tier.hist_reach }}</span>
            <span class="tier-sub">60日 {{ fmtPct(tier.hist_f60) }}</span>
          </div>
        </div>
        <p class="foot-note">
          失效：{{ ladder.invalidation?.rule }}（已连续 {{ ladder.invalidation?.negative_days }} 日）·
          历史 {{ ladder.history?.episodes || 6 }} 段，频数不是概率
        </p>
      </section>
      <div v-else-if="ladderError" class="error-box">分批买点加载失败：{{ ladderError }}</div>

      <!-- 指数 -->
      <section v-if="snapshot.index_moves?.length" class="card">
        <div class="card-title">
          <span>指数</span>
          <span class="muted" style="font-size: 12px; font-weight: 400">日线收盘口径</span>
        </div>
        <div class="chip-row">
          <span
            v-for="idx in snapshot.index_moves"
            :key="idx.ts_code"
            class="chip"
            :class="pnlClass(idx.pct_chg) === 'up' ? 'chip-up' : pnlClass(idx.pct_chg) === 'down' ? 'chip-down' : ''"
          >
            {{ idx.name }} {{ fmtPct(idx.pct_chg) }}
          </span>
        </div>
      </section>

      <!-- ETF 列表 -->
      <section class="card">
        <div class="card-title">
          <span>ETF 信号</span>
          <span class="muted" style="font-size: 12px; font-weight: 400">按量比排序 · 点击看曲线</span>
        </div>
        <div class="list">
          <template v-for="etf in sortedEtfs" :key="etf.ts_code">
            <button type="button" class="list-row row-btn" @click="selectEtf(etf.ts_code)">
              <div class="list-main">
                <div class="list-title">
                  {{ etf.name }}
                  <span class="signal-badge" :class="'signal-' + etf.signal">{{ etf.signal_label }}</span>
                </div>
                <div class="list-sub">{{ etf.ts_code }} · {{ etf.index }}</div>
                <div class="list-sub">
                  尾盘 {{ fmtPct(etf.tail_share) }} · 份额日变 {{ fmtPct(etf.share_chg_1d) }} · 5日 {{ fmtPct(etf.share_chg_5d) }}
                </div>
              </div>
              <div class="list-right">
                <div class="list-value" :class="ratioClass(etf.ratio)">{{ fmtRatio(etf.ratio) }}</div>
                <div class="list-value-sub" :class="pnlClass(etf.pct_chg)">{{ fmtPct(etf.pct_chg) }}</div>
              </div>
            </button>
            <div v-if="expanded === etf.ts_code" class="expand-body">
              <span>现价：{{ fmtNumber(etf.price, 3) }}</span>
              <span>成交额：{{ fmtYi(etf.amount_yuan) }}</span>
              <span>较昨：{{ fmtRatio(etf.prev_day_ratio) }}</span>
              <span>较5日：{{ fmtRatio(etf.avg5_ratio) }}</span>
              <span>尾盘占比：{{ fmtPct(etf.tail_share) }}</span>
              <span>份额日变：{{ fmtPct(etf.share_chg_1d) }}</span>
              <span>份额 5 日：{{ fmtPct(etf.share_chg_5d) }}</span>
              <span v-if="etf.share_date">份额数据日：{{ fmtDate(etf.share_date) }}</span>
            </div>
          </template>
        </div>
      </section>

      <!-- 分时累计成交额 vs 基线 -->
      <section class="card">
        <div class="card-title">
          <span>{{ selectedEtf?.name || curve?.name || selectedCode }}</span>
          <span class="muted" style="font-size: 12px; font-weight: 400">
            {{ curveLoading ? '加载中…' : `量比 ${fmtRatio(selectedEtf?.ratio)}` }}
          </span>
        </div>
        <template v-if="curveChart">
          <svg class="curve-svg" :viewBox="`0 0 ${CHART_W} ${CHART_H}`" preserveAspectRatio="none" aria-hidden="true">
            <polyline
              :points="curveChart.base"
              fill="none"
              stroke="#78909c"
              stroke-width="1.5"
              stroke-dasharray="4 3"
            />
            <polyline :points="curveChart.today" fill="none" stroke="#e53935" stroke-width="2" />
          </svg>
          <div class="curve-axis">
            <span>{{ curve?.times?.[0] || '' }}</span>
            <span class="curve-legend">
              <i class="dot today"></i>今日累计
              <i class="dot base"></i>20 日基线
            </span>
            <span>{{ curveEndLabel }}</span>
          </div>
        </template>
        <div v-else-if="curveError" class="empty">{{ curveError }}</div>
        <div v-else class="empty">暂无分时曲线</div>
        <p class="foot-note">
          量比主值 = 今日同一时刻累计成交额 / 过去 20 个交易日同一时刻中位数；
          份额为 T+1 基金份额变化，不是实时持仓。
        </p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onActivated, ref } from 'vue'
import { setAssistantPage } from '../utils/assistantContext.js'
import {
  fetchNationalTeamCurve,
  fetchNationalTeamEntryLadder,
  fetchNationalTeamSnapshot,
} from '../api.js'
import {
  fmtDateLabel,
  fmtNumber,
  fmtPct,
  fmtRatio,
  isFiniteNumber,
  pnlClass,
  projectSeriesPoints,
} from '../utils/format.js'

const LADDER_INDICES = [
  { code: '000300.SH', name: '沪深300' },
  { code: '000016.SH', name: '上证50' },
  { code: '000905.SH', name: '中证500' },
  { code: '000852.SH', name: '中证1000' },
  { code: '000688.SH', name: '科创50' },
  { code: '399006.SZ', name: '创业板' },
]

const CHART_W = 320
const CHART_H = 110

const snapshot = ref(null)
const ladder = ref(null)
const curve = ref(null)
const loading = ref(false)
const error = ref('')
const ladderError = ref('')
const curveError = ref('')
const curveLoading = ref(false)
const ladderIndex = ref('000300.SH')
const selectedCode = ref('510300.SH')
const expanded = ref('')

const asOfLabel = computed(() => {
  const hm = snapshot.value?.as_of || ''
  return hm ? fmtTime(hm) : '最新'
})

const sortedEtfs = computed(() => {
  const rows = snapshot.value?.etfs || []
  return [...rows].sort((a, b) => (b.ratio || 0) - (a.ratio || 0))
})

const selectedEtf = computed(() => {
  return (snapshot.value?.etfs || []).find((row) => row.ts_code === selectedCode.value) || null
})

const ladderBadge = computed(() => {
  const ep = ladder.value?.episode
  if (!ep) return ''
  if (!ep.active) return ep.ended ? '增仓已结束' : '无增仓'
  const h = ladder.value?.history || {}
  if (ep.regime === 'deep') {
    return `深回撤 · 历史 ${h.regime_b ?? 3}/${h.episodes ?? 6} 到 -20%`
  }
  return `未破 -15% · 历史 ${h.regime_a ?? 3}/${h.episodes ?? 6} 在此上方见底`
})

const ladderBadgeClass = computed(() => {
  const ep = ladder.value?.episode
  if (!ep?.active) return ''
  return ep.regime === 'deep' ? 'chip-danger' : 'chip-warn'
})

const curveEndLabel = computed(() => {
  const times = curve.value?.times || []
  return times.length ? times[times.length - 1] : ''
})

const curveChart = computed(() => {  const c = curve.value
  if (!c?.times?.length) return null
  const today = (c.today_cum || []).map((v) => (isFiniteNumber(v) ? Number(v) : null))
  const base = (c.baseline_med || []).map((v) => (isFiniteNumber(v) ? Number(v) : null))
  const all = [...today, ...base].filter(isFiniteNumber)
  if (!all.length) return null
  const min = Math.min(...all)
  const max = Math.max(...all)
  const opts = { width: CHART_W, height: CHART_H, pad: 6, min, max }
  const toPoints = (points) => points.map((p) => `${p.x},${p.y}`).join(' ')
  return {
    today: toPoints(projectSeriesPoints(today, opts)),
    base: toPoints(projectSeriesPoints(base, opts)),
  }
})

function fmtDate(value) {
  return fmtDateLabel(value)
}

function fmtTime(hm) {
  if (!hm) return '—'
  return `${hm.slice(0, 2)}:${hm.slice(2)}`
}

function fmtYi(value) {
  if (!isFiniteNumber(value)) return '-'
  const yi = Number(value) / 1e8
  return `${yi >= 100 ? yi.toFixed(0) : yi.toFixed(1)} 亿`
}

function directionClass(direction) {
  if (direction === 'inflow') return 'chip-up'
  if (direction === 'outflow') return 'chip-down'
  return ''
}

function ratioClass(value) {
  if (!isFiniteNumber(value)) return ''
  const n = Number(value)
  if (n >= 2.5) return 'ratio-hot'
  if (n >= 2.0) return 'ratio-warm'
  return ''
}

async function loadCurve() {
  if (!selectedCode.value) return
  curveLoading.value = true
  curveError.value = ''
  try {
    curve.value = await fetchNationalTeamCurve({ code: selectedCode.value })
  } catch (err) {
    curve.value = null
    curveError.value = err?.message || '分时曲线加载失败'
  } finally {
    curveLoading.value = false
  }
}

async function loadLadder() {
  ladderError.value = ''
  try {
    ladder.value = await fetchNationalTeamEntryLadder({ index: ladderIndex.value })
  } catch (err) {
    ladderError.value = err?.message || '分批买点加载失败'
  }
}

async function load() {
  loading.value = true
  error.value = ''
  const [snapshotRes, ladderRes] = await Promise.allSettled([
    fetchNationalTeamSnapshot(),
    loadLadder(),
  ])
  if (snapshotRes.status === 'fulfilled') {
    snapshot.value = snapshotRes.value
    const rows = snapshot.value?.etfs || []
    if (rows.length && !rows.some((row) => row.ts_code === selectedCode.value)) {
      selectedCode.value = rows[0].ts_code
    }
    await loadCurve()
  } else {
    error.value = snapshotRes.reason?.message || '国家队信号加载失败'
  }
  void ladderRes
  loading.value = false
}

function selectEtf(code) {
  if (selectedCode.value === code && expanded.value === code) {
    expanded.value = ''
    return
  }
  const changed = selectedCode.value !== code
  selectedCode.value = code
  expanded.value = code
  if (changed) loadCurve()
}

function selectLadderIndex(code) {
  if (ladderIndex.value === code) return
  ladderIndex.value = code
  loadLadder()
}

onActivated(() => {
  setAssistantPage('national-team')
  load()
})
</script>

<style scoped>
.level-card {
  border-left-width: 4px;
}

.foot-note {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}

.level-high {
  border-left-color: #d32f2f;
}

.level-suspect {
  border-left-color: #f57c00;
}

.level-watch {
  border-left-color: #1976d2;
}

.level-calm {
  border-left-color: #94a3b8;
}

.level-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.level-value {
  font-size: 24px;
  font-weight: 800;
  line-height: 1.25;
  margin-top: 2px;
}

.level-meta {
  text-align: right;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.55;
  flex-shrink: 0;
}

.stat-sub {
  font-size: 11px;
  color: var(--muted);
  margin-top: 2px;
  line-height: 1.4;
}

.index-tabs {
  margin-bottom: 8px;
}

.index-tab {
  border: 0;
}

.ladder-meta {
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 4px;
}

.tier-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
}

.tier {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card-alt);
}

.tier-triggered {
  border-color: #86efac;
  background: #f0fdf4;
}

.tier-unknown {
  opacity: 0.6;
}

.tier-head {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  font-size: 11px;
}

.tier-label {
  font-weight: 600;
}

.tier-status {
  color: var(--muted);
  white-space: nowrap;
}

.tier-price {
  font-size: 16px;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.tier-sub {
  font-size: 11px;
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

.list-row:last-child {
  border-bottom: 0;
}

.list-title {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.signal-badge {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.signal-high {
  background: #fee2e2;
  color: #b91c1c;
}

.signal-suspect {
  background: #ffedd5;
  color: #c2410c;
}

.signal-watch {
  background: #dbeafe;
  color: #1d4ed8;
}

.signal-calm {
  background: #f1f5f9;
  color: #64748b;
}

.ratio-hot {
  color: var(--up);
}

.ratio-warm {
  color: var(--warn);
}

.curve-svg {
  display: block;
  width: 100%;
  height: 120px;
  margin-top: 4px;
}

.curve-axis {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--muted);
  margin-top: 4px;
}

.curve-legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-left: 6px;
}

.dot.today {
  background: #e53935;
}

.dot.base {
  background: #78909c;
}
</style>
