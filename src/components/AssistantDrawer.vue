<template>
  <div class="assistant-root" data-testid="assistant-root">
    <button
      v-if="!open"
      type="button"
      class="assistant-launcher"
      data-testid="assistant-launcher"
      aria-label="打开 AI 助手"
      @click="openDrawer"
    >
      <span class="assistant-launcher__icon" aria-hidden="true">✦</span>
      <span class="assistant-launcher__label">问小悟</span>
    </button>

    <transition name="assistant-drawer">
      <aside
        v-if="open"
        class="assistant-drawer"
        role="dialog"
        aria-label="AI 助手"
        data-testid="assistant-drawer"
        @keydown.esc="closeDrawer"
      >
        <header class="assistant-header">
          <div class="assistant-header__title">
            <span class="assistant-header__avatar" aria-hidden="true">✦</span>
            <div class="assistant-header__meta">
              <strong>{{ currentConvId ? (currentTitle || 'AI 助手') : '小悟 AI 助手' }}</strong>
              <span class="assistant-header__sub">{{ contextLabel }}</span>
            </div>
          </div>
          <div class="assistant-header__actions">
            <button
              type="button"
              class="assistant-icon-btn"
              title="新对话"
              aria-label="新对话"
              data-testid="assistant-new"
              @click="startNewConversation"
            >
              ＋
            </button>
            <button
              type="button"
              class="assistant-icon-btn"
              :class="{ 'is-active': view === 'history' }"
              title="历史会话"
              aria-label="历史会话"
              data-testid="assistant-history-toggle"
              @click="toggleHistory"
            >
              🕘
            </button>
            <button
              type="button"
              class="assistant-icon-btn"
              title="关闭"
              aria-label="关闭"
              data-testid="assistant-close"
              @click="closeDrawer"
            >
              ✕
            </button>
          </div>
        </header>

        <section v-if="view === 'history'" class="assistant-history" data-testid="assistant-history">
          <div class="assistant-history__head">
            <span>历史会话</span>
            <button type="button" class="assistant-link-btn" @click="startNewConversation">
              新建对话
            </button>
          </div>
          <p v-if="historyError" class="assistant-error assistant-error--history">{{ historyError }}</p>
          <div v-if="loadingHistory" class="assistant-empty">加载中…</div>
          <div v-else-if="!conversations.length" class="assistant-empty">还没有历史会话</div>
          <ul v-else class="assistant-history__list">
            <li
              v-for="conv in conversations"
              :key="conv.id"
              class="assistant-history__item"
              :class="{ 'is-active': conv.id === currentConvId }"
            >
              <button type="button" class="assistant-history__open" @click="openConversation(conv)">
                <span class="assistant-history__name">{{ conv.title || '新对话' }}</span>
                <span class="assistant-history__time">
                  {{ formatTime(conv.updated_at) }}
                  <template v-if="conv.message_count"> · {{ conv.message_count }} 条</template>
                </span>
              </button>
              <div class="assistant-history__tools">
                <button
                  type="button"
                  class="assistant-icon-btn assistant-icon-btn--small"
                  title="重命名"
                  aria-label="重命名"
                  @click.stop="renameHistoryItem(conv)"
                >
                  ✎
                </button>
                <button
                  type="button"
                  class="assistant-icon-btn assistant-icon-btn--small"
                  title="删除"
                  aria-label="删除"
                  @click.stop="deleteHistoryItem(conv)"
                >
                  🗑
                </button>
              </div>
            </li>
          </ul>
        </section>

        <template v-else>
          <div ref="messagesRef" class="assistant-messages" data-testid="assistant-messages">
            <div
              v-if="assistantBlocked"
              class="assistant-unavailable"
              data-testid="assistant-unavailable"
            >
              {{ assistantUnavailableMessage }}
              <div v-if="assistantStatus?.reason === 'not_entitled'" class="assistant-unavailable__actions">
                <template v-if="accessRequest?.status === 'pending'">
                  <span data-testid="assistant-access-pending">已提交申请，等待管理员开通。</span>
                </template>
                <template v-else-if="accessRequest?.status === 'approved'">
                  <span data-testid="assistant-access-approved">已开通，关闭后重新打开即可使用。</span>
                </template>
                <template v-else>
                  <button
                    type="button"
                    class="assistant-unavailable__btn"
                    data-testid="assistant-access-request"
                    :disabled="accessRequestLoading"
                    @click="requestAccess"
                  >
                    {{ accessRequestLoading ? '提交中…' : '申请开通' }}
                  </button>
                </template>
              </div>
            </div>
            <div v-if="!messages.length && !isStreaming" class="assistant-welcome">
              <div class="assistant-welcome__badge">✦ 小悟</div>
              <h3>有什么可以帮你？</h3>
              <p>我会结合你当前页面上下文回答；点击下面问题或直接输入。</p>
              <p v-if="errorMessage" class="assistant-error" data-testid="assistant-error">
                {{ errorMessage }}
              </p>
              <div v-if="suggestionsLoading" class="assistant-empty">正在准备建议问题…</div>
              <div
                v-else-if="suggestions.length"
                class="assistant-suggestions"
                data-testid="assistant-suggestions"
              >
                <button
                  v-for="suggestion in suggestions"
                  :key="suggestion.id"
                  type="button"
                  class="assistant-suggestion"
                  data-testid="assistant-suggestion"
                  :disabled="assistantBlocked"
                  @click="sendMessage(suggestion.text)"
                >
                  {{ suggestion.text }}
                </button>
              </div>
            </div>

            <template v-else>
              <div
                v-for="(msg, idx) in messages"
                :key="msg.id || `${msg.role}-${idx}`"
                class="assistant-msg"
                :class="`assistant-msg--${msg.role}`"
                data-testid="assistant-message"
              >
                <div v-if="msg.role === 'assistant'" class="assistant-msg__avatar" aria-hidden="true">
                  ✦
                </div>
                <div class="assistant-msg__bubble">
                  <div
                    v-if="msg.role === 'assistant'"
                    class="assistant-msg__content"
                    v-html="renderAssistantMarkdown(msg.content)"
                  />
                  <div v-else class="assistant-msg__content">{{ msg.content }}</div>
                </div>
              </div>

              <div
                v-if="isStreaming"
                class="assistant-msg assistant-msg--assistant"
                data-testid="assistant-streaming"
              >
                <div class="assistant-msg__avatar" aria-hidden="true">✦</div>
                <div class="assistant-msg__bubble">
                  <div
                    v-if="streamingContent"
                    class="assistant-msg__content"
                    v-html="renderAssistantMarkdown(streamingContent)"
                  />
                  <div v-else class="assistant-thinking" aria-label="生成中">
                    <span></span><span></span><span></span>
                  </div>
                </div>
              </div>

              <p v-if="errorMessage" class="assistant-error" data-testid="assistant-error">
                {{ errorMessage }}
              </p>
            </template>
          </div>

          <div
            v-if="messages.length && !isStreaming && suggestions.length"
            class="assistant-followups"
            data-testid="assistant-followups"
          >
            <span class="assistant-followups__label">可以继续问</span>
            <div class="assistant-followups__list">
              <button
                v-for="suggestion in suggestions"
                :key="`followup-${suggestion.id}`"
                type="button"
                class="assistant-followup"
                :disabled="assistantBlocked"
                @click="sendMessage(suggestion.text)"
              >
                {{ suggestion.text }}
              </button>
            </div>
          </div>

          <footer class="assistant-footer">
            <textarea
              ref="inputRef"
              v-model="inputText"
              class="assistant-input"
              rows="1"
              :placeholder="assistantBlocked ? '当前暂不可用' : '输入问题，Enter 发送，Shift+Enter 换行'"
              data-testid="assistant-input"
              :disabled="isStreaming || assistantBlocked"
              @keydown="onInputKeydown"
              @input="autoResizeInput"
            />
            <button
              v-if="isStreaming"
              type="button"
              class="assistant-send assistant-send--stop"
              data-testid="assistant-stop"
              @click="stopStreaming"
            >
              停止
            </button>
            <button
              v-else
              type="button"
              class="assistant-send"
              data-testid="assistant-send"
              :disabled="!inputText.trim() || assistantBlocked"
              @click="sendMessage()"
            >
              发送
            </button>
          </footer>
        </template>
      </aside>
    </transition>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  deleteAssistantConversation,
  getAssistantActiveConversation,
  getAssistantConversation,
  getAssistantStatus,
  getAssistantSuggestions,
  listAssistantConversations,
  provisionAssistant,
  renameAssistantConversation,
  requestAssistantAccess,
  setAssistantActiveConversation,
  streamAssistantChat,
} from '../api/assistant.js'
import {
  assistantContextKey,
  describeAssistantContext,
} from '../utils/assistantContext.js'
import { renderAssistantMarkdown } from '../utils/assistantMarkdown.js'

