import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fetchAssistantStatus, provisionAssistant } = vi.hoisted(() => ({
  fetchAssistantStatus: vi.fn(),
  provisionAssistant: vi.fn(),
}))

vi.mock('../api.js', () => ({ fetchAssistantStatus, provisionAssistant }))

import {
  assistantNotEntitled,
  loadAssistantStatus,
  needsAssistantProvision,
} from '../features/assistant/status.js'

describe('assistant readiness', () => {
  beforeEach(() => {
    fetchAssistantStatus.mockReset()
    provisionAssistant.mockReset()
  })

  it('recognises workspaces that need provisioning', () => {
    expect(needsAssistantProvision(null)).toBe(false)
    expect(needsAssistantProvision({ available: true })).toBe(false)
    expect(
      needsAssistantProvision({
        available: false,
        reason: 'workspace_not_initialized',
      }),
    ).toBe(true)
    expect(needsAssistantProvision({ available: false, reason: 'not_entitled' })).toBe(false)
  })

  it('only classifies explicit entitlement failures as not entitled', () => {
    expect(assistantNotEntitled(null)).toBe(false)
    expect(assistantNotEntitled({ available: false, reason: 'workspace_not_initialized' })).toBe(
      false,
    )
    expect(assistantNotEntitled({ available: false, reason: 'not_entitled' })).toBe(true)
    expect(
      assistantNotEntitled({
        available: false,
        entitled: false,
        module: { granted: false },
      }),
    ).toBe(true)
    expect(
      assistantNotEntitled({
        available: false,
        entitled: true,
        module: { granted: true },
      }),
    ).toBe(false)
  })

  it('returns status without provisioning when already available', async () => {
    fetchAssistantStatus.mockResolvedValue({ available: true, entitled: true })
    const status = await loadAssistantStatus({ autoProvision: true })
    expect(status.available).toBe(true)
    expect(provisionAssistant).not.toHaveBeenCalled()
  })

  it('provisions an entitled asleep workspace and returns the new status', async () => {
    const preparing = { available: false, entitled: true, reason: 'workspace_not_initialized' }
    fetchAssistantStatus.mockResolvedValue(preparing)
    provisionAssistant.mockResolvedValue({
      status: { available: true, entitled: true, running: true },
    })
    const seen = []
    const status = await loadAssistantStatus({
      autoProvision: true,
      onProvisioning: (next) => seen.push(next),
    })
    expect(provisionAssistant).toHaveBeenCalledTimes(1)
    expect(seen[0].message).toContain('正在为你准备')
    expect(status).toEqual({ available: true, entitled: true, running: true })
  })

  it('re-reads status when provision returns no status and keeps the old one on failure', async () => {
    const preparing = { available: false, entitled: true, reason: 'workspace_not_initialized' }
    fetchAssistantStatus
      .mockResolvedValueOnce(preparing)
      .mockResolvedValueOnce({ available: true, entitled: true })
    provisionAssistant.mockResolvedValue({ ok: true })
    await expect(loadAssistantStatus({ autoProvision: true })).resolves.toEqual({
      available: true,
      entitled: true,
    })

    fetchAssistantStatus.mockReset()
    fetchAssistantStatus.mockResolvedValue(preparing)
    provisionAssistant.mockRejectedValue(new Error('gateway down'))
    await expect(loadAssistantStatus({ autoProvision: true })).resolves.toEqual(preparing)
  })

  it('does not provision users without entitlement', async () => {
    fetchAssistantStatus.mockResolvedValue({
      available: false,
      entitled: false,
      reason: 'not_entitled',
    })
    const status = await loadAssistantStatus({ autoProvision: true })
    expect(status.reason).toBe('not_entitled')
    expect(provisionAssistant).not.toHaveBeenCalled()
  })
})
