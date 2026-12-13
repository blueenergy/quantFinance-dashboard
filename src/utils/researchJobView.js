import { compactDate, jobWeightLabel, parseJobDate } from './portfolioResearchView'

const FAMILY_LABELS = {
  model_score: '模型评分',
  growth_cycle: '成长周期',
  weighted_score: '加权评分',
}

export const RESEARCH_VERDICT_RULES = {
  minExcessIr: 0.3,
  maxDrawdown: -0.35,
  minPositiveYearRatio: 0.6,
}

const SCORE_PARTS = [
  { key: 'annualizedExcess', label: '年化超额', weight: 35, higherBetter: true },
  { key: 'indexInformationRatio', label: '超额 IR', weight: 15, higherBetter: true },
  { key: 'maxDrawdown', label: '最大回撤', weight: 20, higherBetter: true },
  { key: 'positiveYearRatio', label: '年度一致性', weight: 10, higherBetter: true },
  { key: 'averageTurnover', label: '换手', weight: 10, higherBetter: false },
  { key: 'evidenceTier', label: '证据等级', weight: 10, higherBetter: true },
]

function paramsOf(job) {
  return job?.params || {}
}

function finiteNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function scoreDescriptor(params) {
  const modelId = String(params.model_id || '').trim()
  if (modelId) {
    const kind = String(params.prediction_kind || '').trim()
    const setId = String(params.prediction_set_id || '').trim()
    return `model:${modelId}|${kind}|${setId}`
  }
  if (Array.isArray(params.score_specs) && params.score_specs.length) {
    return `specs:${JSON.stringify(params.score_specs)}`
  }
  const weights = params.growth_cycle_weights
  if (Array.isArray(weights) && weights.length) return `gc:${weights.join(',')}`
  if (typeof weights === 'string' && weights.trim()) return `gc:${weights.trim()}`
  const column = String(params.score_column || '').trim()
  return column ? `col:${column}` : 'default'
}

function scoreLabel(job) {
  const params = paramsOf(job)
  const modelId = String(params.model_id || '').trim()
  if (modelId) return modelId
  return jobWeightLabel(job)
    || String(params.score_column || '').trim()
    || '通用评分'
}

function familyLabel(job) {
  const family = String(job?.strategy_family || '').trim()
  return FAMILY_LABELS[family] || family || '其他研究'
}

/**
 * Stable signature of a research family: same family + universe + benchmark +
 * score construction. Job windows and swept axes stay inside the group; the
 * comparison view flags differing windows, and the group header shows the
 * window range.
 *
 * @param {object|null|undefined} job
 */
export function researchFamilyKey(job) {
  const params = paramsOf(job)
  return JSON.stringify([
    String(job?.strategy_family || ''),
    String(params.universe_index || job?.universe_index || ''),
    String(params.index_benchmark_symbol || ''),
    scoreDescriptor(params),
  ])
}

/**
 * Data-quality marker for a research job. The backend returns
 * ``data_quality``; legacy invalid-hfq jobs are also recognised by the manual
 * ``[invalid-...]`` name prefix.
 *
 * @param {object|null|undefined} job
 */
export function jobDataQuality(job) {
  const explicit = job?.data_quality || paramsOf(job).data_quality
  if (explicit && typeof explicit === 'object' && explicit.status) return explicit
  if (typeof explicit === 'string' && explicit.trim()) {
    const value = explicit.trim().toLowerCase()
    return {
      status: value.startsWith('invalid') ? 'invalid' : 'valid',
      reason: value.startsWith('invalid') ? value : null,
      label: explicit.trim(),
    }
  }
  const name = String(job?.name || '').trim()
  const lower = name.toLowerCase()
  if (lower.startsWith('[invalid-hfq]')) {
    return { status: 'invalid', reason: 'invalid_hfq', label: 'invalid-hfq' }
  }
  if (lower.startsWith('[invalid-')) {
    const closing = name.indexOf(']')
    const label = closing > 1 ? name.slice(1, closing) : name.slice(1).trim()
    return {
      status: 'invalid',
      reason: label.replaceAll('-', '_').toLowerCase(),
      label,
    }
  }
  return { status: 'valid', reason: null, label: null }
}

/** @param {object|null|undefined} job */
export function isInvalidResearchJob(job) {
  return jobDataQuality(job).status === 'invalid'
}

/** @param {object|null|undefined} job */
export function researchFamilyLabel(job) {
  const params = paramsOf(job)
  const universe = String(params.universe_index || job?.universe_index || '-')
  return [familyLabel(job), universe, scoreLabel(job)].join(' · ')
}

