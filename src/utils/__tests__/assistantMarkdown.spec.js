import { describe, expect, it } from 'vitest'
import { renderAssistantMarkdown } from '../assistantMarkdown.js'

describe('assistantMarkdown', () => {
  it('escapes html before applying formatting', () => {
    const html = renderAssistantMarkdown('**看多** <img src=x onerror=alert(1)>\n第二行')
    expect(html).toContain('<strong>看多</strong>')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toContain('<img')
    expect(html).toContain('<br>')
  })

  it('renders inline and fenced code without injecting line breaks inside blocks', () => {
    const html = renderAssistantMarkdown('用 `600114.SH` 查询\n```python\nprint(1)\nprint(2)\n```')
    expect(html).toContain('<code class="assistant-inline-code">600114.SH</code>')
    expect(html).toContain('<pre class="assistant-code-block"><code>print(1)\nprint(2)</code></pre>')
    expect(html).not.toContain('print(1)<br>print(2)')
  })
})
