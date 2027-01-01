<template>
  <div v-if="launcherVisible" class="assistant-launcher-wrap">
    <div v-if="bubbleText && !open" class="assistant-bubble-row">
      <button
        type="button"
        class="assistant-bubble"
        data-test="assistant-bubble"
        :disabled="streaming"
        @click="askBubble"
      >
        <span class="assistant-bubble-tag">✦ 试试问</span>
        <span class="assistant-bubble-text">{{ bubbleText }}</span>
      </button>
      <button
        type="button"
        class="assistant-bubble-close"
        aria-label="收起推荐"
        @click="bubbleDismissed = true"
      >
        ×
      </button>
    </div>
    <button
      type="button"
      class="assistant-fab"
      data-test="assistant-fab"
      aria-label="打开问小悟"
      @click="openSheet"
    >
      <span class="assistant-fab-star" aria-hidden="true">✦</span>
      <span>问小悟</span>
    </button>
  </div>

  <Teleport to="body">
    <div
      v-if="open"
      class="assistant-sheet-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="问小悟"
      data-test="assistant-sheet"
      @click.self="closeSheet"
    >
      <section class="assistant-sheet">
        <header class="assistant-sheet-head">
          <div class="assistant-sheet-title">
            <h2>✦ 问小悟</h2>
            <p class="page-sub">{{ contextLabel }}</p>
          </div>
          <div class="assistant-sheet-actions">
            <button
              type="button"
              class="btn-ghost"
              :disabled="streaming || !messages.length"
              @click="newConversation"
            >
              新对话
            </button>
            <button type="button" class="btn-ghost" aria-label="关闭" @click="closeSheet">
              关闭
            </button>
          </div>
        </header>

        <div v-if="unavailable" class="assistant-unavailable">{{ unavailableMessage }}</div>

        <div ref="scrollRef" class="assistant-sheet-body">
          <div v-if="!messages.length" class="assistant-welcome">
            <p class="assistant-welcome-title">有什么可以帮你？</p>
            <p class="assistant-welcome-sub">
              已结合当前页面「{{ contextLabel }}」为你推荐：
            </p>
            <div v-if="suggestionsLoading && !currentSuggestions.length" class="suggest-list">
              <div v-for="n in 3" :key="n" class="skeleton suggest-skeleton" />
            </div>
            <div v-else class="suggest-list">
              <button
                v-for="item in currentSuggestions"
                :key="item.id"
                type="button"
                class="suggest-chip"
                data-test="assistant-sheet-suggestion"
                :disabled="streaming"
                @click="askSuggestion(item)"
              >
                {{ item.text }}
              </button>
            </div>
          </div>

          <div v-for="(msg, idx) in messages" :key="idx" class="msg" :class="msg.role">
            <div class="msg-bubble">
              <span
                v-if="msg.role === 'assistant' && !msg.content && !msg.error"
                class="typing"
              >
                思考中...
              </span>
              <span v-else-if="msg.content" class="msg-text">{{ msg.content }}</span>
              <div v-if="msg.error" class="msg-error">{{ msg.error }}</div>
            </div>
          </div>
        </div>

        <form class="assistant-sheet-input" @submit.prevent="send">
          <textarea
            v-model="input"
            rows="1"
            :placeholder="unavailable ? '当前暂不可用' : '输入问题...'"
            enterkeyhint="send"
            :disabled="streaming || unavailable"
            @keydown.enter.exact.prevent="send"
          ></textarea>
          <button v-if="streaming" type="button" class="btn" @click="stop">停止</button>
          <button
            v-else
            type="submit"
            class="btn btn-primary"
            :disabled="!input.trim() || unavailable"
          >
            发送
          </button>
        </form>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { streamAssistantChat } from '../../api.js'
import {
  assistantContextKey,
  assistantContextState,
  describeAssistantContext,
  normalizeAssistantContext,
} from '../../utils/assistantContext.js'
import { loadAssistantSuggestionsWithFallback } from './suggestions.js'
import { assistantNotEntitled, loadAssistantStatus } from './status.js'

const props = defineProps({
  hidden: { type: Boolean, default: false },
})

const open = ref(false)
const input = ref('')
const messages = ref([])
const streaming = ref(false)
const conversationId = ref(null)
const scrollRef = ref(null)

const suggestions = ref([])
const suggestionsKey = ref('')
const suggestionsLoading = ref(false)
const bubbleDismissed = ref(false)

const assistantStatus = ref(null)
const statusLoaded = ref(false)

let abortController = null
let suggestionSeq = 0
let suggestionTimer = null
let readinessPromise = null

const context = computed(() => normalizeAssistantContext(assistantContextState))
const contextKeyValue = computed(() => assistantContextKey(context.value))
const contextLabel = computed(() => describeAssistantContext(context.value))
const currentSuggestions = computed(() =>
  suggestionsKey.value === contextKeyValue.value ? suggestions.value : [],
)
const bubbleText = computed(() => {
  if (!launcherVisible.value || bubbleDismissed.value || open.value) return ''
  return currentSuggestions.value[0]?.text || ''
})
const unavailable = computed(
  () => Boolean(assistantStatus.value) && assistantStatus.value.available !== true,
)
const unavailableMessage = computed(
  () => assistantStatus.value?.message || '「问小悟」当前不可用',
)
const launcherVisible = computed(
  () => !props.hidden && !assistantNotEntitled(assistantStatus.value),
)

async function loadStatus() {
  if (statusLoaded.value) return assistantStatus.value
  statusLoaded.value = true
  const status = await loadAssistantStatus()
  assistantStatus.value = status
  if (!status) statusLoaded.value = false
  return status
}

/**
 * Get the workspace ready before the first question. Entitled-but-asleep
 * workspaces are provisioned here (desktop drawer does the same); a failed
 * provision leaves the status message visible instead of hiding the entry.
 */
