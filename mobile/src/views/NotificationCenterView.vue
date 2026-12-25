<template>
  <div class="page notification-page">
    <div class="page-head">
      <div class="head-left">
        <button type="button" class="back-btn" aria-label="返回我的" @click="emit('back')">←</button>
        <div>
          <h1>通知中心</h1>
          <p class="page-sub">{{ unread ? `${unread} 条未读` : '全部已读' }}</p>
        </div>
      </div>
      <div class="head-actions">
        <button type="button" class="btn" :disabled="loading" @click="load">
          {{ loading ? '刷新中' : '刷新' }}
        </button>
        <button v-if="unread > 0" type="button" class="btn" @click="markAll">全部已读</button>
      </div>
    </div>

    <div v-if="error" class="error-box">{{ error }}</div>

    <div class="segmented">
      <button
        type="button"
        class="seg-btn"
        :class="{ active: activeTab === 'all' }"
        @click="activeTab = 'all'"
      >
        全部
      </button>
      <button
        type="button"
        class="seg-btn"
        :class="{ active: activeTab === 'unread' }"
        @click="activeTab = 'unread'"
      >
        未读{{ unread ? ` (${unread})` : '' }}
      </button>
    </div>

    <div v-if="loading && !notifications.length" class="card">
      <div v-for="n in 3" :key="n" class="skeleton" style="height: 52px" />
    </div>
    <div v-else-if="!visible.length && !error" class="card empty">
      {{ activeTab === 'unread' ? '没有未读通知' : '暂无通知' }}
    </div>
    <div v-else class="notif-list">
      <div
        v-for="item in visible"
        :key="item._id"
        class="card notif-item"
        :class="{ unread: !item.is_read }"
        role="button"
        tabindex="0"
        @click="handleClick(item)"
        @keydown.enter="handleClick(item)"
      >
        <div class="notif-icon">{{ notificationMeta(item.type).icon }}</div>
        <div class="notif-main">
          <div class="notif-top">
            <span class="notif-title">{{ item.title || notificationMeta(item.type).label }}</span>
            <span class="notif-time">{{ fmtTimeLabel(item.created_at) }}</span>
          </div>
          <div class="notif-msg">{{ item.message }}</div>
          <div class="notif-foot">
            <span class="chip">{{ notificationMeta(item.type).label }}</span>
            <button type="button" class="del-btn" @click.stop="remove(item)">删除</button>
          </div>
        </div>
        <span v-if="!item.is_read" class="unread-dot" aria-label="未读" />
      </div>
      <p v-if="notifications.length >= 100" class="foot-note">仅显示最近 100 条通知</p>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import {
  deleteNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api.js'
import { fmtTimeLabel } from '../utils/format.js'
import {
  notificationMeta,
  resolveNotificationTab,
} from '../utils/notifications.js'
import { setUnreadCount } from '../utils/notificationsStore.js'

const emit = defineEmits(['back'])

const notifications = ref([])
const unread = ref(0)
const loading = ref(false)
const error = ref('')
const activeTab = ref('all')

const visible = computed(() =>
  activeTab.value === 'unread'
    ? notifications.value.filter((item) => !item.is_read)
    : notifications.value,
)

function syncUnread() {
  setUnreadCount(unread.value)
  try {
    window.dispatchEvent(new Event('mobile:notifications-changed'))
  } catch {
    // ignore
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchNotifications({ limit: 100 })
    notifications.value = result.notifications
    unread.value = result.unreadCount
    setUnreadCount(result.unreadCount)
  } catch (err) {
    error.value = err?.message || '加载通知失败'
  } finally {
    loading.value = false
  }
}

async function markRead(item) {
  if (item.is_read) return
  try {
    await markNotificationRead(item._id)
    item.is_read = true
    unread.value = Math.max(0, unread.value - 1)
    syncUnread()
  } catch (err) {
    error.value = err?.message || '标记已读失败'
  }
}

async function markAll() {
  try {
    await markAllNotificationsRead()
    notifications.value.forEach((item) => {
      item.is_read = true
    })
    unread.value = 0
    syncUnread()
  } catch (err) {
    error.value = err?.message || '操作失败'
  }
}

async function remove(item) {
  try {
    await deleteNotification(item._id)
    notifications.value = notifications.value.filter((row) => row._id !== item._id)
    if (!item.is_read) {
      unread.value = Math.max(0, unread.value - 1)
      syncUnread()
    }
  } catch (err) {
    error.value = err?.message || '删除失败'
  }
}

async function handleClick(item) {
  await markRead(item)
  const target = resolveNotificationTab(item)
  if (target) {
    window.dispatchEvent(new CustomEvent('mobile:navigate-tab', { detail: { tab: target } }))
    emit('back')
  }
}

onMounted(load)
</script>

<style scoped>
.head-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.back-btn {
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 10px;
  width: 34px;
  height: 34px;
  font-size: 17px;
  line-height: 1;
  flex-shrink: 0;
}

.head-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.head-actions .btn {
  padding: 7px 10px;
  font-size: 13px;
}

.segmented {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  background: #e9eef6;
  border-radius: 10px;
  padding: 3px;
  margin-bottom: 12px;
}

.seg-btn {
  border: 0;
  background: transparent;
  border-radius: 8px;
  padding: 7px 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.seg-btn.active {
  background: #fff;
  color: var(--primary);
  box-shadow: 0 1px 3px rgba(23, 32, 51, 0.08);
}

.notif-list {
  display: flex;
  flex-direction: column;
}

.notif-item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  position: relative;
  cursor: pointer;
}

.notif-item.unread {
  border-color: #c7ddf8;
  background: #fbfdff;
}

.notif-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--primary-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 17px;
  flex-shrink: 0;
}

.notif-main {
  min-width: 0;
  flex: 1;
}

.notif-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: baseline;
}

.notif-title {
  font-size: 14px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.notif-time {
  font-size: 11px;
  color: var(--muted);
  flex-shrink: 0;
}

.notif-msg {
  font-size: 13px;
  color: var(--text-secondary);
  margin-top: 4px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.notif-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
}

.del-btn {
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  padding: 2px 4px;
}

.unread-dot {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--primary);
}

.foot-note {
  text-align: center;
  font-size: 11px;
  color: var(--muted);
  margin: 4px 0 0;
}
</style>
