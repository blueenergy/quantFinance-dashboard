import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  apiRequest,
  clearTokens,
  getRefreshToken,
  getToken,
  getTokenExpiresAt,
  maybeRefreshSession,
  revokeRefreshToken,
  setSession,
} from '../api.js'

function makeJwt(expSeconds) {
  const payload = btoa(JSON.stringify({ sub: 'alice', exp: expSeconds }))
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
  return `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }
}

function seedSession(accessToken, refreshToken = 'refresh-old') {
  localStorage.setItem('access_token', accessToken)
  localStorage.setItem('refresh_token', refreshToken)
  localStorage.setItem('user_info', JSON.stringify({ username: 'alice' }))
}

describe('mobile refresh token flow', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('setSession stores the refresh token; clearTokens keeps user_info', () => {
    setSession({ access_token: 'a1', refresh_token: 'r1', user: { username: 'alice' } })
    expect(getToken()).toBe('a1')
    expect(getRefreshToken()).toBe('r1')

    clearTokens()
    expect(getToken()).toBeNull()
    expect(getRefreshToken()).toBeNull()
    expect(JSON.parse(localStorage.getItem('user_info')).username).toBe('alice')
  })

  it('decodes JWT expiry', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    expect(getTokenExpiresAt(makeJwt(exp))).toBe(exp * 1000)
    expect(getTokenExpiresAt('not-a-jwt')).toBeNull()
  })

  it('refreshes on 401 and retries the original request once', async () => {
    seedSession('old-token')
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, opts = {}) => {
        calls.push({ url, auth: opts.headers?.Authorization })
        if (url.endsWith('/api/protected')) {
          return opts.headers?.Authorization === 'Bearer new-token'
            ? jsonResponse({ data: 'ok' })
            : jsonResponse({ detail: 'expired' }, 401)
        }
        if (url.endsWith('/api/auth/refresh')) {
          expect(JSON.parse(opts.body)).toEqual({ refresh_token: 'refresh-old' })
          return jsonResponse({
            access_token: 'new-token',
            refresh_token: 'refresh-new',
            user: { username: 'alice' },
          })
        }
        throw new Error(`unexpected url ${url}`)
      }),
    )

    const result = await apiRequest('/protected')

    expect(result).toEqual({ data: 'ok' })
    expect(getToken()).toBe('new-token')
    expect(getRefreshToken()).toBe('refresh-new')
    expect(calls.filter((c) => c.url.endsWith('/api/auth/refresh'))).toHaveLength(1)
    expect(calls.filter((c) => c.url.endsWith('/api/protected'))).toHaveLength(2)
  })

  it('shares one refresh call across concurrent 401s', async () => {
    seedSession('old-token')
    let refreshCount = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, opts = {}) => {
        if (url.includes('/api/protected')) {
          return opts.headers?.Authorization === 'Bearer new-token'
            ? jsonResponse({ ok: true })
            : jsonResponse({ detail: 'expired' }, 401)
        }
        if (url.endsWith('/api/auth/refresh')) {
          refreshCount += 1
          await new Promise((resolve) => setTimeout(resolve, 10))
          return jsonResponse({
            access_token: 'new-token',
            refresh_token: 'refresh-new',
            user: { username: 'alice' },
          })
        }
        throw new Error(`unexpected url ${url}`)
      }),
    )

    const results = await Promise.all([apiRequest('/protected'), apiRequest('/protected')])

    expect(results).toEqual([{ ok: true }, { ok: true }])
    expect(refreshCount).toBe(1)
  })

  it('clears tokens and notifies when refresh is rejected, keeping user_info', async () => {
    seedSession('old-token')
    const events = []
    window.addEventListener('mobile:unauthorized', () => events.push('unauthorized'))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/auth/refresh')) return jsonResponse({ detail: '过期' }, 401)
        return jsonResponse({ detail: 'expired' }, 401)
      }),
    )

    await expect(apiRequest('/protected')).rejects.toMatchObject({ status: 401 })

    expect(events).toHaveLength(1)
    expect(getToken()).toBeNull()
    expect(getRefreshToken()).toBeNull()
    expect(JSON.parse(localStorage.getItem('user_info')).username).toBe('alice')
  })

  it('keeps refresh token on transient refresh failure (network/5xx)', async () => {
    seedSession('old-token')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/auth/refresh')) return jsonResponse({ detail: 'upstream' }, 503)
        return jsonResponse({ detail: 'expired' }, 401)
      }),
    )

    await expect(apiRequest('/protected')).rejects.toMatchObject({ status: 401 })
    expect(getRefreshToken()).toBe('refresh-old')
  })

  it('does not treat login 401 as session expiry', async () => {
    const events = []
    window.addEventListener('mobile:unauthorized', () => events.push('unauthorized'))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ detail: 'Incorrect username or password' }, 401)),
    )

    await expect(apiRequest('/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 401,
    })
    expect(events).toHaveLength(0)
  })

  it('proactively refreshes only when the access token is close to expiry', async () => {
    const fetchMock = vi.fn(async (url, opts = {}) => {
      if (url.endsWith('/api/auth/refresh')) {
        return jsonResponse({
          access_token: 'new-token',
          refresh_token: 'refresh-new',
          user: { username: 'alice' },
        })
      }
      throw new Error(`unexpected url ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const farExp = Math.floor(Date.now() / 1000) + 3 * 3600
    seedSession(makeJwt(farExp))
    expect(await maybeRefreshSession()).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()

    const nearExp = Math.floor(Date.now() / 1000) + 300
    seedSession(makeJwt(nearExp))
    expect(await maybeRefreshSession()).toBe(true)
    expect(getToken()).toBe('new-token')
    expect(getRefreshToken()).toBe('refresh-new')
  })

  it('revokeRefreshToken posts to /auth/logout', async () => {
    seedSession('a1', 'r1')
    const fetchMock = vi.fn(async () => jsonResponse({ success: true }))
    vi.stubGlobal('fetch', fetchMock)

    await revokeRefreshToken()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, opts] = fetchMock.mock.calls[0]
    expect(url.endsWith('/api/auth/logout')).toBe(true)
    expect(JSON.parse(opts.body)).toEqual({ refresh_token: 'r1' })
  })
})
