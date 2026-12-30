// The look of the published site and its preview, from .informer/preview.json. Shared by the server and the settings page.
// People and agents edit that file by hand, so normalizeLook() accepts anything and keeps only what is safe to use.
// Whatever has no option here can be changed in .informer/preview.css.
export const COLORS = ['accent', 'background', 'surface', 'text', 'bar', 'panel']

// Each color for light mode and for dark mode. "workspace" keeps the colors of the workspace theme.
export const SCHEMES = {
  workspace: {},
  ocean: { accent: ['#0f6e7c', '#5cc8d7'], background: ['#eef4f5', '#0b1416'], surface: ['#ffffff', '#101b1e'], text: ['#12252a', '#e3eef0'] },
  forest: { accent: ['#2f6b3a', '#86cf93'], background: ['#f0f4ee', '#0e1510'], surface: ['#ffffff', '#141c16'], text: ['#1a261d', '#e6eee7'] },
  ember: { accent: ['#b0430f', '#ff9d6b'], background: ['#f6f2f1', '#171210'], surface: ['#ffffff', '#1e1815'], text: ['#2a1d17', '#f1e8e3'] },
  iris: { accent: ['#5b3fc4', '#b3a1ff'], background: ['#f3f2f8', '#11101a'], surface: ['#ffffff', '#181624'], text: ['#1d1a2e', '#eae8f5'] },
  ink: { accent: ['#1f4fbf', '#8db4ff'], background: ['#f1f3f6', '#0d1117'], surface: ['#ffffff', '#131922'], text: ['#151c28', '#e4eaf3'], bar: ['#16213a', '#0a0e14'], panel: ['#e6eaf1', '#0d1117'] },
  contrast: { accent: ['#0000c8', '#ffd84a'], background: ['#ffffff', '#000000'], surface: ['#ffffff', '#000000'], text: ['#000000', '#ffffff'] },
}
export const STYLES = ['cards', 'boxes', 'flat']
export const CORNERS = { square: [0, 0, 0], small: [2, 4, 6], normal: [4, 8, 12], round: [8, 12, 20] }
export const FONTS = {
  geist: '"Geist Variable", system-ui, sans-serif', system: 'system-ui, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif', mono: '"Geist Mono Variable", ui-monospace, monospace',
}
export const BARS = ['page', 'full', 'hidden']
export const SIDES = ['left', 'right', 'hidden']
export const PARTS = ['search', 'mode', 'copy', 'edit', 'updated', 'pager']

const HEX = /^#[\da-f]{6}$/i
const IMAGE = /^(?![/\\])(?!.*(?:^|\/)\.\.?(?:\/|$))[^\\:]+\.(svg|png|webp|jpe?g|gif|avif|ico)$/i
const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {})
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const oneOf = (value, options, fallback) => (options.includes(value) ? value : fallback)
const between = (value, min, max, fallback) => (Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback)
const colorPairs = (value, keys) => Object.fromEntries(keys.map((key) => [key, object(value)[key]]).filter(([, pair]) => Array.isArray(pair) && pair.length === 2 && pair.every((color) => typeof color === 'string' && HEX.test(color))))
const linksOf = (value) => (Array.isArray(value) ? value : []).map((link) => ({ text: text(link?.text, 60), url: text(link?.url, 500) })).filter(({ text, url }) => text && /^(https?:\/\/|mailto:|\/)/i.test(url)).slice(0, 12)
// Links as people type them, one per line: the text, a space, the address.
export const parseLinks = (lines) => lines.split('\n').map((line) => /^(.*)\s(\S+)$/.exec(line.trim())).filter(Boolean).map(([, text, url]) => ({ text, url }))
const image = (value) => (IMAGE.test(text(value, 300)) ? text(value, 300) : '')

