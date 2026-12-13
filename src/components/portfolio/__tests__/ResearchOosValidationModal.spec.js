import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ResearchOosValidationModal from '../ResearchOosValidationModal.vue'

const job = {
  job_id: 'job-source',
  name: 'source research',
  start_date: '20230101',
  end_date: '20251128',
}
const row = {
  top_n: 10,
  rebalance_interval_days: 40,
  variant: 'growth_cycle_neutral',
  regime_mode: 'bull_g60_else_cash',
  trailing_stop_pct: null,
}

const todayIso = new Date().toISOString().slice(0, 10)

describe('ResearchOosValidationModal', () => {
  it('uses the source job as the selection window and defaults the holdout after it', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    const dates = wrapper.findAll('input[type="date"]')
    expect(dates[0].element.value).toBe('2025-11-29')
    expect(dates[1].element.value).toBe(todayIso)
    expect(wrapper.text()).toContain('2023-01-01 → 2025-11-28')

    await wrapper.get('.primary').trigger('click')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      selection_start_date: '2023-01-01',
      selection_end_date: '2025-11-28',
      holdout_start_date: '2025-11-29',
      holdout_end_date: todayIso,
    })
  })

  it('disables submission when the holdout starts before the selection ends', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    await wrapper.findAll('input[type="date"]')[0].setValue('2025-06-01')
    expect(wrapper.get('.primary').attributes('disabled')).toBeDefined()
  })

  it('blocks a holdout window with no available data', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    await wrapper.findAll('input[type="date"]')[1].setValue('2099-12-31')
    expect(wrapper.get('.primary').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('没有 holdout 窗口')
  })

  it('warns when the holdout is shorter than the rebalance cycle', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    await wrapper.findAll('input[type="date"]')[1].setValue('2025-12-20')
    expect(wrapper.text()).toContain('短于该组合的调仓周期')
  })

  it('emits close', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    await wrapper.get('.link-btn').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
