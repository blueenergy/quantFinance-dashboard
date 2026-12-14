import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ResearchOosComparisonCard from '../ResearchOosComparisonCard.vue'

function makeComparison(overrides = {}) {
  return {
    source_job_id: 'job-source',
    source_result_id: 'result-source',
    source_data_quality: { status: 'valid', reason: null, label: null },
    selection_window: { start_date: '20230101', end_date: '20241231' },
    holdout_window: { start_date: '20250101', end_date: '20261108' },
    selection: {
      cumulative_return: 0.36,
      index_excess_cumulative_return: 0.41,
      annualized_return: 0.09,
      annualized_excess: 0.06,
      max_drawdown: -0.18,
      sharpe: 0.54,
      index_information_ratio: 0.5,
    },
    holdout: {
      cumulative_return: 0.2,
      index_excess_cumulative_return: 0.15,
      annualized_return: 0.08,
      annualized_excess: 0.05,
      max_drawdown: -0.12,
      sharpe: 0.6,
      index_information_ratio: 0.4,
    },
    delta: {
      cumulative_return: -0.16,
      index_excess_cumulative_return: -0.26,
      annualized_return: -0.01,
      annualized_excess: -0.01,
      max_drawdown: 0.06,
    },
    ...overrides,
  }
}

describe('ResearchOosComparisonCard', () => {
  it('renders selection vs holdout metrics and a positive verdict', () => {
    const wrapper = mount(ResearchOosComparisonCard, {
      props: { comparison: makeComparison() },
    })
    expect(wrapper.text()).toContain('OOS 验证结果')
    expect(wrapper.text()).toContain('2023-01-01 → 2024-12-31')
    expect(wrapper.text()).toContain('2025-01-01 → 2026-11-08')
    expect(wrapper.text()).toContain('selection')
    expect(wrapper.text()).toContain('holdout')
    expect(wrapper.text()).toContain('+41.00%')
    expect(wrapper.text()).toContain('+15.00%')
    expect(wrapper.text()).toContain('holdout 仍为正')
  })

  it('marks a negative holdout', () => {
    const comparison = makeComparison({
      holdout: {
        ...makeComparison().holdout,
        index_excess_cumulative_return: -0.05,
        annualized_excess: -0.02,
      },
    })
    const wrapper = mount(ResearchOosComparisonCard, { props: { comparison } })
    expect(wrapper.text()).toContain('holdout 转负')
  })

  it('flags a holdout that is too short for annualized metrics', () => {
    const comparison = makeComparison({
      holdout: {
        ...makeComparison().holdout,
        annualized_return: null,
        annualized_excess: null,
        cumulative_return: -0.0667,
        index_excess_cumulative_return: 0.0133,
        max_drawdown: 0.0,
        periods: 2,
        span_years: 0.0383,
      },
    })
    const wrapper = mount(ResearchOosComparisonCard, { props: { comparison } })
    expect(wrapper.text()).toContain('（2 期）')
    expect(wrapper.text()).toContain('holdout 只有 2 个调仓期')
    expect(wrapper.text()).toContain('年化指标不可用')
    expect(wrapper.text()).toContain('样本过短')
  })

  it('warns when the source result is missing or invalid', () => {
    const missing = mount(ResearchOosComparisonCard, {
      props: { comparison: { source_missing: true } },
    })
    expect(missing.text()).toContain('来源任务或结果已删除')

    const invalid = mount(ResearchOosComparisonCard, {
      props: {
        comparison: makeComparison({
          source_data_quality: { status: 'invalid', label: 'invalid-hfq' },
        }),
      },
    })
    expect(invalid.text()).toContain('来源任务数据无效')
  })
})
