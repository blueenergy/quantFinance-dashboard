import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DSH_URL,
  buildDshDailyBriefPrompt,
  buildDshDeepAnalysisPrompt,
  buildDshModelTrainingPrompt,
  resolveDshUrl,
} from '../dshDeepLink'

describe('dshDeepLink', () => {
  it('builds a prompt with the stock symbol and skill name', () => {
    const prompt = buildDshDeepAnalysisPrompt('600114.SH')
    expect(prompt).toContain('600114.SH')
    expect(prompt).toContain('stock-deep-analysis')
  })

  it('builds a daily-brief prompt that reads the latest memo', () => {
    const prompt = buildDshDailyBriefPrompt('600114.SH')
    expect(prompt).toContain('600114.SH')
    expect(prompt).toContain('analysis-memos')
    expect(prompt).toContain('每日 brief')
  })

  it('returns an empty prompt for empty or placeholder symbols', () => {
    expect(buildDshDeepAnalysisPrompt('')).toBe('')
    expect(buildDshDeepAnalysisPrompt('-')).toBe('')
    expect(buildDshDailyBriefPrompt('')).toBe('')
    expect(buildDshDailyBriefPrompt('-')).toBe('')
  })

  it('builds a model-training diagnosis prompt with job id, name and skill', () => {
    const prompt = buildDshModelTrainingPrompt('job-123', 'csi1000 ridge')
    expect(prompt).toContain('model-training-diagnosis')
    expect(prompt).toContain('job-123')
    expect(prompt).toContain('csi1000 ridge')
    expect(prompt).toContain('只读')
    expect(buildDshModelTrainingPrompt('job-123')).toContain('job-123')
    expect(buildDshModelTrainingPrompt('')).toBe('')
    expect(buildDshModelTrainingPrompt('-')).toBe('')
    expect(buildDshModelTrainingPrompt('  ')).toBe('')
  })

  it('normalizes the DSH URL', () => {
    expect(resolveDshUrl()).toBe(DEFAULT_DSH_URL)
    expect(resolveDshUrl('http://127.0.0.1:3090')).toBe('http://127.0.0.1:3090/')
    expect(resolveDshUrl('http://127.0.0.1:3090/')).toBe('http://127.0.0.1:3090/')
  })
})
