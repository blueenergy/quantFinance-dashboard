/** Assistant conversation history APIs (mobile). */
import { apiRequest } from '../../api.js'

export async function fetchAssistantConversations({ limit = 30 } = {}) {
  const body = await apiRequest('/assistant/conversations', { params: { limit } })
  return Array.isArray(body?.conversations) ? body.conversations : []
}

export function fetchAssistantConversation(conversationId) {
  return apiRequest(`/assistant/conversations/${encodeURIComponent(conversationId)}`)
}

export function fetchAssistantActiveConversation() {
  return apiRequest('/assistant/active-conversation')
}

export function setAssistantActiveConversation(conversationId) {
  return apiRequest('/assistant/active-conversation', {
    method: 'PUT',
    body: { conversation_id: conversationId || null },
  })
}

export function deleteAssistantConversation(conversationId) {
  return apiRequest(`/assistant/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
  })
}