// `layout` is the shared layout of the workspace, already normalized. The site follows it where the file says nothing.
export function normalizeLook(input, layout) {
  const from = object(input)
  const [documents, outline] = [object(from.documents), object(from.outline)]
  const sideOf = (panel) => ['left', 'right'].find((side) => layout[side].includes(panel)) ?? 'hidden'
  return {
    name: text(from.name, 60), showName: from.showName !== false,
    logo: image(from.logo), logoDark: image(from.logoDark), logoWidth: between(from.logoWidth, 12, 240, 20), logoHeight: between(from.logoHeight, 12, 80, 20), icon: image(from.icon),
    mode: oneOf(from.mode, ['system', 'light', 'dark'], 'system'),
    scheme: oneOf(from.scheme, Object.keys(SCHEMES), 'workspace'),
    colors: colorPairs(from.colors, COLORS),
    style: oneOf(from.style, STYLES, 'cards'), corners: oneOf(from.corners, Object.keys(CORNERS), 'normal'),
    font: oneOf(from.font, Object.keys(FONTS), ''), docFont: oneOf(from.docFont, Object.keys(FONTS), ''),
    textWidth: oneOf(from.textWidth, ['normal', 'wide'], layout.width), density: oneOf(from.density, ['compact', 'relaxed'], layout.density),
    documents: { side: oneOf(documents.side, SIDES, sideOf('docs')), width: between(documents.width, 160, 460, 244) },
    outline: { side: oneOf(outline.side, SIDES, sideOf('outline')), width: between(outline.width, 160, 460, 240) },
    bar: oneOf(from.bar, BARS, 'page'), barHeight: between(from.barHeight, 36, 120, 48),
    links: linksOf(from.links),
    banner: text(from.banner, 300), footer: text(from.footer, 300),
    hide: PARTS.filter((part) => Array.isArray(from.hide) && from.hide.includes(part)),
    sidebar: normalizeSidebar(from.sidebar),
  }
}

/* ---------- sidebar ---------- */

export const SIDEBAR_COLORS = ['background', 'text', 'strong', 'icon', 'hover', 'selected', 'selectedText', 'line']
export const SIDEBAR_SIZES = { rowHeight: [24, 56], textSize: [11, 18], gap: [0, 16], corners: [0, 24], indent: [0, 32], padding: [0, 24] }
export const ACTIVE = ['fill', 'line', 'text']
export const ITEMS = ['search', 'reviews', 'tree', 'preview', 'settings', 'links', 'documents']
const STAYS = ['settings', 'documents'] // hiding these would leave no way back

// `sidebar` of workspace.json is for the app and the published site, `sidebar` of preview.json changes it for the site.
// Only options that are set and valid are kept, so the site can tell them from the ones it follows.
export function normalizeSidebar(input) {
  const from = object(input)
  const colors = colorPairs(from.colors, SIDEBAR_COLORS)
  const links = linksOf(from.links)
  const listed = Array.isArray(from.items) ? ITEMS.filter((item) => from.items.includes(item)).sort((a, b) => from.items.indexOf(a) - from.items.indexOf(b)) : null
  const options = {
    colors: Object.keys(colors).length ? colors : undefined,
    ...Object.fromEntries(Object.entries(SIDEBAR_SIZES).map(([key, [min, max]]) => [key, between(from[key], min, max)])),
    font: oneOf(from.font, Object.keys(FONTS)), active: oneOf(from.active, ACTIVE), folders: oneOf(from.folders, ['open', 'closed']),
    icons: oneOf(from.icons, [true, false]), lines: oneOf(from.lines, [true, false]),
    title: text(from.title, 60) || undefined, links: links.length ? links : undefined,
    items: listed ? [...listed, ...STAYS.filter((item) => !listed.includes(item))] : undefined,
  }
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined))
}

// The rules for a normalized sidebar. They only set variables where they can, so .informer/theme.css still wins.
export function sidebarCss(options, scope = '') {
  const { colors = {}, active } = options
  const { background, text, strong, icon, hover, selected, selectedText, line } = colors
  // On a background of its own, text, lines and fields change to what can be read on it.
  const paint = background ? { '--panel': both(background), '--panel-padding': 'var(--s2)', ...readable(background, strong ?? ['#171717', '#ededed'], 'var(--panel)') } : {}
  if (strong) paint['--text'] = both(strong)
  if (text) Object.assign(paint, { '--text-2': both(text), '--text-3': both(text) })
  if (icon) paint['--icon'] = both(icon)
  if (hover) paint['--hover'] = both(hover)
  if (selected) paint['--selected'] = both(selected)
  if (line) paint['--border'] = both(line)
  const px = (key, name) => (options[key] === undefined ? {} : { [name]: `${options[key]}px` })
  const shape = {
    ...px('rowHeight', '--row'), ...px('textSize', '--text-sm'), ...px('gap', '--row-gap'), ...px('corners', '--radius'), ...px('indent', '--indent'), ...px('padding', '--panel-padding'),
    ...(options.font && { '--font': FONTS[options.font] }), ...(options.lines === false && { '--tree-line': '0px' }),
  }
  const mark = selectedText ? both(selectedText) : active === 'text' ? (background ? 'var(--text)' : 'var(--accent)') : selected && both(selected.map((color, i) => ink(color, strong?.[i])))
  // A site with colors of its own does not take over the ones of the app.
  const painted = scope ? `${scope} .panel-docs` : ':where(:root:not([data-colors])) .panel-docs'
  const current = '.panel-docs .nav-item[aria-current]'
  return rule(painted, paint) + rule(`${scope} .panel-docs`.trim(), shape)
    + rule(`${scope || ':where(:root:not([data-colors]))'} ${current}`, mark ? { color: mark } : {})
    + rule(`${scope} ${current}`.trim(), { line: { background: 'none', 'border-radius': '0', 'box-shadow': 'inset 2px 0 var(--accent)' }, text: { background: 'none', 'font-weight': '600' }, fill: scope ? { background: 'var(--selected)', 'border-radius': 'var(--radius)', 'box-shadow': 'none', 'font-weight': '400' } : {} }[active] ?? {})
}

