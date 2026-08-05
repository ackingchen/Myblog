import { describe, expect, it } from 'vitest'
import { renderMarkdown } from './markdown'

function parse(html) {
  const root = document.createElement('div')
  root.innerHTML = html
  return root
}

describe('renderMarkdown', () => {
  it('escapes raw HTML instead of executing it', () => {
    const { html } = renderMarkdown('# 安全\n\n<script>alert("x")</script>')
    const root = parse(html)

    expect(root.querySelector('script')).toBeNull()
    expect(html).toContain('&lt;script&gt;')
    expect(root.textContent).toContain('<script>alert("x")</script>')
  })

  it('renders tables and highlighted fenced code', () => {
    const source = [
      '| 名称 | 值 |',
      '| --- | ---: |',
      '| answer | 42 |',
      '',
      '```js',
      'const answer = 42',
      '```',
    ].join('\n')
    const root = parse(renderMarkdown(source).html)
    const code = root.querySelector('pre code')

    expect(root.querySelector('table')).not.toBeNull()
    expect(code?.classList.contains('hljs')).toBe(true)
    expect(code?.classList.contains('language-js')).toBe(true)
    expect(code?.innerHTML).toContain('hljs-keyword')
    expect(code?.closest('pre')?.getAttribute('tabindex')).toBe('0')
    expect(root.querySelector('table')?.getAttribute('tabindex')).toBe('0')
  })

  it('adds an accessible copy control around every code block', () => {
    const root = parse(renderMarkdown('```js\nconst answer = 42\n```').html)
    const button = root.querySelector('.markdown-copy')

    expect(root.querySelector('.markdown-code-block > pre')).not.toBeNull()
    expect(button?.tagName).toBe('BUTTON')
    expect(button?.getAttribute('type')).toBe('button')
    expect(button?.getAttribute('aria-label')).toContain('复制')
  })

  it('preserves image alt text while adding lazy loading and async decoding', () => {
    const root = parse(renderMarkdown('![结构图](https://example.com/diagram.png)').html)
    const image = root.querySelector('img')

    expect(image?.getAttribute('alt')).toBe('结构图')
    expect(image?.getAttribute('loading')).toBe('lazy')
    expect(image?.getAttribute('decoding')).toBe('async')
  })

  it('adds stable unique heading ids and returns a table of contents', () => {
    const source = '# Hello World\n\n## Hello World\n\n### 你好，世界！'
    const first = renderMarkdown(source)
    const second = renderMarkdown(source)
    const root = parse(first.html)

    expect([...root.querySelectorAll('h1, h2, h3')].map((heading) => heading.id)).toEqual([
      'hello-world',
      'hello-world-2',
      '你好-世界',
    ])
    expect(first.toc).toEqual([
      { level: 1, text: 'Hello World', id: 'hello-world' },
      { level: 2, text: 'Hello World', id: 'hello-world-2' },
      { level: 3, text: '你好，世界！', id: '你好-世界' },
    ])
    expect(second).toEqual(first)
  })

  it('opens only external web links in a protected new tab', () => {
    const source = '[外链](https://example.com/docs) [站内](/about) [锚点](#part)'
    const root = parse(renderMarkdown(source).html)
    const [external, internal, anchor] = root.querySelectorAll('a')

    expect(external.target).toBe('_blank')
    expect(external.rel).toBe('noopener noreferrer')
    expect(internal.hasAttribute('target')).toBe(false)
    expect(anchor.hasAttribute('target')).toBe(false)
  })

  it('rejects script schemes including case and encoded variants', () => {
    const urls = [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'javascript&#58;alert(1)',
      'java&#x73;cript:alert(1)',
      'java%73cript:alert(1)',
      'jav%61script:alert(1)',
    ]
    const source = urls.map((url, index) => `[危险${index}](${url})`).join('\n\n')
    const root = parse(renderMarkdown(source).html)

    expect(root.querySelectorAll('a')).toHaveLength(0)
  })

  it('rejects data images instead of creating an executable image surface', () => {
    const source = '![危险图片](data:image/svg+xml,%3Csvg%20onload%3Dalert(1)%3E)\n\n'
      + '![内嵌图片](data:image/png;base64,iVBORw0KGgo=)'
    const root = parse(renderMarkdown(source).html)

    expect(root.querySelectorAll('img')).toHaveLength(0)
  })

  it('does not turn Markdown text or raw HTML into event-handler attributes', () => {
    const source = [
      '[安全链接](https://example.com "说明&quot; autofocus onfocus=alert(1)")',
      '![x&quot; onerror=&quot;alert(1)](https://example.com/image.png)',
      '<img src=x onerror=alert(1)>',
    ].join('\n\n')
    const { html } = renderMarkdown(source)
    const root = parse(html)

    expect(root.querySelector('[onerror], [onfocus], [autofocus]')).toBeNull()
    expect(root.querySelector('script')).toBeNull()
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  it.each([
    ['hexadecimal overflow', 'https://example.com/&#x110000;', '110000'],
    ['decimal overflow', 'https://example.com/&#1114112;', '1114112'],
    ['negative entity', 'https://example.com/&#-1;', '-1'],
    ['malformed entity', 'https://example.com/&#xZZ;', 'xZZ'],
  ])('safely preserves or replaces an invalid %s entity', (_label, destination, marker) => {
    let rendered

    expect(() => {
      rendered = renderMarkdown(`[非法实体](${destination})`)
    }).not.toThrow()

    const root = parse(rendered.html)
    const link = root.querySelector('a')
    const serialized = `${rendered.html} ${link?.getAttribute('href') || ''}`

    expect(serialized.includes(marker) || serialized.includes('\uFFFD')).toBe(true)
    expect(root.querySelector('[onerror], [onload], [onfocus]')).toBeNull()
  })
})
