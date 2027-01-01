<template>
  <MarketBriefView v-if="secondaryView === 'briefing'" @back="handleBack" />
  <div v-else class="page">
    <div class="page-head">
      <div>
        <h1>市场</h1>
        <p class="page-sub">A 股广度估值 · AI 大盘分析</p>
      </div>
      <button class="btn" :disabled="loading" @click="load">{{ loading ? '刷新中' : '刷新' }}</button>
    </div>

    <button
      v-if="showBriefEntry"
      type="button"
      class="mb-link-card"
      @click="openBriefing()"
    >
      <div class="mb-link-head">
        <span>今日速览</span>
        <span class="mb-link-arrow">进入 ›</span>
      </div>
      <p class="mb-link-sub">市场温度 · 隔夜全球 · 今日焦点 · 连板主线 · 未来事件</p>
    </button>

    <template v-if="loading && !regime && !summary">
      <div class="card">
        <div class="skeleton" style="width: 40%" />
        <div class="skeleton" />
        <div class="skeleton" style="width: 70%" />
      </div>
      <div class="card">
        <div class="skeleton" style="width: 50%" />
        <div class="skeleton skeleton-lg" />
      </div>
    </template>

    <template v-else>
      <!-- AI 大盘分析摘要 -->
      <section class="card">
        <div class="card-title">
          <span>AI 大盘分析</span>
          <span v-if="summary?.data?.analysis_date" class="chip">{{ fmtDateLabel(summary.data.analysis_date) }}</span>
        </div>
        <template v-if="summary?.data">
          <p class="summary-line">{{ summary.data.summary_line || '暂无摘要' }}</p>
          <div v-if="chips.length" class="chip-row">
            <span v-for="(chip, idx) in chips" :key="idx" class="chip" :class="idx === 0 ? 'chip-warn' : 'chip-primary'">{{ chip }}</span>
          </div>
          <p class="foot-note">
            情绪：{{ summary.data.tone || '-' }} · 状态：{{ summary.data.status || '-' }}
            <template v-if="summary.data.updated_at"> · 更新 {{ fmtTimeLabel(summary.data.updated_at) }}</template>
          </p>
        </template>
        <div v-else class="empty">{{ errors.summary || '暂无大盘分析摘要' }}</div>
      </section>

      <!-- A 股市场温度计 -->
      <section v-if="regime" class="card">
        <div class="card-title">
          <span>A 股市场温度计</span>
          <span class="chip" :class="alertChipClass(regime.composite_alert)">综合等级 · {{ alertLabel(regime.composite_alert) }}</span>
        </div>
        <p class="foot-note" style="margin-top: 0">
          扫描日期 {{ fmtDateLabel(regime.scan_date) }}<template v-if="regime.generated_at"> · 生成 {{ fmtTimeLabel(regime.generated_at) }}</template>
        </p>

        <div v-if="analysis" class="analysis-box">
          <div class="analysis-head">
            <strong>{{ analysis.headline || '市场状态解读' }}</strong>
            <span class="chip" :class="alertChipClass(regime.composite_alert)">{{ analysis.risk_tone || alertLabel(regime.composite_alert) }}</span>
          </div>
          <p class="analysis-text">{{ analysis.plain_summary || '-' }}</p>
          <div class="readings">
            <div>
              <b>广度 / MCL</b>
              <p>{{ analysis.breadth_reading || '-' }}</p>
            </div>
            <div>
              <b>兴登堡</b>
              <p>{{ analysis.hindenburg_reading || '-' }}</p>
            </div>
            <div>
              <b>估值 / CAPE</b>
              <p>{{ analysis.valuation_reading || '-' }}</p>
            </div>
          </div>
          <ul v-if="analysis.what_to_watch?.length" class="watch-list">
            <li v-for="(item, idx) in analysis.what_to_watch" :key="idx">{{ item }}</li>
          </ul>
          <p v-if="analysis.portfolio_hint" class="hint-line">组合提示：{{ analysis.portfolio_hint }}</p>
        </div>
        <div v-else class="analysis-empty">暂无 AI 解读</div>

        <div class="metric-grid">
          <div class="card-alt">
            <div class="stat-label">MCL 广度</div>
            <div class="stat-main">{{ fmtNumber(mcl?.mcl) }}</div>
            <div class="kv"><span>RANA</span><b>{{ fmtNumber(mcl?.net_advance_ratio) }}</b></div>
            <div class="kv"><span>分位</span><b>{{ fmtPercent(mcl?.pct_rank_to_date) }}</b></div>
            <div class="kv">
              <span>涨/跌/平</span>
              <b>{{ mcl?.advances ?? '-' }}/{{ mcl?.declines ?? '-' }}/{{ mcl?.unchanged ?? '-' }}</b>
            </div>
          </div>
          <div class="card-alt">
            <div class="stat-label">兴登堡预兆</div>
            <div class="stat-main">{{ hindenburgLabel(hindenburg?.alert_level) }}</div>
            <div class="kv"><span>30日触发</span><b>{{ hindenburg?.cluster_count_30d ?? 0 }} 次</b></div>
            <div class="kv"><span>新高 / 新低</span><b>{{ hindenburg?.new_high_count ?? '-' }} / {{ hindenburg?.new_low_count ?? '-' }}</b></div>
          </div>
        </div>

        <template v-if="capeList.length">
          <div class="section-label">CAPE 估值分位</div>
          <div class="list">
            <div v-for="item in capeList" :key="item.index_code" class="list-row">
              <div class="list-main">
                <div class="list-title">{{ item.index_name || item.index_code }}</div>
                <div class="list-sub">分位 {{ fmtPercent(item.pct_rank_to_date) }} · PE {{ fmtNumber(item.pe_ttm, 1) }}</div>
              </div>
              <div class="list-right">
                <div class="list-value">{{ fmtNumber(item.cape, 1) }}</div>
                <span class="chip" :class="bandChipClass(item.valuation_band)">{{ bandLabel(item.valuation_band) }}</span>
              </div>
            </div>
          </div>
        </template>

        <ul v-if="regime.warnings?.length" class="warn-list">
          <li v-for="(warning, idx) in regime.warnings" :key="idx">{{ warning }}</li>
        </ul>
      </section>
      <div v-else-if="errors.regime" class="error-box">{{ errors.regime }}</div>
      <div v-else class="card empty">暂无 A 股广度估值扫描数据</div>
    </template>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import MarketBriefView from '../features/market-brief/MarketBriefView.vue'
