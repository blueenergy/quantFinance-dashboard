import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DSH_URL,
  buildDshDeepAnalysisPrompt,
  resolveDshUrl,
} from '../dshDeepLink'

describe('dshDeepLink', () => {
  it('builds a prompt with the stock symbol and skill name', () => {
    const prompt = buildDshDeepAnalysisPrompt('600114.SH')
    expect(prompt).toContain('600114.SH')
    expect(prompt).toContain('stock-deep-analysis')
  })

  it('returns an empty prompt for empty or placeholder symbols', () => {
    expect(buildDshDeepAnalysisPrompt('')).toBe('')
    expect(buildDshDeepAnalysisPrompt('-')).toBe('')
  })

  it('normalizes the DSH URL', () => {
    expect(resolveDshUrl()).toBe(DEFAULT_DSH_URL)
    expect(resolveDshUrl('http://127.0.0.1:3090')).toBe('http://127.0.0.1:3090/')
    expect(resolveDshUrl('http://127.0.0.1:3090/')).toBe('http://127.0.0.1:3090/')
  })
})
