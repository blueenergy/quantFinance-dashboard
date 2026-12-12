import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'

const apiMocks = vi.hoisted(() => ({
  createPortfolioResearchJob: vi.fn(),
  deletePortfolioResearchJob: vi.fn(),
  getPortfolioResearchComboDetail: vi.fn(),
  getPortfolioResearchJob: vi.fn(),
  getPortfolioResearchResults: vi.fn(),
  getPortfolioResearchResultRows: vi.fn(),
  listPortfolioResearchJobs: vi.fn(),
  publishPortfolioResearchResult: vi.fn(),
  rerunPortfolioResearchJob: vi.fn(),
}))

vi.mock('../src/api/portfolioResearch', () => apiMocks)

import PortfolioResearch from '../src/views/PortfolioResearch.vue'

function deferred() {
  let resolve
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

describe('PortfolioResearch combo detail requests', () => {
  beforeEach(() => {
    Object.values(apiMocks).forEach((mock) => mock.mockReset())
    apiMocks.listPortfolioResearchJobs.mockResolvedValue({ data: [] })
  })

  it('keeps the newest combo when an older request resolves last', async () => {
    const wrapper = shallowMount(PortfolioResearch)
    await flushPromises()
    wrapper.vm.selectedJobId = 'job-1'

    const firstResponse = deferred()
    const secondResponse = deferred()
    apiMocks.getPortfolioResearchComboDetail
      .mockImplementationOnce(() => firstResponse.promise)
      .mockImplementationOnce(() => secondResponse.promise)

    const firstRequest = wrapper.vm.openComboDetail({ combo_key: 'combo-a' })
    const secondRequest = wrapper.vm.openComboDetail({ combo_key: 'combo-b' })

    const newestDetail = { meta: { combo_key: 'combo-b' }, summary: { sharpe: 2 } }
    secondResponse.resolve(newestDetail)
    await secondRequest

    expect(wrapper.vm.comboDetail).toEqual(newestDetail)
    expect(wrapper.vm.comboContextRow.combo_key).toBe('combo-b')
    expect(wrapper.vm.comboLoading).toBe(false)

    firstResponse.resolve({ meta: { combo_key: 'combo-a' }, summary: { sharpe: 1 } })
    await firstRequest

    expect(wrapper.vm.comboDetail).toEqual(newestDetail)
    expect(wrapper.vm.comboContextRow.combo_key).toBe('combo-b')
  })

  it('keeps loading while the current request is still pending', async () => {
    const wrapper = shallowMount(PortfolioResearch)
    await flushPromises()
    wrapper.vm.selectedJobId = 'job-1'

    const firstResponse = deferred()
    const secondResponse = deferred()
    apiMocks.getPortfolioResearchComboDetail
      .mockImplementationOnce(() => firstResponse.promise)
      .mockImplementationOnce(() => secondResponse.promise)

    const firstRequest = wrapper.vm.openComboDetail({ combo_key: 'combo-a' })
    const secondRequest = wrapper.vm.openComboDetail({ combo_key: 'combo-b' })

    firstResponse.resolve({ meta: { combo_key: 'combo-a' } })
    await firstRequest

    expect(wrapper.vm.comboDetail).toBeNull()
    expect(wrapper.vm.comboLoading).toBe(true)

    const newestDetail = { meta: { combo_key: 'combo-b' } }
    secondResponse.resolve(newestDetail)
    await secondRequest

    expect(wrapper.vm.comboDetail).toEqual(newestDetail)
    expect(wrapper.vm.comboLoading).toBe(false)
  })

  it('selects the deep-linked research job and its preset row', async () => {
    const bestRow = {
      combo_key: 'best-combo',
      score_variant: 'model_score',
      variant: 'growth_cycle_neutral',
      top_n: 10,
      trailing_stop_pct: null,
      cumulative_return: 0.779,
    }
    const presetRow = {
      combo_key: null,
      score_variant: 'model_score',
      variant: 'growth_cycle_neutral',
      top_n: 20,
      trailing_stop_pct: null,
      cumulative_return: 0.3684,
    }
    apiMocks.listPortfolioResearchJobs.mockResolvedValue({
      data: [{ job_id: 'job-1', name: 'Job 1' }],
    })
    apiMocks.getPortfolioResearchJob.mockResolvedValue({
      data: {
        job_id: 'job-1',
        name: 'Job 1',
        status: 'completed',
        result_id: 'result-1',
      },
    })
    apiMocks.getPortfolioResearchResults.mockResolvedValue({
      data: { result_id: 'result-1', rows: [bestRow, presetRow], best_row: bestRow },
    })
    apiMocks.getPortfolioResearchResultRows.mockResolvedValue({
      data: { rows: [bestRow, presetRow], total: 2 },
    })

    const wrapper = shallowMount(PortfolioResearch, {
      props: {
        pendingNavigation: { job_id: 'job-1', requestId: 1, row_metric: '0.3684' },
      },
    })
    await flushPromises()
    await flushPromises()

    expect(wrapper.vm.selectedJobId).toBe('job-1')
    expect(wrapper.vm.selectedJob?.job_id).toBe('job-1')
    expect(wrapper.vm.selectedResultRow?.cumulative_return).toBe(0.3684)
    expect(apiMocks.getPortfolioResearchJob).toHaveBeenCalledWith('job-1')
  })

  it('invalidates an in-flight request when the modal closes', async () => {
    const wrapper = shallowMount(PortfolioResearch)
    await flushPromises()
    wrapper.vm.selectedJobId = 'job-1'

    const response = deferred()
    apiMocks.getPortfolioResearchComboDetail.mockImplementationOnce(() => response.promise)

    const request = wrapper.vm.openComboDetail({ combo_key: 'combo-a' })
    wrapper.vm.closeComboDetail()

    expect(wrapper.vm.comboModalOpen).toBe(false)
    expect(wrapper.vm.comboLoading).toBe(false)
    expect(wrapper.vm.comboDetail).toBeNull()
    expect(wrapper.vm.comboContextRow).toBeNull()

    response.resolve({ meta: { combo_key: 'combo-a' }, summary: { sharpe: 1 } })
    await request

    expect(wrapper.vm.comboLoading).toBe(false)
    expect(wrapper.vm.comboDetail).toBeNull()
    expect(wrapper.vm.comboContextRow).toBeNull()
  })
})
