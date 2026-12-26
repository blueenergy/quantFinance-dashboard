<template>
  <div class="page">
    <div class="page-head">
      <div class="head-left">
        <button type="button" class="back-btn" aria-label="返回市场概览" @click="$emit('back')">←</button>
        <div class="head-title">
          <h1>今日速览</h1>
          <p class="page-sub">市场温度 · 隔夜全球 · 今日焦点 · 连板主线</p>
        </div>
      </div>
      <button type="button" class="btn" :disabled="loading" @click="load()">
        {{ loading ? '刷新中' : '刷新' }}
      </button>
    </div>

    <div v-if="error && data" class="error-box">刷新失败：{{ error }}（显示上次数据）</div>

    <template v-if="loading && !data">
      <div class="card">
        <div class="skeleton" style="width: 38%" />
        <div class="skeleton skeleton-lg" />
        <div class="skeleton" style="width: 72%" />
        <div class="skeleton" style="width: 55%" />
      </div>
      <div class="card">
        <div class="skeleton" style="width: 46%" />
        <div class="skeleton" />
        <div class="skeleton" style="width: 64%" />
      </div>
      <div class="card">
        <div class="skeleton" style="width: 40%" />
        <div class="skeleton skeleton-lg" />
      </div>
    </template>

    <template v-else-if="error && !data">
      <div class="error-box">{{ error }}</div>
      <button type="button" class="btn btn-block" @click="load()">重试</button>
    </template>

    <template v-else-if="data">
      <div class="mb-session-bar">
        <span>
          <span class="chip">{{ session.note || '行情快照' }}</span>
          <template v-if="session.trade_date"> · 交易日 {{ fmtDisplayDate(session.trade_date) }}</template>
        </span>
        <span>更新 {{ updatedLabel }}</span>
      </div>

      <template v-if="data.modules && !data.modules.length">
        <div class="card empty">当前账号暂未开通市场简报相关模块</div>
      </template>

      <!-- 市场温度 -->
      <section v-if="'pulse' in data" class="card">
        <div class="card-title">
          <span>市场温度</span>
          <span v-if="pulse?.spectrum_date" class="mb-muted">截至 {{ fmtDisplayDate(pulse.spectrum_date) }}</span>
        </div>
        <template v-if="pulse">
          <div class="mb-hero">
            <div class="mb-hero-main">
              <div class="mb-big" :class="toneClass(pulse.market_state)">{{ fmtYangPercent(pulse.yang_ma5) }}</div>
              <div class="mb-row">
                <span>MA5 阳谱 · 较昨日</span>
                <b :class="pnlClass(pulse.yang_ma5_delta_pp)">{{ fmtDeltaPp(pulse.yang_ma5_delta_pp) }}</b>
              </div>
              <div class="chip-row" style="margin-top: 8px">
                <span class="chip" :class="toneChipClass(pulse.market_state)">{{ pulse.market_state || '未知' }}</span>
                <span v-if="pulse.realtime_yang_ma5 != null" class="chip">
                  实时 {{ fmtYangPercent(pulse.realtime_yang_ma5) }}
                </span>
              </div>
            </div>
            <div class="mb-hero-side">
              <span v-if="pulse.intraday_score != null" class="chip" :class="scoreChip(pulse.intraday_score)">
                盘中强弱 {{ fmtScore(pulse.intraday_score) }}
              </span>
              <span v-if="pulse.sentiment_score != null" class="mb-muted">
                情绪 {{ fmtScore(pulse.sentiment_score) }} · {{ pulse.sentiment_level || '-' }}
              </span>
              <span v-if="pulse.max_streak" class="mb-muted">最高 {{ pulse.max_streak }} 板</span>
            </div>
          </div>

          <SparkLine
            v-if="pulseChart"
            :values="pulseSeries"
            :height="52"
            :tone="pulse.yang_ma5_delta_pp >= 0 ? 'up' : 'down'"
          />
          <div v-if="pulseChart" class="chart-range" style="display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); margin-top: 2px">
            <span>{{ pulseChartStart }}</span>
            <span>60 日阳谱走势</span>
            <span>{{ pulseChartEnd }}</span>
          </div>

          <div class="mb-metric-row">
            <div class="mb-metric">
              <div class="mb-metric-label">涨 / 跌 / 平</div>
              <div class="mb-metric-value">
                <span class="up">{{ pulse.up ?? '-' }}</span>
                /
                <span class="down">{{ pulse.down ?? '-' }}</span>
                / {{ pulse.flat ?? '-' }}
              </div>
            </div>
            <div class="mb-metric">
              <div class="mb-metric-label">涨停 / 跌停</div>
              <div class="mb-metric-value">
                <span class="up">{{ pulse.limit_up ?? '-' }}</span>
                /
                <span class="down">{{ pulse.limit_down ?? '-' }}</span>
              </div>
            </div>
            <div class="mb-metric">
              <div class="mb-metric-label">晋级率 / 炸板</div>
              <div class="mb-metric-value">
                {{ pulse.promotion_rate != null ? fmtFractionPercent(pulse.promotion_rate) : '-' }}
                <span class="mb-muted"> / {{ pulse.broken_count ?? '-' }}</span>
              </div>
            </div>
          </div>

          <template v-if="pulse.intraday_top3?.length || pulse.weak_to_strong?.length || pulse.strong_to_weak?.length">
            <div v-if="pulse.intraday_top3?.length" class="chip-row" style="margin-top: 10px">
              <span class="mb-muted" style="align-self: center">盘中强</span>
              <span v-for="item in pulse.intraday_top3" :key="item.code || item.name" class="chip chip-up">
                {{ item.name }} {{ fmtScore(item.score) }}
              </span>
            </div>
            <div v-if="pulse.intraday_bottom3?.length" class="chip-row" style="margin-top: 6px">
              <span class="mb-muted" style="align-self: center">盘中弱</span>
              <span v-for="item in pulse.intraday_bottom3" :key="item.code || item.name" class="chip chip-down">
                {{ item.name }} {{ fmtScore(item.score) }}
              </span>
            </div>
            <template v-if="pulse.weak_to_strong?.length || pulse.strong_to_weak?.length">
              <div class="mb-section-label">盘中反转</div>
              <div class="chip-row">
                <span v-for="item in pulse.weak_to_strong" :key="`w-${item.code || item.name}`" class="chip chip-up">
                  弱转强 {{ item.name }} {{ fmtScore(item.from) }}→{{ fmtScore(item.to) }}
                </span>
                <span v-for="item in pulse.strong_to_weak" :key="`s-${item.code || item.name}`" class="chip chip-down">
                  强转弱 {{ item.name }} {{ fmtScore(item.from) }}→{{ fmtScore(item.to) }}
                </span>
              </div>
            </template>
          </template>

          <p v-if="pulse.narrative_headline" class="mb-detail-text">「{{ pulse.narrative_headline }}」</p>
        </template>
        <div v-else class="empty">{{ data.errors?.pulse || '暂无市场温度数据' }}</div>
      </section>

      <!-- 隔夜全球 -->
      <section v-if="'global' in data" class="card">
        <div class="card-title">
          <span>隔夜全球</span>
          <span v-if="global?.analyzed_at" class="mb-muted">{{ fmtDisplayDate(global.analyzed_at) }}</span>
        </div>
        <template v-if="global">
          <p class="summary-line" style="margin: 0 0 8px; font-size: 15px; font-weight: 600; line-height: 1.5">
            {{ global.summary_line || '暂无全球简报摘要' }}
          </p>
          <div class="chip-row">
            <span class="chip" :class="toneChipClass(global.tone)">{{ global.tone || '中性' }}</span>
            <span class="chip">风险 {{ global.risk_tag || '-' }}</span>
            <span v-if="global.net_impact_score != null" class="chip chip-primary">
              净影响 {{ fmtSignedNumber(global.net_impact_score, 1) }}
            </span>
          </div>
          <template v-if="global.indices?.length">
            <div style="margin-top: 8px">
              <div v-for="idx in global.indices.slice(0, 4)" :key="idx.symbol" class="mb-index-row">
                <span class="mb-index-name">{{ idx.name }}</span>
                <span>
                  <span class="mb-index-value">{{ fmtNumber(idx.price, 2) }}</span>
                  <span style="margin-left: 6px" :class="pnlClass(idx.change_pct)">{{ fmtPct(idx.change_pct) }}</span>
                </span>
              </div>
            </div>
          </template>
          <div v-if="global.macro_fear" class="card-alt" style="margin-top: 10px">
            <div class="mb-row" style="margin-top: 0">
              <span>宏观恐慌水位</span>
              <b>
                {{ fmtScore(global.macro_fear.fear_score) }} · {{ global.macro_fear.mood || '-' }}
                <span v-if="global.macro_fear.delta != null" :class="pnlClass(global.macro_fear.delta)">
                  {{ fmtSignedNumber(global.macro_fear.delta, 1) }}
                </span>
              </b>
            </div>
            <div class="mb-position">
              <div class="mb-position-track">
                <div class="mb-position-dot" :style="{ left: `${fearPct(global.macro_fear.fear_score)}%` }" />
              </div>
              <div class="mb-position-labels"><span>0 平静</span><span>50</span><span>100 恐慌</span></div>
            </div>
            <div v-if="global.macro_fear.risk_transmission" class="mb-row">
              <span>{{ global.macro_fear.risk_transmission }}</span>
            </div>
          </div>
        </template>
        <div v-else class="empty">{{ data.errors?.global || '暂无全球市场简报' }}</div>
      </section>

      <!-- 今日焦点 -->
      <section v-if="'insights' in data" class="card">
        <div class="card-title">
          <span>今日焦点</span>
          <span v-if="insights?.market_state" class="chip" :class="toneChipClass(insights.market_state)">
            {{ insights.market_state }}
          </span>
        </div>
        <template v-if="insights?.focus?.length">
          <div v-for="item in insights.focus" :key="item.focus_key || item.title" class="mb-insight-card">
            <div class="mb-insight-head">
              <div class="mb-insight-title">{{ item.title }}</div>
              <span class="chip chip-primary">{{ fmtScore(item.attention_score) }}</span>
            </div>
            <div class="mb-insight-meta">
              <span v-if="item.subject_name" class="chip">{{ item.subject_name }}</span>
              <span v-if="item.event_label" class="chip">{{ item.event_label }}</span>
              <span v-if="item.related_event_count > 1" class="mb-muted">共 {{ item.related_event_count }} 条事件</span>
            </div>
            <p v-if="item.summary" class="mb-detail-text" :class="{ 'mb-ellipsis-2': expandedInsight !== item.focus_key }">
              {{ item.summary }}
            </p>
            <template v-if="expandedInsight === item.focus_key">
              <p v-if="item.why_focus" class="mb-detail-text"><b>为什么先看：</b>{{ item.why_focus }}</p>
              <p v-if="item.next_action" class="mb-detail-text"><b>下一步：</b>{{ item.next_action }}</p>
              <p v-if="item.snapshot_time" class="mb-muted" style="margin-top: 6px">
                快照 {{ fmtSnapshotLabel(item.snapshot_time) }}
              </p>
            </template>
            <button
              type="button"
              class="mb-expand-btn"
              @click="expandedInsight = expandedInsight === item.focus_key ? '' : item.focus_key"
            >
              {{ expandedInsight === item.focus_key ? '收起' : '为什么先看' }}
            </button>
          </div>
        </template>
        <div v-else class="empty">{{ data.errors?.insights || '暂无焦点事件' }}</div>
      </section>

      <!-- 连板主线 -->
      <section v-if="'ladder' in data" class="card">
        <div class="card-title">
          <span>连板主线</span>
          <span v-if="ladder" class="chip" :class="toneChipClass(ladder.sentiment_level)">
            {{ ladder.sentiment_level || '情绪' }} · {{ fmtScore(ladder.sentiment_score) }}
          </span>
        </div>
        <template v-if="ladder">
          <div class="mb-metric-row">
            <div class="mb-metric">
              <div class="mb-metric-label">涨停</div>
              <div class="mb-metric-value up">{{ ladder.total_limit_up ?? '-' }}</div>
            </div>
            <div class="mb-metric">
              <div class="mb-metric-label">跌停</div>
              <div class="mb-metric-value down">{{ ladder.total_limit_down ?? '-' }}</div>
            </div>
            <div class="mb-metric">
              <div class="mb-metric-label">1→2 晋级率</div>
              <div class="mb-metric-value">{{ fmtFractionPercent(ladder.promotion_rate) }}</div>
            </div>
          </div>
          <div class="mb-row">
            <span>最高板 / 高位股</span>
            <b>{{ ladder.max_streak ?? '-' }} 板 · {{ ladder.high_tier_count ?? '-' }} 只</b>
          </div>
          <div class="mb-row">
            <span>炸板</span>
            <b>{{ ladder.broken_count ?? '-' }} 只</b>
          </div>
          <div v-if="ladder.mainlines?.length || ladder.hot_sectors?.length" class="chip-row" style="margin-top: 8px">
            <span v-for="name in ladder.mainlines" :key="`m-${name}`" class="chip chip-up">主线 {{ name }}</span>
            <span v-for="item in ladder.hot_sectors.slice(0, 5)" :key="`h-${item.sector}`" class="chip">
              {{ item.sector }} {{ item.limit_up_count ?? 0 }}
            </span>
          </div>
          <p v-if="ladder.narrative_headline" class="mb-detail-text">
            「{{ ladder.narrative_headline }}」
            <span v-if="ladder.narrative_signal" class="mb-muted"> · {{ ladder.narrative_signal }}</span>
          </p>
        </template>
        <div v-else class="empty">{{ data.errors?.ladder || '暂无连板天梯数据' }}</div>
      </section>

      <!-- 未来 7 天事件 -->
      <section v-if="'calendar' in data" class="card">
        <div class="card-title">
          <span>未来 7 天事件</span>
          <span v-if="calendar" class="mb-muted">{{ calendar.from }} ~ {{ calendar.to }}</span>
        </div>
        <template v-if="calendar?.items?.length">
          <div v-for="group in eventGroups" :key="group.dateKey" class="mb-day-group">
            <div class="mb-day-title">
              <span>{{ group.dayLabel }}</span>
              <span class="mb-muted">{{ group.items.length }} 条</span>
            </div>
            <div v-for="ev in group.items" :key="ev.id || `${ev.title}-${ev.event_time}`" class="mb-event">
              <div class="mb-event-head">
                <div class="mb-event-title">
                  <span v-if="ev.is_placeholder" class="mb-muted">待定 · </span>{{ ev.title }}
                </div>
                <span class="mb-stars" :aria-label="`重要性 ${ev.importance}`">{{ importanceStars(ev.importance) }}</span>
              </div>
              <div class="mb-event-meta">
                <span>{{ ev.timeLabel }}</span>
                <span v-if="ev.region">{{ ev.region }}</span>
                <span v-if="ev.category">{{ ev.category }}</span>
                <button
                  type="button"
                  class="mb-expand-btn"
                  style="padding: 0"
                  @click="toggleEvent(ev)"
                >
                  {{ expandedEventId === eventKey(ev) ? '收起' : '详情' }}
                </button>
              </div>
              <template v-if="expandedEventId === eventKey(ev)">
                <div v-if="eventMetricRows(ev.metrics).length" class="mb-metrics-grid">
                  <span v-for="row in eventMetricRows(ev.metrics)" :key="row.key" class="mb-metric-pill">
                    {{ row.label }}<b>{{ row.value }}</b>
                  </span>
                </div>
                <p v-if="eventBriefText(ev)" class="mb-detail-text">{{ eventBriefText(ev) }}</p>
                <p v-else-if="!eventMetricRows(ev.metrics).length" class="mb-muted" style="margin-top: 6px">
                  暂无补充说明
                </p>
              </template>
            </div>
          </div>
        </template>
        <div v-else class="empty">{{ data.errors?.calendar || '未来 7 天暂无高重要性事件' }}</div>
      </section>

      <!-- 市场统计 -->
      <section v-if="'stats' in data" class="card">
        <div class="card-title">
          <span>市场统计</span>
        </div>
        <template v-if="stats">
          <div class="mb-metric-row mb-metric-row-2">
            <div class="mb-metric">
              <div class="mb-metric-label">两融余额</div>
              <div class="mb-metric-value">{{ fmtMoneySmart(stats.margin?.latest?.rzrqye) }}</div>
              <div class="mb-muted" :class="pnlClass(stats.margin?.latest?.delta_30d)">
                30 日 {{ fmtSignedMoneySmart(stats.margin?.latest?.delta_30d) }}
              </div>
            </div>
            <div class="mb-metric">
              <div class="mb-metric-label">全A PE TTM</div>
              <div class="mb-metric-value">{{ fmtNumber(stats.pe?.latest?.pe_ttm, 2) }}</div>
              <div class="mb-muted">{{ fmtDisplayDate(stats.pe?.latest?.trade_date) }}</div>
            </div>
          </div>
          <div v-if="stats.pe?.index_code" class="mb-muted" style="margin-top: 6px">
            PE 口径：{{ stats.pe.index_name || stats.pe.index_code }}
          </div>
        </template>
        <div v-else class="empty">{{ data.errors?.stats || '暂无市场统计数据' }}</div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import SparkLine from './SparkLine.vue'