/* ---------- structure ---------- */

// The places {{...}} of .informer/preview.html and .informer/preview-home.html. WORDS are plain text, ELEMENTS are HTML.
// ATTRIBUTES are the ones that may stand inside a tag: only admins set them, so no document title ends up in an address.
export const WORDS = ['name', 'home', 'title', 'description', 'version']
export const ATTRIBUTES = ['name', 'home']
export const ELEMENTS = ['content', 'notice', 'logo', 'documents', 'outline', 'search', 'links', 'versions', 'menu', 'copy', 'mode', 'edit', 'updated', 'pager', 'banner', 'footer', 'phone-search', 'phone-links']
const SLOT = /\{\{\s*([\w-]+)\s*\}\}/g
export const slotsOf = (page) => [...page.matchAll(SLOT)].map(([, name]) => name)
export const unknownSlots = (page) => [...new Set(slotsOf(page))].filter((name) => !WORDS.includes(name) && !ELEMENTS.includes(name))

// Puts values into a page. One pass, so a document that mentions {{name}} keeps it. Inside a tag only ATTRIBUTES count.
export const fillPage = (page, values) => page.replace(/<[^>]*>|[^<]+/g, (part) => part.replace(SLOT, (_, name) => ((part[0] !== '<' || ATTRIBUTES.includes(name)) && Object.hasOwn(values, name) ? values[name] : '')))

// The built-in page for a look. It is a template like any other, so it is also what people start from.
export function pageOf(look) {
  const full = look.bar === 'full'
  const has = (part) => !look.hide.includes(part)
  const lines = (depth, ...parts) => parts.flat().filter(Boolean).map((line) => `${'  '.repeat(depth)}${line}\n`).join('')
  const panels = {
    documents: ['<section class="panel panel-docs">', !full && '  <header class="panel-head">{{logo}}</header>', '  <div class="panel-body">', full ? '    {{phone-search}}' : '    {{search}}', '    {{versions}}', '    {{documents}}', '    {{phone-links}}', '    {{edit}}', '  </div>', '</section>'],
    outline: ['{{outline}}'],
  }
  const dock = (side) => {
    const inside = ['documents', 'outline'].filter((panel) => look[panel].side === side)
    return inside.length ? [`<aside class="dock dock-${side}${inside.includes('documents') ? ' has-docs' : ''}">`, ...inside.flatMap((panel) => panels[panel]).filter(Boolean).map((line) => `  ${line}`), '</aside>'] : []
  }
  // Hidden on a wide screen, but still behind the menu button on a phone, which has no other way around.
  const hidden = look.documents.side === 'hidden' ? ['<aside class="dock dock-left has-docs wide-hidden">', ...panels.documents.filter(Boolean).map((line) => `  ${line}`), '</aside>'] : []
  const actions = '  <div class="bar-actions">{{copy}}{{mode}}</div>'
  const bar = full
    ? ['<header class="bar bar-full">', '  {{menu}}', '  {{logo}}', look.links.length ? '  {{links}}' : '  <span class="bar-links"></span>', '  {{search}}', actions, '</header>']
    : [`<header class="bar${look.bar === 'hidden' ? ' wide-hidden' : ''}">`, '  {{menu}}', '  <div class="crumbs"><strong>{{title}}</strong></div>', '  {{links}}', actions, '</header>']
  return lines(0, '{{banner}}', full && bar, '<div class="shell">') + lines(1, hidden, dock('left'), '<main class="center">')
    + lines(2, !full && bar, '<div class="page" tabindex="-1">') + lines(3, '{{notice}}', '{{content}}', (has('updated') || has('pager')) && '<footer class="doc-foot">{{updated}}{{pager}}</footer>', '{{footer}}')
    + lines(2, '</div>') + lines(1, '</main>', dock('right')) + lines(0, '</div>')
}

