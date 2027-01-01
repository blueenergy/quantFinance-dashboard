<template>
  <AssistantHistoryView
    v-if="showHistory"
    :active-id="conversationId || ''"
    @back="closeHistory"
    @select="selectConversation"
    @deleted="handleConversationDeleted"
  />

  <div v-else class="chat-page">
    <div class="chat-head">
      <div class="chat-title-wrap">
        <h1>问答</h1>
        <p class="page-sub">{{ convTitle || defaultSubtitle }}</p>
      </div>
      <div class="chat-actions">
        <button type="button" class="btn-ghost" :disabled="loadingConversation" @click="openHistory">
          历史
        </button>
        <button type="button" class="btn-ghost" :disabled="streaming" @click="newConversation">
          新对话
        </button>
      </div>
    </div>

    <div v-if="unavailable" class="assistant-unavailable">{{ unavailableMessage }}</div>
    <div v-if="convError" class="error-box chat-error">{{ convError }}</div>
    <div v-if="loadingConversation" class="notice chat-notice">会话加载中…</div>

    <div ref="scrollRef" class="chat-list">
      <div v-if="!messages.length && !loadingConversation" class="chat-empty">
        <p>已结合当前页面「{{ contextLabel }}」为你推荐：</p>
        <div v-if="suggestionsLoading && !currentSuggestions.length" class="suggest-list">
          <div v-for="n in 3" :key="n" class="skeleton suggest-skeleton" />
        </div>
        <div v-else class="suggest-list">
          <button
            v-for="item in currentSuggestions"
            :key="item.id"
            type="button"
            class="suggest-chip"
            :disabled="unavailable"
            @click="askSuggestion(item)"
          >
            {{ item.text }}
          </button>
        </div>
      </div>

      <div v-for="(msg, idx) in messages" :key="idx" class="msg" :class="msg.role">
        <div class="msg-bubble">
          <span v-if="msg.role === 'assistant' && !msg.content && !msg.error" class="typing">思考中...</span>
          <span v-else-if="msg.content" class="msg-text">{{ msg.content }}</span>
          <div v-if="msg.error" class="msg-error">{{ msg.error }}</div>
        </div>
      </div>
    </div>

    <form class="chat-input" @submit.prevent="send">
      <textarea
        v-model="input"
        rows="1"
        placeholder="输入问题..."
        enterkeyhint="send"
        :disabled="streaming || unavailable || loadingConversation"
        @keydown.enter.exact.prevent="send"
      ></textarea>
      <button v-if="streaming" type="button" class="btn" @click="stop">停止</button>
      <button
        v-else
        type="submit"
        class="btn btn-primary"
        :disabled="!input.trim() || unavailable || loadingConversation"
      >
        发送
      </button>
    </form>
  </div>
</template>

<script setup>
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { streamAssistantChat } from '../api.js'
import AssistantHistoryView from '../features/assistant/AssistantHistoryView.vue'
import {
  fetchAssistantActiveConversation,
  fetchAssistantConversation,
  setAssistantActiveConversation,
} from '../features/assistant/api.js'
import { mapConversationDetail } from '../features/assistant/history.js'
import { loadAssistantSuggestionsWithFallback } from '../features/assistant/suggestions.js'
import { loadAssistantStatus } from '../features/assistant/status.js'
import {
  assistantContextKey,
  assistantContextState,
  describeAssistantContext,
  normalizeAssistantContext,
} from '../utils/assistantContext.js'
import {
  dismissSecondaryHistory,
  parseRouteQuery,
  pendingSecondary,
  pushSecondaryHistory,
  takePendingSecondary,
} from '../utils/route.js'

const messages = ref([])
const input = ref('')
const streaming = ref(false)
const conversationId = ref(null)
const convTitle = ref('')
const scrollRef = ref(null)
let abortController = null
const assistantStatus = ref(null)

const showHistory = ref(false)
const convError = ref('')
const loadingConversation = ref(false)
let restoreAttempted = false

const suggestions = ref([])
const suggestionsKey = ref('')
const suggestionsLoading = ref(false)
let suggestionSeq = 0

const context = computed(() => normalizeAssistantContext(assistantContextState))
const contextKeyValue = computed(() => assistantContextKey(context.value))
const contextLabel = computed(() => describeAssistantContext(context.value))
const currentSuggestions = computed(() =>
  suggestionsKey.value === contextKeyValue.value ? suggestions.value : [],
)
const defaultSubtitle = computed(() =>
  contextLabel.value ? `问小悟 · ${contextLabel.value}` : '问你的量化系统',
)

