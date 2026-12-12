import { describe, expect, it } from 'vitest'
import {
  buildCandidateConfigFromRow,
  buildSignalQualityRows,
  buildSweepResultView,
  experimentSummary,
  filterRowsByFacet,
  formatAxisValue,
  inferSweepAxes,
  matchResearchRow,
  paginateRows,
  parseTrailingStopFromComboKey,
  resolveComboTrailingStopPct,
  sameResultRow,
  scoreColumnLabel,
} from '../sweepResultView'

const sampleRows = [
  { score_variant: 'g30_c70', variant: 'topn', top_n: 10, trailing_stop_pct: null, risk_adjusted_score: 0.8 },
  { score_variant: 'g30_c70', variant: 'topn', top_n: 10, trailing_stop_pct: 0.1, risk_adjusted_score: 0.6 },
  { score_variant: 'g30_c70', variant: 'topn', top_n: 10, trailing_stop_pct: 0.15, risk_adjusted_score: 0.7 },
]

describe('sweepResultView', () => {
  it('matches the preset row by combo key or exact cumulative return', () => {
    const rows = [
      {
        combo_key: 'best-combo',
        top_n: 10,
        variant: 'growth_cycle_neutral',
        score_variant: 'model_score',
        trailing_stop_pct: null,
        cumulative_return: 0.779,
      },
      {
        combo_key: null,
        top_n: 20,
        variant: 'growth_cycle_neutral',
        score_variant: 'model_score',
        trailing_stop_pct: null,
        cumulative_return: 0.3684,
      },
    ]

    expect(matchResearchRow(rows, { comboKey: 'best-combo' })).toBe(rows[0])
    expect(matchResearchRow(rows, { rowMetric: '0.3684' })).toBe(rows[1])
    expect(matchResearchRow(rows, { rowMetric: 0.4 })).toBeNull()
    expect(matchResearchRow(rows, {})).toBeNull()
  })

  it('identifies the same result row across preview and full-artifact copies', () => {
    const selected = {
      combo_key: 'combo-a',
      top_n: 20,
      variant: 'growth_cycle_neutral',
      score_variant: 'model_score',
      trailing_stop_pct: null,
    }

    expect(sameResultRow({ ...selected, cumulative_return: 0.1 }, selected)).toBe(true)
    expect(
      sameResultRow(
        { ...selected, combo_key: null, top_n: 10 },
        { ...selected, combo_key: null },
      ),
    ).toBe(false)
    expect(
      sameResultRow(
        { ...selected, combo_key: null, top_n: 20 },
        { ...selected, combo_key: null },
      ),
    ).toBe(true)
  })

  it('infers trailing stop axis from params', () => {
    const axes = inferSweepAxes({ trailing_stop_pcts: [0, 0.1, 0.15] }, sampleRows)
    expect(axes[0].key).toBe('trailing_stop_pct')
    expect(axes[0].values).toHaveLength(3)
  })

  it('infers regime rule axis from job params and row labels', () => {
    const rows = [
      { regime_mode: 'bull_g60_else_cash', regime_rule: 'k_slow_anchor', risk_adjusted_score: 0.5 },
      { regime_mode: 'bull_g60_else_cash', regime_rule: 'k_slow_anchor_with_vol_and_atr', risk_adjusted_score: 0.6 },
    ]
    const axes = inferSweepAxes(
      { regime_rules: ['k_slow_anchor', 'k_slow_anchor_with_vol_and_atr'] },
      rows,
    )
    const ruleAxis = axes.find((axis) => axis.key === 'regime_rule')
    expect(ruleAxis?.values).toHaveLength(2)
    expect(formatAxisValue('regime_rule', 'k_slow_anchor')).toContain('价格K交叉')
  })

  it('builds facet best from rows when sweep_view missing', () => {
    const view = buildSweepResultView({ rows: sampleRows }, { trailing_stop_pcts: [0, 0.1, 0.15] })
    expect(view.facet_best.trailing_stop_pct).toHaveLength(3)
    expect(experimentSummary(view)).toContain('组合')
  })

  it('filters rows by facet value', () => {
    const filtered = filterRowsByFacet(sampleRows, 'trailing_stop_pct', 0.15)
    expect(filtered).toHaveLength(1)
    expect(filtered[0].risk_adjusted_score).toBe(0.7)
  })

  it('filters rows when trailing stop is disabled (null facet value)', () => {
    const rows = [
      { score_variant: 'g30_c70', variant: 'topn', top_n: 10, trailing_stop_pct: null, risk_adjusted_score: 0.8 },
      { score_variant: 'g30_c70', variant: 'topn', top_n: 10, trailing_stop_pct: 0, risk_adjusted_score: 0.75 },
      { score_variant: 'g30_c70', variant: 'topn', top_n: 10, trailing_stop_pct: 0.1, risk_adjusted_score: 0.6 },
    ]
    const filtered = filterRowsByFacet(rows, 'trailing_stop_pct', null)
    expect(filtered).toHaveLength(2)
    expect(filtered.every((row) => row.trailing_stop_pct == null || row.trailing_stop_pct === 0)).toBe(true)
  })

  it('paginates rows with visible total', () => {
    const page = paginateRows(sampleRows, 1, 2)
    expect(page.items).toHaveLength(2)
    expect(page.total).toBe(3)
    expect(page.totalPages).toBe(2)
  })

  it('builds candidate config from selected row', () => {
    const candidate = buildCandidateConfigFromRow(sampleRows[2], { job_id: 'job-1' }, {
      universe_index: 'csi1000',
      selection_mode: 'dynamic_score_threshold',
      threshold_lookback_days: 15,
      max_positions: 30,
    })
    expect(candidate.trailing_stop_pct).toBe(0.15)
    expect(candidate.top_n).toBe(10)
    expect(candidate).toMatchObject({
      selection_mode: 'dynamic_score_threshold',
      threshold_lookback_days: 15,
      max_positions: 30,
    })
  })

  it('expands predefined composite scores into display weights', () => {
    const candidate = buildCandidateConfigFromRow(
      {
        score_column: 'composite_value_oriented_score',
        score_variant: 'composite_value_oriented_score',
        top_n: 10,
      },
      { job_id: 'job-1' },
      { universe_index: 'csi1000' },
    )
    expect(candidate.score_type).toBe('score_column')
    expect(candidate.score_preset_label).toBe('价值导向')
    expect(candidate.score_weights).toMatchObject({
      fundamental: 0.3,
      value: 0.3,
      growth: 0.15,
    })
  })

  it('normalizes legacy percent-point trailing stop values for display', () => {
    expect(formatAxisValue('trailing_stop_pct', 10)).toBe('10%')
    expect(formatAxisValue('trailing_stop_pct', 0.1)).toBe('10%')
  })

  it('hides placeholder industry cap for top_n construction', () => {
    expect(formatAxisValue('max_industry_weight', 0.3)).toBe('30%')
    expect(formatAxisValue('max_industry_weight', 0.3, {
      construction_mode: 'top_n',
      variant: 'growth_cycle_topn',
    })).toBe('无上限')
    expect(formatAxisValue('max_industry_weight', 0.2, {
      construction_mode: 'industry_capped',
      variant: 'growth_cycle_active_cap20',
    })).toBe('20%')
  })

  it('normalizes legacy percent-point trailing stop in candidate config', () => {
    const row = { ...sampleRows[2], trailing_stop_pct: 15 }
    const candidate = buildCandidateConfigFromRow(row, { job_id: 'job-1' }, { universe_index: 'csi1000' })
    expect(candidate.trailing_stop_pct).toBe(0.15)
  })

  it('parses trailing stop from combo key suffix', () => {
    expect(parseTrailingStopFromComboKey('foo__ts0.2')).toBe(0.2)
    expect(parseTrailingStopFromComboKey('foo__tsoff')).toBeNull()
    expect(parseTrailingStopFromComboKey('foo__rb10')).toBeUndefined()
  })

  it('resolves combo trailing stop from meta, row, then combo key', () => {
    expect(resolveComboTrailingStopPct({
      meta: { trailing_stop_pct: 0.15 },
      row: { trailing_stop_pct: 0.2 },
      comboKey: 'foo__ts0.1',
    })).toBe(0.15)
    expect(resolveComboTrailingStopPct({
      row: { trailing_stop_pct: 0.2 },
      comboKey: 'foo__ts0.1',
    })).toBe(0.2)
    expect(resolveComboTrailingStopPct({
      comboKey: 'foo__ts0.2',
    })).toBe(0.2)
    expect(resolveComboTrailingStopPct({
      comboKey: 'foo__tsoff',
    })).toBeNull()
  })

  it('degrades gracefully with zero sweep axes', () => {
    const single = [{ variant: 'topn', top_n: 10, risk_adjusted_score: 0.5 }]
    const view = buildSweepResultView({ rows: single }, { top_n_values: [10] })
    expect(view.sweep_axes).toHaveLength(0)
  })

  it('recomputes facet_best from preview rows instead of stale sweep_view', () => {
    const previewRows = [
      { top_n: 10, risk_adjusted_score: 0.536 },
      { top_n: 20, risk_adjusted_score: 0.5 },
    ]
    const view = buildSweepResultView(
      {
        rows: previewRows,
        sweep_view: {
          sweep_axes: [{ key: 'top_n', label: 'Top N', values: [10, 20] }],
          facet_best: {
            top_n: [
              { value: 10, label: '10', row: { top_n: 10, risk_adjusted_score: 0.622 } },
              { value: 20, label: '20', row: { top_n: 20, risk_adjusted_score: 0.6 } },
            ],
          },
        },
      },
      { top_n_values: [10, 20] },
    )
    expect(view.facet_best.top_n[0].row.risk_adjusted_score).toBe(0.536)
  })
})

describe('signal quality rows', () => {
  it('flattens horizons and labels model / growth-cycle / atomic scores', () => {
    const rows = buildSignalQualityRows(
      {
        model_score: {
          h20: {
            ic_mean: 0.02,
            ic_ir: 0.1,
            positive_ratio: 0.6,
            t_nonoverlap: 1.2,
            mde80: 0.01,
            nonoverlap_observations: 6,
            observations: 115,
          },
        },
        growth_cycle_g60_c40_score: { h20: { ic_mean: 0.01 } },
      },
      { model_id: 'research-rolling500-csi500' },
    )

    expect(rows.map((row) => row.scoreLabel)).toEqual([
      '成长60-动量40',
      '模型 research-rolling500-csi500',
    ])
    expect(rows[1]).toMatchObject({
      horizon: 20,
      icMean: 0.02,
      nNonoverlap: 6,
      observations: 115,
    })
    expect(scoreColumnLabel('value_score')).toBe('价值单维')
  })
})
