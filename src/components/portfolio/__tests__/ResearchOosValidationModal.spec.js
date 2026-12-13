import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ResearchOosValidationModal from '../ResearchOosValidationModal.vue'

const job = {
  job_id: 'job-source',
  name: 'source research',
  start_date: '20230101',
  end_date: '20261108',
}
const row = {
  top_n: 10,
  rebalance_interval_days: 40,
  variant: 'growth_cycle_neutral',
  regime_mode: 'bull_g60_else_cash',
  trailing_stop_pct: null,
}

describe('ResearchOosValidationModal', () => {
  it('defaults the holdout window to the last year of the source job', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    const dates = wrapper.findAll('input[type="date"]')
    expect(dates[0].element.value).toBe('2025-01-01')
    expect(dates[1].element.value).toBe('2026-11-08')
    expect(wrapper.text()).toContain('2023-01-01 → 2024-12-31')

    await wrapper.get('.primary').trigger('click')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      selection_start_date: '2023-01-01',
      selection_end_date: '2024-12-31',
      holdout_start_date: '2025-01-01',
      holdout_end_date: '2026-11-08',
    })
  })

  it('disables submission when the holdout end is before the start', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    await wrapper.findAll('input[type="date"]')[1].setValue('2024-12-01')
    expect(wrapper.get('.primary').attributes('disabled')).toBeDefined()
  })

  it('emits close', async () => {
    const wrapper = mount(ResearchOosValidationModal, { props: { open: true, job, row } })
    await wrapper.get('.link-btn').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