/** @param {object|null|undefined} job */
export function jobMetrics(job) {
  const best = job?.best_row || {}
  const annualized = finiteNumber(best.annualized_return)
  const benchmarkAnnualized = finiteNumber(best.annualized_index_benchmark_return)
  const annualizedExcess = annualized != null && benchmarkAnnualized != null
    ? annualized - benchmarkAnnualized
    : null

  const yearlyExcess = {}
  if (best.yearly_index_excess && typeof best.yearly_index_excess === 'object') {
    for (const [year, value] of Object.entries(best.yearly_index_excess)) {
      const number = finiteNumber(value)
      if (number != null) yearlyExcess[year] = number
    }
  }
  const yearlyValues = Object.values(yearlyExcess)
  const positiveYearRatio = yearlyValues.length
    ? yearlyValues.filter((value) => value > 0).length / yearlyValues.length
    : null
  let worstYear = null
  for (const [year, value] of Object.entries(yearlyExcess)) {
    if (worstYear == null || value < worstYear.value) worstYear = { year, value }
  }

  return {
    hasResult: Boolean(job?.result_id && job?.best_row),
    annualizedExcess,
    indexExcess: finiteNumber(best.index_excess_cumulative_return),
    indexInformationRatio: finiteNumber(
      best.index_information_ratio ?? best.information_ratio,
    ),
    maxDrawdown: finiteNumber(best.max_drawdown),
    calmar: finiteNumber(best.calmar),
    sharpe: finiteNumber(best.sharpe),
    averageTurnover: finiteNumber(best.average_turnover),
    averageExposure: finiteNumber(best.average_exposure),
    periods: finiteNumber(best.periods),
    spanYears: finiteNumber(best.span_years),
    yearlyExcess,
    positiveYearRatio,
    worstYear,
    rowCountTotal: finiteNumber(job?.row_count_total),
    riskAdjustedScore: finiteNumber(best.risk_adjusted_score),
  }
}

/**
 * Evidence tier inferred from model id / job name. This is deliberately
 * conservative and marked inferred until the job params carry an explicit
 * evaluation protocol.
 *
 * @param {object|null|undefined} job
 */
export function jobEvidence(job) {
  const params = paramsOf(job)
  const declared = String(params.evaluation_protocol || '').trim().toLowerCase()
  if (declared === 'oos_holdout') {
    return { tier: 2, label: '样本外（声明）', inferred: false, protocol: declared }
  }
  if (declared === 'walk_forward') {
    return { tier: 2, label: '走查（声明）', inferred: false, protocol: declared }
  }
  if (declared === 'in_sample') {
    return { tier: 0, label: '样本内（声明）', inferred: false, protocol: declared }
  }

  // Legacy jobs have no declared protocol; keep the conservative name/model
  // inference and mark it inferred in the UI.
  const haystack = [
    String(params.model_id || ''),
    String(job?.name || ''),
  ].join(' ').toLowerCase()
  if (/walk[-_ ]?forward|\bwf\b|wf[-_]/.test(haystack)) {
    return { tier: 2, label: '样本外/走查', inferred: true }
  }
  if (/\boos\b|\boos\d|out[-_ ]?of[-_ ]?sample/.test(haystack)) {
    return { tier: 2, label: '样本外', inferred: true }
  }
  return { tier: 0, label: '样本内', inferred: true }
}

function comparisonSignature(job) {
  const params = paramsOf(job)
  return {
    universe: String(params.universe_index || job?.universe_index || ''),
    benchmark: String(params.index_benchmark_symbol || ''),
    startDate: String(params.start_date || job?.start_date || ''),
    endDate: String(params.end_date || job?.end_date || ''),
    transactionCost: String(params.transaction_cost ?? ''),
    cashBuffer: String(params.cash_buffer ?? ''),
  }
}

/**
 * Strict comparability for scoring: same universe, benchmark, evaluation
 * window, transaction cost and cash buffer. Raw metrics can still be shown
 * side by side when this fails; they just cannot be ranked.
 *
 * @param {Array<object>} jobs
 */
export function researchComparability(jobs) {
  const rows = Array.isArray(jobs) ? jobs : []
  if (rows.length < 2) return { comparable: false, reasons: ['至少选择 2 个任务'] }
  const first = comparisonSignature(rows[0])
  const reasons = new Set()
  const invalidCount = rows.filter(isInvalidResearchJob).length
  if (invalidCount) reasons.add(`包含 ${invalidCount} 个数据无效任务`)
  const studyKeys = rows.map((job) => String(job.study_key || '')).filter(Boolean)
  if (
    studyKeys.length === rows.length
    && studyKeys.length >= 2
    && new Set(studyKeys).size === 1
  ) {
    reasons.add('同一研究（rerun/延长窗口），不是独立证据')
  }
  for (const job of rows.slice(1)) {
    const current = comparisonSignature(job)
    if (current.universe !== first.universe) {
      reasons.add(`universe 不同（${current.universe || '-'} vs ${first.universe || '-'}）`)
    }
    if (current.benchmark !== first.benchmark) {
      reasons.add(`benchmark 不同（${current.benchmark || '-'} vs ${first.benchmark || '-'}）`)
    }
    if (current.startDate !== first.startDate) {
      reasons.add(`起始日不同（${current.startDate || '-'} vs ${first.startDate || '-'}）`)
    }
    if (current.endDate !== first.endDate) {
      reasons.add(`结束日不同（${current.endDate || '-'} vs ${first.endDate || '-'}）`)
    }
    if (current.transactionCost !== first.transactionCost) {
      reasons.add('交易成本口径不同')
    }
    if (current.cashBuffer !== first.cashBuffer) {
      reasons.add('cash buffer 不同')
    }
  }
  return { comparable: reasons.size === 0, reasons: [...reasons] }
}

