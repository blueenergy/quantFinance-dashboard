import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const fetchSentimentBoard = vi.fn()
const fetchSentimentNarrative = vi.fn()
const fetchIrmQaSummary = vi.fn()
const fakeChart = {
  setOption: vi.fn(),
  dispose: vi.fn(),
  resize: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
}
const loadEcharts = vi.fn(async () => ({
  init: () => fakeChart,
}))

vi.mock('../src/api/sentiment.js', () => ({
  fetchSentimentBoard: (...args) => fetchSentimentBoard(...args),
  fetchSentimentNarrative: (...args) => fetchSentimentNarrative(...args),
  fetchIrmQaSummary: (...args) => fetchIrmQaSummary(...args),
}))

vi.mock('../src/utils/echarts/loadEcharts.js', () => ({
  loadEcharts: (...args) => loadEcharts(...args),
}))

import SentimentBoard from '../src/components/SentimentBoard.vue'

const BOARD = {
  success: true,
  date: '20261210',
  latest_date: '20261210',
  summary: {
    total: 5212,
    up: 2577,
    down: 2490,
    flat: 145,
    median_pct_chg: 0,
    attention_p80: 80,
    inst_p20: 0.1354,
  },
  top: [{
    ts_code: '000066.SZ',
    name: '中国长城',
    attention_index: 96,
    inst_participation: 0.3213,
    pct_chg: -1.32,
    turnover_rate: 9.23,
    composite_score: 63.37,
  }],
  divergence: [],
  scatter: [{
    ts_code: '000066.SZ',
    name: '中国长城',
    attention_index: 96,
    inst_participation: 0.3213,
    pct_chg: -1.32,
    turnover_rate: 9.23,
  }],
  news: [],
  keywords: { AI: 4, 涨停: 2 },
  history: [],
  meta: { signal_note: '聚合情绪指标，仅作描述，不构成交易信号' },
}

const NARRATIVE = {
  success: true,
  date: '20261210',
  headline: '人气集中在 AI 方向，但机构参与偏低',
  bullets: [
    '全市场涨跌互现。',
    'Top20 多数下跌。',
    '高关注/低机构 10 只。',
    '无昨日对比数据。',
  ],
  caveat: '仅为数据解读，不构成投资建议。',
  model: 'deepseek-chat',
  created_at: '2026-12-11T08:00:00+00:00',
}

const IRM = {
  success: true,
  date: '20261210',
  count: 1,
  summaries: [{
    ts_code: '000066.SZ',
    name: '中国长城',
    qa_count: 12,
    in_holdings: true,
    concerns: ['股东户数变化'],
    management_tone: ['公司口径：以定期报告为准'],
    evidence_quote: '公司将持续做好经营管理。',
    themes: ['信创'],
  }],
}

function mountBoard() {
  return mount(SentimentBoard, {
    global: {
      stubs: {
        'v-btn': true,
        'v-progress-circular': true,
        'v-dialog': true,
        'v-card': true,
        'v-card-title': true,
        'v-card-text': true,
      },
    },
  })
}

describe('SentimentBoard', () => {
  beforeEach(() => {
    fetchSentimentBoard.mockReset().mockResolvedValue(BOARD)
    fetchSentimentNarrative.mockReset().mockResolvedValue(NARRATIVE)
    fetchIrmQaSummary.mockReset().mockResolvedValue(IRM)
    loadEcharts.mockClear()
    Object.values(fakeChart).forEach((fn) => fn.mockClear?.())
  })

  it('renders KPI, top table and news keywords from the API payload', async () => {
    const wrapper = mountBoard()
    await flushPromises()

    expect(wrapper.text()).toContain('舆情面板')
    expect(wrapper.text()).toContain('覆盖股票')
    expect(wrapper.text()).toContain('5,212')
    expect(wrapper.text()).toContain('中国长城')
    expect(wrapper.text()).toContain('AI 4')
    expect(wrapper.text()).toContain('今日读法')
    expect(wrapper.text()).toContain('人气头部偏下跌')
    expect(wrapper.text()).toContain('AI 解读')
    expect(wrapper.text()).toContain('人气集中在 AI 方向，但机构参与偏低')
    expect(wrapper.text()).toContain('仅为数据解读，不构成投资建议。')
    expect(wrapper.text()).toContain('投资者问答')
    expect(wrapper.text()).toContain('股东户数变化')
    expect(wrapper.text()).toContain('公司口径：以定期报告为准')
    await wrapper.find('.help-toggle').trigger('click')
    expect(wrapper.text()).toContain('四象限怎么读')
    expect(wrapper.text()).toContain('关注指数（0–100）')
    expect(wrapper.find('.scatter-chart').exists()).toBe(true)
    expect(fakeChart.setOption).toHaveBeenCalled()
  })

  it('shows the API error instead of an empty board', async () => {
    fetchSentimentBoard.mockResolvedValueOnce({ success: false, error: '暂无数据' })
    const wrapper = mountBoard()
    await flushPromises()

    expect(wrapper.text()).toContain('暂无数据')
    expect(wrapper.find('.kpi-grid').exists()).toBe(false)
  })
})
