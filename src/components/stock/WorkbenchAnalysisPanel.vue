<template>
  <div class="workbench-analysis-panel">
    <section class="workbench-card">
      <div class="card-title-row">
        <h3>AI 命中率</h3>
        <span class="muted">
          <template v-if="sectionLoadingAi">刷新中…</template>
          <template v-else>基于已完成的历史评估</template>
        </span>
      </div>
      <div class="financial-metrics">
        <div>
          <span>综合命中率</span>
          <strong>{{ fmtPctPlain(evaluationSummary.hit_rate) }}</strong>
        </div>
        <div>
          <span>严格准确率</span>
          <strong>{{ fmtPctPlain(evaluationSummary.accuracy_rate) }}</strong>
        </div>
        <div>
          <span>已评估 / 最近分析</span>
          <strong>{{ evaluationSummary.evaluated_count || 0 }} / {{ evaluationSummary.recent_analyses || analysisHistory.length }}</strong>
        </div>
        <div>
          <span>待评估</span>
          <strong>{{ evaluationSummary.pending_count || 0 }} 条</strong>
        </div>
      </div>
      <div v-if="evaluationRows.length" class="evaluation-list">
        <article v-for="row in evaluationRows.slice(0, 3)" :key="row.history_id" class="evaluation-item">
          <div>
            <span>{{ row.analysis_created_at || '-' }}</span>
            <strong>{{ row.title || '历史分析' }}</strong>
            <small>{{ row.summary || row.short_review || '暂无评估摘要' }}</small>
          </div>
          <b :class="['evaluation-badge', row.outcome_accuracy || 'unknown']">
            {{ accuracyLabel(row.outcome_accuracy) }}
          </b>
        </article>
      </div>
      <div v-else class="muted-block">
        暂无已完成评估。可在个股深度分析历史中手动触发评估，完成后这里会汇总命中率。
      </div>
    </section>

    <section class="workbench-card">
      <div class="card-title-row">
        <h3>交易状态</h3>
        <span class="muted">
          <template v-if="sectionLoadingTrading">刷新中…</template>
          <template v-else>自选 / 策略 / 持仓 / 信号</template>
        </span>
      </div>
      <div class="financial-metrics">
        <div>
          <span>自选状态</span>
          <strong>{{ watchlistContext.in_watchlist ? '已加入' : '未加入' }}</strong>
        </div>
        <div>
          <span>绑定策略</span>
          <strong>{{ watchlistStrategies.length }} 个</strong>
        </div>
        <div>
          <span>持仓记录</span>
          <strong>{{ tradingPositions.length }} 条</strong>
        </div>
        <div>
          <span>最近信号</span>
          <strong>{{ recentTradeSignals.length }} 条</strong>
        </div>
      </div>
      <div
        v-if="watchlistStrategies.length || tradingPositions.length || recentTradeSignals.length"
        class="trading-context-grid"
      >
        <article v-if="watchlistStrategies.length">
          <h4>自选策略</h4>
          <p v-for="row in watchlistStrategies.slice(0, 3)" :key="`${row.symbol}-${row.strategy_key}`">
            {{ row.strategy_key || row.strategy || '未命名策略' }}
            <span>{{ row.enabled === false ? '停用' : '启用' }}</span>
          </p>
        </article>
        <article v-if="tradingPositions.length">
          <h4>持仓</h4>
          <p
            v-for="row in tradingPositions.slice(0, 3)"
            :key="`${row.symbol}-${row.securities_account_id || row.account_id || row.updated_at}`"
          >
            数量 {{ row.quantity ?? row.shares ?? row.volume ?? '-' }}
            <span>成本 {{ fmtNumber(row.avg_cost ?? row.cost_basis ?? row.cost_price) }}</span>
          </p>
        </article>
        <article v-if="recentTradeSignals.length">
          <h4>交易信号</h4>
          <p
            v-for="row in recentTradeSignals.slice(0, 3)"
            :key="row.order_id || `${row.symbol}-${row.timestamp}`"
          >
            {{ row.action || row.signal_type || '-' }}
            <span>{{ row.status || row.created_at || row.timestamp || '-' }}</span>
          </p>
        </article>
      </div>
      <div v-else class="muted-block">暂无自选策略、持仓或交易信号。</div>
    </section>

    <section class="workbench-card">
      <div class="card-title-row">
        <h3>深度分析</h3>
        <div class="analysis-actions">
          <span v-if="sectionLoadingAi" class="muted">刷新中…</span>
          <v-select
            :model-value="analysisMode"
            :items="analysisModeOptions"
            density="compact"
            variant="outlined"
            hide-details
            class="analysis-mode-select"
            @update:model-value="$emit('update:analysisMode', $event)"
          />
          <v-btn
            color="primary"
            variant="tonal"
            :loading="analysisSubmitting"
            :disabled="!stockSymbol || stockSymbol === '-'"
            @click="$emit('submit')"
          >
            {{ deepAnalysis?.analysis ? '重新分析' : '开始深度分析' }}
          </v-btn>
          <v-btn
            variant="text"
            size="small"
            :disabled="!stockSymbol || stockSymbol === '-'"
            @click="openDshAnalysis('brief')"
          >
            今日简报
          </v-btn>
          <v-btn
            variant="text"
            size="small"
            :disabled="!stockSymbol || stockSymbol === '-'"
            @click="openDshAnalysis('deep')"
          >
            新一轮深析
          </v-btn>
        </div>
      </div>
      <div v-if="dshHint" class="muted dsh-hint">{{ dshHint }}</div>
      <v-alert v-if="analysisSubmitError" type="error" variant="tonal" class="mb-3">
        {{ analysisSubmitError }}
      </v-alert>
      <v-alert v-if="analysisSubmitStatus" type="info" variant="tonal" class="mb-3">
        {{ analysisSubmitStatus }}
      </v-alert>
      <div v-if="deepAnalysis?.created_at" class="analysis-time">
        最近分析时间：{{ deepAnalysis.created_at }}
      </div>
      <AnalysisDetailContent
        v-if="deepAnalysis?.analysis"
        :analysis="deepAnalysis.analysis"
        :analysis-mode="deepAnalysis.analysis_mode || 'classic'"
        layout="stacked"
        mode="stock"
        show-mode
      />
      <div v-else class="muted-block">暂无深度分析，可点击上方按钮直接发起分析任务。</div>
    </section>

    <section class="workbench-card">
      <div class="card-title-row">
        <h3>最近分析历史</h3>
        <span class="muted">最近 {{ analysisHistory.length }} 条</span>
      </div>
      <div v-if="analysisHistory.length" class="analysis-history-list">
        <button
          v-for="item in analysisHistory"
          :key="item.id || item.created_at"
          type="button"
          class="analysis-history-item"
          :class="{ active: item.id && item.id === deepAnalysis?.id }"
          @click="$emit('select-history', item)"
        >
          <span>{{ item.created_at || '-' }}</span>
          <strong>{{ analysisHistoryTitle(item) }}</strong>
          <small>
            {{ item.analysis_mode || 'classic' }}
            <b
              v-if="evaluationByHistoryId[item.id]"
              :class="['evaluation-inline-badge', evaluationByHistoryId[item.id].outcome_accuracy || 'unknown']"
            >
              {{ accuracyLabel(evaluationByHistoryId[item.id].outcome_accuracy) }}
            </b>
          </small>
        </button>
      </div>
      <div v-else class="muted-block">暂无历史分析。</div>
    </section>

    <section class="workbench-card">
      <div class="card-title-row">
        <h3>对话分析</h3>
        <span class="muted">
          {{ sessionsLoading ? '刷新中…' : `最近 ${analysisSessions.length} 条` }}
        </span>
      </div>
      <div v-if="analysisSessions.length" class="analysis-history-list">
        <button
          v-for="item in analysisSessions"
          :key="item.id"
          type="button"
          class="analysis-history-item"
          :class="{ active: selectedSession?.id === item.id }"
          @click="selectAnalysisSession(item)"
        >
          <span>
            {{ item.created_at || '-' }}
            <b v-if="item.is_head" class="thesis-badge head">当前</b>
          </span>
          <strong>{{ item.symbol || '-' }} · {{ item.verdict || '—' }}</strong>
          <small>
            {{ item.as_of || '-' }} · {{ item.confidence || '—' }}
            <b v-if="item.superseded_by" class="thesis-badge superseded">已被取代</b>
            <b v-else class="thesis-badge" :class="item.thesis_status || 'active'">
              {{ thesisStatusLabel(item.thesis_status) }}
            </b>
            <b
              v-if="!item.superseded_by && item.thesis_status === 'active' && isThesisExpired(item)"
              class="thesis-badge expired"
            >已过期</b>
            <b
              v-else-if="!item.superseded_by && item.thesis_status === 'active' && isNextCheckDue(item)"
              class="thesis-badge due"
            >待复核</b>
            <span v-if="item.next_check" class="thesis-next"> · 复核 {{ item.next_check }}</span>
          </small>
        </button>
      </div>
      <div v-else class="muted-block">
        暂无对话分析。点击上方「在 DSH 中继续分析」开始。
      </div>
      <div v-if="selectedSession" class="session-detail">
        <div class="card-title-row">
          <h4>{{ selectedSession.symbol }} · {{ selectedSession.verdict || '—' }}</h4>
          <v-btn size="small" variant="text" @click="selectedSession = null">收起</v-btn>
        </div>
        <p>{{ selectedSession.summary || '暂无摘要' }}</p>
        <p v-if="selectedSession.next_check" class="muted">
          下次复核：{{ selectedSession.next_check }}
        </p>
        <p v-if="selectedSession.valid_until" class="muted">
          有效期至：{{ selectedSession.valid_until }}
        </p>
        <pre v-if="selectedSession.memo">{{ JSON.stringify(selectedSession.memo, null, 2) }}</pre>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import AnalysisDetailContent from '../AnalysisDetailContent.vue'