import { BRIEF_ENTRY_MODULE_KEYS, moduleAllows } from '../features/market-brief/model.js'
import {
  fetchMarketAnalysisSummary,
  fetchMarketRegimeAnalysisLatest,
  fetchMarketRegimeLatest,
} from '../api.js'
import {
  fmtDateLabel,
  fmtNumber,
  fmtPercent,
  fmtTimeLabel,
  summarizeSignal,
} from '../utils/format.js'
import {
  dismissSecondaryHistory,
  parseRouteQuery,
  pendingSecondary,
  pushSecondaryHistory,
  takePendingSecondary,
} from '../utils/route.js'
import { setAssistantPage } from '../utils/assistantContext.js'

const ALERT_LABELS = { low: '低', medium: '中', high: '高', extreme: '极高' }
const HINDENBURG_LABELS = { none: '未触发', single: '单次', cluster: '集群' }
const BAND_LABELS = { cheap: '便宜', fair: '合理', rich: '偏贵', bubble: '泡沫' }

const loading = ref(false)
const regime = ref(null)
const regimeAnalysis = ref(null)
const summary = ref(null)
const errors = ref({})
const secondaryView = ref('briefing')
let scrollY = 0
const injectedModuleKeys = inject('visibleModuleKeys', null)
const visibleKeys = computed(() => injectedModuleKeys?.value ?? injectedModuleKeys ?? null)
const showBriefEntry = computed(() =>
  moduleAllows(visibleKeys.value, BRIEF_ENTRY_MODULE_KEYS),
)

const mcl = computed(() => regime.value?.signals?.mcl || null)
const hindenburg = computed(() => regime.value?.signals?.hindenburg || null)
const capeList = computed(() => regime.value?.signals?.cape || [])
const analysis = computed(() => regimeAnalysis.value?.analysis || null)
const chips = computed(() =>
  (summary.value?.data?.signals || []).map(summarizeSignal).filter(Boolean),
)

function alertLabel(level) {
  return ALERT_LABELS[level] || '未知'
}

function alertChipClass(level) {
  if (level === 'high' || level === 'extreme') return 'chip-danger'
  if (level === 'medium') return 'chip-warn'
  return ''
}

