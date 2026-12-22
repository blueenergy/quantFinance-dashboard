import { describe, expect, it } from 'vitest'
import {
  assistantContextKey,
  describeAssistantContext,
  normalizeAssistantDetails,
  resetAssistantContext,
  resolveAssistantContext,
  setAssistantActiveTab,
  setAssistantTabDetails,
  setAssistantTabSymbol,
} from '../assistantContext.js'

describe('assistantContext', () => {
  it('tracks symbol per tab and resolves current context', () => {
    resetAssistantContext()
    setAssistantActiveTab('stock-workbench')
    setAssistantTabSymbol('stock-workbench', '600114.SH', '东睦股份')
    setAssistantActiveTab('chart')
    setAssistantTabSymbol('chart', '000001.SZ', '平安银行')

    expect(resolveAssistantContext()).toEqual({
      tab: 'chart',
      symbol: '000001.SZ',
      name: '平安银行',
    })
    setAssistantActiveTab('stock-workbench')
    expect(resolveAssistantContext().symbol).toBe('600114.SH')
    expect(assistantContextKey(resolveAssistantContext())).toBe('stock-workbench|600114.SH|东睦股份')
    expect(describeAssistantContext(resolveAssistantContext())).toBe('个股工作台 · 600114.SH（东睦股份）')
    resetAssistantContext()
  })

  it('tracks per-tab scalar details, normalizes them and includes them in the key', () => {
    resetAssistantContext()
    expect(
      normalizeAssistantDetails({
        batch_id: ' batch-1 ',
        compare_count: 2,
        open: true,
        nested: { ignored: 1 },
        empty: '   ',
      }),
    ).toEqual({
      batch_id: 'batch-1',
      compare_count: '2',
      open: 'true',
    })

    setAssistantActiveTab('portfolio-research')
    setAssistantTabDetails('portfolio-research', {
      job_id: ' job-1 ',
      compare_count: 2,
    })
    setAssistantTabDetails('model-training', { job_id: 'job-2' })

    const ctx = resolveAssistantContext()
    expect(ctx).toEqual({
      tab: 'portfolio-research',
      symbol: '',
      name: '',
      details: { compare_count: '2', job_id: 'job-1' },
    })
    expect(assistantContextKey(ctx)).toBe(
      'portfolio-research|||{"compare_count":"2","job_id":"job-1"}',
    )

    setAssistantActiveTab('model-training')
    expect(resolveAssistantContext().details).toEqual({ job_id: 'job-2' })

    setAssistantTabDetails('model-training', {})
    expect(resolveAssistantContext()).toEqual({
      tab: 'model-training',
      symbol: '',
      name: '',
    })
    expect(assistantContextKey(resolveAssistantContext())).toBe('model-training||')
    resetAssistantContext()
  })

  it('uses the selected entity from details as the context label fallback', () => {
    expect(
      describeAssistantContext({
        tab: 'portfolio-research',
        details: { job_name: '质量成长组合', job_id: 'job-1' },
      }),
    ).toBe('组合研究 · 质量成长组合')
    expect(
      describeAssistantContext({
        tab: 'strategy-lab',
        details: { loop_id: 'loop-1' },
      }),
    ).toContain('loop-1')
    expect(
      describeAssistantContext({
        tab: 'model-training',
        details: { job_id: 'job-2' },
      }),
    ).toContain('job-2')
    expect(
      describeAssistantContext({
        tab: 'portfolio-plans',
        details: { plan_id: 'plan-1' },
      }),
    ).toContain('plan-1')
    expect(describeAssistantContext({ tab: 'portfolio-plans' })).not.toContain('·')
  })
})
