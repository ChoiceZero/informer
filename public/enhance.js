// Turns rendered Markdown into its interactive form: code colors, copy buttons, tabs, math, diagrams,
// links to sections. Libraries load only when a document needs them. Without this, the text still reads fine.
import { t } from './language.js'
import { lineNumbers } from './markdown.js'

const make = (tag, attributes = {}, ...children) => {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value)
  el.append(...children)
  return el
}

export async function copy(button, text) {
  const label = button.textContent
  try {
    await navigator.clipboard.writeText(await text())
    button.textContent = t('Copied')
  } catch {
    button.textContent = t('Could not copy') // browsers only allow it over HTTPS or on localhost
  }
  setTimeout(() => { button.textContent = label }, 1600)
}

let groups = 0
function tabs(block) {
  const panels = [...block.children].filter((el) => el.dataset.block === 'tab')
  if (!panels.length) return
  const group = ++groups
  const select = (at, focus) => {
    panels.forEach((panel, i) => { panel.hidden = i !== at })
    buttons.forEach((b, i) => { b.setAttribute('aria-selected', String(i === at)); b.tabIndex = i === at ? 0 : -1 })
    if (focus) buttons[at].focus()
  }
  const buttons = panels.map((panel, i) => {
    const button = make('button', { type: 'button', role: 'tab', id: `tab-${group}-${i}`, 'aria-controls': `panel-${group}-${i}` }, panel.dataset.title)
    Object.assign(panel, { id: `panel-${group}-${i}`, role: 'tabpanel' })
    panel.setAttribute('aria-labelledby', button.id)
    button.addEventListener('click', () => select(i))
    button.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
      if (step) select((i + step + panels.length) % panels.length, true)
    })
    return button
  })
  block.dataset.ready = ''
  block.prepend(make('div', { role: 'tablist' }, ...buttons))
  select(0)
}

async function code(blocks) {
  for (const pre of blocks) {
    const source = pre.querySelector('code').textContent
    const button = make('button', { type: 'button', 'data-block': 'copy' }, t('Copy'))
    button.addEventListener('click', () => copy(button, () => source.replace(/\n$/, '')))
    const frame = make('div', { 'data-block': 'code' })
    pre.replaceWith(frame)
    if (pre.dataset.title) frame.append(make('div', { 'data-block': 'code-title' }, pre.dataset.title))
    frame.append(pre, button)
    for (const line of lineNumbers(pre.dataset.lines ?? '')) {
      const band = make('span', { 'data-block': 'line', 'aria-hidden': 'true' })
      band.style.setProperty('--line', line - 1)
      pre.prepend(band)
    }
  }
  if (!blocks.some((pre) => pre.dataset.lang)) return
  const { default: hljs } = await import('/vendor/highlight.js')
  for (const pre of blocks) {
    const el = pre.querySelector('code')
    if (hljs.getLanguage(pre.dataset.lang)) el.innerHTML = hljs.highlight(el.textContent, { language: pre.dataset.lang }).value // escapes its input
  }
}

async function math(items) {
  const { default: katex } = await import('/vendor/katex.js')
  for (const el of items) katex.render(el.textContent, el, { output: 'mathml', displayMode: el.dataset.math === 'block', throwOnError: false })
}

let drawings = 0
async function diagrams(items) {
  const { default: mermaid } = await import('/vendor/mermaid/mermaid.esm.min.mjs')
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark' || (document.documentElement.dataset.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const probe = document.body.appendChild(document.createElement('i')) // resolves light-dark() in the tokens
  const token = (name) => { probe.style.color = `var(--${name})`; return getComputedStyle(probe).color }
  const themeVariables = {
    darkMode: dark, fontFamily: 'system-ui, sans-serif', fontSize: '14px', background: token('surface'), lineColor: token('text-3'), textColor: token('text'),
    primaryColor: token('hover'), primaryTextColor: token('text'), primaryBorderColor: token('border-strong'), secondaryColor: token('selected'), tertiaryColor: token('bg'),
  }
  probe.remove()
  mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables })
  for (const pre of items) {
    try {
      const { svg } = await mermaid.render(`drawing-${++drawings}`, pre.textContent)
      // As an image, the drawing keeps its styles under the page's security policy and cannot run anything.
      pre.replaceWith(make('img', { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, alt: t`Diagram: ${pre.textContent.trim()}`, 'data-block': 'diagram' }))
    } catch (error) {
      pre.before(make('p', { 'data-block': 'problem' }, t`This diagram has a mistake: ${String(error.message).split('\n')[0]}`))
    }
  }
}

export function enhance(article, sectionLink) {
  for (const heading of article.querySelectorAll('h2[data-anchor], h3[data-anchor]')) {
    heading.append(make('a', { 'data-block': 'anchor', href: sectionLink(heading.dataset.anchor), 'aria-label': t`Link to ${heading.textContent}` }))
  }
  article.querySelectorAll('[data-block="tabs"]').forEach(tabs)
  for (const table of article.querySelectorAll('table')) {
    const wrap = make('div', { class: 'table-wrap' })
    table.replaceWith(wrap)
    wrap.append(table)
  }
  for (const [selector, run] of [['pre:has(> code)', code], ['[data-math]', math], ['pre[data-mermaid]', diagrams]]) {
    const items = [...article.querySelectorAll(selector)]
    if (items.length) run(items).catch((error) => console.error(error)) // the plain text stays readable
  }
}
