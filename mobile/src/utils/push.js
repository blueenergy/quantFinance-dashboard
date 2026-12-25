/** Browser Web Push helpers for the mobile PWA. */

export class PushError extends Error {
  constructor(message, code) {
    super(message)
    this.name = 'PushError'
    this.code = code
  }
}

export function isIOS() {
  try {
    if (typeof navigator === 'undefined') return false
    const ua = String(navigator.userAgent || '')
    const platform = String(navigator.platform || '')
    return /iPad|iPhone|iPod/.test(ua) || (platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  } catch {
    return false
  }
}

export function isStandalone() {
  try {
    if (typeof window === 'undefined') return false
    return (
      Boolean(window.navigator?.standalone) ||
      Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    )
  } catch {
    return false
  }
}

export function pushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

/** Returns { code, message } when the current environment cannot subscribe. */
export function pushEnvironmentIssue() {
  if (!pushSupported()) {
    return { code: 'unsupported', message: '当前浏览器不支持推送通知' }
  }
  if (isIOS() && !isStandalone()) {
    return { code: 'ios_install_required', message: 'iOS 需先添加到主屏幕后才能开启推送' }
  }
  return null
}

export function notificationPermission() {
  try {
    return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  } catch {
    return 'unsupported'
  }
}

/** VAPID public key (base64url) → Uint8Array for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64String) {
  const text = String(base64String || '').trim()
  if (!text) return new Uint8Array(0)
  const padding = '='.repeat((4 - (text.length % 4)) % 4)
  const base64 = (text + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}

export function subscriptionPayload(subscription) {
  if (!subscription) return null
  let json = {}
  try {
    json = typeof subscription.toJSON === 'function' ? subscription.toJSON() : {}
  } catch {
    json = {}
  }
  const keys = json.keys || subscription.keys || {}
  const endpoint = String(subscription.endpoint || json.endpoint || '')
  if (!endpoint) return null
  return {
    endpoint,
    keys: {
      p256dh: String(keys.p256dh || ''),
      auth: String(keys.auth || ''),
    },
  }
}

async function getRegistration() {
  if (!('serviceWorker' in navigator)) return null
  try {
    const ready = navigator.serviceWorker.ready
    const timeout = new Promise((resolve) => {
      setTimeout(() => resolve(null), 1500)
    })
    return await Promise.race([ready, timeout])
  } catch {
    return null
  }
}

export async function getPushSubscription() {
  if (!pushSupported()) return null
  try {
    const registration = await getRegistration()
    if (!registration?.pushManager) return null
    return await registration.pushManager.getSubscription()
  } catch {
    return null
  }
}

function sameKey(current, desired) {
  if (!current) return true
  try {
    const currentBytes = new Uint8Array(current)
    if (currentBytes.length !== desired.length) return false
    for (let i = 0; i < desired.length; i += 1) {
      if (currentBytes[i] !== desired[i]) return false
    }
    return true
  } catch {
    return true
  }
}

/**
 * Request notification permission and create/refresh the browser subscription.
 * Must be called from a user gesture (click/tap).
 */
export async function subscribePush(publicKey) {
  const issue = pushEnvironmentIssue()
  if (issue) throw new PushError(issue.message, issue.code)
  if (!publicKey) throw new PushError('服务端未配置推送公钥', 'server_unavailable')

  if (notificationPermission() !== 'granted') {
    let permission = 'denied'
    try {
      permission = await Notification.requestPermission()
    } catch {
      permission = 'denied'
    }
    if (permission !== 'granted') {
      throw new PushError('未授予通知权限', 'permission_denied')
    }
  }

  const registration = await getRegistration()
  if (!registration?.pushManager) {
    throw new PushError('当前浏览器不支持推送通知', 'unsupported')
  }

  const applicationServerKey = urlBase64ToUint8Array(publicKey)
  let subscription = null
  try {
    subscription = await registration.pushManager.getSubscription()
  } catch {
    subscription = null
  }
  if (subscription && !sameKey(subscription.options?.applicationServerKey, applicationServerKey)) {
    try {
      await subscription.unsubscribe()
    } catch {
      // ignore
    }
    subscription = null
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    })
  }
  return subscriptionPayload(subscription)
}

/** Unsubscribe in the browser and return the old payload for server cleanup. */
export async function unsubscribePush() {
  const subscription = await getPushSubscription()
  if (!subscription) return null
  const payload = subscriptionPayload(subscription)
  try {
    await subscription.unsubscribe()
  } catch {
    // ignore
  }
  return payload
}
