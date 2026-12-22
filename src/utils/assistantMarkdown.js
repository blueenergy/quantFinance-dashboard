/** Minimal safe markdown renderer for assistant chat bubbles. */

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch])
}

export function renderAssistantMarkdown(text) {
  if (!text) return ''
  const escaped = escapeHtml(text)
  const codeBlocks = []
  let html = escaped.replace(/```([\w-]*)\n?([\s\S]*?)```/g, (_, _lang, code) => {
    const idx = codeBlocks.length
    const cleaned = code.replace(/^\n+|\n+$/g, '')
    codeBlocks.push(`<pre class="assistant-code-block"><code>${cleaned}</code></pre>`)
    return `\u0000BLOCK${idx}\u0000`
  })
  html = html.replace(/`([^`\n]+)`/g, '<code class="assistant-inline-code">$1</code>')
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/\n/g, '<br>')
  html = html.replace(/\u0000BLOCK(\d+)\u0000/g, (_, idx) => codeBlocks[Number(idx)] || '')
  return html
}
