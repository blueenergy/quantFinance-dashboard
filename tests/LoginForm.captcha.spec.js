import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import LoginForm from '../src/components/LoginForm.vue'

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

function captchaResponse(id = 'captcha-1') {
  return jsonResponse({
    captcha_id: id,
    image: 'data:image/png;base64,iVBORw0KGgo=',
    expires_in: 300,
  })
}

function loginPayloadCalls(fetchMock) {
  return fetchMock.mock.calls
    .filter(([url, options]) => String(url) === '/api/auth/login' && options?.method === 'POST')
    .map(([, options]) => JSON.parse(options.body))
}

async function fillLoginForm(wrapper, { captcha = 'ABCD' } = {}) {
  await wrapper.find('[data-testid="login-username"]').setValue('alice')
  await wrapper.find('[data-testid="login-password"]').setValue('password123')
  if (captcha !== null) {
    await wrapper.find('[data-testid="login-captcha"]').setValue(captcha)
  }
}

describe('LoginForm captcha', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi.fn(async (url) => {
      const path = String(url)
      if (path === '/api/auth/captcha') return captchaResponse()
      if (path === '/api/auth/login') {
        return jsonResponse({ access_token: 'tok', token_type: 'bearer', user: { username: 'alice' } })
      }
      return jsonResponse({}, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads and renders the captcha image on mount', async () => {
    const wrapper = mount(LoginForm)
    await flushPromises()

    const img = wrapper.find('[data-testid="login-captcha-image"]')
    expect(img.exists()).toBe(true)
    expect(img.attributes('src')).toContain('data:image/png;base64,')
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/captcha', expect.anything())
  })

  it('blocks submit when the captcha is empty', async () => {
    const wrapper = mount(LoginForm)
    await flushPromises()

    await fillLoginForm(wrapper, { captcha: null })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('请输入验证码')
    expect(loginPayloadCalls(fetchMock)).toHaveLength(0)
    expect(wrapper.emitted('login-success')).toBeFalsy()
  })

  it('sends captcha_id and captcha_code with the login request', async () => {
    const wrapper = mount(LoginForm)
    await flushPromises()

    await fillLoginForm(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(loginPayloadCalls(fetchMock)).toEqual([
      {
        username: 'alice',
        password: 'password123',
        captcha_id: 'captcha-1',
        captcha_code: 'ABCD',
      },
    ])
    expect(wrapper.emitted('login-success')).toBeTruthy()
  })

  it('refreshes the captcha after a failed login', async () => {
    fetchMock.mockImplementation(async (url, options = {}) => {
      if (String(url) === '/api/auth/captcha') {
        const callCount = fetchMock.mock.calls.filter(
          ([u]) => String(u) === '/api/auth/captcha',
        ).length
        return captchaResponse(`captcha-${callCount}`)
      }
      if (String(url) === '/api/auth/login' && options.method === 'POST') {
        return jsonResponse({ detail: '验证码错误或已过期，请刷新后重试' }, 400)
      }
      return jsonResponse({}, 404)
    })

    const wrapper = mount(LoginForm)
    await flushPromises()

    await fillLoginForm(wrapper)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('验证码错误或已过期')
    const captchaCalls = fetchMock.mock.calls.filter(([u]) => String(u) === '/api/auth/captcha')
    expect(captchaCalls).toHaveLength(2)
    expect(wrapper.find('[data-testid="login-captcha"]').element.value).toBe('')
  })
})
