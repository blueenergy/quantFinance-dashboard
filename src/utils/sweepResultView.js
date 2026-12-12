import {
  SCORE_DIMENSION_FIELDS,
  SCORE_DIMENSION_LABELS,
  compositeScorePreset,
} from './scoreUtils'
import { formatRegimeRule, regimeRulesFromParams } from './regimeCash'

const SCORE_COLUMN_LABELS = Object.fromEntries(
  Object.entries(SCORE_DIMENSION_FIELDS).map(([dimension, column]) => [
    column,
    SCORE_DIMENSION_LABELS[dimension],
  ]),
)

export function scoreColumnLabel(column, params = {}) {
  const value = String(column || '').trim()
  if (!value) return '-'
  if (value === 'model_score') {
    return params.model_id ? `模型 ${params.model_id}` : '模型评分'
  }
  const growthCycle = value.match(/^growth_cycle_g(\d+)_c(\d+)_score$/)
  if (growthCycle) return `成长${growthCycle[1]}-动量${growthCycle[2]}`
  const preset = compositeScorePreset(value)
  if (preset) return preset.label
  if (SCORE_COLUMN_LABELS[value]) return `${SCORE_COLUMN_LABELS[value]}单维`
  return value
}

export function buildSignalQualityRows(signalQuality = {}, params = {}) {
  const rows = []
  for (const [column, horizons] of Object.entries(signalQuality || {})) {
    if (!horizons || typeof horizons !== 'object' || Array.isArray(horizons)) continue
    for (const [key, block] of Object.entries(horizons)) {
      if (!block || typeof block !== 'object' || Array.isArray(block)) continue
      const horizon = Number(String(key).replace(/^h/, ''))
      if (!Number.isFinite(horizon)) continue
      rows.push({
        scoreColumn: column,
        scoreLabel: scoreColumnLabel(column, params),
        horizon,
        icMean: block.ic_mean,
        icIr: block.ic_ir,
        positiveRatio: block.positive_ratio,
        tNonoverlap: block.t_nonoverlap,
        mde80: block.mde80,
        nNonoverlap: block.nonoverlap_observations,
        observations: block.observations,
      })
    }
  }
  return rows.sort(
    (a, b) => a.scoreLabel.localeCompare(b.scoreLabel) || a.horizon - b.horizon,
  )
}

const AXIS_REGISTRY = [
  { key: 'trailing_stop_pct', label: '浮动止盈', rowKey: 'trailing_stop_pct', paramKeys: ['trailing_stop_pcts', 'trailing_stop_pct'] },
  { key: 'path_gate', label: '路径闸门', rowKey: 'path_gate', paramKeys: ['path_gates'] },
  { key: 'regime_mode', label: '仓位模式', rowKey: 'regime_mode', paramKeys: ['regime_modes', 'regime_cash'] },
  { key: 'regime_rule', label: '择时规则', rowKey: 'regime_rule', paramKeys: ['regime_rules', 'regime_rule'] },
  { key: 'score_variant', label: 'Score', rowKey: 'score_variant', paramKeys: ['score_specs', 'growth_cycle_weights'] },
  { key: 'top_n', label: 'Top N', rowKey: 'top_n', paramKeys: ['top_n_values'] },
  { key: 'max_industry_weight', label: '行业上限', rowKey: 'max_industry_weight', paramKeys: ['active_caps'] },
  { key: 'rebalance_interval_days', label: '调仓间隔', rowKey: 'rebalance_interval_days', paramKeys: ['rebalance_interval_days'] },
  { key: 'volatility_variant', label: '波动率', rowKey: 'volatility_variant', paramKeys: ['volatility_modes', 'target_vols'] },
]

export function normalizeTrailingStopRatio(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return null
  const ratio = number > 1 ? number / 100 : number
  if (ratio <= 0 || ratio > 1) return null
  return ratio
}

