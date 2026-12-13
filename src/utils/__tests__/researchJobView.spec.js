import { describe, expect, it } from 'vitest'
import {
  buildCohortScorecards,
  groupResearchJobs,
  isInvalidResearchJob,
  jobDataQuality,
  jobEvidence,
  jobMetrics,
  researchComparability,
  researchFamilyKey,
  researchVerdict,
} from '../researchJobView'

function makeJob(overrides = {}) {
  const base = {
    job_id: 'job-a',
    name: 'research csi1000 clean raw5',
    strategy_family: 'model_score',
    universe_index: 'csi1000',
    start_date: '20190101',
    end_date: '20261106',
    status: 'completed',
    result_id: 'result-a',
    created_at: '2026-11-22T11:27:36.561Z',
    row_count_total: 324,
    params: {
      universe_index: 'csi1000',
      index_benchmark_symbol: '000852.SH',
      model_id: 'research-csi1000-clean-raw5',
      start_date: '20190101',
      end_date: '20261106',
      transaction_cost: 0.001,
      cash_buffer: 0.03,
    },
    best_row: {
      annualized_return: 0.12,
      annualized_index_benchmark_return: 0.03,
      index_information_ratio: 0.7,
      max_drawdown: -0.2,
      average_turnover: 0.5,
      average_exposure: 1,
      periods: 50,
      span_years: 7,
      yearly_index_excess: {
        2019: -0.02,
        2020: 0.1,
        2021: -0.01,
        2022: 0.05,
        2023: 0.08,
        2024: 0.1,
        2025: 0.12,
        2026: 0.3,
      },
      risk_adjusted_score: 0.8,
    },
  }
  return {
    ...base,
    ...overrides,
    params: { ...base.params, ...(overrides.params || {}) },
    best_row: { ...base.best_row, ...(overrides.best_row || {}) },
  }
}

