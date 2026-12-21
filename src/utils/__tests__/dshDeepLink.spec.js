import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DSH_URL,
  buildDshDailyBriefPrompt,
  buildDshDeepAnalysisPrompt,
  buildDshLimitUpNarrativePrompt,
  buildDshLimitUpPrompt,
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

  it('builds a limit-up prompt that carries prior leader/core context and ladder tools', () => {
    const prompt = buildDshLimitUpPrompt({
      symbol: '688023.SH',
      name: '安恒信息',
      date: '20261221',
      streak: 1,
      sector: '软件开发',
      reasoning: {
        tag: 'OA信创补涨',
        sector_role: '补涨',
        reason: '跟随板块龙头',
        leader_name: '格尔软件',
        leader_symbol: '603232.SH',
        leader_basis: '3板最高板',
        core_name: '用友网络',
        core_symbol: '600588.SH',
        core_basis: '软件开发成交额最大容量票',
        follow_basis: '1板且封板更晚',
      },
    })
    expect(prompt).toContain('stock-deep-analysis')
    expect(prompt).toContain('688023.SH')
    expect(prompt).toContain('limit_up_reasoning')
    expect(prompt).toContain('ladder_daily')
    expect(prompt).toContain('ladder_narrative')
    expect(prompt).toContain('20261221')
    expect(prompt).toContain('格尔软件')
    expect(prompt).toContain('用友网络')
    expect(prompt).toContain('1板且封板更晚')
    expect(buildDshLimitUpPrompt({ symbol: '' })).toBe('')
    expect(buildDshLimitUpPrompt({ symbol: '-' })).toBe('')
  })

  it('builds a limit-up narrative prompt with date and headline', () => {
    const prompt = buildDshLimitUpNarrativePrompt('20261221', '信创领涨')
    expect(prompt).toContain('20261221')
    expect(prompt).toContain('信创领涨')
    expect(prompt).toContain('ladder_daily')
    expect(prompt).toContain('limit_up_reasoning')
    expect(buildDshLimitUpNarrativePrompt('')).toBe('')
  })

  it('normalizes the DSH URL', () => {
    expect(resolveDshUrl()).toBe(DEFAULT_DSH_URL)
    expect(resolveDshUrl('http://127.0.0.1:3090')).toBe('http://127.0.0.1:3090/')
    expect(resolveDshUrl('http://127.0.0.1:3090/')).toBe('http://127.0.0.1:3090/')
  })
})
