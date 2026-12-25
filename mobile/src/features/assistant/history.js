/** Pure conversation list/detail normalization helpers (unit-tested). */

export function normalizeConversationList(conversations) {
  const list = Array.isArray(conversations) ? conversations : []
  return list
    .filter((item) => item && item.id)
    .map((item) => ({
      id: String(item.id),
      title: String(item.title || '').trim() || '新对话',
      updated_at: item.updated_at || item.created_at || '',
      message_count: Number(item.message_count || 0),
    }))
}

export function mapConversationDetail(detail, fallbackId = '', fallbackTitle = '') {
  const raw = Array.isArray(detail?.messages) ? detail.messages : []
  const messages = raw
    .filter(
      (message) =>
        message &&
        (message.role === 'user' || message.role === 'assistant') &&
        String(message.content || '').trim(),
    )
    .map((message, index) => ({
      id: message.id || `loaded-${index}`,
      role: message.role,
      content: String(message.content || ''),
      error: '',
    }))
  return {
    id: String(detail?.id || fallbackId || ''),
    title: String(detail?.title || fallbackTitle || ''),
    messages,
  }
}
