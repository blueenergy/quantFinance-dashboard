import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import {
  HOLDING_KLINE_DEFAULT_TF,
  HOLDING_KLINE_HOVER_DELAY_MS,
  createHoldingKlineLoader,
  useHoldingKline,
} from '../useHoldingKline'

vi.mock('../../utils/chartDom', () => ({
  waitForChartDom: vi.fn(async () => true),
}))

const capturedOptions = []
vi.mock('../../utils/echarts/loadEcharts', () => ({
  loadEcharts: vi.fn(async () => ({
    init: () => ({
      setOption: vi.fn((option) => capturedOptions.push(option)),
      resize: vi.fn(),
      dispose: vi.fn(),
      on: vi.fn(),
      dispatchAction: vi.fn(),
      clear: vi.fn(),
    }),
  })),
}))

function fakeEvent(left = 100, right = 180, top = 300, bottom = 330) {
  return {
    currentTarget: {
      getBoundingClientRect: () => ({ left, right, top, bottom, width: right - left, height: bottom - top }),
    },
  }
}

function mountHoldingKline(options = {}) {
  let api
  const Host = defineComponent({
    setup() {
      api = useHoldingKline(options)
      return () => null
    },
  })
  const wrapper = mount(Host)
  return { wrapper, get api() { return api } }
}

describe('createHoldingKlineLoader', () => {
  it('fetches rows once per symbol and timeframe and caches afterwards', async () => {
    const fetchKline = vi.fn(async () => ({ rows: [{ trade_date: '20261225', close: 10 }] }))
    const loader = createHoldingKlineLoader({ fetchKline })

    const first = await loader.load('600000.SH', '1d')
    const second = await loader.load('600000.SH', '1d')

    expect(fetchKline).toHaveBeenCalledTimes(1)
    expect(fetchKline).toHaveBeenCalledWith('600000.SH', '1d')
    expect(first.rows).toHaveLength(1)
    expect(second).toBe(first)
  })

  it('caches failures so a broken symbol does not refetch on every hover', async () => {
    const fetchKline = vi.fn(async () => {
      throw new Error('boom')
    })
    const loader = createHoldingKlineLoader({ fetchKline })

    const first = await loader.load('000001.SZ', '1d')
    const second = await loader.load('000001.SZ', '1d')

    expect(fetchKline).toHaveBeenCalledTimes(1)
    expect(first.status).toBe('error')
    expect(first.rows).toEqual([])
    expect(second).toBe(first)
  })

  it('evicts least-recently-used entries past the limit', async () => {
    const fetchKline = vi.fn(async () => ({ rows: [] }))
    const loader = createHoldingKlineLoader({ fetchKline, limit: 2 })

    await loader.load('600000.SH', '1d')
    await loader.load('300750.SZ', '1d')
    await loader.load('000001.SZ', '1d') // evicts 600000 (oldest)
    expect(fetchKline).toHaveBeenCalledTimes(3)

    await loader.load('300750.SZ', '1d') // still cached
    await loader.load('000001.SZ', '1d') // still cached
    expect(fetchKline).toHaveBeenCalledTimes(3)

    await loader.load('600000.SH', '1d') // was evicted -> refetch
    expect(fetchKline).toHaveBeenCalledTimes(4)
  })
})

