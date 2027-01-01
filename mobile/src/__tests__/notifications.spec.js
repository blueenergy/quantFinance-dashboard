import { describe, expect, it } from 'vitest'
import {
  PUSH_SETTING_DEFAULTS,
  describePushState,
  notificationMeta,
  pickPushSettings,
  pushErrorMessage,
  resolveNotificationTab,
  withPushDefaults,
} from '../utils/notifications.js'
import { PushError, subscriptionPayload, urlBase64ToUint8Array } from '../utils/push.js'

describe('notification helpers', () => {
  it('resolves an explicit data.tab before the type mapping', () => {
    expect(resolveNotificationTab({ type: 'system_alert', data: { tab: 'portfolio' } })).toBe(
      'portfolio',
    )
    expect(resolveNotificationTab({ type: 'signal_generated', data: {} })).toBe('watchlist')
    expect(resolveNotificationTab({ type: 'watchlist_mover', data: {} })).toBe('watchlist')
    expect(resolveNotificationTab({ type: 'portfolio_risk', data: {} })).toBe('portfolio')
    expect(resolveNotificationTab({ type: 'market_stress', data: {} })).toBe('market')
    expect(resolveNotificationTab({ type: 'market_event', data: {} })).toBe('market')
    expect(resolveNotificationTab({ type: 'daily_report' })).toBe('market')
    expect(resolveNotificationTab({ type: 'national_team' })).toBe('national-team')
  })

  it('returns null for unknown or me destinations', () => {
    expect(resolveNotificationTab({ type: 'system_alert' })).toBeNull()
    expect(resolveNotificationTab({ type: 'signal_generated', data: { tab: 'me' } })).toBe(
      'watchlist',
    )
    expect(resolveNotificationTab({ type: 'system_alert', data: { tab: 'evil' } })).toBeNull()
    expect(resolveNotificationTab(null)).toBeNull()
  })

  it('provides icons and labels per type', () => {
    expect(notificationMeta('signal_generated').label).toBe('交易信号')
    expect(notificationMeta('watchlist_mover').label).toBe('自选异动')
    expect(notificationMeta('portfolio_risk').label).toBe('持仓风险')
    expect(notificationMeta('market_stress').label).toBe('市场压力')
    expect(notificationMeta('market_event').label).toBe('事件提醒')
    expect(notificationMeta('unknown').label).toBe('通知')
    expect(notificationMeta('worker_timeout').icon).toBeTruthy()
  })

  it('merges push defaults without overwriting stored values', () => {
    const merged = withPushDefaults({ web_push_enabled: true, push_signal_enabled: false })
    expect(merged.web_push_enabled).toBe(true)
    expect(merged.push_signal_enabled).toBe(false)
    expect(merged.push_quiet_start).toBe(PUSH_SETTING_DEFAULTS.push_quiet_start)
    expect(merged.worker_timeout_enabled).toBeUndefined()
  })

  it('only extracts push-related fields for PUT', () => {
    const patch = pickPushSettings({
      web_push_enabled: true,
      push_quiet_start: '22:00',
      daily_report_time: '17:00',
      unknown: 1,
    })
    expect(patch).toEqual({ web_push_enabled: true, push_quiet_start: '22:00' })
  })

  it('maps push error codes to readable copy', () => {
    expect(pushErrorMessage(new PushError('x', 'ios_install_required'))).toContain('主屏幕')
    expect(pushErrorMessage(new PushError('x', 'permission_denied'))).toContain('通知权限')
    expect(pushErrorMessage(new PushError('服务端未配置', 'server_unavailable'))).toContain('管理员')
    expect(pushErrorMessage(new Error('boom'))).toBe('boom')
    expect(pushErrorMessage(null)).toContain('重试')
  })
})

describe('push helpers', () => {
  it('decodes base64url VAPID keys', () => {
    expect(Array.from(urlBase64ToUint8Array('AP8'))).toEqual([0, 255])
    expect(urlBase64ToUint8Array('')).toHaveLength(0)
  })

  it('normalizes subscription payloads', () => {
    const payload = subscriptionPayload({
      endpoint: 'https://push.example.com/abc',
      toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }),
    })
    expect(payload).toEqual({
      endpoint: 'https://push.example.com/abc',
      keys: { p256dh: 'p', auth: 'a' },
    })
    expect(subscriptionPayload(null)).toBeNull()
    expect(subscriptionPayload({ endpoint: '', toJSON: () => ({}) })).toBeNull()
  })
})

describe('describePushState', () => {
  const base = {
    available: true,
    environmentIssue: null,
    serverEnabled: true,
    permission: 'granted',
    hasSubscription: true,
  }

  it('reports active only when the server flag, permission and subscription all agree', () => {
    expect(describePushState(base)).toEqual({ status: 'active', label: '已开启', active: true })
  })

  it('flags a server-enabled push that iOS never authorized', () => {
    expect(describePushState({ ...base, permission: 'default' })).toEqual({
      status: 'unauthorized',
      label: '系统未授权',
      active: false,
    })
    expect(describePushState({ ...base, hasSubscription: false }).status).toBe('unauthorized')
  })

  it('surfaces denied permission, unsupported environments and missing server config', () => {
    expect(describePushState({ ...base, permission: 'denied' }).status).toBe('denied')
    expect(describePushState({ ...base, environmentIssue: { code: 'unsupported' } }).status).toBe(
      'unsupported',
    )
    expect(describePushState({ ...base, available: false }).status).toBe('unconfigured')
    expect(describePushState({ ...base, serverEnabled: false }).status).toBe('off')
    expect(describePushState().status).toBe('unconfigured')
  })
})