import { fmtNumber, fmtPctPlain } from '../../utils/workbenchFormat'
import {
  buildDshDailyBriefPrompt,
  buildDshDeepAnalysisPrompt,
  resolveDshUrl,
} from '../../utils/dshDeepLink'
import request from '../../utils/request'

const props = defineProps({
  evaluationSummary: { type: Object, default: () => ({}) },
  evaluationRows: { type: Array, default: () => [] },
  analysisHistory: { type: Array, default: () => [] },
  evaluationByHistoryId: { type: Object, default: () => ({}) },
  deepAnalysis: { type: Object, default: null },
  watchlistContext: { type: Object, default: () => ({}) },
  watchlistStrategies: { type: Array, default: () => [] },
  tradingPositions: { type: Array, default: () => [] },
  recentTradeSignals: { type: Array, default: () => [] },
  sectionLoadingAi: { type: Boolean, default: false },
  sectionLoadingTrading: { type: Boolean, default: false },
  stockSymbol: { type: String, default: '' },
  analysisMode: { type: String, default: 'multi_expert_v1' },
  analysisModeOptions: { type: Array, default: () => [] },
  analysisSubmitting: { type: Boolean, default: false },
  analysisSubmitStatus: { type: String, default: '' },
  analysisSubmitError: { type: String, default: '' },
})