describe('useHoldingKline', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('defaults to daily bars and waits before hitting the network', async () => {
    const loader = { load: vi.fn(async () => ({ rows: [{ trade_date: '20261225' }], status: 'ok' })) }
    const host = mountHoldingKline({ loader, delayMs: HOLDING_KLINE_HOVER_DELAY_MS })

    expect(host.api.tf.value).toBe(HOLDING_KLINE_DEFAULT_TF)
    host.api.hover('600000.SH', fakeEvent())

    expect(host.api.activeSymbol.value).toBe('600000.SH')
    expect(host.api.anchorRect.value).toMatchObject({ left: 100, right: 180, top: 300 })
    expect(loader.load).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(HOLDING_KLINE_HOVER_DELAY_MS)
    expect(loader.load).toHaveBeenCalledWith('600000.SH', '1d')
    await flushPromises()
    expect(host.api.rows.value).toHaveLength(1)
    expect(host.api.loading.value).toBe(false)
  })

  it('does not fetch when the pointer leaves before the delay elapses', async () => {
    const loader = { load: vi.fn(async () => ({ rows: [], status: 'ok' })) }
    const host = mountHoldingKline({ loader, delayMs: HOLDING_KLINE_HOVER_DELAY_MS })

    host.api.hover('600000.SH', fakeEvent())
    host.api.leave()
    await vi.advanceTimersByTimeAsync(HOLDING_KLINE_HOVER_DELAY_MS * 2)

    expect(loader.load).not.toHaveBeenCalled()
    expect(host.api.activeSymbol.value).toBe('')
  })

  it('switching timeframe refetches for the same symbol immediately', async () => {
    const loader = { load: vi.fn(async () => ({ rows: [{ trade_date: '20261225' }], status: 'ok' })) }
    const host = mountHoldingKline({ loader, delayMs: HOLDING_KLINE_HOVER_DELAY_MS })

    host.api.hover('600000.SH', fakeEvent())
    await vi.advanceTimersByTimeAsync(HOLDING_KLINE_HOVER_DELAY_MS)
    await flushPromises()
    expect(loader.load).toHaveBeenLastCalledWith('600000.SH', '1d')

    host.api.setTf('1w')
    expect(host.api.tf.value).toBe('1w')
    await flushPromises()
    expect(loader.load).toHaveBeenLastCalledWith('600000.SH', '1w')

    host.api.setTf('1m')
    await flushPromises()
    expect(loader.load).toHaveBeenLastCalledWith('600000.SH', '1m')
  })

  it('ignores invalid timeframes and stale responses', async () => {
    let resolveFirst
    const firstPromise = new Promise((resolve) => { resolveFirst = resolve })
    const loader = {
      load: vi.fn()
        .mockReturnValueOnce(firstPromise)
        .mockResolvedValueOnce({ rows: [{ trade_date: '20260101' }], status: 'ok' }),
    }
    const host = mountHoldingKline({ loader, delayMs: 1 })

    host.api.setTf('nope')
    expect(host.api.tf.value).toBe('1d')

    host.api.hover('600000.SH', fakeEvent())
    await vi.advanceTimersByTimeAsync(1)
    host.api.leave()
    resolveFirst({ rows: [{ trade_date: 'old' }], status: 'ok' })
    await flushPromises()
    expect(host.api.rows.value).toEqual([])
    expect(host.api.loading.value).toBe(false)
  })

  it('surfaces load errors as a message', async () => {
    const loader = { load: vi.fn(async () => ({ rows: [], status: 'error', error: new Error('x') })) }
    const host = mountHoldingKline({ loader, delayMs: 1 })

    host.api.hover('600000.SH', fakeEvent())
    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()

    expect(host.api.error.value).toBe('加载 K 线失败')
    expect(host.api.rows.value).toEqual([])
  })
})

describe('HoldingKlinePopover', () => {
  it('renders the header, timeframe buttons, and chart slot', async () => {
    const { default: HoldingKlinePopover } = await import('../../components/portfolio/HoldingKlinePopover.vue')
    const wrapper = mount(HoldingKlinePopover, {
      attachTo: document.body,
      props: {
        symbol: '600000.SH',
        name: '浦发银行',
        tf: '1d',
        rows: [{ trade_date: '20261225', open: 10, high: 11, low: 9, close: 10.5, vol: 100 }],
        anchorRect: { left: 100, right: 180, top: 300, bottom: 330 },
      },
    })

    const panel = document.body.querySelector('.holding-kline-popover')
    expect(panel).not.toBeNull()
    expect(panel.textContent).toContain('600000.SH')
    expect(panel.textContent).toContain('浦发银行')
    const buttons = Array.from(panel.querySelectorAll('.holding-kline-popover__tf-btn'))
    expect(buttons.map((b) => b.textContent.trim())).toEqual(['日K', '周K', '月K'])
    expect(buttons.find((b) => b.classList.contains('active')).textContent.trim()).toBe('日K')

    buttons.find((b) => b.textContent.trim() === '周K').click()
    expect(wrapper.emitted('set-tf')?.[0]).toEqual(['1w'])

    wrapper.unmount()
  })

  it('shows loading/error/empty states', async () => {
    const { default: HoldingKlinePopover } = await import('../../components/portfolio/HoldingKlinePopover.vue')
    const wrapper = mount(HoldingKlinePopover, {
      attachTo: document.body,
      props: { symbol: '600000.SH', loading: true },
    })
    expect(document.body.querySelector('.holding-kline-popover').textContent).toContain('正在加载 K 线')

    await wrapper.setProps({ loading: false, error: '加载 K 线失败' })
    expect(document.body.querySelector('.holding-kline-popover').textContent).toContain('加载 K 线失败')

    await wrapper.setProps({ error: '', rows: [] })
    expect(document.body.querySelector('.holding-kline-popover').textContent).toContain('暂无 K 线数据')
    wrapper.unmount()
  })

  it('sits flush on the code cell so the pointer can reach it', async () => {
    const { default: HoldingKlinePopover } = await import('../../components/portfolio/HoldingKlinePopover.vue')
    const wrapper = mount(HoldingKlinePopover, {
      attachTo: document.body,
      props: {
        symbol: '600000.SH',
        anchorRect: { left: 100, right: 180, top: 300, bottom: 330 },
        rows: [{ trade_date: '20261225' }],
      },
    })
    const panel = document.body.querySelector('.holding-kline-popover')
    expect(panel.style.left).toBe('186px')
    expect(panel.style.top).toBe('300px')
    wrapper.unmount()
  })

  it('does not emit hover-leave when the pointer lands back on the code cell', async () => {
    const { default: HoldingKlinePopover } = await import('../../components/portfolio/HoldingKlinePopover.vue')
    const wrapper = mount(HoldingKlinePopover, {
      attachTo: document.body,
      props: {
        symbol: '600000.SH',
        anchorRect: { left: 100, right: 180, top: 300, bottom: 330 },
        rows: [{ trade_date: '20261225' }],
      },
    })
    const panel = document.body.querySelector('.holding-kline-popover')
    panel.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true, clientX: 120, clientY: 315 }))
    expect(wrapper.emitted('hover-leave')).toBeUndefined()

    panel.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true, clientX: 600, clientY: 315 }))
    expect(wrapper.emitted('hover-leave')).toHaveLength(1)
    wrapper.unmount()
  })
})

