// Markdown shared by the app, the published site and the link checker. It has no DOM and no imports: each
// side passes in its own copy of Marked and must sanitize the result.
// Blocks accept the syntax of GitHub, Docusaurus, VitePress and GitBook, so existing documents work as they are.
export const KINDS = { note: 'note', info: 'note', important: 'note', tip: 'tip', success: 'tip', check: 'tip', warning: 'warning', caution: 'warning', danger: 'danger' }

export const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const attribute = (text, name) => new RegExp(`${name}=(?:"([^"]*)"|'([^']*)')`).exec(text)?.slice(1).find((v) => v !== undefined)

// shortcut: reads flat keys, folded text and one nested level, not all of YAML. Use a YAML parser if lists are needed.
export function splitMeta(text) {
  const source = text.replace(/^\uFEFF/, '') // some editors on Windows start a file with this mark
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
  const front = (match?.[1] ?? '').replaceAll('\r', '')
  const meta = {}
  for (const [, key, value] of front.matchAll(/^([\w-]+):[ \t]*(?:[>|][+-]?(?=\n))?(.*(?:\n[ \t]+\S.*)*)$/gm)) {
    meta[key] = value.trim().replace(/\n[ \t]+/g, ' ').replace(/^(["'])(.*)\1$/, '$2')
  }
  // Read on its own, with every line that may belong to it, as YAML allows more ways to write it than the loop above knows.
  const drafts = [...front.matchAll(/^(["']?)draft\1[ \t]*:[ \t]*(?:[>|][+-]?(?=\n))?(.*(?:\n(?:[ \t#].*)?)*)/gm)]
  const draft = drafts.some(([, , value]) => !NO.test(value.replace(/(^|\s)#.*$/gm, '').trim())) || undefined
  return { meta, draft, body: match ? source.slice(match[0].length) : source }
}

// The same text with an x for every character of code between fences, so that all other positions stay. It goes over
// the lines once, because anybody may save a long document. A fence ends at one that is as long or longer and stands
// alone on its line. `toEnd` also covers the code after a fence that never ends.
function coverCode(source, toEnd) {
  const lines = source.split('\n')
  let open = null
  const covered = lines.map((line, at) => {
    const [, marks, rest] = /^ {0,3}(`{3,}|~{3,})(.*)$/s.exec(line) ?? []
    if (!open) {
      if (!marks || (marks[0] === '`' && rest.includes('`'))) return line
      open = { marks, at }
    } else if (marks?.[0] === open.marks[0] && marks.length >= open.marks.length && /^[ \t]*\r?$/.test(rest)) open = null
    return 'x'.repeat(line.length)
  })
  return (open && !toEnd ? [...covered.slice(0, open.at), ...lines.slice(open.at)] : covered).join('\n')
}

// Any other value hides a document, so that "True" does not publish one.
const NO = /^(["']?)(false|no|off|null|~)?\1$/i

export function describe(source) {
  const { meta, draft, body } = splitMeta(source)
  const heading = /^# +(.+)$/m.exec(coverCode(body, true))?.[1]
  const position = parseFloat(meta.sidebar_position ?? meta.order ?? /\border: *(\S+)/.exec(meta.sidebar)?.[1])
  return {
    title: meta.title || heading?.replace(/ *\{#[\w-]+\} *$/, '').replace(/[`*]/g, '').trim() || undefined,
    description: meta.description || undefined,
    position: Number.isFinite(position) ? position : undefined,
    draft,
    label: meta.sidebar_label || undefined,
    icon: meta.icon || undefined,
  }
}

export const isExternal = (href) => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href)

// Where a relative link in the document at `path` points, or null if it is external or malformed.
export function resolveLink(href, path) {
  if (isExternal(href)) return null
  try {
    const url = new URL(href, `http://repo/${path.split('/').map(encodeURIComponent).join('/')}`)
    return { path: decodeURIComponent(url.pathname.slice(1)), anchor: decodeURIComponent(url.hash.slice(1)) }
  } catch {
    return null
  }
}

// Links may leave out ".md" or name a folder.
export function findFile(paths, path) {
  const bare = path.replace(/\/$/, '')
  const folder = bare ? `${bare}/` : ''
  return [bare, `${bare}.md`, `${folder}index.md`, `${folder}README.md`].find((p) => paths.has(p))
}

let words = String // translates the built-in titles while a document is rendered

// Looking for the end of a block that never ends reads all of the rest. A document full of those would keep the server
// busy for minutes, so after this many characters its other blocks stay plain text.
const PATIENCE = 30_000_000
let patience = PATIENCE

// Finds a block at the start of `src`. Its end does not count inside code, so this looks in a copy of the same length
// without the code. The copy starts short and grows, because most blocks end soon.
function findBlock(pattern, src) {
  for (let size = 256; patience > 0; size *= 4) {
    const cut = src.indexOf('\n', size) + 1 || src.length
    patience -= cut
    const match = pattern.exec(coverCode(src.slice(0, cut), cut < src.length))
    if (match || cut === src.length) return match?.indices.map((at) => at && src.slice(...at))
  }
}

// Where the next block may interrupt a paragraph. The paragraph ends at an empty line, so nothing after that matters.
const startOf = (mark) => {
  const pattern = new RegExp(`\\n[ \\t]*\\n|^(?:${mark})`, 'm')
  return (src) => {
    const match = patience > 0 && pattern.exec(src)
    return match && match[0][0] !== '\n' ? match.index : undefined
  }
}

const container = {
  name: 'container',
  level: 'block',
  start: startOf(':::|\\{% |> ?\\[!'),
  tokenizer(src) {
    const token = (raw, block, title, text, extra = '') => ({ type: 'container', raw, block: block.toLowerCase(), title, extra, tokens: this.lexer.blockTokens(text, []) })
    const alert = /^> ?\[!(\w+)\][ \t]*([^\n]*)(?:\n|$)((?:>[^\n]*(?:\n|$))*)/.exec(src)
    if (alert && KINDS[alert[1].toLowerCase()]) return token(alert[0], alert[1], alert[2], alert[3].replace(/^> ?/gm, ''))
    if (!/^(:::|\{%)/.test(src)) return
    // More colons on the outer block allow nesting.
    const colons = src[0] === ':' && findBlock(/^(:{3,})[ \t]*(\w+)[ \t]*(?:\[([^\]\n]*)\])?[ \t]*([^\n]*)\n(?:([\s\S]*?)\n)?\1[ \t]*(?:\n|$)/d, src)
    if (colons && (KINDS[colons[2].toLowerCase()] || ['details', 'cards'].includes(colons[2]))) return token(colons[0], colons[2], colons[3] ?? colons[4].replace(/\{.*\}/, '').trim(), colons[5] ?? '')
    const tag = src[0] === '{' && findBlock(/^\{% *(hint|tabs|tab|stepper|step|code) *([^\n]*?) *%\}([\s\S]*?)\{% *end\1 *%\}[ \t]*(?:\n|$)/d, src)
    if (tag) return token(tag[0], tag[1] === 'hint' ? attribute(tag[2], 'style') ?? 'info' : tag[1], attribute(tag[2], 'title') ?? '', tag[3].replace(/^\n+/, ''), tag[2])
  },
  renderer({ block, title, tokens }) {
    if (block === 'code') tokens.forEach((t) => { if (t.type === 'code' && title) t.lang = `${t.lang ?? ''} title="${title}"` })
    const inner = this.parser.parse(tokens)
    if (block === 'code') return inner
    if (block === 'details') return `<details><summary>${esc(title || words('Details'))}</summary>${inner}</details>\n`
    if (block === 'tab') return `<div data-block="tab" data-title="${esc(title || words('Tab'))}">${inner}</div>\n`
    if (['tabs', 'stepper', 'step', 'cards'].includes(block)) return `<div data-block="${block}">${inner}</div>\n`
    const name = block.charAt(0).toUpperCase() + block.slice(1)
    return `<div data-block="callout" data-kind="${KINDS[block] ?? 'note'}" role="note"><p data-block="callout-title">${esc(title || words(name))}</p>${inner}</div>\n`
  },
}
const mathBlock = {
  name: 'mathBlock',
  level: 'block',
  start: startOf('\\$\\$'),
  tokenizer(src) {
    if (!src.startsWith('$$') || patience <= 0) return
    const match = /^\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(src)
    patience -= (match?.[0] ?? src).length
    if (match) return { type: 'mathBlock', raw: match[0], text: match[1].trim() }
  },
  renderer: ({ text }) => `<div data-math="block">${esc(text)}</div>\n`,
}
const mathInline = {
  name: 'mathInline',
  level: 'inline',
  start: (src) => src.indexOf('$'),
  tokenizer(src) {
    // No space inside the dollars and no digit after, so prices such as $5 and $10 stay text.
    const match = /^\$(?!\s|\$)((?:\\.|[^\\\n$])+?)(?<!\s)\$(?!\d)/.exec(src)
    if (match) return { type: 'mathInline', raw: match[0], text: match[1] }
  },
  renderer: ({ text }) => `<span data-math="inline">${esc(text)}</span>`,
}

export function createMarkdown(Marked) {
  let used
  const marked = new Marked({
    extensions: [container, mathBlock, mathInline],
    renderer: {
      heading({ tokens, depth }) {
        const [, html, custom] = /^([\s\S]*?)(?:\s*\{#([\w-]+)\}\s*)?$/.exec(this.parser.parseInline(tokens))
        const slug = custom ?? html.replace(/<[^>]*>|&[#\w]+;/g, '').toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-')
        let n = used.get(slug) ?? 0
        let free = slug
        while (used.has(free)) free = `${slug}-${++n}`
        used.set(slug, n).set(free, used.get(free) ?? 0)
        const id = esc(free)
        return `<h${depth} id="${id}" data-anchor="${id}">${html}</h${depth}>\n`
      },
      code({ text, lang = '' }) {
        const language = /^[\w+#-]*/.exec(lang)[0]
        if (language === 'mermaid') return `<pre data-mermaid>${esc(text)}</pre>\n`
        const title = attribute(lang, 'title') ?? /\[([^\]]+)\]/.exec(lang)?.[1]
        const lines = /\{([\d,\s-]+)\}/.exec(lang)?.[1]
        return `<pre data-lang="${esc(language)}"${title ? ` data-title="${esc(title)}"` : ''}${lines ? ` data-lines="${esc(lines)}"` : ''}><code>${esc(text)}\n</code></pre>\n`
      },
    },
  })
  return {
    // A title or description from the metadata is shown at the top, unless the text has its own title.
    toHtml(source, t = String) {
      words = t
      patience = PATIENCE
      const { meta, body } = splitMeta(source)
      const tokens = marked.lexer(body)
      used = new Map()
      const html = marked.parser(tokens)
      const lead = meta.description ? `<p data-block="lead">${esc(meta.description)}</p>\n` : ''
      if (tokens.some((t) => t.type === 'heading' && t.depth === 1)) return html.replace('</h1>\n', () => `</h1>\n${lead}`)
      return `${meta.title ? `<h1>${esc(meta.title)}</h1>\n` : ''}${lead}${html}`
    },
    links(source) {
      const found = new Set()
      patience = PATIENCE
      marked.walkTokens(marked.lexer(splitMeta(source).body), (t) => { if (t.type === 'link' || t.type === 'image') found.add(t.href) })
      return [...found]
    },
  }
}

// "1,3-5" to [1, 3, 4, 5]
export function lineNumbers(text) {
  return text.split(',').flatMap((part) => {
    const [from, to = from] = part.split('-').map(Number)
    return from > 0 && to >= from && to - from < 2000 ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : []
  })
}