async function ensureAssistantReady() {
  if (assistantStatus.value?.available === true) return true
  if (readinessPromise) return readinessPromise
  readinessPromise = (async () => {
    const status = await loadAssistantStatus({
      autoProvision: true,
      onProvisioning: (next) => {
        assistantStatus.value = next
        statusLoaded.value = true
      },
    })
    assistantStatus.value = status
    if (!status) statusLoaded.value = false
    return status?.available === true
  })().finally(() => {
    readinessPromise = null
  })
  return readinessPromise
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

function scheduleSuggestions() {
  if (suggestionTimer) clearTimeout(suggestionTimer)
  suggestionTimer = setTimeout(() => {
    suggestionTimer = null
    void loadSuggestions()
  }, 120)
}

function scrollToBottom() {
  nextTick(() => {
    const el = scrollRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

function openSheet() {
  if (props.hidden) return
  open.value = true
  void loadStatus()
  void ensureAssistantReady()
  if (!currentSuggestions.value.length && !suggestionsLoading.value) {
    void loadSuggestions()
  }
  scrollToBottom()
}

function closeSheet() {
  if (!open.value) return
  open.value = false
}

function askBubble() {
  const text = bubbleText.value
  if (!text) return
  void askSuggestion({ text })
}

async function askSuggestion(item) {
  const text = typeof item === 'string' ? item : item?.text
  if (!text) return
  open.value = true
  const ready = await ensureAssistantReady()
  if (!ready) return
  await sendText(text)
}

function send() {
  const text = input.value.trim()
  if (!text) return
  input.value = ''
  void sendText(text)
}

async function sendText(text) {
  const message = String(text || '').trim()
  if (!message || streaming.value || unavailable.value) return
  if (!open.value) open.value = true
  messages.value.push({ role: 'user', content: message })
  messages.value.push({ role: 'assistant', content: '', error: '' })
  const assistantMsg = messages.value[messages.value.length - 1]
  streaming.value = true
  abortController = new AbortController()
  scrollToBottom()

  try {
    await streamAssistantChat({
      message,
      conversationId: conversationId.value,
      context: context.value,
      signal: abortController.signal,
      onEvent: (event) => {
        if (!event || typeof event !== 'object') return
        if (event.type === 'conv_id' && event.conversation_id) {
          conversationId.value = event.conversation_id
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
  input.value = ''
}

watch(contextKeyValue, () => {
  bubbleDismissed.value = false
  scheduleSuggestions()
})

watch(
  () => props.hidden,
  (hidden) => {
    if (hidden) closeSheet()
  },
)

watch(open, (isOpen) => {
  try {
    document.body.style.overflow = isOpen ? 'hidden' : ''
  } catch {
    // ignore
  }
})

onMounted(() => {
  void loadStatus()
  scheduleSuggestions()
})

onBeforeUnmount(() => {
  if (suggestionTimer) clearTimeout(suggestionTimer)
  stop()
  try {
    document.body.style.overflow = ''
  } catch {
    // ignore
  }
})
</script>

<style scoped>
.assistant-launcher-wrap {
  position: fixed;
  right: 14px;
  bottom: calc(var(--tabbar-h) + var(--safe-bottom) + 14px);
  z-index: 60;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  max-width: calc(100vw - 28px);
  pointer-events: none;
}

.assistant-launcher-wrap > * {
  pointer-events: auto;
}

.assistant-bubble-row {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  max-width: 100%;
}

.assistant-bubble {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 236px;
  padding: 9px 12px;
  border: 1px solid var(--border);
  border-radius: 13px;
  background: #fff;
  text-align: left;
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.12);
}

.assistant-bubble-tag {
  color: var(--primary);
  font-size: 11px;
  font-weight: 700;
}

.assistant-bubble-text {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.assistant-bubble-close {
  width: 22px;
  height: 22px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: #fff;
  color: var(--muted);
  font-size: 14px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.assistant-fab {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border: 0;
  border-radius: 999px;
  background: linear-gradient(135deg, #0466c8, #3b82f6);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  box-shadow: 0 8px 22px rgba(4, 102, 200, 0.32);
}

.assistant-fab-star {
  font-size: 15px;
  line-height: 1;
}

.assistant-sheet-wrap {
  position: fixed;
  inset: 0;
  z-index: 95;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-top: 40px;
  background: rgba(15, 23, 42, 0.42);
}

.assistant-sheet {
  display: flex;
  flex-direction: column;
  width: min(640px, 100%);
  height: min(76dvh, 620px);
  max-height: calc(100dvh - var(--safe-top) - 24px);
  background: var(--bg);
  border-radius: 18px 18px 0 0;
  overflow: hidden;
}

.assistant-sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px 10px;
  background: #fff;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.assistant-sheet-title {
  min-width: 0;
}

.assistant-sheet-title h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.assistant-sheet-title .page-sub {
  margin: 2px 0 0;
}

.assistant-sheet-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.assistant-unavailable {
  margin: 10px 16px 0;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--warn-soft);
  color: var(--warn);
  font-size: 13px;
}

.assistant-sheet-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
  padding: 12px 16px;
}

.assistant-welcome {
  margin-top: 10px;
}

.assistant-welcome-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.assistant-welcome-sub {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 13px;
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
  max-width: 88%;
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

.assistant-sheet-input {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 8px 12px calc(10px + var(--safe-bottom));
  border-top: 1px solid var(--border);
  background: #fff;
  flex-shrink: 0;
}

.assistant-sheet-input textarea {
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

.assistant-sheet-input textarea:focus {
  border-color: var(--primary);
  background: #fff;
}

.assistant-sheet-input .btn {
  padding: 10px 16px;
  flex-shrink: 0;
}
</style>
