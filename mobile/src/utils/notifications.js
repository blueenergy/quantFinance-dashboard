/** Notification helpers shared by the mobile notification center and settings. */

export const PUSH_SETTING_DEFAULTS = {
  web_push_enabled: false,
  push_signal_enabled: true,
  push_system_enabled: true,
  push_report_enabled: true,
  push_other_enabled: true,
  push_quiet_enabled: false,
  push_quiet_start: '23:00',
  push_quiet_end: '07:00',
}

export const PUSH_SETTING_KEYS = Object.keys(PUSH_SETTING_DEFAULTS)

const VALID_TABS = new Set(['market', 'national-team', 'watchlist', 'portfolio', 'assistant', 'me'])

const NOTIFICATION_TAB_MAP = {
  signal_generated: 'watchlist',
  trade_signal: 'watchlist',
  trade_execution: 'portfolio',
  watchlist_mover: 'watchlist',
  portfolio_risk: 'portfolio',
  market_stress: 'market',
  market_event: 'market',
  daily_report: 'market',
  theme_lag_validation: 'market',
  assistant_brief: 'market',
  national_team: 'national-team',
}

const TYPE_META = {
  worker_timeout: { icon: '⏱', label: '系统告警' },
  system_alert: { icon: '🔔', label: '系统告警' },
  signal_generated: { icon: '⚡', label: '交易信号' },
  trade_signal: { icon: '⚡', label: '交易信号' },
  trade_execution: { icon: '✓', label: '交易执行' },
  watchlist_mover: { icon: '📈', label: '自选异动' },
  portfolio_risk: { icon: '⚠️', label: '持仓风险' },
  market_stress: { icon: '🌡️', label: '市场压力' },
  market_event: { icon: '📅', label: '事件提醒' },
  daily_report: { icon: '📊', label: '日报' },
  theme_lag_validation: { icon: '📈', label: '主题验证' },
  assistant_brief: { icon: '📝', label: '助手简报' },
  national_team: { icon: '🏦', label: '国家队' },
  user_registration: { icon: '👤', label: '新用户' },
  article_feedback: { icon: '💬', label: '文章留言' },
}

export function notificationMeta(type) {
  return TYPE_META[String(type || '')] || { icon: '📝', label: '通知' }
}

/** Tab to open after tapping a notification; null means stay in the list. */
export function resolveNotificationTab(notification) {
  const data =
    notification && typeof notification.data === 'object' && notification.data ? notification.data : {}
  const explicit = String(data.tab || '').trim()
  if (VALID_TABS.has(explicit) && explicit !== 'me') return explicit
  const mapped = NOTIFICATION_TAB_MAP[String(notification?.type || '')]
  return mapped && mapped !== 'me' ? mapped : null
}

/** Merge server settings with safe push defaults (server may omit new keys). */
export function withPushDefaults(settings) {
  const source = settings && typeof settings === 'object' ? settings : {}
  const merged = { ...source }
  for (const key of PUSH_SETTING_KEYS) {
    if (merged[key] === undefined || merged[key] === null) merged[key] = PUSH_SETTING_DEFAULTS[key]
  }
  return merged
}

/** Only push-related fields are PUT from the mobile settings card. */
export function pickPushSettings(settings) {
  const source = settings && typeof settings === 'object' ? settings : {}
  const patch = {}
  for (const key of PUSH_SETTING_KEYS) {
    if (source[key] !== undefined) patch[key] = source[key]
  }
  return patch
}

/** Map push/subscribe failures to concise user-facing copy. */
export function pushErrorMessage(err) {  const code = err?.code || ''
  if (code === 'unsupported') return '当前浏览器不支持推送通知'
  if (code === 'ios_install_required') return '请先「添加到主屏幕」，再从主屏图标打开后开启推送'
  if (code === 'permission_denied') return '未获得通知权限，可在系统设置中重新允许通知'
  if (code === 'server_unavailable') return '服务端尚未配置推送服务，请联系管理员'
  if (code === 'not_subscribed') return '尚未订阅推送，请先开启推送通知'
  return err?.message || '推送操作失败，请稍后重试'
}

/**
 * Real push state: the server flag alone is not proof that iOS will banner
 * anything — the installed web app also needs notification permission and a
 * live browser subscription. A mismatch means the switch must be re-armed.
 */
export function describePushState({
  available,
  environmentIssue,
  serverEnabled,
  permission,
  hasSubscription,
} = {}) {
  if (environmentIssue) return { status: 'unsupported', label: '环境不支持', active: false }
  if (!available) return { status: 'unconfigured', label: '未配置', active: false }
  if (!serverEnabled) return { status: 'off', label: '未开启', active: false }
  if (permission === 'denied') return { status: 'denied', label: '权限已拒绝', active: false }
  if (permission !== 'granted' || !hasSubscription) {
    return { status: 'unauthorized', label: '系统未授权', active: false }
  }
  return { status: 'active', label: '已开启', active: true }
}
