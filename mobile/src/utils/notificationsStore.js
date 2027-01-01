import { ref } from 'vue'
import { fetchNotifications, getToken } from '../api.js'

export const unreadCount = ref(0)

/** Mirror the unread count onto the home-screen icon (Badging API, iOS 16.4+). */
function syncAppBadge(value) {
  try {
    if (typeof navigator === 'undefined') return
    if (value > 0 && typeof navigator.setAppBadge === 'function') {
      const result = navigator.setAppBadge(value)
      if (result && typeof result.catch === 'function') result.catch(() => {})
      return
    }
    if (value <= 0 && typeof navigator.clearAppBadge === 'function') {
      const result = navigator.clearAppBadge()
      if (result && typeof result.catch === 'function') result.catch(() => {})
    }
  } catch {
    // Badging is best-effort; the in-app badge is the source of truth.
  }
}

export function setUnreadCount(value) {
  const n = Number(value)
  unreadCount.value = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
  syncAppBadge(unreadCount.value)
}

export async function refreshUnreadCount() {
  if (!getToken()) {
    unreadCount.value = 0
    return
  }
  try {
    const { unreadCount: n } = await fetchNotifications({ unreadOnly: true, limit: 1 })
    setUnreadCount(n)
  } catch {
    // Badge is best-effort; keep the previous count.
  }
}
