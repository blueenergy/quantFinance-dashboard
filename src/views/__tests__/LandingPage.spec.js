import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import LandingPage from '../LandingPage.vue'

const PUBLIC_ROUTES = {
  '/api/current-date': {
    success: true,
    data: { default_date: '20261130', formatted_date: '2026年11月30日' },
  },
  '/api/stock-rankings': {
    success: true,
    data: [
      {
        symbol: '605599.SH',
        name: '菜百股份',
        composite_score: { balanced: 73.98 },
      },
    ],
  },
  '/api/data-pulse/overview': {
    success: true,
    overview: {
      sync_health: { healthy: 41, total_pipelines: 49, health_pct: 84 },
      news: { headlines: { 地缘政治: '某条国际要闻' } },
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
    expect(text).toContain('少数人的专利')
    expect(text).toContain('我们看到的问题')
    expect(text).toContain('可证伪')
  })

  it('re-emits login-success so the app shell can take over', async () => {
    const wrapper = mountLanding()

    await wrapper.find('[data-testid="login-username"]').setValue('u')
    await wrapper.find('[data-testid="login-password"]').setValue('password123')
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
    expect(calledPaths).toContain('/api/stock-rankings')
    expect(calledPaths).toContain('/api/data-pulse/overview')

    const text = wrapper.text()
    expect(text).toContain('2026-11-30')
    expect(text).toContain('41 / 49')
    expect(text).toContain('菜百股份')
  })

  it('stays usable when the live endpoints fail', async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = String(url).split('?')[0]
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
