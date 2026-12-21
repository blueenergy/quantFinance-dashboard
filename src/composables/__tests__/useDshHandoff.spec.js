import { describe, expect, it, vi, afterEach } from 'vitest'

vi.mock('../../utils/request', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

import request from '../../utils/request'
import { useDshHandoff } from '../useDshHandoff'

describe('useDshHandoff', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    request.get.mockReset()
    request.post.mockReset()
  })

  it('sends the prompt with the SSO code and opens DSH with auto-login', async () => {
    request.get.mockResolvedValue({ dsh_url: 'https://dsh.example/' })
    request.post.mockResolvedValue({ code: 'one-time-code' })

    const win = {
      closed: false,
      opener: 'keep',
      location: { href: '' },
      document: { write: vi.fn() },
    }
    vi.spyOn(window, 'open').mockReturnValue(win)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    })

    const handoff = useDshHandoff()
    await handoff.openDsh('688023.SH')

    expect(request.post).toHaveBeenCalledWith(
      '/sso/dsh-code',
      { prompt: expect.stringContaining('688023.SH') },
    )
    const prompt = request.post.mock.calls[0][1].prompt
    expect(prompt).toContain('stock-deep-analysis')
    expect(win.location.href).toBe('https://dsh.example/sso?code=one-time-code')
    expect(win.opener).toBeNull()
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(prompt)
    expect(handoff.dshHint.value).toContain('已自动填入 DSH 输入框')
  })

  it('falls back to the DSH login page when the SSO code request fails', async () => {
    request.get.mockResolvedValue({ dsh_url: 'https://dsh.example/' })
    request.post.mockRejectedValue(new Error('network down'))

    const win = {
      closed: false,
      opener: null,
      location: { href: '' },
      document: { write: vi.fn() },
      close: vi.fn(),
    }
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(win)

    const handoff = useDshHandoff()
    await handoff.openDsh('688023.SH')

    expect(win.close).toHaveBeenCalled()
    expect(openSpy).toHaveBeenLastCalledWith(
      'http://127.0.0.1:3090/',
      '_blank',
      'noopener',
    )
    expect(handoff.dshHint.value).toContain('DSH 自动登录失败')
  })
})