import { fetchMarketBrief } from './api.js'
import {
  buildSparkline,
  eventBriefText,
  eventMetricRows,
  fmtDeltaPp,
  fmtDisplayDate,
  fmtFractionPercent,
  fmtMoneySmart,
  fmtScore,
  fmtSignedMoneySmart,
  fmtSnapshotLabel,
  fmtYangPercent,
  groupEventsByDay,
  importanceStars,
  toneChipClass,
} from './model.js'
import { fmtNumber, fmtPct, fmtSignedNumber, pnlClass } from '../../utils/format.js'

defineEmits(['back'])

const data = ref(null)
const loading = ref(false)
const error = ref('')
const lastLoadedAt = ref(0)
const expandedInsight = ref('')
const expandedEventId = ref('')

const session = computed(() => data.value?.session || {})
const pulse = computed(() => data.value?.pulse || null)
const global = computed(() => data.value?.global || null)
const insights = computed(() => data.value?.insights || null)
const ladder = computed(() => data.value?.ladder || null)
const calendar = computed(() => data.value?.calendar || null)
const stats = computed(() => data.value?.stats || null)

const pulseSeries = computed(() => (pulse.value?.spectrum_series || []).map((row) => row.yang))
const pulseChart = computed(() => buildSparkline(pulseSeries.value, { width: 320, height: 52, pad: 4 }))
const pulseChartStart = computed(() => {
  const first = pulse.value?.spectrum_series?.[0]?.trade_date
  return first ? fmtDisplayDate(first).slice(5) : ''
})
const pulseChartEnd = computed(() => {
  const last = pulse.value?.spectrum_series?.slice(-1)?.[0]?.trade_date
  return last ? fmtDisplayDate(last).slice(5) : ''
})
const eventGroups = computed(() => groupEventsByDay(calendar.value?.items || []))
const updatedLabel = computed(() => {
  if (!lastLoadedAt.value) return '-'
  const d = new Date(lastLoadedAt.value)
  const pad = (v) => String(v).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
})
const fearPct = (value) => {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, n))
}
const toneClass = (text) => {
  const cls = toneChipClass(text)
  if (cls === 'chip-up') return 'up'
  if (cls === 'chip-down') return 'down'
  return ''
}
const scoreChip = (score) => {
  const n = Number(score)
  if (!Number.isFinite(n)) return ''
  if (n >= 60) return 'chip-up'
  if (n <= 40) return 'chip-down'
  return ''
}
const eventKey = (ev) => ev.id || `${ev.title || ''}-${ev.event_time || ''}`
function toggleEvent(ev) {
  const key = eventKey(ev)
  expandedEventId.value = expandedEventId.value === key ? '' : key
}

