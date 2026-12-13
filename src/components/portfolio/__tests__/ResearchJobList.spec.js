import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ResearchJobList from '../ResearchJobList.vue'

function makeJob(overrides = {}) {
  const base = {
    job_id: 'job-a',
    name: 'research job a',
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
      model_id: 'research-csi1000-clean-raw5',
      start_date: '20190101',
      end_date: '20261106',
    },
    best_row: {
      annualized_return: 0.12,
      annualized_index_benchmark_return: 0.03,
      index_information_ratio: 0.7,
      max_drawdown: -0.2,
      average_turnover: 0.5,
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

describe('ResearchJobList', () => {
  it('groups jobs into research families and shows group metrics', async () => {
    const older = makeJob({ job_id: 'older', name: 'older job', created_at: '2026-11-01T00:00:00Z' })
    const newer = makeJob({
      job_id: 'newer',
      name: 'newer job',
      created_at: '2026-12-01T00:00:00Z',
      deployment: {
        preset_count: 1,
        plan_count: 3,
        has_live: true,
        has_paper: false,
        presets: [{ preset_id: 'preset-1', status: 'draft', plan_count: 3, execution_venue: 'live' }],
      },
    })
    const other = makeJob({
      job_id: 'other',
      name: 'other universe job',
      universe_index: 'csi500',
      created_at: '2026-10-01T00:00:00Z',
      params: { universe_index: 'csi500' },
    })
    const wrapper = mount(ResearchJobList, { props: { jobs: [older, newer, other] } })

    expect(wrapper.text()).toContain('2 个任务')
    expect(wrapper.text()).toContain('1 个任务')
    expect(wrapper.text()).toContain('最佳年化超')
    expect(wrapper.text()).toContain('+9.00%')
    expect(wrapper.text()).toContain('newer job')
    expect(wrapper.text()).toContain('older job')
    expect(wrapper.text()).toContain('预设 1')
    expect(wrapper.text()).toContain('live')
    expect(wrapper.text()).toContain('3 plan')
    expect(wrapper.text()).not.toContain('other universe job')

    const groupHeads = wrapper.findAll('.group-head')
    await groupHeads[1].trigger('click')
    expect(wrapper.text()).toContain('other universe job')
  })

  it('filters jobs by search text and expands matches', async () => {
    const jobs = [
      makeJob({ job_id: 'a', name: 'clean raw5' }),
      makeJob({ job_id: 'b', name: 'sleeve quality', params: { model_id: 'sleeve-quality' } }),
    ]
    const wrapper = mount(ResearchJobList, { props: { jobs } })
    await wrapper.get('.search-input').setValue('sleeve')
    expect(wrapper.text()).toContain('sleeve quality')
    expect(wrapper.text()).not.toContain('clean raw5')
  })

  it('hides invalid jobs by default and shows them on request', async () => {
    const wrapper = mount(ResearchJobList, {
      props: {
        jobs: [
          makeJob(),
          makeJob({ job_id: 'bad', name: '[invalid-hfq] bad job' }),
        ],
      },
    })
    expect(wrapper.text()).not.toContain('bad job')
    await wrapper.get('.show-invalid input').setValue(true)
    expect(wrapper.text()).toContain('bad job')
    expect(wrapper.text()).toContain('invalid-hfq')
    const badItem = wrapper.findAll('.job-item').find((item) => item.text().includes('bad job'))
    expect(badItem.get('input[type="checkbox"]').attributes('disabled')).toBeDefined()
  })

  it('shows the OOS validation badge', () => {
    const wrapper = mount(ResearchJobList, {
      props: { jobs: [makeJob({ job_kind: 'oos_validation' })] },
    })
    expect(wrapper.text()).toContain('OOS 验证')
  })

  it('emits compare and select events', async () => {
    const wrapper = mount(ResearchJobList, { props: { jobs: [makeJob()] } })
    await wrapper.get('.compare-check input').setValue(true)
    expect(wrapper.emitted('toggle-compare')?.[0]?.[0]).toBe('job-a')

    await wrapper.get('.job-row').trigger('click')
    expect(wrapper.emitted('select-job')?.[0]?.[0]).toBe('job-a')
  })
})
