import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import css from 'highlight.js/lib/languages/css'
import dockerfile from 'highlight.js/lib/languages/dockerfile'
import go from 'highlight.js/lib/languages/go'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import markdownLanguage from 'highlight.js/lib/languages/markdown'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import MarkdownIt from 'markdown-it'

hljs.registerLanguage('bash', bash)
hljs.registerLanguage('css', css)
hljs.registerLanguage('dockerfile', dockerfile)
hljs.registerLanguage('go', go)
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('json', json)
hljs.registerLanguage('markdown', markdownLanguage)
hljs.registerLanguage('python', python)
hljs.registerLanguage('sql', sql)
hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('yaml', yaml)

function headingText(token) {
  if (!token?.children?.length) return token?.content || ''

  return token.children
    .filter((child) => ['text', 'code_inline', 'image'].includes(child.type))
    .map((child) => child.content)
    .join('')
}

function slugify(value) {
  return String(value)
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, ' ')
    .trim()
    .replace(/[\s-]+/g, '-') || 'section'
}

function decodePotentialScheme(value) {
  const decodeCodePoint = (code, radix) => {
    const codePoint = Number.parseInt(code, radix)
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10FFFF
      ? String.fromCodePoint(codePoint)
      : '\uFFFD'
  }

  let decoded = String(value)
    .replace(/&#x([0-9a-f]+);?/gi, (_match, code) => decodeCodePoint(code, 16))
    .replace(/&#([0-9]+);?/g, (_match, code) => decodeCodePoint(code, 10))
    .replace(/&colon;/gi, ':')

  for (let count = 0; count < 3; count += 1) {
    try {
      const next = decodeURIComponent(decoded)
      if (next === decoded) break
      decoded = next
    } catch {
      break
    }
  }

  return decoded.replace(/[\u0000-\u0020\u007f-\u009f]/g, '')
}

function isSafeLink(value) {
  const normalized = decodePotentialScheme(value)
  const scheme = normalized.match(/^([a-z][a-z\d+.-]*):/i)?.[1]?.toLocaleLowerCase()
  return !scheme || ['http', 'https', 'mailto', 'tel'].includes(scheme)
}

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: false,
  langPrefix: 'hljs language-',
})

markdown.validateLink = isSafeLink

markdown.options.highlight = (source, language) => {
  if (language && hljs.getLanguage(language)) {
    return hljs.highlight(source, { language, ignoreIllegals: true }).value
  }
  return markdown.utils.escapeHtml(source)
}

const defaultHeadingOpen = markdown.renderer.rules.heading_open
  || ((tokens, index, options, _env, renderer) => renderer.renderToken(tokens, index, options))

markdown.renderer.rules.heading_open = (tokens, index, options, env, renderer) => {
  const token = tokens[index]
  const text = headingText(tokens[index + 1])
  const baseId = slugify(text)
  const count = env.headingIds.get(baseId) || 0
  const id = count === 0 ? baseId : `${baseId}-${count + 1}`

  env.headingIds.set(baseId, count + 1)
  env.toc.push({ level: Number(token.tag.slice(1)), text, id })
  token.attrSet('id', id)

  return defaultHeadingOpen(tokens, index, options, env, renderer)
}

const defaultLinkOpen = markdown.renderer.rules.link_open
  || ((tokens, index, options, _env, renderer) => renderer.renderToken(tokens, index, options))

markdown.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  const token = tokens[index]
  const href = token.attrGet('href') || ''

  if (/^(?:https?:)?\/\//i.test(href)) {
    token.attrSet('target', '_blank')
    token.attrSet('rel', 'noopener noreferrer')
  }

  return defaultLinkOpen(tokens, index, options, env, renderer)
}

const defaultFence = markdown.renderer.rules.fence
function codeBlockShell(html) {
  return `<div class="markdown-code-block"><button type="button" class="markdown-copy" aria-label="复制这段代码">复制</button>${html}</div>`
}

markdown.renderer.rules.fence = (...args) => codeBlockShell(
  defaultFence(...args).replace('<pre>', '<pre tabindex="0">'),
)

const defaultCodeBlock = markdown.renderer.rules.code_block
markdown.renderer.rules.code_block = (...args) => codeBlockShell(
  defaultCodeBlock(...args).replace('<pre>', '<pre tabindex="0">'),
)

const defaultImage = markdown.renderer.rules.image
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  tokens[index].attrSet('loading', 'lazy')
  tokens[index].attrSet('decoding', 'async')
  return defaultImage(tokens, index, options, env, renderer)
}

markdown.renderer.rules.table_open = (tokens, index, options, _env, renderer) => {
  tokens[index].attrSet('tabindex', '0')
  return renderer.renderToken(tokens, index, options)
}

export function renderMarkdown(source) {
  const env = {
    headingIds: new Map(),
    toc: [],
  }

  const html = markdown.render(String(source ?? ''), env)
  return { html, toc: env.toc }
}
