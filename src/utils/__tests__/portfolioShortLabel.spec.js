import { describe, expect, it } from 'vitest'
import {
  cardDisplayName,
  portfolioKey,
  portfolioShortLabel,
  resolveCardDisplayNames,
  shortModelName,
} from '../portfolioOverviewFormat'

describe('shortModelName', () => {
  it('strips the common prefix, universe token and version suffix', () => {
    expect(shortModelName('research-csi1000-clean-raw5')).toBe('clean-raw5')
    expect(shortModelName('wf-csi1000-raw5-defensive-20d')).toBe('raw5-defensive')
    expect(shortModelName('sleeve-quality-lowrisk-v1')).toBe('quality-lowrisk')
  })

  it('leaves an already-short id alone', () => {
    expect(shortModelName('raw5')).toBe('raw5')
    expect(shortModelName('')).toBe('')
  })
})

describe('portfolioShortLabel', () => {
  const base = {
    strategy_name: '成长周期指数增强',
    universe_index: 'csi1000',
    top_n: 20,
    rebalance_days: 20,
    construction_mode: 'top_n',
  }

  it('leads with the model name and hides the default universe', () => {
    const label = portfolioShortLabel({ ...base, model_id: 'sleeve-quality-lowrisk-v1' })
    expect(label).toBe('quality-lowrisk · Top20 · 20d')
  })

  it('keeps a non-default universe', () => {
    const label = portfolioShortLabel({ ...base, universe_index: 'hs300', rebalance_days: 30 })
    expect(label).toBe('成长周期指数增强 · hs300 · Top20 · 30d')
  })

  it('names construction only when it is not plain top_n', () => {
    expect(portfolioShortLabel({ ...base, construction_mode: 'top_n_buffer' }))
      .toContain('buffer')
    expect(portfolioShortLabel({ ...base, construction_mode: 'top_n' })).not.toContain('buffer')
    expect(portfolioShortLabel({ ...base, construction_mode: 'industry_neutral' }))
      .toContain('行业中性')
  })

  it('marks a paused lineage', () => {
    expect(portfolioShortLabel({ ...base, paused: true })).toContain('暂停')
  })
})

describe('cardDisplayName', () => {
  const base = {
    strategy_name: 'CSI1000 模型评分 Top20 20日',
    universe_index: 'csi1000',
    top_n: 20,
    rebalance_days: 20,
    construction_mode: 'top_n',
  }

  it('prefers the curated narrative title', () => {
    const name = cardDisplayName({
      ...base,
      model_id: 'research-csi1000-clean-raw5',
      narrative: { title: 'raw5 实盘主策略（Top20 · 20日）' },
    })
    expect(name).toBe('raw5 实盘主策略（Top20 · 20日）')
  })

  it('derives a model-specific name when narrative is missing', () => {
    const name = cardDisplayName({
      ...base,
      model_id: 'sleeve-quality-lowrisk-v2',
      construction_mode: 'top_n_buffer',
      holding_buffer_n: 40,
    })
    expect(name).toBe('quality-lowrisk-v2 · Top20 · 20日 · 缓冲40')
  })

  it('keeps the model version and appends the universe when non-default', () => {
    const name = cardDisplayName({
      ...base,
      universe_index: 'hs300',
      model_id: 'sleeve-dividend-lowturn-v1',
    })
    expect(name).toBe('dividend-lowturn-v1 · hs300 · Top20 · 20日')
  })

  it('suffixes colliding card titles with the short hash', () => {
    const cards = [
      { ...base, params_hash: 'aaaaaaaa1111', params_hash_short: 'aaaaaaaa' },
      { ...base, params_hash: 'bbbbbbbb2222', params_hash_short: 'bbbbbbbb' },
    ]
    const names = resolveCardDisplayNames(cards)
    expect(names.get(portfolioKey(cards[0]))).toBe('CSI1000 模型评分 Top20 20日 #aaaaaaaa')
    expect(names.get(portfolioKey(cards[1]))).toBe('CSI1000 模型评分 Top20 20日 #bbbbbbbb')
  })
})