export function normalizeAxisValue(key, value) {
  if (key === 'trailing_stop_pct') {
    return normalizeTrailingStopRatio(value)
  }
  if (key === 'top_n' || key === 'rebalance_interval_days') {
    const number = Number(value)
    return Number.isFinite(number) ? number : value
  }
  if (key === 'max_industry_weight') {
    const number = Number(value)
    return Number.isFinite(number) ? number : value
  }
  return value ?? null
}

export function parseTrailingStopFromComboKey(comboKey) {
  const match = String(comboKey || '').match(/__ts([^_]+)$/)
  if (!match) return undefined
  if (match[1] === 'off') return null
  const value = Number(match[1])
  return Number.isFinite(value) && value > 0 ? value : null
}

export function resolveComboTrailingStopPct({ meta, row, comboKey } = {}) {
  const fromMeta = normalizeAxisValue('trailing_stop_pct', meta?.trailing_stop_pct)
  if (fromMeta != null) return fromMeta
  const fromRow = normalizeAxisValue('trailing_stop_pct', row?.trailing_stop_pct)
  if (fromRow != null) return fromRow
  const fromKey = parseTrailingStopFromComboKey(comboKey)
  if (fromKey !== undefined) return fromKey
  return null
}

export function industryCapApplies(row) {
  if (!row) return true
  const mode = String(row.construction_mode || '').trim().toLowerCase()
  if (mode === 'industry_capped') return true
  if (mode === 'top_n' || mode === 'industry_neutral') return false
  const variant = String(row.variant || '').toLowerCase()
  if (variant.includes('active_cap')) return true
  if (variant.includes('topn') || variant.includes('neutral')) return false
  return true
}

export function formatAxisValue(key, value, row) {
  const normalized = normalizeAxisValue(key, value)
  if (key === 'trailing_stop_pct') {
    return normalized == null ? '关闭' : `${normalized * 100}%`
  }
  if (key === 'max_industry_weight') {
    if (!industryCapApplies(row)) return '无上限'
    if (normalized != null) return `${normalized * 100}%`
  }
  if (key === 'rebalance_interval_days' && normalized != null) {
    return `${normalized}d`
  }
  if (key === 'regime_mode') {
    if (normalized == null || normalized === '' || normalized === 'off') return '始终满仓'
    if (normalized === 'bull_g60_else_cash') return '非牛空仓'
    return String(normalized)
  }
  if (key === 'regime_rule') {
    const text = String(normalized || '').trim()
    return text ? formatRegimeRule(text) : '-'
  }
  if (normalized == null || normalized === '') return '-'
  return String(normalized)
}

function axisRowKey(axisKey) {
  const axis = AXIS_REGISTRY.find((item) => item.key === axisKey)
  return axis?.rowKey || axisKey
}

function valuesFromParams(params, axis) {
  for (const paramKey of axis.paramKeys) {
    const raw = params?.[paramKey]
    if (raw == null) continue
    if (paramKey === 'trailing_stop_pcts' && Array.isArray(raw)) {
      if (raw.length <= 1) return null
      return raw.map((item) => normalizeAxisValue(axis.key, item))
    }
    if (paramKey === 'trailing_stop_pct') {
      return [normalizeAxisValue(axis.key, raw)]
    }
    if (paramKey === 'regime_rules' && Array.isArray(raw) && raw.length > 1) {
      return regimeRulesFromParams({ regime_rules: raw })
    }
    if (paramKey === 'regime_modes' && Array.isArray(raw) && raw.length > 1) {
      return raw.map((item) => normalizeAxisValue(axis.key, item))
    }
    if (paramKey === 'regime_cash' && raw) {
      return ['bull_g60_else_cash']
    }
    if (Array.isArray(raw) && raw.length > 1) {
      return raw.map((item) => normalizeAxisValue(axis.key, item))
    }
  }
  return null
}