describe('HoldingKlinePopover fullscreen and G/S defaults', () => {
  it('shows G/S only in fullscreen and forwards fullscreen-change', async () => {
    const { default: HoldingKlinePopover } = await import('../../components/portfolio/HoldingKlinePopover.vue')
    const wrapper = mount(HoldingKlinePopover, {
      attachTo: document.body,
      props: {
        symbol: '600000.SH',
        anchorRect: { left: 100, right: 180, top: 300, bottom: 330 },
        rows: [{ trade_date: '20261225', open: 10, high: 11, low: 9, close: 10.5, vol: 100 }],
      },
      global: {
        stubs: {
          StockKLineChart: {
            name: 'StockKLineChart',
            props: ['chartMeta'],
            template: '<div class="chart-stub">{{ chartMeta.showDecisionGs ? "gs" : "nogs" }}</div>',
          },
        },
      },
    })
    const chart = wrapper.findComponent({ name: 'StockKLineChart' })
    expect(chart.props('chartMeta').showDecisionGs).toBe(false)
    expect(chart.props('chartMeta').showMa).toBe(true)

    chart.vm.$emit('fullscreen-change', true)
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('fullscreen-change')?.[0]).toEqual([true])
    expect(chart.props('chartMeta').showDecisionGs).toBe(true)

    chart.vm.$emit('fullscreen-change', false)
    await wrapper.vm.$nextTick()
    expect(chart.props('chartMeta').showDecisionGs).toBe(false)
    wrapper.unmount()
  })
})

describe('StockKLineChart G/S marker gating', () => {
  const attach = () => {
    const host = document.createElement('div')
    host.style.width = '400px'
    host.style.height = '300px'
    document.body.appendChild(host)
    return host
  }

  it('skips auto-collected G/S scatter markers when showDecisionGs is false', async () => {
    const { default: StockKLineChart } = await import('../../components/StockKLineChart.vue')
    const host = attach()
    capturedOptions.length = 0
    const wrapper = mount(StockKLineChart, {
      attachTo: host,
      props: {
        records: [{ trade_date: '20261225', open: 10, high: 11, low: 9, close: 10.5, vol: 100, mj20: 10, gs_signal: 'g' }],
        chartMeta: { showDecisionGs: false, showMa: true },
      },
    })
    await flushPromises()
    const option = capturedOptions[capturedOptions.length - 1]
    expect(option.series.some((item) => item.name === 'G')).toBe(false)
    expect(option.series.some((item) => item.name === '决策线')).toBe(false)
    wrapper.unmount()
    host.remove()
  })

  it('shows G/S markers when showDecisionGs is true', async () => {
    const { default: StockKLineChart } = await import('../../components/StockKLineChart.vue')
    const host = attach()
    capturedOptions.length = 0
    const wrapper = mount(StockKLineChart, {
      attachTo: host,
      props: {
        records: [{ trade_date: '20261225', open: 10, high: 11, low: 9, close: 10.5, vol: 100, mj20: 10, gs_signal: 'g' }],
        chartMeta: { showDecisionGs: true, showMa: true },
      },
    })
    await flushPromises()
    const option = capturedOptions[capturedOptions.length - 1]
    expect(option.series.some((item) => item.name === 'G')).toBe(true)
    expect(option.series.some((item) => item.name === '决策线')).toBe(true)
    wrapper.unmount()
    host.remove()
  })
})
