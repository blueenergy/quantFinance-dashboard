import { describe, expect, it } from 'vitest'
import {
  accountLineageKey,
  groupLineageHoldings,
  lineageDisplayName,
} from '../features/portfolio/lineageHoldings.js'

describe('lineage holdings grouping', () => {
  it('groups rows by strategy template and params hash while preserving duplicate symbols per strategy', () => {
    const groups = groupLineageHoldings([
      {
        symbol: '600114.SH',
        stock_name: '上海机电',
        strategy_template_id: 'alpha',
        strategy_name: 'Alpha',
        params_hash: 'hash-alpha-1',
        shares: 800,
        paused: false,
      },
      {
        symbol: '300750.SZ',
        stock_name: '宁德时代',
        strategy_template_id: 'alpha',
        strategy_name: 'Alpha',
        params_hash: 'hash-alpha-1',
        shares: 400,
        paused: true,
      },
      {
        symbol: '600114.SH',
        stock_name: '上海机电',
        strategy_template_id: 'beta',
        strategy_name: 'Beta',
        params_hash: 'hash-beta-1',
        shares: 200,
        paused: false,
      },
    ])

    expect(groups).toHaveLength(2)
    expect(groups[0]).toMatchObject({
      strategy_template_id: 'alpha',
      params_hash: 'hash-alpha-1',
      params_hash_short: 'hash-alp',
      totalShares: 1200,
      paused: true,
    })
    expect(groups[0].holdings.map((row) => row.symbol)).toEqual(['600114.SH', '300750.SZ'])
    expect(groups[1].strategy_template_id).toBe('beta')
    expect(groups[1].holdings).toHaveLength(1)
    expect(accountLineageKey(groups[0])).toBe('alpha:hash-alpha-1')
    expect(lineageDisplayName(groups[0])).toBe('Alpha · hash-alp')
  })

  it('drops rows without lineage identity and is empty for invalid input', () => {
    expect(groupLineageHoldings([{ symbol: '600114.SH', shares: 100 }])).toEqual([])
    expect(groupLineageHoldings(null)).toEqual([])
    expect(lineageDisplayName({ strategy_template_id: 'manual' })).toBe('manual · -')
  })
})