function valuesFromRows(rows, axis) {
  const seen = []
  for (const row of rows || []) {
    const value = normalizeAxisValue(axis.key, row?.[axis.rowKey])
    if (axis.key === 'regime_rule' && (value == null || value === '')) {
      continue
    }
    if (!seen.some((item) => axisValuesEqual(axis.key, item, value))) {
      seen.push(value)
    }
  }
  return seen.length > 1 ? seen : null
}

function mergeSweepAxes(storedAxes = [], inferredAxes = []) {
  const byKey = new Map()
  for (const axis of [...storedAxes, ...inferredAxes]) {
    const key = axis?.key
    if (!key) continue
    const prev = byKey.get(key)
    const mergedValues = []
    for (const value of [...(prev?.values || []), ...(axis.values || [])]) {
      if (!mergedValues.some((item) => axisValuesEqual(key, item, value))) {
        mergedValues.push(value)
      }
    }
    if (mergedValues.length <= 1) continue
    const def = AXIS_REGISTRY.find((item) => item.key === key)
    byKey.set(key, {
      key,
      label: axis.label || def?.label || key,
      rowKey: axis.rowKey || def?.rowKey || key,
      values: mergedValues,
    })
  }
  return AXIS_REGISTRY
    .map((def) => byKey.get(def.key))
    .filter(Boolean)
}

function axisValuesEqual(key, left, right) {
  return normalizeAxisValue(key, left) === normalizeAxisValue(key, right)
}

export function inferSweepAxes(params = {}, rows = []) {
  const axes = []
  for (const axis of AXIS_REGISTRY) {
    let values = valuesFromParams(params, axis)
    if (!values?.length) values = valuesFromRows(rows, axis)
    if (!values || values.length <= 1) continue
    axes.push({ key: axis.key, label: axis.label, rowKey: axis.rowKey, values })
  }
  return axes
}

function riskScore(row) {
  const score = Number(row?.risk_adjusted_score)
  return Number.isFinite(score) ? score : -1e18
}

export function sortRowsByRiskScore(rows = []) {
  return [...rows].sort((a, b) => riskScore(b) - riskScore(a))
}

export function computeFacetBest(rows = [], sweepAxes = []) {
  const ordered = sortRowsByRiskScore(rows)
  const facetBest = {}
  for (const axis of sweepAxes) {
    const bucket = []
    const rowKey = axis.rowKey || axis.key
    for (const value of axis.values || []) {
      const match = ordered.find((row) => axisValuesEqual(axis.key, row?.[rowKey], value))
      if (match) {
        bucket.push({
          value,
          label: formatAxisValue(axis.key, value, match),
          row: match,
        })
      }
    }
    if (bucket.length) facetBest[axis.key] = bucket
  }
  return facetBest
}

export function buildSweepResultView(resultDetail, jobParams = {}) {
  const rows = resultDetail?.rows || []
  const params = { ...(resultDetail?.params || {}), ...(jobParams?.params || jobParams || {}) }
  const stored = resultDetail?.sweep_view
  const inferredAxes = inferSweepAxes(params, rows)
  const mergedAxes = mergeSweepAxes(stored?.sweep_axes || [], inferredAxes)
  let sweepAxes = mergedAxes.length ? mergedAxes : inferredAxes
  const cashRowRules = new Set(
    rows
      .filter((row) => String(row?.regime_mode || '') === 'bull_g60_else_cash')
      .map((row) => String(row?.regime_rule || '').trim())
      .filter(Boolean),
  )
  const expectedRules = regimeRulesFromParams(params)
  if (expectedRules.length > 1 && cashRowRules.size < expectedRules.length) {
    sweepAxes = sweepAxes.filter((axis) => axis.key !== 'regime_rule')
  }
  const sortedRows = sortRowsByRiskScore(rows)
  return {
    ...(stored || {}),
    sweep_axes: sweepAxes,
    fixed_params: stored?.fixed_params || params,
    metric_keys: stored?.metric_keys || [
      'cumulative_return',
      'annualized_return',
      'index_excess_cumulative_return',
      'sharpe',
      'max_drawdown',
      'average_turnover',
      'average_exposure',
      'risk_adjusted_score',
    ],
    row_count: Number(resultDetail?.row_count_total || rows.length),
    facet_best: computeFacetBest(rows, sweepAxes),
    global_best_row: sortedRows[0] || null,
  }
}