/**
 * Rule-based deploy verdict. In-sample jobs are deliberately never marked as
 * deploy candidates; they can still be compared, but need OOS / walk-forward
 * evidence before promotion. When a cluster scorecard is supplied, a lone or
 * unstable parameter cluster also downgrades the verdict to observation.
 *
 * @param {object} job
 * @param {{ comparable?: boolean, scorecard?: object|null }} [options]
 */
export function researchVerdict(job, { comparable = true, scorecard = null } = {}) {
  const metrics = jobMetrics(job)
  const evidence = jobEvidence(job)
  const quality = jobDataQuality(job)
  if (quality.status === 'invalid') {
    return {
      label: '数据无效',
      tone: 'bad',
      reasons: [`任务标记 ${quality.label || quality.reason}`],
    }
  }
  if (!metrics.hasResult) {
    return { label: '无结果', tone: 'muted', reasons: ['任务尚未产出结果'] }
  }
  if (!comparable) {
    return { label: '不可比', tone: 'warning', reasons: ['所选任务的窗口/基准不一致'] }
  }
  if (evidence.tier < 2) {
    return { label: '仅观察', tone: 'muted', reasons: ['样本内结果，未经过样本外/走查'] }
  }

  const cluster = scorecard?.cluster
  const usingCluster = cluster != null
  const effective = usingCluster
    ? {
        ...metrics,
        annualizedExcess: cluster.annualized_excess_median ?? metrics.annualizedExcess,
        indexInformationRatio: cluster.ir_median ?? metrics.indexInformationRatio,
        maxDrawdown: cluster.mdd_median ?? metrics.maxDrawdown,
      }
    : metrics

  const reasons = []
  const sourceSuffix = (key) => {
    if (!usingCluster) return ''
    if (key === 'annualizedExcess' && cluster.annualized_excess_median != null) return '（簇中位）'
    if (key === 'indexInformationRatio' && cluster.ir_median != null) return '（簇中位）'
    if (key === 'maxDrawdown' && cluster.mdd_median != null) return '（簇中位）'
    return ''
  }
  if (effective.annualizedExcess == null) reasons.push('缺少年化超额')
  else if (effective.annualizedExcess <= 0) {
    reasons.push(`年化超额 ≤ 0${sourceSuffix('annualizedExcess')}`)
  }
  if (effective.indexInformationRatio != null
    && effective.indexInformationRatio <= RESEARCH_VERDICT_RULES.minExcessIr) {
    reasons.push(`超额 IR ≤ ${RESEARCH_VERDICT_RULES.minExcessIr}${sourceSuffix('indexInformationRatio')}`)
  }
  if (effective.maxDrawdown != null
    && effective.maxDrawdown < RESEARCH_VERDICT_RULES.maxDrawdown) {
    reasons.push(`最大回撤 < ${RESEARCH_VERDICT_RULES.maxDrawdown * 100}%${sourceSuffix('maxDrawdown')}`)
  }
  if (metrics.positiveYearRatio != null
    && metrics.positiveYearRatio < RESEARCH_VERDICT_RULES.minPositiveYearRatio) {
    reasons.push(`正收益年占比 < ${RESEARCH_VERDICT_RULES.minPositiveYearRatio * 100}%`)
  }

  if (cluster) {
    if (cluster.size != null && cluster.size < 3) reasons.push('簇样本 < 3')
    if (cluster.excess_median != null && cluster.excess_median <= 0) {
      reasons.push('簇中位累计超额 ≤ 0')
    }
    if (cluster.excess_positive_ratio != null && cluster.excess_positive_ratio < 0.6) {
      reasons.push('簇内正超额占比 < 60%')
    }
  }

  if (reasons.length) {
    return {
      label: effective.annualizedExcess != null && effective.annualizedExcess <= 0
        ? '不通过'
        : '观察',
      tone: effective.annualizedExcess != null && effective.annualizedExcess <= 0 ? 'bad' : 'warning',
      reasons,
    }
  }
  return {
    label: '可部署候选',
    tone: 'good',
    reasons: [
      usingCluster
        ? '簇中位年化超额/IR/回撤 + 年度一致性通过'
        : '样本外证据 + 超额/回撤/年度一致性通过',
    ],
  }
}

