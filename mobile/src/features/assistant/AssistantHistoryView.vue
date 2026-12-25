<template>
  <div class="page history-page">
    <div class="page-head">
      <div class="head-left">
        <button type="button" class="back-btn" aria-label="返回问答" @click="emit('back')">←</button>
        <div>
          <h1>问答历史</h1>
          <p class="page-sub">{{ conversations.length ? `${conversations.length} 个会话` : '历史会话' }}</p>
        </div>
      </div>
      <button type="button" class="btn" :disabled="loading" @click="load">
        {{ loading ? '刷新中' : '刷新' }}
      </button>
    </div>

    <div v-if="error" class="error-box">{{ error }}</div>

    <div v-if="loading && !conversations.length" class="card">
      <div v-for="n in 4" :key="n" class="skeleton" style="height: 48px" />
    </div>
    <div v-else-if="!conversations.length && !error" class="card empty">暂无历史会话</div>
    <div v-else class="card list">
      <div
        v-for="conv in conversations"
        :key="conv.id"
        class="list-row history-row"
        :class="{ active: conv.id === activeId }"
        role="button"
        tabindex="0"
        @click="select(conv)"
        @keydown.enter.prevent="select(conv)"
      >
        <div class="list-main">
          <div class="list-title">{{ conv.title }}</div>
          <div class="list-sub">
            <template v-if="conv.updated_at">{{ fmtTimeLabel(conv.updated_at) }}</template>
            <template v-if="conv.message_count"> · {{ conv.message_count }} 条消息</template>
          </div>
        </div>
        <div class="history-actions">
          <span v-if="conv.id === activeId" class="chip chip-primary">当前</span>
          <button
            type="button"
            class="del-btn"
            :disabled="deletingId === conv.id"
            @click.stop="remove(conv, $event)"
          >
            {{ deletingId === conv.id ? '删除中' : '删除' }}
          </button>
          <span class="chevron" aria-hidden="true">›</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import {
  deleteAssistantConversation,
  fetchAssistantConversations,
} from './api.js'
import { normalizeConversationList } from './history.js'
import { fmtTimeLabel } from '../../utils/format.js'

const props = defineProps({
  activeId: { type: String, default: '' },
})
const emit = defineEmits(['back', 'select', 'deleted'])

const conversations = ref([])
const loading = ref(false)
const error = ref('')
const deletingId = ref('')

async function load() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const rows = await fetchAssistantConversations({ limit: 30 })
    conversations.value = normalizeConversationList(rows)
  } catch (err) {
    error.value = err?.message || '加载问答历史失败'
  } finally {
    loading.value = false
  }
}

function select(conv) {
  if (!conv?.id || deletingId.value) return
  emit('select', conv)
}

async function remove(conv, event) {
  event?.stopPropagation?.()
  if (!conv?.id || deletingId.value) return
  if (
    typeof window !== 'undefined' &&
    typeof window.confirm === 'function' &&
    !window.confirm(`删除会话「${conv.title || '新对话'}」？此操作不可恢复。`)
  ) {
    return
  }
  deletingId.value = conv.id
  error.value = ''
  try {
    await deleteAssistantConversation(conv.id)
    conversations.value = conversations.value.filter((item) => item.id !== conv.id)
    emit('deleted', conv.id)
  } catch (err) {
    error.value = err?.message || '删除会话失败'
  } finally {
    deletingId.value = ''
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

.history-row {
  cursor: pointer;
  border-radius: 10px;
}

.history-row.active {
  background: var(--primary-soft);
  margin: 0 -6px;
  padding-left: 6px;
  padding-right: 6px;
}

.history-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.del-btn {
  border: 0;
  background: transparent;
  color: var(--muted);
  font-size: 12px;
  padding: 4px 2px;
}

.del-btn:disabled {
  opacity: 0.5;
}

.chevron {
  color: var(--muted);
  font-size: 18px;
  line-height: 1;
}
</style>