describe('research job view helpers', () => {
  it('groups by family signature and sorts the newest job first', () => {
    const older = makeJob({ job_id: 'older', end_date: '20260101', params: { end_date: '20260101' } })
    const newer = makeJob({ job_id: 'newer', created_at: '2026-12-01T00:00:00Z' })
    const other = makeJob({
      job_id: 'other',
      universe_index: 'csi500',
      params: { universe_index: 'csi500' },
    })
    expect(researchFamilyKey(older)).toBe(researchFamilyKey(newer))
    expect(researchFamilyKey(other)).not.toBe(researchFamilyKey(older))

    const groups = groupResearchJobs([older, newer, other])
    expect(groups).toHaveLength(2)
    expect(groups[0].jobs.map((job) => job.job_id)).toEqual(['newer', 'older'])
    expect(groups[0].count).toBe(2)
    expect(groups[0].bestAnnualizedExcess).toBeCloseTo(0.09, 8)
    expect(groups[0].publishedCount).toBe(0)
  })

  it('extracts comparison metrics and yearly consistency', () => {
    const metrics = jobMetrics(makeJob())
    expect(metrics.annualizedExcess).toBeCloseTo(0.09, 8)
    expect(metrics.indexInformationRatio).toBeCloseTo(0.7, 8)
    expect(metrics.maxDrawdown).toBeCloseTo(-0.2, 8)
    expect(metrics.positiveYearRatio).toBeCloseTo(6 / 8, 8)
    expect(metrics.worstYear.year).toBe('2019')
    expect(metrics.rowCountTotal).toBe(324)
  })

  it('flags strict comparability issues', () => {
    const left = makeJob()
    const right = makeJob({ job_id: 'job-b' })
    expect(researchComparability([left, right]).comparable).toBe(true)

    const later = makeJob({ job_id: 'job-c', params: { end_date: '20261212' } })
    const result = researchComparability([left, later])
    expect(result.comparable).toBe(false)
    expect(result.reasons.join(' ')).toContain('结束日不同')
  })

  it('infers evidence tier and returns rule-based verdicts', () => {
    expect(jobEvidence(makeJob()).tier).toBe(0)
    expect(jobEvidence(makeJob({ params: { model_id: 'wf-csi1000-raw5-defensive-20d' } })).tier).toBe(2)
    expect(jobEvidence(makeJob({ params: { model_id: 'research-arm-oos2025' } })).tier).toBe(2)

    // Explicit declarations win over name/model inference.
    const declaredOos = makeJob({ params: { evaluation_protocol: 'oos_holdout' } })
    expect(jobEvidence(declaredOos).tier).toBe(2)
    expect(jobEvidence(declaredOos).inferred).toBe(false)
    const declaredInSample = makeJob({
      name: 'walk-forward sounding name',
      params: { evaluation_protocol: 'in_sample' },
    })
    expect(jobEvidence(declaredInSample).tier).toBe(0)
    expect(jobEvidence(declaredInSample).inferred).toBe(false)

    expect(researchVerdict(makeJob()).label).toBe('仅观察')
    const oos = makeJob({ params: { model_id: 'wf-csi1000-raw5-defensive-20d' } })
    expect(researchVerdict(oos).label).toBe('可部署候选')

    const negative = makeJob({
      params: { model_id: 'wf-csi1000-raw5-defensive-20d' },
      best_row: { annualized_return: 0.02, annualized_index_benchmark_return: 0.03 },
    })
    expect(researchVerdict(negative).label).toBe('不通过')

    const deepDrawdown = makeJob({
      params: { model_id: 'wf-csi1000-raw5-defensive-20d' },
      best_row: { max_drawdown: -0.5 },
    })
    expect(researchVerdict(deepDrawdown).label).toBe('观察')
  })

  it('downgrades OOS candidates when the cluster is unstable', () => {
    const oos = makeJob({ params: { model_id: 'wf-csi1000-raw5-defensive-20d' } })
    expect(researchVerdict(oos, {
      scorecard: {
        cluster: { size: 4, excess_median: 0.1, excess_positive_ratio: 1 },
      },
    }).label).toBe('可部署候选')

    expect(researchVerdict(oos, {
      scorecard: {
        cluster: { size: 1, excess_median: 0.1, excess_positive_ratio: 1 },
      },
    }).label).toBe('观察')

    expect(researchVerdict(oos, {
      scorecard: {
        cluster: { size: 4, excess_median: -0.02, excess_positive_ratio: 0.5 },
      },
    }).label).toBe('观察')

    expect(researchVerdict(oos, {
      scorecard: {
        cluster: {
          size: 4,
          annualized_excess_median: 0.05,
          ir_median: 0.5,
          mdd_median: -0.2,
          excess_median: 0.1,
          excess_positive_ratio: 1,
        },
      },
    }).label).toBe('可部署候选')

    expect(researchVerdict(oos, {
      scorecard: {
        cluster: {
          size: 4,
          annualized_excess_median: -0.02,
          ir_median: 0.5,
          mdd_median: -0.2,
          excess_median: 0.1,
          excess_positive_ratio: 1,
        },
      },
    }).label).toBe('不通过')

    expect(researchVerdict(oos, {
      scorecard: {
        cluster: {
          size: 4,
          annualized_excess_median: 0.05,
          ir_median: 0.2,
          mdd_median: -0.2,
          excess_median: 0.1,
          excess_positive_ratio: 1,
        },
      },
    }).label).toBe('观察')
  })

  it('marks invalid-hfq jobs and excludes them from group best metrics', () => {
    const valid = makeJob({ job_id: 'valid', name: 'valid job' })
    const invalid = makeJob({
      job_id: 'invalid',
      name: '[invalid-hfq] bad job',
      best_row: {
        annualized_return: 0.3,
        annualized_index_benchmark_return: 0.03,
      },
    })
    expect(jobDataQuality(invalid).status).toBe('invalid')
    expect(jobDataQuality(invalid).label).toBe('invalid-hfq')
    expect(isInvalidResearchJob(invalid)).toBe(true)
    expect(researchVerdict(invalid).label).toBe('数据无效')

    const groups = groupResearchJobs([valid, invalid])
    expect(groups[0].invalidCount).toBe(1)
    expect(groups[0].bestAnnualizedExcess).toBeCloseTo(0.09, 8)
  })

  it('flags the same study and invalid jobs as not comparable', () => {
    const left = makeJob({ job_id: 'left', study_key: 'study-1' })
    const right = makeJob({ job_id: 'right', study_key: 'study-1' })
    const sameStudy = researchComparability([left, right])
    expect(sameStudy.comparable).toBe(false)
    expect(sameStudy.reasons.join(' ')).toContain('同一研究')

    const invalid = makeJob({
      job_id: 'invalid',
      name: '[invalid-hfq] bad job',
      study_key: 'study-2',
    })
    const withInvalid = researchComparability([left, invalid])
    expect(withInvalid.comparable).toBe(false)
    expect(withInvalid.reasons.join(' ')).toContain('数据无效')
  })

  it('scores jobs within a cohort and exposes component breakdown', () => {
    const strong = makeJob()
    const weak = makeJob({
      job_id: 'weak',
      params: { model_id: 'wf-csi1000-raw5-defensive-20d' },
      best_row: {
        annualized_return: 0.05,
        annualized_index_benchmark_return: 0.03,
        index_information_ratio: 0.2,
        max_drawdown: -0.3,
        average_turnover: 0.9,
      },
    })
    const scorecards = buildCohortScorecards([strong, weak])
    expect(scorecards).toHaveLength(2)
    expect(scorecards[0].score).toBeGreaterThan(scorecards[1].score)
    expect(scorecards[0].parts.map((part) => part.key)).toContain('annualizedExcess')
    expect(scorecards[0].parts.find((part) => part.key === 'evidenceTier').value).toBe(0)
    expect(scorecards[1].parts.find((part) => part.key === 'evidenceTier').value).toBe(2)
  })
})
