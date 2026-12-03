import { describe, expect, it, vi } from 'vitest'
import { updatePortfolioPlanLiveExecutionMode } from '../portfolioPlans'

vi.mock('../../utils/request', () => ({
  default: vi.fn((config) => Promise.resolve(config)),
}))

describe('updatePortfolioPlanLiveExecutionMode', () => {
  it('calls PUT live-execution-mode endpoint with plan id and payload', async () => {
    const request = (await import('../../utils/request')).default
    await updatePortfolioPlanLiveExecutionMode('plan-1', {
      live_execution_mode: 'auto_publish',
    })
    expect(request).toHaveBeenCalledWith({
      url: '/portfolio-plans/plans/plan-1/live-execution-mode',
      method: 'put',
      data: { live_execution_mode: 'auto_publish' },
    })
  })
})
