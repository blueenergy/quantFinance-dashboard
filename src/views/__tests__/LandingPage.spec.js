import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import LandingPage from '../LandingPage.vue'

const PUBLIC_ROUTES = {
  '/api/current-date': {
    success: true,
    data: { default_date: '20261130', formatted_date: '2026年11月30日' },
  },
  '/api/data-pulse/overview': {
    success: true,
    overview: {
      sync_health: { healthy: 42, total_pipelines: 49, health_pct: 86 },
      news: { total: 19, age_minutes: 19, is_fresh: true, headlines: { 地缘政治: '某条国际要闻' } },
    },
  },
}

function jsonResponse(body, status = 200) {
  const text = JSON.stringify(body)
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    text: async () => text,
    json: async () => JSON.parse(text),
  }
}

function mountLanding() {
  return mount(LandingPage, { attachTo: document.body })
}

describe('LandingPage', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn(async (url) => {
      const path = String(url).split('?')[0]
      if (path === '/api/auth/captcha') {
        return jsonResponse({
          captcha_id: 'captcha-1',
          image: 'data:image/png;base64,iVBORw0KGgo=',
          expires_in: 300,
        })
      }
      if (path === '/api/auth/login') {
        return jsonResponse({ access_token: 'tok', token_type: 'bearer', user: { username: 'u' } })
      }
      if (PUBLIC_ROUTES[path]) return jsonResponse(PUBLIC_ROUTES[path])
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders the product story and keeps the login form on the landing page', () => {
    const wrapper = mountLanding()

    expect(wrapper.find('[data-testid="landing-page"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="login-page"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="login-username"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="login-submit"]').exists()).toBe(true)

    const text = wrapper.text()
    expect(text).toContain('人不该整天')
    expect(text).toContain('我们看到的问题')
    expect(text).toContain('可证伪')
  })

  it('tells the founder story and states the no-recommendation boundary', () => {
    const wrapper = mountLanding()

    const text = wrapper.text()
    expect(text).toContain('这套系统，最初是写给我自己的')
    expect(text).toContain('研发工作')
    expect(text).toContain('它不是荐股平台')
    expect(text).toContain('不荐股 · 不承诺收益')
    expect(text).toContain('不提供证券投资咨询或荐股服务')
  })

  it('offers the QQ community group without turning the page into a stock-tip channel', () => {
    const wrapper = mountLanding()

    const text = wrapper.text()
    expect(text).toContain('1094178091')
    expect(text).toContain('不荐股')

    const joinLinks = wrapper.findAll('a').filter((a) => a.attributes('href')?.includes('qun.qq.com'))
    expect(joinLinks.length).toBeGreaterThan(0)
  })

  it('links to the public research archive without turning the page into stock tips', () => {
    const wrapper = mountLanding()

    const text = wrapper.text()
    expect(text).toContain('研究档案')
    expect(text).toContain('今天出手了吗')

    const articleLinks = wrapper.findAll('a').filter((a) => a.attributes('href') === '/articles/national-team/')
    expect(articleLinks.length).toBeGreaterThan(0)

    const indexLinks = wrapper.findAll('a').filter((a) => a.attributes('href') === '/articles/')
    expect(indexLinks.length).toBeGreaterThan(0)
  })

  it('refreshes research cards from the public content manifest', async () => {
    PUBLIC_ROUTES['/articles/content.json'] = {
      articles: [
        {
          slug: 'from-manifest',
          url: '/articles/from-manifest/',
          title: '来自 manifest 的文章',
          summary: '这条摘要来自运行时 manifest。',
          kind_label: '研究',
          module_title: '测试模块',
          published_at: '2026-12-14',
          reading_time: 5,
          status: 'active',
          cover: '/articles/assets/national-team-cover.png',
        },
      ],
    }

    const wrapper = mountLanding()
    await flushPromises()

    expect(wrapper.text()).toContain('来自 manifest 的文章')
    const links = wrapper
      .findAll('a.landing-research-card')
      .filter((a) => a.attributes('href') === '/articles/from-manifest/')
    expect(links.length).toBeGreaterThan(0)

    delete PUBLIC_ROUTES['/articles/content.json']
  })

  it('re-emits login-success so the app shell can take over', async () => {
    const wrapper = mountLanding()
    await flushPromises()

    await wrapper.find('[data-testid="login-username"]').setValue('u')
    await wrapper.find('[data-testid="login-password"]').setValue('password123')
    await wrapper.find('[data-testid="login-captcha"]').setValue('ABCD')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const emitted = wrapper.emitted('login-success')
    expect(emitted).toBeTruthy()
    expect(emitted[0][0]).toMatchObject({ access_token: 'tok' })
  })

  it('pulls live signals from public endpoints only', async () => {
    const wrapper = mountLanding()
    await flushPromises()

    const calledPaths = fetchMock.mock.calls.map(([url]) => String(url).split('?')[0])
    expect(calledPaths).toContain('/api/current-date')
    expect(calledPaths).toContain('/api/data-pulse/overview')
    // 不拉个股排名：首页不出现任何具体标的
    expect(calledPaths).not.toContain('/api/stock-rankings')

    const text = wrapper.text()
    expect(text).toContain('2026-11-30（周一）') // 评分基准日 = T-1
    expect(text).toContain('2026-12-01（周二）') // 今天 = 基准日 + 1
    expect(text).toContain('42 / 49')
    expect(text).toContain('19 条')
  })

  it('never shows a concrete stock ticker on the landing page', async () => {
    const wrapper = mountLanding()
    await flushPromises()

    // A 股代码形如 600114.SH / 000001.SZ —— 出现在首页等于隐性荐股
    expect(wrapper.text()).not.toMatch(/\d{6}\.(SH|SZ)/)
  })

  it('humanizes a stale news age instead of printing raw minutes', async () => {
    // VOLC 侧要闻曾长期未更新：age_minutes = 224370（≈5 个月）
    PUBLIC_ROUTES['/api/data-pulse/overview'].overview.news = {
      total: 13,
      age_minutes: 224370,
      is_fresh: false,
      headlines: { 地缘政治: '某条国际要闻' },
    }

    const wrapper = mountLanding()
    await flushPromises()

    const text = wrapper.text()
    expect(text).not.toContain('224370')
    expect(text).toContain('13 条 · 5 个月前')
    // 数据陈旧时不能还宣称「实时抓取」
    expect(text).toContain('数据管道最近一次更新')
    expect(text).not.toContain('实时抓取')
  })

  it('stays usable when the live endpoints fail', async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = String(url).split('?')[0]
      if (path === '/api/auth/captcha') {
        return jsonResponse({
          captcha_id: 'captcha-1',
          image: 'data:image/png;base64,iVBORw0KGgo=',
          expires_in: 300,
        })
      }
      if (path === '/api/auth/login') {
        return jsonResponse({ access_token: 'tok', token_type: 'bearer', user: { username: 'u' } })
      }
      return jsonResponse({}, 500)
    })

    const wrapper = mountLanding()
    await flushPromises()

    expect(wrapper.find('[data-testid="landing-page"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="login-submit"]').exists()).toBe(true)
  })
})