export function rowMatchesAxis(row, axisKey, axisValue) {
  return axisValuesEqual(axisKey, row?.[axisRowKey(axisKey)], axisValue)
}

/** Same research result row, tolerant of the preview/full-artifact copies. */
export function sameResultRow(row, selected) {
  if (!row || !selected) return false
  if (row === selected) return true
  const rowKey = String(row.combo_key || '')
  const selectedKey = String(selected.combo_key || '')
  // When both sides carry combo keys, trust them: the field fallback below is
  // intentionally loose (variant/top_n/trailing) and would match the first
  // row sharing those fields, not necessarily the same combo.
  if (rowKey && selectedKey) return rowKey === selectedKey
  const fieldMatch = row.top_n === selected.top_n
    && row.variant === selected.variant
    && row.score_variant === selected.score_variant
    && rowMatchesAxis(row, 'trailing_stop_pct', selected.trailing_stop_pct)
  if (!fieldMatch) return false
  const rowReturn = Number(row.cumulative_return)
  const selectedReturn = Number(selected.cumulative_return)
  if (Number.isFinite(rowReturn) && Number.isFinite(selectedReturn)) {
    return Math.abs(rowReturn - selectedReturn) < 1e-9
  }
  return true
}

/**
 * Locate the research row that produced a portfolio preset.
 * Prefer combo_key; activation presets often have no combo_key, so fall back to
 * the exact cumulative_return recorded in their backtest_summary snapshot.
 */
export function matchResearchRow(rows, { comboKey = '', rowMetric = null } = {}) {
  const list = Array.isArray(rows) ? rows : []
  const key = String(comboKey || '').trim()
  if (key) {
    const byKey = list.find((row) => String(row?.combo_key || '') === key)
    if (byKey) return byKey
  }
  if (rowMetric != null && String(rowMetric).trim() !== '') {
    const target = Number(rowMetric)
    if (Number.isFinite(target)) {
      return list.find((row) => {
        const value = Number(row?.cumulative_return)
        return Number.isFinite(value) && Math.abs(value - target) < 1e-9
      }) || null
    }
  }
  return null
}

export function filterRowsByFacet(rows, axisKey, axisValue) {
  if (axisKey == null || axisValue === undefined) return rows
  return sortRowsByRiskScore(rows.filter((row) => rowMatchesAxis(row, axisKey, axisValue)))
}

export function filterRowsBySelections(rows, selections = {}) {
  return rows.filter((row) =>
    Object.entries(selections).every(([axisKey, values]) => {
      if (!values?.length) return true
      return values.some((value) => rowMatchesAxis(row, axisKey, value))
    }))
}

export function paginateRows(rows, page = 1, pageSize = 50) {
  const safePage = Math.max(1, Number(page) || 1)
  const safeSize = Math.max(1, Number(pageSize) || 50)
  const start = (safePage - 1) * safeSize
  return {
    page: safePage,
    pageSize: safeSize,
    total: rows.length,
    items: rows.slice(start, start + safeSize),
    totalPages: Math.max(1, Math.ceil(rows.length / safeSize)),
  }
}

export function experimentSummary(sweepView) {
  const axes = sweepView?.sweep_axes || []
  if (!axes.length) return ''
  const parts = axes.map((axis) => `${axis.values?.length || 0} ${axis.label}`)
  const comboCount = sweepView?.row_count || 0
  return `${parts.join(' × ')} = ${comboCount} 组合`
}