const unavailable = computed(
  () => Boolean(assistantStatus.value) && assistantStatus.value.available !== true,
)
const unavailableMessage = computed(
  () => assistantStatus.value?.message || '「问小悟」当前不可用',
)

async function loadStatus() {
  // Entitled-but-asleep workspaces are provisioned here, matching the desktop
  // drawer. A failed provision keeps the page usable and shows the reason.
  const res = await loadAssistantStatus({
    autoProvision: true,
    onProvisioning: (next) => {
      assistantStatus.value = next
    },
  })
  assistantStatus.value = res
}

async function loadSuggestions() {
  const seq = ++suggestionSeq
  const ctx = context.value
  const key = contextKeyValue.value
  suggestionsLoading.value = true
  try {
    const result = await loadAssistantSuggestionsWithFallback(ctx)
    if (seq !== suggestionSeq) return
    suggestions.value = result.items
    suggestionsKey.value = key
  } finally {
    if (seq === suggestionSeq) suggestionsLoading.value = false
  }
}

function scrollToBottom() {
  nextTick(() => {
    const el = scrollRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

async function loadConversation(id, fallbackTitle = '') {
  if (!id) return false
  if (streaming.value) stop()
  loadingConversation.value = true
  convError.value = ''
  try {
    const detail = await fetchAssistantConversation(id)
    const mapped = mapConversationDetail(detail, id, fallbackTitle)
    conversationId.value = mapped.id || id
    convTitle.value = mapped.title || fallbackTitle || ''
    messages.value = mapped.messages
    input.value = ''
    restoreAttempted = true
    scrollToBottom()
    void setAssistantActiveConversation(conversationId.value).catch(() => {})
    return true
  } catch (err) {
    convError.value = err?.message || '会话加载失败'
    return false
  } finally {
    loadingConversation.value = false
  }
}

async function maybeRestoreActive() {
  if (restoreAttempted || messages.value.length || conversationId.value || streaming.value) return
  restoreAttempted = true
  let active = null
  try {
    active = await fetchAssistantActiveConversation()
  } catch {
    return // transient failure: keep normal new-chat entry
  }
  if (messages.value.length || conversationId.value || streaming.value) return
  const cid = String(active?.conversation_id || '').trim()
  if (!cid) return
  await loadConversation(cid)
}

function handlePendingRoute() {
  const route = takePendingSecondary('history')
  if (!route) return
  if (route.id) {
    restoreAttempted = true
    showHistory.value = false
    void loadConversation(route.id)
  } else {
    showHistory.value = true
  }
}

function openHistory() {
  if (showHistory.value) return
  if (streaming.value) stop()
  convError.value = ''
  showHistory.value = true
  pushSecondaryHistory({ tab: 'assistant', view: 'history' })
}

function closeHistory() {
  if (!showHistory.value) return
  showHistory.value = false
  if (!dismissSecondaryHistory()) {
    // Initial deep link: the URL was already cleaned by App.vue.
    void maybeRestoreActive()
  }
}

async function selectConversation(conv) {
  if (!conv?.id) return
  showHistory.value = false
  dismissSecondaryHistory()
  await loadConversation(conv.id, conv.title || '')
}

function handleConversationDeleted(id) {
  if (!id || conversationId.value !== id) return
  stop()
  messages.value = []
  conversationId.value = null
  convTitle.value = ''
  input.value = ''
  convError.value = ''
  restoreAttempted = true
}

function handlePopState() {
  const route = parseRouteQuery(window.location.search)
  if (route.view === 'history') {
    if (!showHistory.value) showHistory.value = true
    return
  }
  if (showHistory.value) {
    showHistory.value = false
    void maybeRestoreActive()
  }
}

async function send() {
  const text = input.value.trim()
  if (!text || streaming.value || unavailable.value || loadingConversation.value) return
  input.value = ''
  convError.value = ''
  restoreAttempted = true
  messages.value.push({ role: 'user', content: text })
  messages.value.push({ role: 'assistant', content: '', error: '' })
  const assistantMsg = messages.value[messages.value.length - 1]
  streaming.value = true
  abortController = new AbortController()
  scrollToBottom()

  try {
    await streamAssistantChat({
      message: text,
      conversationId: conversationId.value,
      context: context.value,
      signal: abortController.signal,
      onEvent: (event) => {
        if (!event || typeof event !== 'object') return
        if (event.type === 'conv_id' && event.conversation_id) {
          conversationId.value = event.conversation_id
        } else if (event.type === 'conv_title' && event.title) {
          convTitle.value = event.title
        } else if (event.type === 'token') {
          assistantMsg.content += String(event.content || '')
          scrollToBottom()
        } else if (event.type === 'done') {
          if (typeof event.answer === 'string' && event.answer.trim()) {
            assistantMsg.content = event.answer
            scrollToBottom()
          }
        } else if (event.type === 'error') {
          assistantMsg.error = String(event.message || event.content || '助手响应失败')
        }
      },
    })
  } catch (err) {
    if (err?.name === 'AbortError') {
      if (!assistantMsg.content) assistantMsg.content = '（已停止）'
    } else {
      assistantMsg.error = err?.message || '请求失败，请稍后重试'
    }
  } finally {
    streaming.value = false
    abortController = null
    scrollToBottom()
  }
}

function stop() {
  if (abortController) abortController.abort()
}

function newConversation() {
  stop()
  messages.value = []
  conversationId.value = null
  convTitle.value = ''
  input.value = ''
  convError.value = ''
  restoreAttempted = true
}

function askSuggestion(item) {
  const text = typeof item === 'string' ? item : item?.text
  if (!text) return
  input.value = text
  send()
}

watch(pendingSecondary, (route) => {
  if (route?.view !== 'history') return
  handlePendingRoute()
  if (!showHistory.value) void maybeRestoreActive()
})

watch(contextKeyValue, () => {
  void loadSuggestions()
})

onMounted(() => {
  window.addEventListener('popstate', handlePopState)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', handlePopState)
})

onActivated(() => {
  scrollToBottom()
  loadStatus()
  void loadSuggestions()
  handlePendingRoute()
  if (!showHistory.value) void maybeRestoreActive()
})
</script>

<style scoped>
.chat-page {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - var(--tabbar-h) - var(--safe-bottom));
  padding-top: var(--safe-top);
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px 8px;
  flex-shrink: 0;
}

.chat-head h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
}

.chat-head .page-sub {
  margin: 2px 0 0;
}

.chat-title-wrap {
  min-width: 0;
  flex: 1;
}

.chat-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.assistant-unavailable {
  margin: 0 16px 8px;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 13px;
}

.chat-error {
  margin: 0 16px 8px;
}

.chat-notice {
  margin: 0 16px 8px;
}

.chat-list {
  flex: 1;
  overflow-y: auto;
  padding: 4px 16px 12px;
  -webkit-overflow-scrolling: touch;
}

.chat-empty {
  margin-top: 28px;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.suggest-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.suggest-chip {
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 12px;
  padding: 11px 14px;
  font-size: 14px;
  color: var(--text-secondary);
  text-align: left;
}

.suggest-chip:disabled {
  opacity: 0.5;
}

.suggest-skeleton {
  height: 42px;
  margin-bottom: 0;
}

.msg {
  display: flex;
  margin-bottom: 10px;
}

.msg.user {
  justify-content: flex-end;
}

.msg.assistant {
  justify-content: flex-start;
}

.msg-bubble {
  max-width: 86%;
  border-radius: 14px;
  padding: 10px 13px;
  font-size: 15px;
  line-height: 1.55;
}

.msg.user .msg-bubble {
  background: var(--primary);
  color: #fff;
  border-bottom-right-radius: 4px;
}

.msg.assistant .msg-bubble {
  background: #fff;
  border: 1px solid var(--border);
  border-bottom-left-radius: 4px;
}

.msg-text {
  white-space: pre-wrap;
  word-break: break-word;
}

.typing {
  color: var(--muted);
  font-size: 13px;
}

.msg-error {
  margin-top: 6px;
  padding: 6px 8px;
  background: var(--danger-soft);
  color: var(--danger);
  border-radius: 8px;
  font-size: 12px;
  word-break: break-word;
}

.chat-input {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 8px 12px 10px;
  border-top: 1px solid var(--border);
  background: #fff;
  flex-shrink: 0;
}

.chat-input textarea {
  flex: 1;
  min-width: 0;
  resize: none;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 12px;
  background: var(--card-alt);
  outline: none;
  line-height: 1.4;
  max-height: 96px;
}

.chat-input textarea:focus {
  border-color: var(--primary);
  background: #fff;
}

.chat-input .btn {
  padding: 10px 16px;
  flex-shrink: 0;
}
</style>