const props = defineProps({
  context: {
    type: Object,
    default: () => ({ tab: '', symbol: '', name: '' }),
  },
})

const open = ref(false)
const view = ref('chat')
const assistantStatus = ref(null)
const suggestions = ref([])
const suggestionsLoading = ref(false)
const conversations = ref([])
const loadingHistory = ref(false)
const historyError = ref('')
const currentConvId = ref(null)
const currentTitle = ref('')
const messages = ref([])
const inputText = ref('')
const isStreaming = ref(false)
const streamingContent = ref('')
const errorMessage = ref('')
const messagesRef = ref(null)
const inputRef = ref(null)
const accessRequest = ref(null)
const accessRequestLoading = ref(false)

let abortController = null
let restoreInFlight = false

const contextKey = computed(() => assistantContextKey(props.context || {}))
const contextLabel = computed(() => describeAssistantContext(props.context || {}))
const assistantBlocked = computed(
  () => Boolean(assistantStatus.value) && assistantStatus.value.available !== true,
)
const assistantUnavailableMessage = computed(
  () =>
    assistantStatus.value?.message ||
    '当前账号暂不支持「问小悟」。',
)

function scrollToBottom() {
  nextTick(() => {
    const el = messagesRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

function focusInput() {
  nextTick(() => {
    inputRef.value?.focus?.()
  })
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const hhmm = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  if (date.toDateString() === now.toDateString()) return hhmm
  return `${date.getMonth() + 1}/${date.getDate()} ${hhmm}`
}

const NEEDS_PROVISION_REASONS = new Set([
  'workspace_not_initialized',
  'unknown_principal',
])

async function loadStatus() {
  try {
    const res = await getAssistantStatus()
    assistantStatus.value = res && typeof res === 'object' ? res : null
    accessRequest.value = res?.access_request || null
    if (assistantStatus.value?.available !== true
      && NEEDS_PROVISION_REASONS.has(assistantStatus.value?.reason)) {
      await provisionAndReloadStatus()
    }
  } catch {
    // Keep the drawer usable on transient status failures; the stream itself
    // still enforces DSH entitlement and returns a readable error event.
    assistantStatus.value = null
  }
}

async function provisionAndReloadStatus() {
  if (assistantStatus.value) {
    assistantStatus.value = {
      ...assistantStatus.value,
      message: '正在为你准备「问小悟」，首次使用约需半分钟…',
    }
  }
  try {
    const res = await provisionAssistant()
    if (res?.status && typeof res.status === 'object') {
      assistantStatus.value = res.status
      return
    }
  } catch {
    // fall through to a fresh status read below
  }
  try {
    const res = await getAssistantStatus()
    assistantStatus.value = res && typeof res === 'object' ? res : null
  } catch {
    // keep the previous status
  }
}

async function requestAccess() {
  if (accessRequestLoading.value) return
  accessRequestLoading.value = true
  try {
    const res = await requestAssistantAccess()
    accessRequest.value = res?.request || { status: 'pending' }
  } catch (err) {
    errorMessage.value = err?.message || '申请提交失败，请稍后重试'
  } finally {
    accessRequestLoading.value = false
  }
}

async function loadSuggestions() {
  const key = contextKey.value
  suggestionsLoading.value = true
  try {
    const res = await getAssistantSuggestions(props.context || {})
    if (contextKey.value !== key) return
    suggestions.value = Array.isArray(res?.suggestions) ? res.suggestions : []
  } catch {
    if (contextKey.value === key) suggestions.value = []
  } finally {
    if (contextKey.value === key) suggestionsLoading.value = false
  }
}

async function loadHistory() {
  loadingHistory.value = true
  historyError.value = ''
  try {
    const res = await listAssistantConversations()
    conversations.value = Array.isArray(res?.conversations) ? res.conversations : []
  } catch (err) {
    conversations.value = []
    historyError.value = err?.message || '历史会话加载失败'
  } finally {
    loadingHistory.value = false
  }
}

function openDrawer() {
  open.value = true
  view.value = 'chat'
  void loadStatus()
  void loadSuggestions()
  void loadHistory()
  void maybeRestoreLastConversation()
  focusInput()
}

function closeDrawer() {
  open.value = false
}

function toggleHistory() {
  if (view.value === 'history') {
    view.value = 'chat'
    focusInput()
    return
  }
  view.value = 'history'
  void loadHistory()
}

function resetConversationState() {
  currentConvId.value = null
  currentTitle.value = ''
  messages.value = []
  streamingContent.value = ''
  errorMessage.value = ''
}

function startNewConversation() {
  if (isStreaming.value) stopStreaming()
  resetConversationState()
  view.value = 'chat'
  inputText.value = ''
  focusInput()
}

function errorStatus(err) {
  return err?.status || err?.response?.status || 0
}

function errorText(err, fallback) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string' && detail.trim()) return detail.trim()
  return err?.message || fallback
}

function applyConversationDetail(detail, fallbackId, fallbackTitle = '') {
  currentConvId.value = detail?.id || fallbackId
  currentTitle.value = detail?.title || fallbackTitle || ''
  const list = Array.isArray(detail?.messages) ? detail.messages : []
  messages.value = list.map((msg, idx) => ({
    id: msg.id || `loaded-${idx}`,
    role: msg.role === 'user' ? 'user' : 'assistant',
    content: msg.content || '',
    created_at: msg.created_at || '',
  }))
  view.value = 'chat'
  errorMessage.value = ''
  scrollToBottom()
}

function markActiveConversation(conversationId) {
  if (!conversationId) return
  void setAssistantActiveConversation(conversationId).catch(() => {})
}

async function openConversation(conv) {
  if (!conv?.id) return
  if (isStreaming.value) stopStreaming()
  errorMessage.value = ''
  historyError.value = ''
  try {
    const detail = await getAssistantConversation(conv.id)
    applyConversationDetail(detail, conv.id, conv.title)
    markActiveConversation(conv.id)
    focusInput()
  } catch (err) {
    historyError.value = err?.message || '会话加载失败'
  }
}

async function maybeRestoreLastConversation() {
  if (
    restoreInFlight
    || currentConvId.value
    || messages.value.length
    || isStreaming.value
  ) {
    return
  }
  restoreInFlight = true
  try {
    let active = null
    try {
      active = await getAssistantActiveConversation()
    } catch {
      return // transient failure: keep normal new-chat entry
    }
    if (!open.value) return
    if (currentConvId.value || messages.value.length || isStreaming.value) return
    if (active?.stale && !active?.conversation_id) {
      errorMessage.value = '上次会话已不存在，已为你打开新对话。'
      return
    }
    const cid = String(active?.conversation_id || '').trim()
    if (!cid) return
    try {
      const detail = await getAssistantConversation(cid)
      if (!open.value) return
      if (currentConvId.value || messages.value.length || isStreaming.value) return
      applyConversationDetail(detail, cid)
      focusInput()
    } catch (err) {
      if (!open.value) return
      if (currentConvId.value || messages.value.length || isStreaming.value) return
      if (errorStatus(err) === 404) {
        resetConversationState()
        void setAssistantActiveConversation(null).catch(() => {})
        errorMessage.value = '上次会话已不存在，已为你打开新对话。'
      } else {
        errorMessage.value = `上次会话暂时无法打开：${errorText(err, '请稍后重试')}`
      }
    }
  } finally {
    restoreInFlight = false
  }
}

async function renameHistoryItem(conv) {
  if (!conv?.id || typeof window.prompt !== 'function') return
  const nextTitle = window.prompt('重命名会话', conv.title || '')
  if (!nextTitle || !nextTitle.trim()) return
  try {
    const updated = await renameAssistantConversation(conv.id, nextTitle.trim())
    conv.title = updated?.title || nextTitle.trim()
    if (conv.id === currentConvId.value) {
      currentTitle.value = conv.title
    }
    await loadHistory()
  } catch (err) {
    historyError.value = err?.message || '重命名失败'
  }
}

async function deleteHistoryItem(conv) {
  if (!conv?.id) return
  if (typeof window.confirm === 'function') {
    const ok = window.confirm(`删除会话「${conv.title || '新对话'}」？此操作不可恢复。`)
    if (!ok) return
  }
  try {
    await deleteAssistantConversation(conv.id)
    if (conv.id === currentConvId.value) {
      resetConversationState()
    }
    await loadHistory()
  } catch (err) {
    historyError.value = err?.message || '删除失败'
  }
}

function autoResizeInput() {
  const el = inputRef.value
  if (!el || !el.style) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight || 0, 140)}px`
}

function onInputKeydown(event) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  void sendMessage()
}

function stopStreaming() {
  abortController?.abort()
}

async function sendMessage(textOverride) {
  if (isStreaming.value || assistantBlocked.value) return
  const text = String(textOverride ?? inputText.value ?? '').trim()
  if (!text) return

  inputText.value = ''
  autoResizeInput()
  errorMessage.value = ''
  streamingContent.value = ''

  messages.value.push({
    id: `local-u-${Date.now()}`,
    role: 'user',
    content: text,
    created_at: new Date().toISOString(),
  })
  scrollToBottom()

  isStreaming.value = true
  abortController = typeof AbortController !== 'undefined' ? new AbortController() : null
  let streamed = ''
  let pendingAssistantId = ''

  try {
    await streamAssistantChat({
      message: text,
      conversationId: currentConvId.value,
      context: props.context,
      signal: abortController?.signal,
      onEvent: (event) => {
        if (!event || typeof event !== 'object') return
        if (event.type === 'conv_id' && event.conversation_id) {
          currentConvId.value = event.conversation_id
        } else if (event.type === 'msg_id') {
          if (event.message_id) pendingAssistantId = event.message_id
          if (event.user_message_id) {
            const last = messages.value[messages.value.length - 1]
            if (last?.role === 'user') last.id = event.user_message_id
          }
        } else if (event.type === 'conv_title' && event.title) {
          currentTitle.value = event.title
          const hit = conversations.value.find((c) => c.id === currentConvId.value)
          if (hit) hit.title = event.title
        } else if (event.type === 'token') {
          streamed += String(event.content || '')
          streamingContent.value = streamed
          scrollToBottom()
        } else if (event.type === 'done') {
          if (typeof event.answer === 'string' && event.answer.trim()) {
            streamed = event.answer
            streamingContent.value = streamed
            scrollToBottom()
          }
        } else if (event.type === 'error') {
          errorMessage.value = event.message || '助手响应失败'
        }
      },
    })
  } catch (err) {
    const aborted = err && (err.name === 'AbortError' || err.code === 'ABORT_ERR')
    if (!aborted) {
      if (err?.status === 404 && currentConvId.value) {
        currentConvId.value = null
        currentTitle.value = ''
        errorMessage.value = '原会话不存在，已重置；你可以重新发送。'
      } else {
        errorMessage.value = err?.message || '请求失败，请稍后重试'
      }
      if (!streamed.trim() && !inputText.value.trim()) {
        inputText.value = text
        nextTick(autoResizeInput)
      }
    }
  } finally {
    if (streamed.trim()) {
      messages.value.push({
        id: pendingAssistantId || `local-a-${Date.now()}`,
        role: 'assistant',
        content: streamed,
        created_at: new Date().toISOString(),
      })
    } else if (errorMessage.value && !inputText.value.trim()) {
      inputText.value = text
      nextTick(autoResizeInput)
    }
    streamingContent.value = ''
    isStreaming.value = false
    abortController = null
    scrollToBottom()
    if (open.value) void loadHistory()
  }
}

watch(contextKey, () => {
  if (open.value) void loadSuggestions()
})

onBeforeUnmount(() => {
  abortController?.abort()
})
</script>

<style scoped>
.assistant-root {
  font-family: inherit;
}

.assistant-launcher {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 80;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 999px;
  background: linear-gradient(135deg, var(--shell-accent, #9370db), #4f46e5);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 10px 28px rgba(79, 70, 229, 0.35);
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.assistant-launcher:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 32px rgba(79, 70, 229, 0.42);
}

.assistant-launcher__icon,
.assistant-header__avatar,
.assistant-msg__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: 50%;
  background: linear-gradient(135deg, #9370db, #4f46e5);
  color: #fff;
}

.assistant-launcher__icon {
  width: 22px;
  height: 22px;
  font-size: 12px;
}

.assistant-drawer {
  position: fixed;
  top: 16px;
  right: 0;
  /* 留出底部备案栏高度，避免固定备案栏盖住输入框 */
  bottom: 44px;
  z-index: 90;
  display: flex;
  flex-direction: column;
  width: min(420px, 100vw);
  background: var(--surface-bg, #ffffff);
  color: var(--text-primary, #172033);
  border-left: 1px solid var(--surface-border, #dbe3ef);
  border-radius: 16px 0 0 16px;
  overflow: hidden;
  box-shadow: -12px 0 40px rgba(15, 23, 42, 0.22);
}

.assistant-drawer-enter-active,
.assistant-drawer-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.assistant-drawer-enter-from,
.assistant-drawer-leave-to {
  transform: translateX(24px);
  opacity: 0;
}

.assistant-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  background: linear-gradient(135deg, rgba(43, 35, 80, 0.97), rgba(76, 47, 134, 0.97));
  color: #f5f3ff;
  flex-shrink: 0;
}

.assistant-header__title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.assistant-header__avatar {
  width: 30px;
  height: 30px;
  font-size: 14px;
  background: rgba(255, 255, 255, 0.16);
  border: 1px solid rgba(255, 255, 255, 0.24);
}

.assistant-header__meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.assistant-header__meta strong {
  font-size: 14px;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assistant-header__sub {
  margin-top: 2px;
  font-size: 11px;
  color: #d8ccff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assistant-header__actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.assistant-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}

.assistant-header .assistant-icon-btn:hover,
.assistant-header .assistant-icon-btn.is-active {
  background: rgba(255, 255, 255, 0.16);
}

.assistant-history .assistant-icon-btn {
  color: var(--text-muted, #64748b);
}

.assistant-history .assistant-icon-btn:hover {
  background: rgba(147, 112, 219, 0.12);
  color: #5b21b6;
}

.assistant-icon-btn--small {
  width: 24px;
  height: 24px;
  font-size: 12px;
}

.assistant-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 14px 8px;
  background: #f8f7fc;
}

.assistant-welcome {
  padding: 26px 6px 8px;
  text-align: center;
}

.assistant-welcome__badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(147, 112, 219, 0.12);
  color: #5b21b6;
  font-size: 11px;
  font-weight: 600;
}

.assistant-welcome h3 {
  margin: 12px 0 6px;
  font-size: 17px;
  color: var(--text-primary, #172033);
}

.assistant-welcome p {
  margin: 0 0 16px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted, #64748b);
}

.assistant-suggestions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  text-align: left;
}

.assistant-suggestion {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #ddd6fe;
  border-radius: 12px;
  background: #ffffff;
  color: var(--text-primary, #172033);
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}

.assistant-suggestion:hover {
  border-color: #a78bfa;
  box-shadow: 0 4px 14px rgba(79, 70, 229, 0.12);
  transform: translateY(-1px);
}

.assistant-suggestion:disabled,
.assistant-followup:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.assistant-unavailable {
  margin: 0 0 12px;
  padding: 10px 12px;
  border: 1px solid #fecaca;
  border-radius: 10px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 12px;
  line-height: 1.55;
}

.assistant-unavailable__actions {
  margin-top: 8px;
}

.assistant-unavailable__btn {
  border: 1px solid #dc2626;
  background: #dc2626;
  color: #fff;
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 12px;
  cursor: pointer;
}

.assistant-unavailable__btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.assistant-empty {
  padding: 18px 8px;
  font-size: 12px;
  color: var(--text-muted, #64748b);
}

.assistant-msg {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  align-items: flex-start;
}

.assistant-msg--user {
  justify-content: flex-end;
}

.assistant-msg__avatar {
  width: 24px;
  height: 24px;
  margin-top: 2px;
  font-size: 11px;
}

.assistant-msg__bubble {
  max-width: 86%;
  min-width: 0;
}

.assistant-msg__content {
  font-size: 13px;
  line-height: 1.65;
  word-break: break-word;
}

.assistant-msg--user .assistant-msg__content {
  padding: 8px 12px;
  border-radius: 14px 14px 4px 14px;
  background: linear-gradient(135deg, #7c3aed, #4f46e5);
  color: #ffffff;
  white-space: pre-wrap;
}

.assistant-msg--assistant .assistant-msg__content {
  padding: 9px 12px;
  border: 1px solid #e5e1f5;
  border-radius: 4px 14px 14px 14px;
  background: #ffffff;
  color: var(--text-primary, #172033);
}

.assistant-msg__content :deep(strong) {
  font-weight: 600;
  color: #3b1d7a;
}

.assistant-msg__content :deep(code.assistant-inline-code) {
  padding: 1px 5px;
  border-radius: 4px;
  background: #f1ecff;
  color: #5b21b6;
  font-size: 12px;
}

.assistant-msg__content :deep(pre.assistant-code-block) {
  margin: 6px 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: #1e1b34;
  color: #ede9fe;
  font-size: 12px;
  line-height: 1.5;
  overflow-x: auto;
  white-space: pre;
}

.assistant-msg__content :deep(pre.assistant-code-block code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.assistant-thinking {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid #e5e1f5;
  border-radius: 4px 14px 14px 14px;
  background: #ffffff;
}

.assistant-thinking span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #9370db;
  animation: assistant-bounce 1.2s infinite ease-in-out;
}

.assistant-thinking span:nth-child(2) {
  animation-delay: 0.15s;
}

.assistant-thinking span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes assistant-bounce {
  0%, 80%, 100% {
    opacity: 0.35;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.assistant-error {
  margin: 6px 0 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: #fef2f2;
  color: #b91c1c;
  font-size: 12px;
  line-height: 1.5;
}

.assistant-error--history {
  margin: 0 0 10px;
}

.assistant-followups {
  flex-shrink: 0;
  padding: 8px 14px 4px;
  border-top: 1px solid #ece8f8;
  background: #ffffff;
}

.assistant-followups__label {
  display: block;
  margin-bottom: 6px;
  font-size: 11px;
  color: var(--text-muted, #64748b);
}

.assistant-followups__list {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.assistant-followup {
  flex: 0 0 auto;
  max-width: 240px;
  padding: 5px 10px;
  border: 1px solid #ddd6fe;
  border-radius: 999px;
  background: #faf8ff;
  color: #5b21b6;
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.assistant-followup:hover {
  background: #f1eaff;
}

.assistant-footer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 10px 12px 12px;
  border-top: 1px solid #ece8f8;
  background: #ffffff;
  flex-shrink: 0;
}

.assistant-input {
  flex: 1;
  min-height: 36px;
  max-height: 140px;
  padding: 8px 10px;
  border: 1px solid #d8d2ee;
  border-radius: 12px;
  background: #fbfaff;
  color: var(--text-primary, #172033);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  resize: none;
  outline: none;
}

.assistant-input:focus {
  border-color: #a78bfa;
  box-shadow: 0 0 0 3px rgba(147, 112, 219, 0.14);
}

.assistant-input:disabled {
  opacity: 0.7;
}

.assistant-send {
  flex-shrink: 0;
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 12px;
  background: linear-gradient(135deg, #7c3aed, #4f46e5);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.assistant-send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.assistant-send--stop {
  background: #64748b;
}

.assistant-history {
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px;
  background: #f8f7fc;
}

.assistant-history__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted, #64748b);
}

.assistant-link-btn {
  border: 0;
  background: transparent;
  color: #5b21b6;
  font-size: 12px;
  cursor: pointer;
}

.assistant-history__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.assistant-history__item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 8px 8px 10px;
  border: 1px solid #e5e1f5;
  border-radius: 12px;
  background: #ffffff;
}

.assistant-history__item.is-active {
  border-color: #a78bfa;
  background: #faf7ff;
}

.assistant-history__open {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  border: 0;
  padding: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.assistant-history__name {
  max-width: 100%;
  font-size: 13px;
  color: var(--text-primary, #172033);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assistant-history__time {
  font-size: 11px;
  color: var(--text-muted, #64748b);
}

.assistant-history__tools {
  display: inline-flex;
  gap: 2px;
  flex-shrink: 0;
}

@media (max-width: 640px) {
  .assistant-launcher {
    right: 16px;
    bottom: 16px;
  }

  .assistant-drawer {
    top: 10px;
    bottom: 42px;
    width: 100vw;
    border-radius: 12px 0 0 12px;
  }
}
</style>