function percentile(value, values, higherBetter) {
  if (value == null) return null
  const sample = values.filter((item) => item != null)
  if (sample.length < 2) return null
  const below = sample.filter((item) => item < value).length
  const equal = sample.filter((item) => item === value).length
  const rank = below + (equal - 1) / 2
  const pct = (rank / (sample.length - 1)) * 100
  return higherBetter ? pct : 100 - pct
}

/**
 * Cohort-local scorecard. Only meaningful when the jobs are comparable; it is
 * intentionally not a global cross-universe ranking.
 *
 * @param {Array<object>} jobs
 */
export function buildCohortScorecards(jobs) {
  const rows = Array.isArray(jobs) ? jobs : []
  if (rows.length < 2) return []
  const metricsByJob = new Map(rows.map((job) => [job, jobMetrics(job)]))
  const evidenceByJob = new Map(rows.map((job) => [job, jobEvidence(job)]))
  const valuesByPart = new Map()
  for (const part of SCORE_PARTS) {
    const values = rows.map((job) => {
      if (part.key === 'evidenceTier') return evidenceByJob.get(job).tier
      return metricsByJob.get(job)[part.key]
    })
    valuesByPart.set(part.key, values)
  }

  return rows.map((job) => {
    const metrics = metricsByJob.get(job)
    const evidence = evidenceByJob.get(job)
    const parts = SCORE_PARTS.map((part) => {
      const raw = part.key === 'evidenceTier' ? evidence.tier : metrics[part.key]
      const pct = percentile(raw, valuesByPart.get(part.key), part.higherBetter)
      return {
        key: part.key,
        label: part.label,
        weight: part.weight,
        value: raw,
        percentile: pct,
      }
    })
    const available = parts.filter((part) => part.percentile != null)
    const scoreable = metrics.hasResult && metrics.annualizedExcess != null
    const weightSum = available.reduce((sum, part) => sum + part.weight, 0)
    const score = scoreable && weightSum
      ? available.reduce((sum, part) => sum + part.percentile * part.weight, 0) / weightSum
      : null
    return { job, score, parts }
  })
}

/**
 * Group jobs into research families. Groups sort by the newest job; jobs
 * inside a group sort newest first.
 *
 * @param {Array<object>} jobs
 */
export function groupResearchJobs(jobs) {
  const rows = Array.isArray(jobs) ? jobs : []
  const groups = new Map()
  for (const job of rows) {
    const key = researchFamilyKey(job)
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: researchFamilyLabel(job),
        jobs: [],
      })
    }
    groups.get(key).jobs.push(job)
  }

  const result = [...groups.values()].map((group) => {
    group.jobs.sort(compareByCreatedDesc)
    group.count = group.jobs.length
    const validJobs = group.jobs.filter((job) => !isInvalidResearchJob(job))
    group.invalidCount = group.jobs.length - validJobs.length
    group.latestMs = parseJobDate(group.jobs[0]?.created_at)?.getTime() || 0
    group.bestAnnualizedExcess = maxMetric(validJobs, (job) => jobMetrics(job).annualizedExcess)
    const mddValues = validJobs
      .map((job) => jobMetrics(job).maxDrawdown)
      .filter((value) => value != null)
    group.bestDrawdown = mddValues.length ? Math.max(...mddValues) : null
    group.worstDrawdown = mddValues.length ? Math.min(...mddValues) : null
    group.publishedCount = group.jobs.filter((job) => job.published_preset_id).length
    group.runningCount = group.jobs.filter((job) => job.status === 'running').length
    const startDates = group.jobs
      .map((job) => paramsOf(job).start_date || job.start_date)
      .filter(Boolean)
    const endDates = group.jobs
      .map((job) => paramsOf(job).end_date || job.end_date)
      .filter(Boolean)
    group.startDate = startDates.sort()[0] || ''
    group.endDate = endDates.sort().at(-1) || ''
    return group
  })
  result.sort((left, right) => right.latestMs - left.latestMs)
  return result
}

export function compareByCreatedDesc(left, right) {
  const leftMs = parseJobDate(left?.created_at)?.getTime() || 0
  const rightMs = parseJobDate(right?.created_at)?.getTime() || 0
  return rightMs - leftMs
}

function maxMetric(jobs, getter) {
  let best = null
  for (const job of jobs) {
    const value = getter(job)
    if (value != null && (best == null || value > best)) best = value
  }
  return best
}

/** @param {object|null|undefined} job */
export function jobWindowLabel(job) {
  const params = paramsOf(job)
  const start = params.start_date || job?.start_date
  const end = params.end_date || job?.end_date
  return `${compactDate(start)} → ${compactDate(end)}`
}
