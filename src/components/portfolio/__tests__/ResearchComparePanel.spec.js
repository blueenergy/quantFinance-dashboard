import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ResearchComparePanel from '../ResearchComparePanel.vue'

function makeJob(overrides = {}) {
  const base = {
    job_id: 'job-a',
    name: 'WF csi1000 model',
    strategy_family: 'model_score',
    universe_index: 'csi1000',
    start_date: '20190101',
    end_date: '20261106',
    status: 'completed',
    result_id: 'result-a',
    created_at: '2026-11-01T00:00:00Z',
    row_count_total: 324,
    params: {
      universe_index: 'csi1000',
      index_benchmark_symbol: '000852.SH',
      model_id: 'wf-csi1000-raw5-defensive-20d',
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
      yearly_index_excess: { 2024: 0.1, 2025: 0.12, 2026: 0.3 },
    },
  }
  return {
    ...base,
    ...overrides,
    params: { ...base.params, ...(overrides.params || {}) },
    best_row: { ...base.best_row, ...(overrides.best_row || {}) },
  }
}

describe('ResearchComparePanel', () => {
  it('compares comparable jobs and shows cohort scores', () => {
    const strong = makeJob({
      deployment: {
        preset_count: 1,
        plan_count: 2,
        has_live: true,
        has_paper: false,
        presets: [{
          preset_id: 'preset-live',
          status: 'draft',
          plan_count: 2,
          latest_plan_base_date: '20261211',
          latest_plan_status: 'generated',
          strategy_template_id: 'st-live',
          params_hash: 'hx-live',
          portfolio_key: 'st-live:hx-live',
          execution_venue: 'live',
        }],
      },
    })
    const weak = makeJob({
      job_id: 'job-b',
      name: 'WF csi1000 weak',
      best_row: {
        annualized_return: 0.05,
        annualized_index_benchmark_return: 0.03,
        index_information_ratio: 0.4,
        max_drawdown: -0.4,
        average_turnover: 0.9,
      },
    })
    const wrapper = mount(ResearchComparePanel, { props: { jobs: [strong, weak] } })

    expect(wrapper.text()).toContain('可比')
    expect(wrapper.text()).toContain('Cohort 分')
    expect(wrapper.text()).toContain('可部署候选')
    expect(wrapper.text()).toContain('观察')
    expect(wrapper.text()).toContain('逐年指数超额')
    expect(wrapper.text()).toContain('2024')
    expect(wrapper.text()).toContain('+10.00%')
    expect(wrapper.text()).toContain('部署链路')
    expect(wrapper.text()).toContain('preset-live')
    expect(wrapper.text()).toContain('草稿')
    expect(wrapper.text()).toContain('查看组合')
  })

  it('shows cluster diagnostics and downgrades an unstable candidate', () => {
    const strong = makeJob()
    const weak = makeJob({
      job_id: 'job-b',
      name: 'WF csi1000 weak',
      best_row: {
        annualized_return: 0.05,
        annualized_index_benchmark_return: 0.03,
        index_information_ratio: 0.4,
        max_drawdown: -0.4,
        average_turnover: 0.9,
      },
    })
    const scorecards = {
      'job-a': {
        cluster: {
          size: 1,
          stable: false,
          excess_median: 0.12,
          candidate_minus_cluster_median: 0,
          excess_positive_ratio: 1,
          candidate_rank_pct: 100,
          mdd_median: -0.2,
        },
        coverage: { rows: 10, total: 10, truncated: false },
        search_space: { row_count_total: 10, flag: 'medium' },
      },
    }
    const wrapper = mount(ResearchComparePanel, { props: { jobs: [strong, weak], scorecards } })

    expect(wrapper.text()).toContain('选簇诊断')
    expect(wrapper.text()).toContain('单点/不稳')
    expect(wrapper.text()).toContain('100%')
    expect(wrapper.findAll('.badge.good')).toHaveLength(0)
    expect(wrapper.text()).toContain('观察')
  })

  it('describes within-job dispersion and parameter profiles', () => {
    const scorecards = {
      'job-a': {
        row_stats: {
          rows: 324,
          excess_p10: -0.09,
          excess_median: 0.5,
          excess_p90: 1.2,
          positive_ratio: 0.84,
          best_minus_median: 0.7,
          mdd_median: -0.32,
        },
        profiles: {
          high: {
            excess_median: 1.0,
            axes: [
              { axis: 'regime_mode', value: 'bull_g60_else_cash', share: 1, coverage: 1 },
              { axis: 'rebalance_interval_days', value: '30.0', share: 0.6, coverage: 1 },
              { axis: 'top_n', value: '10', share: 0.5, coverage: 1 },
            ],
          },
          low: {
            excess_median: 0.1,
            axes: [
              { axis: 'regime_mode', value: 'off', share: 1, coverage: 1 },
              { axis: 'rebalance_interval_days', value: '10.0', share: 0.7, coverage: 1 },
              { axis: 'top_n', value: '20', share: 0.6, coverage: 1 },
            ],
          },
        },
      },
    }
    const wrapper = mount(ResearchComparePanel, {
      props: { jobs: [makeJob(), makeJob({ job_id: 'job-b', name: 'second' })], scorecards },
    })

    expect(wrapper.text()).toContain('任务内分布')
    expect(wrapper.text()).toContain('高收益段')
    expect(wrapper.text()).toContain('低收益段')
    expect(wrapper.text()).toContain('bull 满仓')
    expect(wrapper.text()).toContain('30 日调仓')
    expect(wrapper.text()).toContain('Top10')
    expect(wrapper.text()).toContain('regime off')
    expect(wrapper.text()).toContain('10 日调仓')
  })

  it('forwards the recommended combo from a scorecard', async () => {
    const recommendation = {
      status: 'recommended',
      deployable: true,
      score: 80,
      verdict_reasons: [],
      warnings: [],
      group: {
        size: 3,
        annualized_excess_median: 0.08,
        ir_median: 0.4,
        mdd_median: -0.2,
        positive_ratio: 1,
      },
      row: {
        combo_key: 'combo-rec',
        top_n: 10,
        rebalance_interval_days: 40,
        variant: 'growth_cycle_neutral',
        regime_mode: 'bull_g60_else_cash',
        trailing_stop_pct: null,
        max_industry_weight: 0.3,
      },
    }
    const scorecards = { 'job-a': { recommendation } }
    const wrapper = mount(ResearchComparePanel, {
      props: { jobs: [makeJob(), makeJob({ job_id: 'job-b' })], scorecards },
    })

    expect(wrapper.text()).toContain('推荐组合')
    await wrapper.get('.rec-use').trigger('click')
    expect(wrapper.emitted('select-recommendation')?.[0]?.[0]).toEqual({
      jobId: 'job-a',
      row: recommendation.row,
    })

    await wrapper.get('.rec-oos').trigger('click')
    expect(wrapper.emitted('create-oos')?.[0]?.[0]?.job?.job_id).toBe('job-a')
    expect(wrapper.emitted('create-oos')?.[0]?.[0]?.row).toEqual(recommendation.row)
  })

  it('keeps raw metrics but hides scores when the cohort is not comparable', () => {
    const left = makeJob()
    const right = makeJob({
      job_id: 'job-b',
      name: 'different window',
      start_date: '20240101',
      params: { start_date: '20240101' },
    })
    const wrapper = mount(ResearchComparePanel, { props: { jobs: [left, right] } })

    expect(wrapper.text()).toContain('不完全可比')
    expect(wrapper.text()).toContain('起始日不同')
    expect(wrapper.text()).not.toContain('Cohort 分')
    expect(wrapper.text()).toContain('不可比')
  })

  it('emits close', async () => {
    const wrapper = mount(ResearchComparePanel, { props: { jobs: [makeJob(), makeJob({ job_id: 'b' })] } })
    await wrapper.get('.close-btn').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
