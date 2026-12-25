import { ref } from 'vue'
import { fetchNotifications, getToken } from '../api.js'

export const unreadCount = ref(0)

export function setUnreadCount(value) {
  const n = Number(value)
  unreadCount.value = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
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