/* ---------- colors ---------- */

const luminance = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
export function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}
// The wanted text color if it can be read on this background, else white or near black.
const ink = (background, wanted) => (wanted && contrast(background, wanted) >= 7 ? wanted : contrast(background, '#ffffff') > contrast(background, '#111111') ? '#ffffff' : '#111111')
const both = ([light, dark]) => `light-dark(${light}, ${dark})`
const mix = (percent, base) => `color-mix(in oklab, var(--text) ${percent}%, ${base})`
const steps = (base, [second, third, hover, selected, line, strong] = [78, 70, 6, 11, 12, 26]) => ({ '--text-2': mix(second, base), '--text-3': mix(third, base), '--hover': mix(hover, base), '--selected': mix(selected, base), '--border': mix(line, 'transparent'), '--border-strong': mix(strong, base) })
const readable = (backgrounds, wanted, base, shades = steps) => ({ '--text': both(backgrounds.map((background, i) => ink(background, wanted[i]))), '--surface': base, '--raised': mix(8, base), ...shades(base), color: 'var(--text)' })
const rule = (selector, values) => (Object.keys(values).length ? `${selector} {\n${Object.entries(values).map(([name, value]) => `  ${name}: ${value};\n`).join('')}}\n` : '')

export const imageAddress = (path) => `/raw/main/${path.split('/').map(encodeURIComponent).join('/')}`

// The style sheet for a normalized look. Defaults add nothing, so a workspace without the file looks as before.
export function cssOf(look) {
  const colors = { ...SCHEMES[look.scheme], ...look.colors }
  const shades = (base) => steps(base, look.scheme === 'contrast' ? [100, 90, 14, 26, 60, 80] : undefined)
  const root = look.style === 'flat' ? { '--gap': '0px', '--frame': '0', '--frame-radius': '0px' } : look.style === 'boxes' ? { '--panel': 'var(--surface)' } : {}
  if (colors.accent) Object.assign(root, { '--accent': both(colors.accent), '--accent-fill': colors.accent[0], '--on-accent': ink(colors.accent[0]), '--accent-soft': 'color-mix(in oklab, var(--accent) 14%, var(--surface))' })
  if (colors.background) root['--bg'] = both(colors.background)
  if (colors.surface) Object.assign(root, { '--surface': both(colors.surface), '--raised': `light-dark(${colors.surface[0]}, ${mix(5, colors.surface[1])})` })
  if (colors.text) root['--text'] = both(colors.text)
  if (colors.background || colors.surface || colors.text) Object.assign(root, shades('var(--bg)'))
  if (colors.bar) root['--bar'] = both(colors.bar)
  if (colors.panel) root['--panel'] = both(colors.panel)
  if (look.barHeight !== 48) root['--bar-height'] = `${look.barHeight}px`
  if (look.corners !== 'normal') ['--radius-s', '--radius', '--radius-l'].forEach((name, i) => { root[name] = `${CORNERS[look.corners][i]}px` })
  if (look.font) root['--font'] = FONTS[look.font]
  if (look.font || look.docFont) root['--font-doc'] = FONTS[look.docFont || look.font]
  if (look.logo) root['--logo'] = `url("${imageAddress(look.logo)}")`
  if (look.logoWidth !== 20) root['--logo-width'] = `${look.logoWidth}px`
  if (look.logoHeight !== 20) root['--logo-height'] = `${look.logoHeight}px`

  // A bar or panel with a color of its own gets text, lines and fields that can be read on it.
  const own = (name, selector, more) => colors[name] && rule(selector, { ...readable(colors[name], colors.text ?? ['#171717', '#ededed'], `var(--${name})`, shades), ...more })
  const dark = look.logoDark && { '--logo': `url("${imageAddress(look.logoDark)}")` }
  const width = (side) => (look.documents.side === side ? look.documents.width : look.outline.width)
  return [
    rule(':root', root),
    dark && rule(':root[data-mode="dark"]', dark) + `@media (prefers-color-scheme: dark) {\n${rule(':root[data-mode="system"]', dark)}}\n`,
    own('bar', '.site .bar'), own('panel', '.site .panel', { '--panel-padding': 'var(--s2)' }),
    ...['left', 'right'].map((side) => rule(`.site .dock-${side}`, { width: `${width(side)}px` })),
    sidebarCss(look.sidebar, '.site'),
  ].filter(Boolean).join('')
}