function hindenburgLabel(level) {
  return HINDENBURG_LABELS[level] || '未触发'
}

function bandLabel(band) {
  return BAND_LABELS[band] || '合理'
}

function bandChipClass(band) {
  if (band === 'bubble') return 'chip-danger'
  if (band === 'rich') return 'chip-warn'
  if (band === 'cheap') return 'chip-down'
  return ''
}

async function load() {
  loading.value = true
  errors.value = {}
  const [regimeRes, analysisRes, summaryRes] = await Promise.allSettled([
    fetchMarketRegimeLatest(),
    fetchMarketRegimeAnalysisLatest(),
    fetchMarketAnalysisSummary(),
  ])
  if (regimeRes.status === 'fulfilled') {
    regime.value = regimeRes.value
  } else {
    errors.value.regime = regimeRes.reason?.message || '加载广度估值失败'
  }
  if (analysisRes.status === 'fulfilled') {
    regimeAnalysis.value = analysisRes.value
  } else {
    regimeAnalysis.value = null
  }
  if (summaryRes.status === 'fulfilled') {
    summary.value = summaryRes.value
  } else {
    summary.value = null
    errors.value.summary = summaryRes.reason?.message || '加载大盘分析失败'
  }
  loading.value = false
}

function syncAssistantContext() {
  setAssistantPage(secondaryView.value === 'briefing' ? 'market-briefing' : 'market')
}

function openBriefing({ pushHistory = true } = {}) {
  if (secondaryView.value) return
  if (pushHistory) {
    scrollY = window.scrollY || 0
    pushSecondaryHistory({ tab: 'market', view: 'briefing' })
  }
  secondaryView.value = 'briefing'
  syncAssistantContext()
  nextTick(() => {
    try {
      window.scrollTo(0, 0)
    } catch {
      // ignore
    }
  })
}

function closeBriefing() {
  secondaryView.value = ''
  syncAssistantContext()
  // The briefing is the default market tab screen, so the overview is only
  // fetched the first time the user asks for it (back from briefing).
  if (!regime.value && !summary.value && !loading.value) load()
  nextTick(() => {
    try {
      window.scrollTo(0, scrollY || 0)
    } catch {
      // ignore
    }
  })
}

function handleBack() {
  dismissSecondaryHistory()
  closeBriefing()
}

function handlePopState() {
  const route = parseRouteQuery(window.location.search)
  if (route.view === 'briefing') {
    if (!secondaryView.value) openBriefing({ pushHistory: false })
    return
  }
  if (secondaryView.value) closeBriefing()
}

function handlePendingRoute() {
  const route = takePendingSecondary('briefing')
  if (route) openBriefing({ pushHistory: false })
}

watch(pendingSecondary, (route) => {
  if (route?.view === 'briefing') handlePendingRoute()
})

onMounted(() => {
  window.addEventListener('popstate', handlePopState)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', handlePopState)
})

onActivated(() => {
  syncAssistantContext()
  handlePendingRoute()
  if (!secondaryView.value) load()
})
</script>

<style scoped>
.summary-line {
  margin: 0 0 10px;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.55;
}

.foot-note {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.analysis-box {
  margin-top: 10px;
  background: var(--card-alt);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px;
}

.analysis-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
}

.analysis-head strong {
  flex: 1;
  min-width: 0;
}

.analysis-text {
  margin: 8px 0;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.readings {
  display: grid;
  gap: 8px;
}

.readings > div {
  background: #fff;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.readings b {
  font-size: 12px;
  color: var(--text);
}

.readings p {
  margin: 3px 0 0;
  line-height: 1.5;
}

.watch-list {
  margin: 10px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.hint-line {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--primary);
  line-height: 1.5;
}

.analysis-empty {
  margin-top: 10px;
  font-size: 12px;
  color: var(--muted);
  background: var(--card-alt);
  border-radius: 10px;
  padding: 10px 12px;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.metric-grid .stat-main {
  font-size: 22px;
  margin: 2px 0 6px;
}

.kv {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  color: var(--muted);
  margin-top: 3px;
}

.kv b {
  color: var(--text);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.section-label {
  margin: 14px 0 4px;
  font-size: 13px;
  font-weight: 700;
}

.warn-list {
  margin: 10px 0 0;
  padding: 10px 12px 10px 26px;
  background: var(--warn-soft);
  color: #92400e;
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.6;
}
</style>