defineEmits(['update:analysisMode', 'submit', 'select-history'])

const dshHint = ref('')
const dshUrl = resolveDshUrl(import.meta.env.VITE_DSH_URL)
const analysisSessions = ref([])
const sessionsLoading = ref(false)
const selectedSession = ref(null)

async function loadAnalysisSessions() {
  const symbol = (props.stockSymbol || '').trim()
  selectedSession.value = null
  if (!symbol || symbol === '-') {
    analysisSessions.value = []
    return
  }
  sessionsLoading.value = true
  try {
    const body = await request.get('/analysis-sessions', {
      params: { symbol, limit: 10 },
    })
    analysisSessions.value = body?.items || []
  } catch {
    analysisSessions.value = []
  } finally {
    sessionsLoading.value = false
  }
}

async function selectAnalysisSession(item) {
  if (!item?.id) return
  try {
    const body = await request.get(`/analysis-sessions/${item.id}`)
    selectedSession.value = body?.session || item
  } catch {
    selectedSession.value = item
  }
}

watch(() => props.stockSymbol, loadAnalysisSessions, { immediate: true })

async function openDshAnalysis(mode = 'deep') {
  const prompt = mode === 'brief'
    ? buildDshDailyBriefPrompt(props.stockSymbol)
    : buildDshDeepAnalysisPrompt(props.stockSymbol)
  if (!prompt) return
  window.open(dshUrl, '_blank', 'noopener')
  try {
    await navigator.clipboard.writeText(prompt)
    dshHint.value = `${mode === 'brief' ? '今日简报' : '深析'} prompt 已复制；请在 DSH 新建/继续会话后粘贴。`
  } catch {
    dshHint.value = `已打开 DSH；请粘贴：${prompt}`
  }
}

function analysisHistoryTitle(item) {
  const analysis = item?.analysis || {}
  return analysis.final_conclusion
    || analysis.investment_advice
    || analysis.long_term_forecast
    || analysis.mid_term_forecast
    || analysis.short_term_forecast
    || item?.stock_name
    || '查看分析详情'
}

function accuracyLabel(value) {
  return {
    accurate: '准确',
    mixed: '部分准确',
    inaccurate: '不准确',
  }[value] || value || '未评估'
}

