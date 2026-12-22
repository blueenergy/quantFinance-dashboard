import { describe, expect, it } from 'vitest'
import {
  assistantContextKey,
  describeAssistantContext,
  resetAssistantContext,
  resolveAssistantContext,
  setAssistantActiveTab,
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
})
