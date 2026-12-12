import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const api = vi.hoisted(() => ({
  getPortfolioResearchScorecard: vi.fn(),
}))

vi.mock('../../api/portfolioResearch', () => api)

import { useResearchScorecards } from '../useResearchScorecards'

function mountScorecards(jobsRef) {
  let state
  const Host = defineComponent({
    setup() {
      state = useResearchScorecards(jobsRef)
      return () => null
    },
  })
  const wrapper = mount(Host)
  return { wrapper, get state() { return state } }
}

describe('useResearchScorecards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads one scorecard per compared job', async () => {
    const jobs = ref([{ job_id: 'job-a' }, { job_id: 'job-b' }])
    api.getPortfolioResearchScorecard.mockImplementation(async (jobId) => ({
      data: { job_id: jobId, cluster: { size: jobId === 'job-a' ? 4 : 1 } },
    }))
    const { state } = mountScorecards(jobs)
    await flushPromises()

    expect(api.getPortfolioResearchScorecard).toHaveBeenCalledTimes(2)
    expect(state.scorecards.value.size).toBe(2)
    expect(state.scorecards.value.get('job-a').cluster.size).toBe(4)
    expect(state.error.value).toBe('')
  })

  it('keeps successful scorecards when one job fails', async () => {
    const jobs = ref([{ job_id: 'job-a' }, { job_id: 'job-b' }])
    api.getPortfolioResearchScorecard.mockImplementation(async (jobId) => {
      if (jobId === 'job-b') throw new Error('boom')
      return { data: { job_id: jobId, cluster: { size: 4 } } }
    })
    const { state } = mountScorecards(computed(() => jobs.value))
    await flushPromises()

    expect(state.scorecards.value.get('job-a').cluster.size).toBe(4)
    expect(state.scorecards.value.has('job-b')).toBe(false)
    expect(state.error.value).toContain('boom')
  })

  it('clears scorecards when the comparison is emptied', async () => {
    const jobs = ref([{ job_id: 'job-a' }])
    api.getPortfolioResearchScorecard.mockResolvedValue({ data: { cluster: { size: 2 } } })
    const { state } = mountScorecards(jobs)
    await flushPromises()
    expect(state.scorecards.value.size).toBe(1)

    jobs.value = []
    await flushPromises()
    expect(state.scorecards.value.size).toBe(0)
  })
})
