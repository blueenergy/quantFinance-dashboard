<template>
  <section class="compare-panel">
    <header class="compare-head">
      <div>
        <h4>横向对比</h4>
        <p class="muted">
          {{ jobs.length }} 个任务 ·
          <span :class="comparableInfo.comparable ? 'ok' : 'warn'">
            {{ comparableInfo.comparable ? '可比' : '不完全可比' }}
          </span>
        </p>
      </div>
      <button type="button" class="close-btn" @click="$emit('close')">关闭对比</button>
    </header>

    <p class="compare-basis muted">
      对比口径：每个任务取 best_row（任务内 risk_adjusted_score 最高），不是详情里手动选中的候选行。
    </p>
    <p v-if="!comparableInfo.comparable" class="compare-warning">
      不完全可比：{{ comparableInfo.reasons.join('；') }}。
      下方指标可以并排查看，但不做排名，也不计算 cohort 分。
    </p>
    <p v-else class="compare-note">
      可比：universe、benchmark、评估窗口、交易成本与 cash buffer 一致。
      Cohort 分只在当前这 {{ jobs.length }} 个任务内有效，不能跨窗口/跨 universe 使用。
    </p>

    <section v-if="hasRecommendationSection" class="recommendation-section">
      <ResearchRecommendationCard
        v-for="row in recommendationRows"
        :key="`rec-${row.job.job_id}`"
        :job="row.job"
        :recommendation="row.recommendation"
        :loading="scorecardsLoading && !row.recommendation"
        :error="!row.recommendation ? scorecardsError : ''"
        @select="$emit('select-recommendation', { jobId: row.job.job_id, row: $event })"
        @create-oos="$emit('create-oos', { job: row.job, row: $event })"
      />
    </section>

    <div class="table-wrap">
      <table class="compare-table">
        <thead>
          <tr>
            <th class="metric-col">指标</th>
            <th v-for="job in jobs" :key="job.job_id" :title="job.name || job.job_id">
              {{ shortName(job) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="metric-col">窗口</td>
            <td v-for="job in jobs" :key="job.job_id">{{ jobWindowLabel(job) }}</td>
          </tr>
          <tr>
            <td class="metric-col">universe / benchmark</td>
            <td v-for="job in jobs" :key="job.job_id">
              {{ job.params?.universe_index || job.universe_index || '-' }}
              <span class="muted"> / {{ job.params?.index_benchmark_symbol || '-' }}</span>
            </td>
          </tr>
          <tr>
            <td class="metric-col">年化超额</td>
            <td
              v-for="job in jobs"
              :key="job.job_id"
              :class="toneClass(metricsFor(job).annualizedExcess)"
            >{{ signedPct(metricsFor(job).annualizedExcess) }}</td>
          </tr>
          <tr>
            <td class="metric-col">累计超额</td>
            <td
              v-for="job in jobs"
              :key="job.job_id"
              :class="toneClass(metricsFor(job).indexExcess)"
            >{{ signedPct(metricsFor(job).indexExcess) }}</td>
          </tr>
          <tr>
            <td class="metric-col">超额 IR</td>
            <td v-for="job in jobs" :key="job.job_id">{{ num(metricsFor(job).indexInformationRatio) }}</td>
          </tr>
          <tr>
            <td class="metric-col">最大回撤</td>
            <td v-for="job in jobs" :key="job.job_id">{{ pct(metricsFor(job).maxDrawdown) }}</td>
          </tr>
          <tr>
            <td class="metric-col">Calmar</td>
            <td v-for="job in jobs" :key="job.job_id">{{ num(metricsFor(job).calmar) }}</td>
          </tr>
          <tr>
            <td class="metric-col">Sharpe</td>
            <td v-for="job in jobs" :key="job.job_id">{{ num(metricsFor(job).sharpe) }}</td>
          </tr>
          <tr>
            <td class="metric-col">平均换手</td>
            <td v-for="job in jobs" :key="job.job_id">{{ pct(metricsFor(job).averageTurnover) }}</td>
          </tr>
          <tr>
            <td class="metric-col">平均仓位</td>
            <td v-for="job in jobs" :key="job.job_id">{{ pct(metricsFor(job).averageExposure) }}</td>
          </tr>
          <tr>
            <td class="metric-col">正收益年</td>
            <td v-for="job in jobs" :key="job.job_id">{{ positiveYearLabel(metricsFor(job)) }}</td>
          </tr>
          <tr>
            <td class="metric-col">最差年</td>
            <td v-for="job in jobs" :key="job.job_id">
              <span v-if="metricsFor(job).worstYear">
                {{ metricsFor(job).worstYear.year }} · {{ signedPct(metricsFor(job).worstYear.value) }}
              </span>
              <span v-else>-</span>
            </td>
          </tr>
          <tr>
            <td class="metric-col">搜索组数</td>
            <td v-for="job in jobs" :key="job.job_id">{{ metricsFor(job).rowCountTotal ?? '-' }}</td>
          </tr>
          <tr>
            <td class="metric-col">任务内综合分</td>
            <td v-for="job in jobs" :key="job.job_id">{{ num(metricsFor(job).riskAdjustedScore, 3) }}</td>
          </tr>
          <tr>
            <td class="metric-col">证据等级</td>
            <td v-for="job in jobs" :key="job.job_id">
              <span class="badge" :class="evidenceFor(job).tier >= 2 ? 'oos' : 'insample'" :title="evidenceTitle">
                {{ evidenceFor(job).label }}
              </span>
            </td>
          </tr>
          <tr>
            <td class="metric-col">规则 verdict</td>
            <td v-for="job in jobs" :key="job.job_id">
              <span
                class="badge"
                :class="verdictFor(job).tone"
                :title="verdictFor(job).reasons.join('；')"
              >{{ verdictFor(job).label }}</span>
            </td>
          </tr>
          <tr v-if="hasScores">
            <td class="metric-col">Cohort 分</td>
            <td v-for="job in jobs" :key="job.job_id">
              <strong class="cohort-score">{{ scoreFor(job) }}</strong>
              <small v-if="scorePartsFor(job)" class="score-parts">{{ scorePartsFor(job) }}</small>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <section class="distribution-section">
      <div class="section-head">
        <h5>任务内分布</h5>
        <span class="muted">全量结果行；不是只看 best_row</span>
      </div>
      <div class="table-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th class="metric-col">任务</th>
              <th>样本</th>
              <th>p10</th>
              <th>中位</th>
              <th>p90</th>
              <th>正比例</th>
              <th>best−中位</th>
              <th>MDD 中位</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in clusterRows" :key="row.job.job_id">
              <td class="metric-col" :title="row.job.name || row.job.job_id">{{ shortName(row.job) }}</td>
              <td>{{ row.card?.row_stats?.rows ?? '-' }}</td>
              <td>{{ signedPct(row.card?.row_stats?.excess_p10) }}</td>
              <td>{{ signedPct(row.card?.row_stats?.excess_median) }}</td>
              <td>{{ signedPct(row.card?.row_stats?.excess_p90) }}</td>
              <td>{{ pctOrDash(row.card?.row_stats?.positive_ratio) }}</td>
              <td>{{ signedPct(row.card?.row_stats?.best_minus_median) }}</td>
              <td>{{ pctOrDash(row.card?.row_stats?.mdd_median) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="hasProfiles" class="profile-grid">
        <div
          v-for="row in profileRows"
          :key="`profile-${row.job.job_id}`"
          class="profile-card"
        >
          <strong>{{ shortName(row.job) }}</strong>
          <p class="profile-line high">
            <span class="profile-label">高收益段</span>
            {{ profileSummary(row.card.profiles.high) }}
            <em>中位 {{ signedPct(row.card.profiles.high.excess_median) }}</em>
          </p>
          <p class="profile-line low">
            <span class="profile-label">低收益段</span>
            {{ profileSummary(row.card.profiles.low) }}
            <em>中位 {{ signedPct(row.card.profiles.low.excess_median) }}</em>
          </p>
        </div>
      </div>
      <p v-else-if="hasAnyScorecard" class="muted">样本不足以生成参数归因（需 ≥20 行）。</p>
      <p class="distribution-note">
        高/低收益段 = 按全量结果行的累计超额取前后各 10%（至少 5 行）；描述的是参数结构，不是随机性。
      </p>
    </section>

    <section class="cluster-section">
      <div class="section-head">
        <h5>选簇诊断（best_row vs 同结构邻域）</h5>
        <span class="muted">读取任务全量结果；用簇中位约束 best_row</span>
      </div>
      <p v-if="scorecardsLoading" class="muted">正在加载选簇诊断…</p>
      <p v-if="scorecardsError" class="cluster-error">{{ scorecardsError }}</p>
      <div v-if="hasAnyScorecard" class="table-wrap">
        <table class="compare-table cluster-table">
          <thead>
            <tr>
              <th class="metric-col">任务</th>
              <th>簇样本</th>
              <th>簇中位超额</th>
              <th>簇中位年化</th>
              <th>候选−簇中位</th>
              <th>簇正比例</th>
              <th>候选分位</th>
              <th>MDD 中位</th>
              <th>覆盖率</th>
              <th>搜索空间</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in clusterRows" :key="row.job.job_id">
              <td class="metric-col" :title="row.job.name || row.job.job_id">{{ shortName(row.job) }}</td>
              <td v-if="row.card?.cluster">
                {{ row.card.cluster.size }}
                <span class="badge" :class="row.card.cluster.stable ? 'good' : 'warning'">
                  {{ row.card.cluster.stable ? '稳定' : '单点/不稳' }}
                </span>
              </td>
              <td v-else>-</td>
              <td>{{ signedPct(row.card?.cluster?.excess_median) }}</td>
              <td>{{ signedPct(row.card?.cluster?.annualized_excess_median) }}</td>
              <td>{{ signedPct(row.card?.cluster?.candidate_minus_cluster_median) }}</td>
              <td>{{ pctOrDash(row.card?.cluster?.excess_positive_ratio) }}</td>
              <td>{{ candidateRankLabel(row.card) }}</td>
              <td>{{ pctOrDash(row.card?.cluster?.mdd_median) }}</td>
              <td>{{ coverageLabel(row.card?.coverage) }}</td>
              <td>{{ searchSpaceLabel(row.card?.search_space) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else-if="!scorecardsLoading" class="muted">暂无选簇诊断数据。</p>
      <p class="cluster-note">
        簇 = 固定 best_row 的评分/构建/调仓/regime/波动率结构，在同结构下对 top_n / trailing stop 取中位。
        verdict 优先按<strong>簇中位年化/IR/回撤</strong>评估；簇样本 &lt; 3、簇中位累计超额 ≤ 0 或簇内正比例 &lt; 60% 会降为“观察”。
      </p>
    </section>

    <section class="deployment-section">
      <div class="section-head">
        <h5>部署链路</h5>
        <span class="muted">research → 预设 → 计划 → 组合</span>
      </div>
      <div class="table-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th class="metric-col">任务</th>
              <th>预设</th>
              <th>预设状态</th>
              <th>plan 数</th>
              <th>最新 plan</th>
              <th>venue</th>
              <th>入口</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in deploymentRows"
              :key="`${row.job.job_id}-${row.preset?.preset_id || 'none'}`"
            >
              <td class="metric-col" :title="row.job.name || row.job.job_id">{{ shortName(row.job) }}</td>
              <td class="preset-cell" :title="row.preset?.preset_id || ''">
                <span v-if="row.preset">{{ row.preset.preset_id }}</span>
                <span v-else class="muted">未保存预设</span>
              </td>
              <td>
                <span v-if="row.preset" class="badge" :class="presetStatusTone(row.preset.status)">
                  {{ presetStatusLabel(row.preset.status) }}
                </span>
                <span v-else>-</span>
              </td>
              <td>{{ row.preset?.plan_count ?? '-' }}</td>
              <td>
                <span v-if="row.preset?.latest_plan_base_date">
                  {{ row.preset.latest_plan_base_date }} · {{ row.preset.latest_plan_status }}
                </span>
                <span v-else class="muted">无计划</span>
              </td>
              <td>
                <span v-if="row.preset?.execution_venue" class="badge" :class="row.preset.execution_venue">
                  {{ row.preset.execution_venue }}
                </span>
                <span v-else class="muted">-</span>
              </td>
              <td>
                <AppLink
                  v-if="row.preset?.portfolio_key"
                  class="deployment-link"
                  tab="portfolio-overview"
                  :params="{
                    strategy: row.preset.strategy_template_id,
                    params_hash: row.preset.params_hash,
                    panel: 'holdings',
                  }"
                >查看组合 →</AppLink>
                <span v-else class="muted">无计划</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="deployment-note">
        「查看组合」打开组合总览详情；draft 预设也能生成计划，但不会替代系统默认预设。
      </p>
    </section>

    <section class="year-section">
      <div class="section-head">
        <h5>逐年指数超额</h5>
        <span class="muted">红涨绿跌；颜色深浅按绝对幅度</span>
      </div>
      <div class="table-wrap">
        <table class="year-table">
          <thead>
            <tr>
              <th class="metric-col">任务</th>
              <th v-for="year in years" :key="year">{{ year }}</th>
              <th>正收益年</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="job in jobs" :key="job.job_id">
              <td class="metric-col" :title="job.name || job.job_id">{{ shortName(job) }}</td>
              <td
                v-for="year in years"
                :key="`${job.job_id}-${year}`"
                class="year-cell"
                :style="yearCellStyle(metricsFor(job).yearlyExcess[year])"
              >{{ signedPct(metricsFor(job).yearlyExcess[year]) }}</td>
              <td>{{ positiveYearLabel(metricsFor(job)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <p class="rules-note">
      规则口径：样本内结果不进入“可部署候选”；要求样本外/走查 + 年化超额 &gt; 0 +
      超额 IR &gt; {{ RESEARCH_VERDICT_RULES.minExcessIr }} +
      最大回撤不低 {{ RESEARCH_VERDICT_RULES.maxDrawdown * 100 }}% +
      正收益年 ≥ {{ RESEARCH_VERDICT_RULES.minPositiveYearRatio * 100 }}%。
      证据等级优先使用任务声明的 evaluation_protocol；旧任务按 model_id / 任务名推断。
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import {
  num,
  pct,
} from '../../utils/portfolioResearchView'
import {
  RESEARCH_VERDICT_RULES,
  buildCohortScorecards,
  jobEvidence,
  jobMetrics,
  jobWindowLabel,
  researchComparability,
  researchVerdict,
} from '../../utils/researchJobView'
import AppLink from '../common/AppLink.vue'
import ResearchRecommendationCard from './ResearchRecommendationCard.vue'

const props = defineProps({
  jobs: { type: Array, default: () => [] },
  scorecards: { type: Object, default: () => new Map() },
  scorecardsLoading: { type: Boolean, default: false },
  scorecardsError: { type: String, default: '' },
})

defineEmits(['close', 'select-recommendation', 'create-oos'])

const evidenceTitle = '证据等级优先使用任务声明的 evaluation_protocol；旧任务按 model_id / 任务名推断'

const metricsById = computed(() => new Map(
  props.jobs.map((job) => [job.job_id, jobMetrics(job)]),
))
const evidenceById = computed(() => new Map(
  props.jobs.map((job) => [job.job_id, jobEvidence(job)]),
))
const comparableInfo = computed(() => researchComparability(props.jobs))
const clusterScorecardById = computed(() => {
  const value = props.scorecards
  if (value instanceof Map) return value
  return new Map(Object.entries(value || {}))
})
const verdictById = computed(() => new Map(
  props.jobs.map((job) => [
    job.job_id,
    researchVerdict(job, {
      comparable: comparableInfo.value.comparable,
      scorecard: clusterScorecardById.value.get(job.job_id) || null,
    }),
  ]),
))
const clusterRows = computed(() => props.jobs.map((job) => ({
  job,
  card: clusterScorecardById.value.get(job.job_id) || null,
})))
const profileRows = computed(() => clusterRows.value.filter((row) => row.card?.profiles))
const hasProfiles = computed(() => profileRows.value.length > 0)
const recommendationRows = computed(() => props.jobs.map((job) => ({
  job,
  recommendation: clusterScorecardById.value.get(job.job_id)?.recommendation || null,
})))
const hasRecommendationSection = computed(() => (
  props.scorecardsLoading
  || Boolean(props.scorecardsError)
  || recommendationRows.value.some((row) => row.recommendation)
))
const hasAnyScorecard = computed(() => clusterRows.value.some((row) => row.card))
const deploymentRows = computed(() => props.jobs.flatMap((job) => {
  const presets = job.deployment?.presets || []
  if (!presets.length) return [{ job, preset: null }]
  return presets.map((preset) => ({ job, preset }))
}))
const scorecards = computed(() => (
  comparableInfo.value.comparable ? buildCohortScorecards(props.jobs) : []
))
const cohortScorecardById = computed(() => new Map(
  scorecards.value.map((entry) => [entry.job.job_id, entry]),
))
const hasScores = computed(() => scorecards.value.some((entry) => entry.score != null))
const years = computed(() => {
  const values = new Set()
  for (const job of props.jobs) {
    Object.keys(metricsById.value.get(job.job_id)?.yearlyExcess || {}).forEach((year) => values.add(year))
  }
  return [...values].sort()
})
const maxAbsYear = computed(() => {
  let max = 0
  for (const job of props.jobs) {
    for (const value of Object.values(metricsById.value.get(job.job_id)?.yearlyExcess || {})) {
      max = Math.max(max, Math.abs(value))
    }
  }
  return max || 1
})

function metricsFor(job) {
  return metricsById.value.get(job.job_id) || jobMetrics(job)
}

function evidenceFor(job) {
  return evidenceById.value.get(job.job_id) || jobEvidence(job)
}

function verdictFor(job) {
  return verdictById.value.get(job.job_id) || {
    label: '—',
    tone: 'muted',
    reasons: [],
  }
}

function scoreFor(job) {
  const score = cohortScorecardById.value.get(job.job_id)?.score
  return score == null ? '-' : score.toFixed(1)
}

function scorePartsFor(job) {
  const entry = cohortScorecardById.value.get(job.job_id)
  if (!entry || entry.score == null) return ''
  return entry.parts
    .filter((part) => part.percentile != null)
    .map((part) => `${part.label} ${Math.round(part.percentile)}`)
    .join(' · ')
}

function shortName(job) {
  const name = String(job.name || job.job_id || '')
  return name.length > 22 ? `${name.slice(0, 21)}…` : name
}

function signedPct(value) {
  if (value == null) return '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return '-'
  return `${number > 0 ? '+' : ''}${(number * 100).toFixed(2)}%`
}

function toneClass(value) {
  if (value == null) return 'mut'
  const number = Number(value)
  if (!Number.isFinite(number) || number === 0) return 'mut'
  return number > 0 ? 'pos' : 'neg'
}

function positiveYearLabel(metrics) {
  if (metrics.positiveYearRatio == null) return '-'
  const total = Object.keys(metrics.yearlyExcess).length
  const positive = Math.round(metrics.positiveYearRatio * total)
  return `${positive}/${total}`
}

function pctOrDash(value) {
  if (value == null) return '-'
  return pct(value)
}

function candidateRankLabel(card) {
  const value = card?.cluster?.candidate_rank_pct
  return value == null ? '-' : `${Math.round(value)}%`
}

function coverageLabel(coverage) {
  if (!coverage) return '-'
  const text = `${coverage.rows}/${coverage.total}`
  return coverage.truncated ? `${text}（截断）` : text
}

function searchSpaceLabel(space) {
  if (!space) return '-'
  const flag = { high: '高', medium: '中', low: '低' }[space.flag] || space.flag
  return `${space.row_count_total}（${flag}）`
}

function presetStatusLabel(status) {
  const value = String(status || '')
  return {
    draft: '草稿',
    enabled: '已启用',
    recommended: '推荐',
    disabled: '已停用',
  }[value] || value || '-'
}

function presetStatusTone(status) {
  const value = String(status || '')
  if (value === 'enabled' || value === 'recommended') return 'good'
  if (value === 'draft') return 'warning'
  return 'muted'
}

function formatProfileValue(value) {
  const text = String(value ?? '')
  const numeric = Number(text)
  if (Number.isFinite(numeric)) {
    return String(Number(numeric.toFixed(2)))
  }
  return text
}

function formatProfileAxis(item) {
  const axis = String(item?.axis || '')
  const value = formatProfileValue(item?.value)
  if (axis === 'regime_mode') {
    if (value === 'bull_g60_else_cash' || value.includes('bull')) return 'bull 满仓'
    if (value === 'off') return 'regime off'
  }
  if (axis === 'rebalance_interval_days') return `${value} 日调仓`
  if (axis === 'top_n') return `Top${value}`
  if (axis === 'trailing_stop_pct') {
    if (value === 'None' || value === 'none' || value === '0') return '无止损'
    return `${Math.round(Number(value) * 100)}% 止盈`
  }
  if (axis === 'variant') {
    if (value === 'growth_cycle_neutral') return '中性'
    if (value.includes('cap')) return value.replace('growth_cycle_active_', '')
    if (value.includes('topn')) return 'TopN'
  }
  if (axis === 'volatility_mode') return value === 'off' ? '波动率 off' : value
  if (axis === 'regime_rule') return value.replaceAll('_', ' ')
  return `${item?.label || axis} ${value}`
}

function profileSummary(profile) {
  const axes = (profile?.axes || [])
    .filter((item) => item.share >= 0.5 && (item.coverage ?? 1) >= 0.8)
    .sort((left, right) => right.share - left.share)
    .slice(0, 4)
  if (!axes.length) return '参数分布较分散'
  return axes
    .map((item) => `${formatProfileAxis(item)}（${Math.round(item.share * 100)}%）`)
    .join(' + ')
}

function yearCellStyle(value) {
  if (value == null) return {}
  const alpha = 0.08 + Math.min(Math.abs(value) / maxAbsYear.value, 1) * 0.24
  return {
    backgroundColor: value >= 0
      ? `rgba(220, 38, 38, ${alpha})`
      : `rgba(22, 163, 74, ${alpha})`,
  }
}
</script>

<style scoped>
.compare-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  min-height: 0;
  overflow: auto;
  padding: 4px 2px;
}

.compare-head {
  align-items: flex-start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.compare-head h4 {
  margin: 0 0 4px;
}

.compare-head .muted {
  color: #64748b;
  font-size: 12px;
  margin: 0;
}

.compare-head .ok {
  color: #166534;
  font-weight: 600;
}

.compare-head .warn {
  color: #92400e;
  font-weight: 600;
}

.close-btn {
  background: #fff;
  border: 1px solid #0f6bdc;
  border-radius: 8px;
  color: #0f6bdc;
  cursor: pointer;
  padding: 7px 12px;
}

.compare-basis {
  color: #64748b;
  font-size: 11.5px;
  margin: 0;
}

.compare-warning {
  background: #fffbeb;
  border: 1px solid #f59e0b;
  border-radius: 8px;
  color: #92400e;
  font-size: 12px;
  line-height: 1.5;
  margin: 0;
  padding: 9px 12px;
}

.compare-note {
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 8px;
  color: #166534;
  font-size: 12px;
  line-height: 1.5;
  margin: 0;
  padding: 9px 12px;
}

.table-wrap {
  min-width: 0;
  overflow-x: auto;
}

.compare-table,
.year-table {
  border-collapse: collapse;
  font-size: 12px;
  min-width: 100%;
}

.compare-table th,
.compare-table td,
.year-table th,
.year-table td {
  border-bottom: 1px solid #eef2f7;
  padding: 7px 10px;
  text-align: right;
  white-space: nowrap;
}

.compare-table th,
.year-table th {
  background: #f8fafc;
  color: #334155;
  font-weight: 650;
  text-align: right;
}

.compare-table th:first-child,
.year-table th:first-child,
.compare-table td.metric-col,
.year-table td.metric-col {
  text-align: left;
}

.metric-col {
  background: #fff;
  color: #64748b;
  font-weight: 600;
  left: 0;
  min-width: 112px;
  position: sticky;
  z-index: 1;
}

.compare-table tbody tr:hover td,
.year-table tbody tr:hover td {
  background-color: #fcfdff;
}

.year-cell {
  font-variant-numeric: tabular-nums;
}

.cluster-section,
.deployment-section,
.distribution-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.recommendation-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.profile-grid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
}

.profile-card {
  background: #f8fafc;
  border: 1px solid #e6eaf0;
  border-radius: 8px;
  padding: 10px 12px;
}

.profile-card strong {
  color: #172033;
  font-size: 13px;
}

.profile-line {
  color: #334155;
  font-size: 12px;
  line-height: 1.55;
  margin: 6px 0 0;
}

.profile-label {
  border-radius: 3px;
  display: inline-block;
  font-size: 10.5px;
  font-weight: 700;
  margin-right: 6px;
  padding: 0 5px;
}

.profile-line.high .profile-label {
  background: #fee2e2;
  color: #991b1b;
}

.profile-line.low .profile-label {
  background: #dcfce7;
  color: #166534;
}

.profile-line em {
  color: #64748b;
  font-style: normal;
  margin-left: 6px;
}

.distribution-note {
  color: #94a3b8;
  font-size: 11px;
  line-height: 1.6;
  margin: 0;
}

.preset-cell {
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deployment-link {
  color: #0f6bdc;
  font-weight: 600;
  text-decoration: underline;
}

.deployment-note {
  color: #94a3b8;
  font-size: 11px;
  line-height: 1.6;
  margin: 0;
}

.badge.live {
  background: #dbeafe;
  color: #1d4ed8;
}

.badge.paper {
  background: #f1f5f9;
  color: #334155;
}

.cluster-error {
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  color: #991b1b;
  font-size: 12px;
  margin: 0;
  padding: 9px 12px;
}

.cluster-note {
  color: #94a3b8;
  font-size: 11px;
  line-height: 1.6;
  margin: 0;
}

.section-head {
  align-items: baseline;
  display: flex;
  gap: 10px;
  justify-content: space-between;
}

.section-head h5 {
  margin: 0;
}

.section-head .muted {
  color: #94a3b8;
  font-size: 11px;
}

.cohort-score {
  color: #0f6bdc;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.score-parts {
  color: #94a3b8;
  display: block;
  font-size: 10px;
  white-space: normal;
}

.badge {
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  padding: 1px 7px;
  white-space: nowrap;
}

.badge.oos {
  background: #dbeafe;
  color: #1d4ed8;
}

.badge.insample {
  background: #fef3c7;
  color: #92400e;
}

.badge.good {
  background: #dcfce7;
  color: #166534;
}

.badge.warning {
  background: #fef3c7;
  color: #92400e;
}

.badge.bad {
  background: #fee2e2;
  color: #991b1b;
}

.badge.muted {
  background: #f1f5f9;
  color: #64748b;
}

.pos {
  color: #dc2626;
  font-weight: 650;
}

.neg {
  color: #16a34a;
  font-weight: 650;
}

.mut {
  color: #94a3b8;
}

.rules-note {
  color: #94a3b8;
  font-size: 11px;
  line-height: 1.6;
  margin: 0;
}
</style>
