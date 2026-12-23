import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const apiMock = vi.hoisted(() => ({
  askKb: vi.fn(),
  searchKb: vi.fn(),
  listKbDocuments: vi.fn(),
  getKbDocumentStatus: vi.fn(),
  uploadKbDocument: vi.fn(),
  reparseKbDocument: vi.fn(),
  compareKbDocuments: vi.fn(),
  getKbCompareReport: vi.fn(),
  listKbFacts: vi.fn(),
}))

vi.mock('../src/api/kb', () => apiMock)

import KnowledgeBase from '../src/views/KnowledgeBase.vue'

function mountView(currentUser = { username: 'u', is_admin: false }) {
  return mount(KnowledgeBase, { props: { currentUser } })
}

async function clickButton(wrapper, text) {
  const button = wrapper.findAll('button').find((node) => node.text().includes(text))
  expect(button, `button containing ${text}`).toBeTruthy()
  await button.trigger('click')
  await flushPromises()
}

describe('KnowledgeBase view', () => {
  beforeEach(() => {
    apiMock.listKbDocuments.mockResolvedValue({ success: true, total: 0, limit: 50, offset: 0, items: [] })
    apiMock.askKb.mockResolvedValue({
      success: true,
      answer: '营业收入为 168,838,102,514.79 元 [S1]。',
      refused: false,
      refusal_reason: '',
      fabricated_numbers: [],
      invalid_refs: [],
      citations: [
        {
          ref: 'S1',
          doc_id: 'A02',
          title: '贵州茅台2025年年报',
          pages: [6],
          citable_page: true,
          quote: '2025年营业收入 168,838,102,514.79 元。',
        },
      ],
      retrieval: { allowed_doc_count: 1, hit_count: 1, latency_ms: 12, degraded: false, warnings: [] },
      model: 'fake-model',
      fallback_used: false,
      latency_ms: 100,
    })
    apiMock.searchKb.mockResolvedValue({
      success: true,
      hits: [
        {
          chunk_id: 'c1',
          doc_id: 'A02',
          title: '贵州茅台2025年年报',
          pages: [6],
          chunk_type: 'text',
          score: 0.9,
          content: '营业收入片段',
        },
      ],
      retrieval: { allowed_doc_count: 1, latency_ms: 5, degraded: false, warnings: [] },
    })
    apiMock.listKbFacts.mockResolvedValue({
      success: true,
      total: 1,
      items: [
        {
          fact_id: 'f1',
          ts_code: '600519.SH',
          period: '2025-12-31',
          period_basis: 'actual',
          metric: 'revenue',
          value_raw: '168,838,102,514.79',
          unit_raw: '元',
          doc_id: 'A02',
          page: 6,
          review_status: 'approved',
        },
      ],
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('runs QA and renders answer, citation and retrieval metadata', async () => {
    const wrapper = mountView()
    await flushPromises()
    await wrapper.find('textarea').setValue('2025 营收是多少？')
    await clickButton(wrapper, '提问')

    expect(apiMock.askKb).toHaveBeenCalledWith({
      query: '2025 营收是多少？',
      filters: {},
      top_k: undefined,
    })
    expect(wrapper.text()).toContain('168,838,102,514.79')
    expect(wrapper.text()).toContain('贵州茅台2025年年报')
    expect(wrapper.text()).toContain('第 6 页')
    expect(wrapper.text()).toContain('fake-model')
  })

  it('renders refusal clearly and sends cleaned filters', async () => {
    apiMock.askKb.mockResolvedValue({
      success: true,
      answer: '知识库中没有足够依据。',
      refused: true,
      refusal_reason: 'no_hits',
      fabricated_numbers: [],
      invalid_refs: [],
      citations: [],
      retrieval: { allowed_doc_count: 0, hit_count: 0, degraded: false, warnings: [] },
      latency_ms: 50,
    })
    const wrapper = mountView()
    await flushPromises()
    const inputs = wrapper.findAll('.kb-filter-grid input')
    await inputs[0].setValue('600519')
    await inputs[1].setValue('  ')
    await wrapper.find('textarea').setValue('其他公司营收')
    await clickButton(wrapper, '提问')

    expect(apiMock.askKb.mock.calls[0][0].filters).toEqual({ ticker: '600519' })
    expect(wrapper.text()).toContain('未作答')
    expect(wrapper.text()).toContain('no_hits')
  })

  it('supports search-only mode without calling QA', async () => {
    const wrapper = mountView()
    await flushPromises()
    await clickButton(wrapper, '仅检索')
    await wrapper.find('textarea').setValue('现金流')
    await wrapper.find('.kb-btn--primary').trigger('click')
    await flushPromises()

    expect(apiMock.searchKb).toHaveBeenCalledTimes(1)
    expect(apiMock.askKb).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('营业收入片段')
    expect(wrapper.text()).toContain('score 0.9000')
  })

  it('hides admin upload for normal users and shows it for admins', async () => {
    const normal = mountView({ username: 'u', is_admin: false })
    await flushPromises()
    await clickButton(normal, '文档库')
    expect(normal.text()).not.toContain('上传文档（管理员）')
    expect(normal.findAll('button').some((b) => b.text() === '重解析')).toBe(false)

    const admin = mountView({ username: 'admin', is_admin: true })
    await flushPromises()
    await clickButton(admin, '文档库')
    expect(admin.text()).toContain('上传文档（管理员）')
  })

  it('uploads metadata as FormData from admin form', async () => {
    apiMock.uploadKbDocument.mockResolvedValue({
      success: true,
      duplicate: false,
      doc_id: 'D01',
      status: 'pending',
      job_id: 'job-1',
    })
    const wrapper = mountView({ username: 'admin', is_admin: true })
    await flushPromises()
    await clickButton(wrapper, '文档库')

    const file = new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' })
    const fileInput = wrapper.find('input[type="file"]')
    Object.defineProperty(fileInput.element, 'files', { value: [file], configurable: true })
    await fileInput.trigger('change')

    const inputs = wrapper.findAll('form.kb-form-grid input[type="text"]')
    await inputs[0].setValue('测试年报')
    await wrapper.find('form.kb-form-grid select').setValue('annual_report')

    await wrapper.find('form.kb-form-grid').trigger('submit')
    await flushPromises()

    expect(apiMock.uploadKbDocument).toHaveBeenCalledTimes(1)
    const formData = apiMock.uploadKbDocument.mock.calls[0][0]
    expect(formData).toBeInstanceOf(FormData)
    expect(formData.get('title')).toBe('测试年报')
    expect(formData.get('doc_type')).toBe('annual_report')
    expect(formData.get('file')).toBeTruthy()
    expect(wrapper.text()).toContain('D01')
  })

  it('renders compare diff summary and items', async () => {
    apiMock.compareKbDocuments.mockResolvedValue({
      success: true,
      report_id: 'cmp_1',
      created_by: 'admin',
      model: 'fake-model',
      latency_ms: 2000,
      explanation: '两份年报营收一致。',
      explanation_error: '',
      fabricated_numbers: [],
      diff: {
        version: 'factdiff-1',
        summary: { left_facts: 1, right_facts: 1, items: 1, match: 1 },
        items: [
          {
            status: 'match',
            key: { metric: 'revenue', period: '2025-12-31', period_basis: 'actual', caliber: '' },
            left: [{ fact_id: 'l1', doc_id: 'B01', value_raw: '100', unit_raw: '元', page: 3 }],
            right: [{ fact_id: 'r1', doc_id: 'B02', value_raw: '100', unit_raw: '元', page: 4 }],
            abs_diff: '0',
            pct_diff: '0',
            range_check: 'equal',
          },
        ],
      },
    })
    const wrapper = mountView()
    await flushPromises()
    await clickButton(wrapper, '跨源对比')
    const textInputs = wrapper.findAll('.kb-compare-pickers input')
    await textInputs[0].setValue('B01')
    await textInputs[1].setValue('B02')
    await clickButton(wrapper, '开始对比')

    expect(apiMock.compareKbDocuments).toHaveBeenCalledWith({
      left_doc_ids: ['B01'],
      right_doc_ids: ['B02'],
      explain: true,
      absolute_tolerance: '0',
      relative_tolerance: '0',
    })
    expect(wrapper.text()).toContain('两份年报营收一致')
    expect(wrapper.text()).toContain('revenue')
    expect(wrapper.text()).toContain('B01 p.3')
    expect(wrapper.text()).toContain('B02 p.4')
  })

  it('loads facts with filters', async () => {
    const wrapper = mountView()
    await flushPromises()
    await clickButton(wrapper, '事实库')
    const inputs = wrapper.findAll('.kb-filter-grid input')
    await inputs[0].setValue('600519.SH')
    await clickButton(wrapper, '查询')

    expect(apiMock.listKbFacts).toHaveBeenCalledWith({ ts_code: '600519.SH', limit: 200 })
    expect(wrapper.text()).toContain('168,838,102,514.79')
    expect(wrapper.text()).toContain('revenue')
  })
})