export function buildCandidateConfigFromRow(row, job = {}, params = {}) {
  const universe = String(params.universe_index || job.universe_index || 'csi1000')
  const topN = Number(row?.top_n || params.top_n_values?.[0] || 10)
  const selectionMode = row?.selection_mode || params.selection_mode || 'fixed_top_n'
  const thresholdLookbackDays = Number(
    row?.threshold_lookback_days ?? params.threshold_lookback_days ?? 10,
  )
  const maxPositions = Number(row?.max_positions ?? params.max_positions ?? 20)
  const rebalanceDays = Number(row?.rebalance_interval_days || params.horizon || 20)
  const scoreVariant = String(row?.score_variant || params.score_column || 'score')
  const scoreColumn = row?.score_column || params.score_column || 'composite_growth_cycle_score'
  const compositePreset = compositeScorePreset(scoreColumn)
  const displayScoreWeights = row?.score_weights || (
    compositePreset
      ? Object.fromEntries(
          Object.entries(compositePreset.weights).map(([dimension, weight]) => [dimension, Number(weight) / 100]),
        )
      : undefined
  )
  const variant = String(row?.variant || 'top_n')
  const slug = (value) => String(value || '').replace(/[^0-9A-Za-z]+/g, '_').slice(0, 40)
  const presetId = `research_${slug(universe)}_${slug(scoreVariant)}_${slug(variant)}_top${topN}_${rebalanceDays}d_${String(job.job_id || '').slice(0, 8)}`
  const legacyMatch = scoreVariant.match(/^growth_cycle_g(\d+)_c(\d+)$/)
  const legacyTotal = legacyMatch ? Number(legacyMatch[1]) + Number(legacyMatch[2]) : 0
  const growthWeight = row?.growth_weight ?? (
    legacyTotal > 0 ? Number(legacyMatch[1]) / legacyTotal : undefined
  )
  const cycleWeight = row?.cycle_weight ?? (
    legacyTotal > 0 ? Number(legacyMatch[2]) / legacyTotal : undefined
  )
  const scoreType = row?.score_weights
    ? 'weighted_score'
    : growthWeight != null && cycleWeight != null
      ? 'growth_cycle_weighted'
      : 'score_column'
  return {
    preset_id: presetId,
    strategy_template_id: 'growth_cycle_index_enhanced',
    name: `${universe.toUpperCase()} ${scoreVariant} ${variant} Top${topN} ${rebalanceDays}d`,
    universe_index: universe,
    index_benchmark_symbol: params.index_benchmark_symbol || row?.index_benchmark_symbol || '000852.SH',
    score_type: scoreType,
    score_column: scoreColumn,
    growth_weight: growthWeight,
    cycle_weight: cycleWeight,
    score_weights: displayScoreWeights,
    score_preset_label: compositePreset?.label,
    score_preset_description: compositePreset?.description,
    selection_mode: selectionMode,
    threshold_lookback_days: thresholdLookbackDays,
    max_positions: maxPositions,
    top_n: topN,
    rebalance_days: rebalanceDays,
    construction_mode: row?.construction_mode || 'top_n',
    max_industry_weight: row?.max_industry_weight,
    lot_size: Number(params.lot_size || 100),
    transaction_cost: Number(params.transaction_cost ?? 0.001),
    buy_commission_rate: params.buy_commission_rate,
    sell_commission_rate: params.sell_commission_rate,
    min_commission: params.min_commission,
    stamp_tax_rate: params.stamp_tax_rate,
    transfer_fee_rate: params.transfer_fee_rate,
    execution_price: params.execution_price || 'next_open',
    cash_buffer: Number(params.cash_buffer ?? 0.03),
    initial_capital: Number(params.initial_capital ?? 1_000_000),
    trailing_stop_pct: normalizeTrailingStopRatio(row?.trailing_stop_pct ?? params.trailing_stop_pct ?? null),
    candidate_pool_enabled: params.candidate_pool_enabled !== false,
    status: 'draft',
    version: 1,
  }
}
