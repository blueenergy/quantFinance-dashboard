import { describe, expect, it } from 'vitest'
import { buildDeepLinkHref, parseDeepLinkFromUrl } from '../appDeepLinks.js'

describe('app deep links', () => {
  it('builds chart links with symbol params', () => {
    expect(buildDeepLinkHref('chart', { symbol: '600519.SH' })).toBe('/?tab=chart&symbol=600519.SH')
  })

  it('parses chart links with symbol params', () => {
    expect(parseDeepLinkFromUrl('?tab=chart&symbol=600519.SH')).toEqual({
      tab: 'chart',
      params: { symbol: '600519.SH' },
    })
  })

  it('rejects chart links without a symbol', () => {
    expect(parseDeepLinkFromUrl('?tab=chart')).toBeNull()
  })

  it('parses stock workbench links without a symbol', () => {
    expect(parseDeepLinkFromUrl('?tab=stock-workbench')).toEqual({
      tab: 'stock-workbench',
      params: {},
    })
  })

  it('builds stock workbench links with swot finding params', () => {
    expect(
      buildDeepLinkHref('stock-workbench', {
        symbol: '300196.SZ',
        panel: 'swot',
        dimension: 'strength',
        findingKey: 'profitability.roe_high',
      }),
    ).toBe(
      '/?tab=stock-workbench&symbol=300196.SZ&panel=swot&dimension=strength&findingKey=profitability.roe_high',
    )
  })

  it('parses stock workbench swot deep links', () => {
    expect(
      parseDeepLinkFromUrl(
        '?tab=stock-workbench&symbol=300196.SZ&panel=swot&dimension=weakness&findingKey=growth.profit_negative',
      ),
    ).toEqual({
      tab: 'stock-workbench',
      params: {
        symbol: '300196.SZ',
        panel: 'swot',
        dimension: 'weakness',
        findingKey: 'growth.profit_negative',
      },
    })
  })

  it('builds portfolio overview links with lineage params', () => {
    expect(
      buildDeepLinkHref('portfolio-overview', {
        strategy: 'growth_cycle_active',
        params_hash: 'abc123',
        panel: 'cycle',
        plan_id: 'plan-9',
      }),
    ).toBe(
      '/?tab=portfolio-overview&strategy=growth_cycle_active&params_hash=abc123&panel=cycle&plan_id=plan-9',
    )
  })

  it('builds and parses portfolio research links with a row hint', () => {
    expect(
      buildDeepLinkHref('portfolio-research', {
        job_id: 'job-1',
        result_id: 'result-1',
        combo_key: 'combo-1',
        row_metric: 0.3684,
        ignored: 'x',
      }),
    ).toBe('/?tab=portfolio-research&job_id=job-1&result_id=result-1&combo_key=combo-1&row_metric=0.3684')

    expect(
      parseDeepLinkFromUrl(
        '?tab=portfolio-research&job_id=job-1&result_id=result-1&combo_key=combo-1&row_metric=0.3684',
      ),
    ).toEqual({
      tab: 'portfolio-research',
      params: {
        job_id: 'job-1',
        result_id: 'result-1',
        combo_key: 'combo-1',
        row_metric: '0.3684',
      },
    })
  })

  it('parses portfolio overview links without requiring strategy or hash', () => {
    expect(parseDeepLinkFromUrl('?tab=portfolio-overview')).toEqual({
      tab: 'portfolio-overview',
      params: {},
    })
    expect(
      parseDeepLinkFromUrl(
        '?tab=portfolio-overview&strategy=alpha&params_hash=hash-a&panel=holdings&plan_id=plan-1',
      ),
    ).toEqual({
      tab: 'portfolio-overview',
      params: {
        strategy: 'alpha',
        params_hash: 'hash-a',
        panel: 'holdings',
        plan_id: 'plan-1',
      },
    })
  })
})