function todayYmd() {
  const d = new Date()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}${month}${day}`
}

function thesisStatusLabel(status) {
  return {
    active: '有效',
    invalidated: '已证伪',
    closed: '已关闭',
  }[status] || status || '有效'
}

function dateToken(value) {
  const match = String(value || '').match(/(\d{4})[-/]?(\d{2})[-/]?(\d{2})/)
  return match ? `${match[1]}${match[2]}${match[3]}` : ''
}

function isThesisExpired(item) {
  const token = dateToken(item?.valid_until)
  return Boolean(token && token < todayYmd())
}

function isNextCheckDue(item) {
  const token = dateToken(item?.next_check)
  return Boolean(token && token <= todayYmd())
}
</script>

<style scoped>
.analysis-mode-select {
  min-width: 140px;
}

.analysis-time {
  color: var(--text-muted);
  font-size: 13px;
  margin: -4px 0 14px;
}

.analysis-history-list,
.evaluation-list {
  display: grid;
  gap: 10px;
}

.evaluation-list {
  margin-top: 14px;
}

.evaluation-item {
  align-items: center;
  background: var(--surface-bg-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr) auto;
  padding: 12px 14px;
}

.evaluation-item span,
.evaluation-item small {
  color: var(--text-muted);
  display: block;
  font-size: 12px;
}

.evaluation-item strong {
  color: var(--text-primary);
  display: block;
  margin: 2px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.evaluation-badge,
.evaluation-inline-badge {
  border: 1px solid #cbd5e1;
  border-radius: 999px;
  color: var(--text-subtle);
  font-size: 12px;
  font-weight: 700;
  padding: 4px 8px;
  white-space: nowrap;
}

.evaluation-badge.accurate,
.evaluation-inline-badge.accurate {
  background: #dcfce7;
  border-color: #a7f3d0;
  color: #15803d;
}

.evaluation-badge.mixed,
.evaluation-inline-badge.mixed {
  background: #fffbeb;
  border-color: #fcd34d;
  color: #b45309;
}

.evaluation-badge.inaccurate,
.evaluation-inline-badge.inaccurate {
  background: #fef2f2;
  border-color: #fca5a5;
  color: #b91c1c;
}

.evaluation-inline-badge {
  display: inline-block;
  margin-left: 8px;
  padding: 2px 7px;
}

.analysis-history-item {
  background: var(--surface-bg-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  color: var(--text-subtle);
  cursor: pointer;
  display: grid;
  gap: 6px;
  grid-template-columns: 170px minmax(0, 1fr) 110px;
  padding: 12px 14px;
  text-align: left;
}

.analysis-history-item:hover,
.analysis-history-item.active {
  background: #eff6ff;
  border-color: #93c5fd;
}

.analysis-history-item span,
.analysis-history-item small {
  color: var(--text-muted);
  font-size: 12px;
}

.analysis-history-item strong {
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trading-context-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  margin-top: 14px;
}

.trading-context-grid article {
  background: var(--surface-bg-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 14px;
}

.trading-context-grid h4 {
  color: var(--text-primary);
  margin: 0 0 10px;
}

.trading-context-grid p {
  color: var(--text-primary);
  display: flex;
  gap: 8px;
  justify-content: space-between;
  margin: 8px 0 0;
}

.trading-context-grid span {
  color: var(--text-muted);
}

@media (max-width: 700px) {
  .workbench-analysis-panel .card-title-row {
    align-items: flex-start;
    flex-direction: column;
  }

  .workbench-analysis-panel .analysis-actions {
    justify-content: flex-start;
    width: 100%;
  }

  .workbench-analysis-panel .financial-metrics,
  .workbench-analysis-panel .analysis-history-item {
    grid-template-columns: 1fr;
  }
}
.dsh-hint {
  margin: 6px 0 10px;
  font-size: 12px;
}

.session-detail {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-radius: 8px;
}

.session-detail pre {
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 11px;
}

.thesis-badge {
  display: inline-block;
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  background: rgba(128, 128, 128, 0.15);
}

.thesis-badge.head,
.thesis-badge.active {
  color: #1b5e20;
  background: rgba(46, 125, 50, 0.15);
}

.thesis-badge.invalidated {
  color: #b71c1c;
  background: rgba(198, 40, 40, 0.15);
}

.thesis-badge.closed,
.thesis-badge.superseded {
  color: #616161;
  background: rgba(97, 97, 97, 0.15);
}

.thesis-badge.expired {
  color: #e65100;
  background: rgba(230, 81, 0, 0.15);
}

.thesis-badge.due {
  color: #0d47a1;
  background: rgba(13, 71, 161, 0.15);
}

.thesis-next {
  color: var(--text-muted, #667085);
  font-size: 11px;
}
</style>