let controller = null
let loadSeq = 0
let active = false
let pollTimer = null

async function load({ silent = false } = {}) {
  if (controller) controller.abort()
  controller = new AbortController()
  const seq = ++loadSeq
  if (!silent) loading.value = true
  error.value = ''
  try {
    const res = await fetchMarketBrief({ signal: controller.signal })
    if (seq !== loadSeq) return
    data.value = res
    lastLoadedAt.value = Date.now()
  } catch (err) {
    if (err?.name === 'AbortError' || seq !== loadSeq) return
    error.value = err?.message || '加载今日速览失败'
  } finally {
    if (seq === loadSeq) loading.value = false
    syncPolling()
  }
}

function syncPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  if (!active || !data.value?.session?.is_live) return
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
  pollTimer = setInterval(() => {
    if (active && document.visibilityState === 'visible') load({ silent: true })
  }, 60000)
}

function handleVisibility() {
  if (typeof document === 'undefined') return
  if (document.visibilityState === 'visible' && active) {
    if (data.value?.session?.is_live && Date.now() - lastLoadedAt.value > 60000) {
      load({ silent: true })
    }
  }
  syncPolling()
}

onMounted(() => {
  active = true
  document.addEventListener('visibilitychange', handleVisibility)
  load()
})
onActivated(() => {
  active = true
  syncPolling()
  if (data.value && Date.now() - lastLoadedAt.value > 60000) load({ silent: true })
})
onDeactivated(() => {
  active = false
  syncPolling()
})
onBeforeUnmount(() => {
  active = false
  if (controller) controller.abort()
  if (pollTimer) clearInterval(pollTimer)
  document.removeEventListener('visibilitychange', handleVisibility)
})
</script>

<style scoped>
.mb-ellipsis-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
