import DOMPurify from '/vendor/purify.js'
import { Marked } from '/vendor/marked.js'
import { createAgentSettings } from './agent-settings.js'
import { parsePatch } from './diff.js'
import { enhance } from './enhance.js'
import { layoutGraph } from './graph.js'
import { createMarkdown, findFile, isExternal, resolveLink } from './markdown.js'
import { flatten, isDoc, labelOf, navTree, pretty, titleOf as fileTitle } from './nav.js'
import { LANGUAGES, pickLanguage } from './i18n.js'
import { language, plural, t } from './language.js'
import { createLookSettings } from './look-settings.js'
import { ITEMS, normalizeSidebar, sidebarCss } from './look.js'
import { ENTRIES, createSidebarSettings } from './sidebar-settings.js'
import { LIMITS, PANELS, allows, move, normalize } from './layout.js'
import { createPages } from './pages.js'
import { atLeast } from './roles.js'
import { ROLE_NAMES, createSecurity } from './security.js'
import { isAgent } from './statistics.js'
import { rememberError, reportUrl } from './report.js'
import { ICONS, MODES, button, dialog, field, h, icon, iconButton, menu, s, time, toast, whileStill } from './ui.js'

const MAIN = 'main'
const markdown = createMarkdown(Marked)
const app = document.getElementById('app')
const state = { user: '', workspace: {}, branches: [], ref: MAIN, tree: [], route: {}, layout: normalize(), editor: null, leftOpen: true, rightOpen: true }
const isVersion = (ref) => /^[0-9a-f]{40}$/.test(ref)
const short = (sha) => sha.slice(0, 7)

// The server decides. These only keep buttons away that it would refuse.
const can = (role) => atLeast(state.role, role)
const canWrite = (ref) => !isVersion(ref) && (can('editor') || (can('contributor') && ref !== MAIN && state.branches.find((b) => b.name === ref)?.mine))

/* ---------- server ---------- */

async function api(method, path, body) {
  let response
  let value
  try {
    response = await fetch(path, { method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
    value = response.headers.get('content-type') === 'application/zip' ? await response.blob() : await response.json() // a proxy in front of a stopped server answers with a page of its own
  } catch {
    setOnline(false)
    throw Object.assign(new Error(t('Cannot reach the server. Check your connection and try again.')), { offline: true })
  }
  setOnline(true)
  if (response.status === 401 && path !== '/api/login') {
    const typed = state.editor?.dirty()
    if (!typed) showLogin()
    throw Object.assign(new Error(typed ? t('Your session ended. Sign in again in another tab, then retry.') : t('Sign in first')), { signedOut: true })
  }
  if (!response.ok) throw Object.assign(new Error(value.text ? t(value.text, ...value.values) : t(value.error)), { status: response.status, details: value })
  return value
}
const get = (path, params = {}) => api('GET', `${path}?${new URLSearchParams(params)}`)
const commit = (branch, message, changes) => api('POST', '/api/commit', { branch, message, changes })

function saveFile(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}

function setOnline(online) {
  if (online === !document.querySelector('.offline')) return
  if (!online) return document.body.append(h('div', { class: 'offline', role: 'alert' }, t('No connection to the server. Trying again.')))
  document.querySelector('.offline').remove()
  if (current.offline) render()
}
const attempt = (task) => async (...args) => {
  try {
    return await task(...args)
  } catch (error) {
    rememberError(error)
    toast(error.message, 'error')
  }
}

/* ---------- routes ---------- */

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/')
const link = {
  doc: (path, ref = state.ref, anchor = '') => `#/doc/${encodeURIComponent(ref)}/${encodePath(path)}${anchor && `#${encodeURIComponent(anchor)}`}`,
  edit: (path, ref = state.ref) => `#/edit/${encodeURIComponent(ref)}/${encodePath(path)}`,
  review: (name) => `#/review/${encodeURIComponent(name)}`,
  version: (sha) => `#/version/${sha}`,
}
const publicPath = (path) => `/docs/${encodePath(path.replace(/\.md$/, ''))}`.replace(/\/$/, '')
const go = (hash) => { location.hash = hash }
const redirect = (hash) => location.replace(hash) // leaves no entry for the Back button to bounce off

function parseRoute() {
  const decode = (part) => {
    try { return decodeURIComponent(part) } catch { return part }
  }
  const [address, anchor = ''] = location.hash.slice(2).split('#')
  const [view = '', ...rest] = address.split('/').map(decode)
  if (view === 'doc' || view === 'edit') return { view, ref: rest[0] || MAIN, path: rest.slice(1).join('/'), anchor: decode(anchor) }
  return { view, id: rest.join('/'), anchor: decode(anchor) }
}

let shownHash = ''
let turn = 0
async function navigate() {
  if (!state.user || location.hash === shownHash) return // before sign-in or start-up; start-up reads the address itself
  if (state.editor?.dirty() && !confirm(t('Leave without saving? Your edits to this document will be lost.'))) {
    history.pushState(null, '', shownHash)
    return
  }
  shownHash = location.hash
  state.editor = null
  state.sidebarDraft = null
  if (themeLink.disabled) refreshTheme() // drop an unsaved theme preview
  document.body.classList.remove('nav-open')
  await render()
}

async function render() {
  const mine = ++turn
  const route = state.route = parseRoute()
  const { classList } = document.documentElement
  classList.add('loading') // the style waits a moment before it shows anything
  try {
    if (route.ref && route.ref !== state.ref) {
      const tree = await get('/api/tree', { ref: route.ref })
      if (mine !== turn) return // another page was opened meanwhile
      state.tree = tree
      state.ref = route.ref
    }
    if (route.view === 'doc' && !route.path) {
      const [first] = flatten(navTree(documents()))
      return redirect(first ? link.doc(first.path) : '#/empty')
    }
    const view = views[route.view]
    if (!view) return redirect(link.doc('', MAIN))
    const content = await view(route)
    if (mine !== turn) return
    state.editor = content.editor ?? null // set here, so a page that loads slowly cannot replace the editor on screen
    mount(content)
  } catch (error) {
    rememberError(error, route.view)
    if (mine === turn && !error.signedOut) mount({ title: t('Not available'), body: problem(error), offline: error.offline })
  } finally {
    if (mine === turn) classList.remove('loading')
  }
}

// What a page shows instead of its content.
function problem(error) {
  const again = button(t('Try again'), render)
  let screen
  if (error.offline) screen = emptyState(t('No connection to the server'), t('Nothing is lost. This page loads by itself when the server answers again.'), again)
  else if (error.status < 500) screen = emptyState(error.message, error.status === 403 ? t('Ask an admin if you need this.') : t('It may have been moved, merged or deleted.'), h('a', { class: 'btn', href: link.doc('', MAIN) }, t`Open ${MAIN}`))
  else {
    const details = error.status ? error.message : error.stack ?? String(error)
    console.error(error)
    screen = emptyState(t('This page did not load'), t('Your documents are not affected. Try again, and report a bug if it keeps happening.'), h('div', { class: 'inline' }, again, button(t('Report a bug'), attempt(async () => { open(reportUrl(await get('/api/about')), '_blank', 'noopener') }))))
    screen.append(h('details', {}, h('summary', {}, t('Details')), h('pre', {}, details), button(t('Copy'), attempt(async () => { await navigator.clipboard.writeText(details); toast(t('Copied')) }), { icon: 'copy' })))
  }
  screen.setAttribute('role', 'alert')
  return screen
}

/* ---------- shell ---------- */

const documents = () => state.tree.filter(isDoc)
const titleOf = (path) => fileTitle(state.tree.find((f) => f.path === path) ?? { path })

let current = {}
function mount(content) {
  current = content
  document.title = `${content.title} · ${state.workspace.name || 'Informer'}`
  const root = document.documentElement.dataset
  root.density = state.layout.density
  root.width = state.layout.width
  const scroll = content.keepScroll && app.querySelector('.page')?.scrollTop
  const center = h('main', { class: 'center' },
    h('header', { class: 'bar' },
      iconButton('left', t('Toggle left panels ([)'), toggleLeft),
      h('div', { class: 'crumbs' }, content.crumbs ?? h('strong', {}, content.title)),
      h('div', { class: 'bar-actions' }, content.actions),
      showsPanels() && dockPanels('right').length > 0 && iconButton('right', t('Toggle right panels (])'), toggleRight, { class: 'icon-btn wide-only' })),
    h('div', { class: `page ${content.class ?? ''}`, tabindex: '-1' }, content.body),
    dock('bottom'))
  app.replaceChildren(h('div', { class: 'shell' }, dock('left'), center, dock('right')))
  if (scroll) app.querySelector('.page').scrollTop = scroll
  if (!content.keepScroll) content.ready?.()
}

const refresh = () => mount({ ...current, keepScroll: true })
const showsPanels = () => state.route.view === 'doc' || state.route.view === 'edit'
const dockPanels = (side) => state.layout[side].filter((p) => p === 'docs' || showsPanels())
const narrow = matchMedia('(max-width: 820px)')
function toggleLeft() {
  if (narrow.matches) return document.body.classList.toggle('nav-open')
  state.leftOpen = !state.leftOpen
  refresh()
}
function toggleRight() {
  state.rightOpen = !state.rightOpen
  refresh()
}

function setLayout(layout) {
  state.layout = normalize(layout)
  localStorage.setItem('informer.layout', JSON.stringify(state.layout))
  refresh()
}

function dock(side) {
  const panels = dockPanels(side)
  const open = side === 'left' ? state.leftOpen : side === 'right' ? state.rightOpen : true
  if (!panels.length || (!open && !narrow.matches)) return null
  const size = side === 'bottom' ? 'height' : 'width'
  const el = h('aside', { class: `dock dock-${side} ${panels.includes('docs') ? 'has-docs' : ''}`, style: { [size]: `${state.layout.sizes[side]}px` } },
    panels.map((name) => h('section', { class: `panel panel-${name}`, 'aria-label': t(PANELS[name]) }, panelHeader(name, side), h('div', { class: 'panel-body' }, panelBody[name]()))))
  el.append(resizer(side, el, size))
  return el
}

function resizer(side, el, size) {
  const [min, max] = LIMITS[side]
  const set = (value) => {
    const next = Math.round(Math.min(max, Math.max(min, value)))
    state.layout.sizes[side] = next
    el.style[size] = `${next}px`
    handle.setAttribute('aria-valuenow', next)
  }
  const store = () => localStorage.setItem('informer.layout', JSON.stringify(state.layout))
  const handle = h('div', {
    class: 'resizer', role: 'separator', tabindex: '0', 'aria-label': { left: t('Resize left panels'), right: t('Resize right panels'), bottom: t('Resize bottom panels') }[side],
    'aria-orientation': side === 'bottom' ? 'horizontal' : 'vertical', 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': state.layout.sizes[side],
    onpointerdown: (event) => {
      event.preventDefault()
      const box = el.getBoundingClientRect()
      handle.setPointerCapture(event.pointerId)
      handle.onpointermove = (e) => set(side === 'left' ? e.clientX - box.left : side === 'right' ? box.right - e.clientX : box.bottom - e.clientY)
      handle.onlostpointercapture = () => { handle.onpointermove = null; store() }
    },
    onkeydown: (event) => {
      const step = { left: { ArrowRight: 16, ArrowLeft: -16 }, right: { ArrowLeft: 16, ArrowRight: -16 }, bottom: { ArrowUp: 16, ArrowDown: -16 } }[side][event.key]
      if (!step) return
      event.preventDefault()
      set(state.layout.sizes[side] + step)
      store()
    },
  })
  return handle
}

const DOCK_LABELS = { left: t('Move left'), right: t('Move right'), bottom: t('Move to bottom'), hidden: t('Hide') }
function panelHeader(name, side) {
  const more = iconButton('more', t`Move ${t(PANELS[name])}`, () => menu(more, Object.entries(DOCK_LABELS)
    .filter(([to]) => to !== side && allows(name, to))
    .map(([to, label]) => ({ label, run: () => setLayout(move(state.layout, name, to)) }))))
  return h('header', {
    class: 'panel-head', draggable: 'true',
    ondragstart: (event) => {
      event.dataTransfer.setData('text/plain', t(PANELS[name]))
      event.dataTransfer.effectAllowed = 'move'
      const zones = h('div', { class: 'drop-zones' }, Object.keys(LIMITS).filter((to) => allows(name, to)).map((to) => {
        const zone = h('div', {
          class: `drop drop-${to}`,
          ondragover: (e) => { e.preventDefault(); zone.classList.add('over') },
          ondragleave: () => zone.classList.remove('over'),
          ondrop: (e) => { e.preventDefault(); zones.remove(); setLayout(move(state.layout, name, to)) },
        }, DOCK_LABELS[to])
        return zone
      }))
      setTimeout(() => document.body.append(zones)) // changing the page during dragstart cancels the drag
      event.target.addEventListener('dragend', () => zones.remove(), { once: true })
    },
  }, name === 'docs'
    ? h('a', { class: 'brand', href: link.doc('', MAIN), draggable: 'false' }, h('span', { class: 'logo' }), h('span', { class: 'brand-name' }, state.workspace.name || 'Informer'))
    : h('h2', {}, t(PANELS[name])), more)
}

/* ---------- panels ---------- */

// Folders that are not as they start: closed ones where folders start open, and open ones where they start closed.
const turnedFolders = Object.fromEntries(['informer.closed', 'informer.opened'].map((key) => {
  let paths = []
  try { paths = JSON.parse(localStorage.getItem(key)) } catch { /* damaged: every folder is as it starts */ }
  return [key, new Set(Array.isArray(paths) ? paths : [])]
}))
const sidebarOptions = () => state.sidebarDraft ?? normalizeSidebar(state.workspace.sidebar)
const redrawSidebar = () => document.querySelector('.panel-docs .panel-body')?.replaceChildren(...panelBody.docs())

const panelBody = {
  docs() {
    const waiting = state.branches.filter((b) => b.name !== MAIN && b.ahead).length
    const shown = state.ref === MAIN && state.route.view === 'doc' && state.tree.find((f) => f.path === state.route.path)
    const { items = ITEMS, icons = true, title, links = [] } = sidebarOptions()
    const sign = (name) => icons && icon(name)
    const item = (view, name, label, extra) => h('a', { class: 'nav-item', href: `#/${view}`, 'aria-current': state.route.view === view.split('/')[0] ? 'page' : undefined }, sign(name), h('span', { class: 'grow' }, label), extra)
    const entries = {
      search: () => h('button', { type: 'button', class: 'nav-item', onclick: openPalette }, sign('search'), h('span', { class: 'grow' }, ENTRIES.search), h('kbd', {}, 'Ctrl K')),
      reviews: () => item('reviews', 'review', ENTRIES.reviews, waiting > 0 && h('span', { class: 'count' }, String(waiting))),
      tree: () => item('tree', 'branch', ENTRIES.tree),
      preview: () => h('a', { class: 'nav-item', href: publicPath(shown && !shown.draft ? shown.path : '') }, sign('eye'), h('span', { class: 'grow' }, ENTRIES.preview)),
      settings: () => item(`settings/${Object.keys(tabs())[0]}`, 'settings', ENTRIES.settings),
      links: () => links.length > 0 && h('nav', { class: 'nav-group', 'aria-label': t('Links') }, links.map(({ text, url }) => {
        const a = h('a', { class: 'nav-item', href: url }, sign('link'), h('span', { class: 'grow' }, text))
        if (!url.startsWith('/')) openOutside(a)
        return a
      })),
      documents: () => [h('div', { class: 'nav-title' }, h('span', { class: 'grow' }, title ?? ENTRIES.documents), can('contributor') && !isVersion(state.ref) && iconButton('plus', t('New document'), newDocument)),
        h('nav', { 'aria-label': t('Documents') }, folder(navTree(documents())))],
    }
    return [...items.flatMap((name) => entries[name]()).filter(Boolean), h('div', { class: 'nav-foot' }, userMenu())]
  },
  outline() {
    if (state.route.view === 'edit') return h('p', { class: 'hint' }, t('Headings appear here when you finish editing'))
    const items = [...(current.article?.querySelectorAll('h2, h3') ?? [])]
    if (!items.length) return h('p', { class: 'hint' }, t('This document has no sections'))
    return h('ul', { class: 'outline' }, items.map((heading) => h('li', { class: heading.tagName.toLowerCase() },
      h('button', { type: 'button', onclick: () => heading.scrollIntoView({ behavior: 'smooth' }) }, heading.textContent))))
  },
  history() {
    const box = h('div', {}, h('p', { class: 'hint' }, t('Loading versions')))
    get('/api/log', { path: state.route.path }).then(
      (log) => box.replaceChildren(log.commits.length ? graph(log, { compact: true }) : h('p', { class: 'hint' }, t('No versions yet'))),
      (error) => box.replaceChildren(h('p', { class: 'hint' }, error.message)))
    return box
  },
}

function folder(entries) {
  const { icons = true, folders = 'open' } = sidebarOptions()
  const start = folders === 'open'
  const key = start ? 'informer.closed' : 'informer.opened'
  const turned = turnedFolders[key]
  const own = (entry) => icons && Object.hasOwn(ICONS, entry.icon ?? '') && icon(entry.icon)
  return h('ul', { class: 'tree' }, entries.map((entry) => h('li', {}, entry.items
    ? h('details', {
        // A folder that starts closed still opens for the document you are on.
        open: turned.has(entry.path) !== start || (!start && showsPanels() && state.route.path.startsWith(entry.path)),
        ontoggle: (event) => {
          event.target.open === start ? turned.delete(entry.path) : turned.add(entry.path)
          localStorage.setItem(key, JSON.stringify([...turned]))
        },
      }, h('summary', { class: 'nav-item' }, icon('chevron'), own(entry), h('span', { class: 'grow' }, entry.label)), folder(entry.items))
    : h('a', { class: 'nav-item', href: link.doc(entry.path), 'aria-current': showsPanels() && entry.path === state.route.path ? 'page' : undefined }, own(entry) || (icons && icon('doc')), h('span', { class: 'grow' }, labelOf(entry)), entry.draft && h('span', { class: 'tag' }, t('Draft'))))))
}

function setMode(mode) {
  document.documentElement.dataset.mode = mode
  localStorage.setItem('informer.mode', mode)
  if (document.querySelector('[data-block="diagram"]') && state.route.view === 'doc') render() // drawings are made for one mode
}
function userMenu() {
  const mode = () => document.documentElement.dataset.mode
  const el = h('button', {
    type: 'button', class: 'nav-item', 'aria-haspopup': 'menu',
    onclick: () => menu(el, [
      ...(state.update ? [{ label: t`Version ${state.update.version} is available`, icon: 'info', run: () => open(state.update.url, '_blank', 'noopener') }, null] : []),
      ...Object.entries(MODES).map(([id, label]) => ({ label, checked: mode() === id, run: () => setMode(id) })),
      null,
      { label: t('Statistics'), icon: 'chart', run: () => go('#/statistics') },
      { label: t('Help'), icon: 'help', run: () => go('#/help') },
      { label: t('Tutorials'), icon: 'book', run: () => go('#/tutorials') },
      { label: t('Design system'), icon: 'swatch', run: () => go('#/design') },
      { label: t('About Informer'), icon: 'info', run: () => go('#/about') },
      ...(state.password ? [{ label: t('Sign out'), run: attempt(async () => { await api('POST', '/api/logout', {}); location.assign('/') }) }] : []),
    ]),
  }, h('span', { class: 'avatar' }, state.user[0].toUpperCase()), h('span', { class: 'grow' }, state.user), state.password && h('span', { class: 'dim' }, ROLE_NAMES[state.role]), state.update && h('span', { class: 'dot', role: 'img', 'aria-label': t('Update available'), title: t('Update available') }), icon('down'))
  return el
}

/* ---------- branches ---------- */

function branchPicker(path) {
  const version = isVersion(state.ref)
  const el = button(version ? t`Version ${short(state.ref)}` : state.ref, () => menu(el, [
    ...state.branches.toSorted((a, b) => (b.name === MAIN) - (a.name === MAIN)).map((b) => ({ label: b.name, checked: b.name === state.ref, run: () => openOn(b.name, path) })),
    ...(can('contributor') ? [null, { label: version ? t('New branch from this version') : t('New branch'), icon: 'plus', run: () => newBranch(state.ref, path) }] : []),
  ]), { class: `quiet branch ${state.ref === MAIN ? 'main' : ''}`, icon: 'branch', 'aria-haspopup': 'menu' })
  return el
}

const openOn = attempt(async (ref, path) => {
  const tree = await get('/api/tree', { ref })
  go(link.doc(tree.some((f) => f.path === path) ? path : '', ref))
})

const branchName = (value) => String(value ?? '').trim().replace(/\s+/g, '-')
function newBranch(from, path) {
  dialog({
    title: t('New branch'), action: t('Create branch'),
    body: field(t('Name'), h('input', { name: 'name', required: true, placeholder: 'docs/install-steps', autocomplete: 'off' }), isVersion(from) ? t`Starts from version ${short(from)}` : t`Starts from ${from}`),
    submit: async ({ name }) => {
      await api('POST', '/api/branches', { name: branchName(name), from })
      await loadBranches()
      await openOn(branchName(name), path)
    },
  })
}

async function loadBranches() {
  state.branches = await get('/api/branches')
}

/* ---------- documents ---------- */

// Documents may come from an agent. Styles, forms and ids could imitate or break the app around them.
function safeArticle(source) {
  const article = h('article', { class: 'doc' })
  article.append(DOMPurify.sanitize(markdown.toHtml(source, t), { RETURN_DOM_FRAGMENT: true, FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select'], FORBID_ATTR: ['style', 'class', 'id', 'name'] }))
  return article
}

function openOutside(a) {
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
}

// Text about Informer itself: links go to views of the app or outside, not to documents.
function renderText(source) {
  const article = safeArticle(source)
  article.querySelectorAll('a[href]').forEach((a) => { if (isExternal(a.getAttribute('href'))) openOutside(a) })
  enhance(article, (anchor) => `#/${state.route.view}#${encodeURIComponent(anchor)}`)
  return article
}

function renderMarkdown(source, path, ref, held) {
  const article = safeArticle(source)
  const paths = new Set(state.tree.map((f) => f.path))
  const raw = (to) => `/raw/${encodeURIComponent(ref)}/${encodePath(to)}`
  for (const a of article.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href')
    if (isExternal(href)) { openOutside(a); continue }
    const to = resolveLink(href, path)
    if (!to) { a.removeAttribute('href'); continue }
    if (href.startsWith('#')) {
      a.href = link.doc(path, ref, to.anchor)
      a.addEventListener('click', (event) => { event.preventDefault(); showSection(article, to.anchor) })
      continue
    }
    const found = findFile(paths, to.path) ?? to.path
    a.href = found.endsWith('.md') ? link.doc(found, ref, to.anchor) : raw(found)
  }
  for (const img of article.querySelectorAll('img[src]')) {
    const src = img.getAttribute('src')
    if (isExternal(src) || src.startsWith('/raw/')) continue
    const to = resolveLink(src, path)
    const image = held?.get(to?.path)
    if (image) img.src = `data:${image.type};base64,${image.content}`
    else if (to) img.src = raw(to.path)
    else img.removeAttribute('src')
  }
  enhance(article, (anchor) => link.doc(path, ref, anchor))
  return article
}

const showSection = (article, anchor) => article.querySelector(`[data-anchor="${CSS.escape(anchor)}"]`)?.scrollIntoView()

function pager(path) {
  const order = flatten(navTree(documents()))
  const at = order.findIndex((f) => f.path === path)
  const near = (file, label, side) => file ? h('a', { class: side, href: link.doc(file.path) }, h('small', {}, label), fileTitle(file)) : h('span')
  return h('footer', { class: 'doc-foot' }, h('nav', { class: 'pager', 'aria-label': t('Next and previous') }, near(order[at - 1], t('Previous'), 'before'), near(order[at + 1], t('Next'), 'after')))
}

const crumbs = (path, title) => [...path.split('/').slice(0, -1).map((part) => h('span', { class: 'crumb' }, pretty(part))), h('strong', {}, title)]

// A free branch name for a review of this document, such as ada/install-steps.
function reviewName(path) {
  const start = `${state.email.split('@')[0]}/${path.split('/').at(-1).replace(/\.md$/, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'change'}`
  let name = start
  for (let n = 2; state.branches.some((b) => b.name === name); n++) name = `${start}-${n}`
  return name
}

// Every change to a document goes through this dialog. People who may write to the branch commit to it or send the
// change for review, everyone else always sends it. A review is a branch of its own, started from `from`.
function change({ ref, title, danger, body, path, message, changes, from = ref, done, after = () => '', open = (target, data) => (target === ref ? link.doc(after(data), ref) : link.review(target)) }) {
  const free = canWrite(ref)
  const review = h('div', { hidden: free }, h('p', {}, t`An editor reads your change in Reviews before it reaches ${MAIN}.`),
    field(t('Name of the review'), h('input', { name: 'name', value: reviewName(path), required: !free, autocomplete: 'off' }), t('Becomes a branch with this name')))
  const label = (reviewed) => (reviewed ? t('Send for review') : t`Commit to ${ref}`)
  const el = dialog({
    title, danger, action: label(!free),
    body: [body, free && field(t('How to save'), h('select', { name: 'how', onchange: (event) => {
      const reviewed = event.target.value === 'review'
      review.hidden = !reviewed
      review.querySelector('input').required = reviewed
      el.querySelector('.dialog-actions .btn:last-child').textContent = label(reviewed)
    } }, h('option', { value: 'commit' }, label(false)), h('option', { value: 'review' }, label(true)))), review],
    submit: async (data) => {
      const list = await changes(data)
      const target = data.how === 'commit' ? ref : branchName(data.name)
      if (target !== ref) await api('POST', '/api/branches', { name: target, from })
      let result
      try {
        result = await commit(target, message(data), list)
        if (result.unchanged && target !== ref) throw new Error(t('There is nothing to send. This changes nothing.'))
      } catch (error) {
        // Without an answer the server may have saved it, so the branch stays.
        const refused = !error.offline && !(error.status >= 500)
        if (target !== ref && refused) await api('DELETE', `/api/branches?${new URLSearchParams({ name: target })}`).catch(() => {})
        else if (from !== ref && error.status === 409 && error.details.path) throw new Error(`${error.message}. ${t('Choose “Send for review” to keep your text and merge the two.')}`)
        throw error
      }
      done?.()
      await reload()
      go(open(target, data))
      toast(target !== ref ? t('Sent for review') : result.unchanged ? t`${path} on ${ref} is already like this` : t`Committed to ${ref}`)
    },
  })
}

const docPath = (value) => {
  const path = String(value).trim().replace(/^\/+/, '')
  return path.endsWith('.md') ? path : `${path}.md`
}

const settingsFile = (ref) => get('/api/file', { ref, path: '.informer/workspace.json' }).catch((e) => { if (e.status === 404) return { sha: null, content: '{}' }; throw e })

// Keeps the old public address of a moved document working. Earlier redirects to it follow along.
async function redirectChange(ref, from, to) {
  const file = await settingsFile(ref)
  const config = JSON.parse(file.content)
  const redirects = Object.fromEntries(Object.entries({ ...config.redirects, [from]: to }).map(([old, target]) => [old, target === from ? to : target]).filter(([old, target]) => old !== target))
  return { path: '.informer/workspace.json', content: `${JSON.stringify({ ...config, redirects }, null, 2)}\n`, base: file.sha }
}

function newDocument() {
  const at = showsPanels() ? state.route.path.split('/').slice(0, -1).map((p) => `${p}/`).join('') : ''
  change({
    ref: state.ref, title: t('New document'), path: '',
    body: [
      field(t('Title'), h('input', { name: 'title', required: true, autocomplete: 'off', oninput: (e) => {
        const { path, name } = e.target.form.elements
        path.value = `${at}${e.target.value.toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}`
        name.value = reviewName(path.value)
      } })),
      field(t('File'), h('input', { name: 'path', required: true, value: at, autocomplete: 'off' }), t('Use / for folders')),
    ],
    message: ({ path }) => `Add ${docPath(path)}`,
    changes: ({ title, path }) => [{ path: docPath(path), content: `# ${title.trim()}\n\n`, base: null }],
    open: (branch, { path }) => link.edit(docPath(path), branch),
  })
}

const SNIPPETS = {
  [t('Note')]: '> [!NOTE]\n> Something worth knowing.\n',
  [t('Tip')]: '> [!TIP]\n> A quicker way.\n',
  [t('Warning')]: '> [!WARNING]\n> What can go wrong, and how to avoid it.\n',
  [t('Tabs')]: '{% tabs %}\n{% tab title="First" %}\nText\n{% endtab %}\n{% tab title="Second" %}\nText\n{% endtab %}\n{% endtabs %}\n',
  [t('Steps')]: '{% stepper %}\n{% step %}\n### First\n\nText\n{% endstep %}\n{% step %}\n### Then\n\nText\n{% endstep %}\n{% endstepper %}\n',
  [t('Expandable section')]: ':::details[Title]\nText\n:::\n',
  [t('Cards')]: ':::cards\n- [Title](index.md) What it covers\n- [Title](index.md) What it covers\n:::\n',
  [t('Code with a title')]: '```js title="example.js" {2}\nconst a = 1\nconst b = 2\n```\n',
  [t('Table')]: '| Name | Use |\n| --- | --- |\n| Text | Text |\n',
  [t('Diagram')]: '```mermaid\nflowchart LR\n  Draft --> Review --> Published\n```\n',
  [t('Math')]: '$$\na^2 + b^2 = c^2\n$$\n',
}

const mark = ({ email }) => isAgent(email) ? h('span', { class: 'mark agent', role: 'img', 'aria-label': t('Agent'), title: t('By an agent') }) : h('span', { class: 'mark', role: 'img', 'aria-label': t('Person'), title: t('By a person') })

const views = {
  ...createPages({ state, get, attempt, saveWorkspace, setMode, go, renderText, showSection, link, mark }),

  async doc({ ref, path, anchor }) {
    const file = await get('/api/file', { ref, path })
    const article = renderMarkdown(file.content, path, ref)
    const fixed = isVersion(ref)
    const branch = state.branches.find((b) => b.name === ref)
    const published = state.workspace.public === true && ref === MAIN && !state.tree.find((f) => f.path === path)?.draft
    const more = iconButton('more', t('Document actions'), () => menu(more, [
      { label: t('Copy as Markdown'), run: attempt(async () => { await navigator.clipboard.writeText(file.content); toast(t('Copied')) }) },
      ...(published ? [{ label: t('Open published page'), run: () => open(publicPath(path), '_blank', 'noopener') }] : []),
      null,
      { label: t('Rename or move'), disabled: fixed || !can('contributor'), run: () => change({
        ref, title: t('Rename or move'), path, body: field(t('File'), h('input', { name: 'to', value: path, required: true, autocomplete: 'off' })),
        message: ({ to }) => `Move ${path} to ${docPath(to)}`, after: ({ to }) => docPath(to),
        changes: async ({ to }) => {
          if (docPath(to) === path) throw new Error(t('Enter a different path.'))
          const moved = [{ path, content: null, base: file.sha }, { path: docPath(to), content: file.content, base: null }]
          return state.workspace.public === true ? [...moved, await redirectChange(ref, path, docPath(to))] : moved
        },
      }) },
      { label: t('Delete'), danger: true, disabled: fixed || !can('contributor'), run: () => change({
        ref, title: t`Delete ${titleOf(path)}?`, danger: true, path, body: h('p', {}, t`This removes ${path} from ${ref}. Earlier versions stay in the version tree.`),
        message: () => `Delete ${path}`, changes: () => [{ path, content: null, base: file.sha }],
      }) },
    ]), { 'aria-haspopup': 'menu' })
    return {
      title: titleOf(path), crumbs: [branchPicker(path), ...crumbs(path, titleOf(path))], article,
      actions: [branch && ref !== MAIN && branch.ahead > 0 && h('a', { class: 'btn', href: link.review(ref) }, t('Review changes')), !fixed && can('contributor') && h('a', { class: 'btn primary', href: link.edit(path, ref) }, icon('edit'), canWrite(ref) ? t('Edit') : t('Suggest a change')), more],
      body: [fixed && h('div', { class: 'notice' }, h('span', { class: 'grow' }, t('You are reading an older version of the workspace')), h('a', { class: 'btn', href: link.version(ref) }, t('What changed')), h('a', { class: 'btn', href: link.doc('', MAIN) }, t`Back to ${MAIN}`)), article, pager(path)],
      ready: () => anchor && article.isConnected && showSection(article, anchor),
    }
  },

  async edit({ ref, path }) {
    const refuse = (title, text) => ({ title, body: emptyState(title, text, h('a', { class: 'btn', href: link.doc(path, ref) }, t('Read the document'))) })
    if (isVersion(ref)) return refuse(t('Older versions cannot be edited'), t`To change this document, open it on ${MAIN} or start a branch from this version.`)
    if (!can('contributor')) return refuse(t('You can read these documents, not change them'), t('You are signed in as a viewer. Ask an admin to make you a contributor, so you can suggest changes.'))
    await loadBranches()
    const start = state.branches.find((b) => b.name === ref)?.sha
    if (!start) throw new Error(t`There is no branch named "${ref}"`)
    const file = await get('/api/file', { ref: start, path })
    const preview = h('div', { class: 'preview' })
    const held = new Map() // pasted images, which are sent together with the text
    const update = () => preview.replaceChildren(renderMarkdown(text.value, path, ref, held))
    let timer
    const text = h('textarea', {
      class: 'source', spellcheck: 'true', 'aria-label': t`Markdown source of ${path}`, value: file.content,
      oninput: () => { clearTimeout(timer); timer = setTimeout(update, 120) },
      onpaste: (event) => dropImage(event, event.clipboardData),
      ondrop: (event) => dropImage(event, event.dataTransfer),
    })
    // The browser normalises line endings in a textarea, so compare with what it holds, not with the file.
    let saved = text.value
    let sent
    const insert = (value) => { text.setRangeText(value, text.selectionStart, text.selectionEnd, 'end'); text.dispatchEvent(new Event('input')) }

    const insertMenu = button(t('Insert'), () => menu(insertMenu, Object.entries(SNIPPETS).map(([label, snippet]) => ({
      label,
      run: () => {
        text.focus()
        const before = text.value.slice(0, text.selectionStart)
        insert(`${!before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'}${snippet}\n`)
      },
    }))), { icon: 'plus', 'aria-haspopup': 'menu' })

    async function dropImage(event, data) {
      const image = [...data.files].find((f) => f.type.startsWith('image/'))
      if (!image) return
      event.preventDefault()
      await attempt(async () => {
        const name = `assets/${Date.now()}-${image.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-')}`
        held.set(name, { type: image.type, content: await base64(image) })
        insert(`![](${'../'.repeat(path.split('/').length - 1)}${name})`)
      })()
    }

    function save() {
      change({
        ref, path, from: start, title: t('Save changes'),
        body: field(t('What changed?'), h('input', { name: 'message', placeholder: `Update ${titleOf(path)}`, autocomplete: 'off' }), t('Shown in the version tree')),
        message: (data) => data.message.trim() || `Update ${titleOf(path)}`, after: () => path, done: () => { saved = sent },
        changes: () => [{ path, content: sent = text.value, base: file.sha }, ...[...held].filter(([name]) => text.value.includes(name)).map(([name, { content }]) => ({ path: name, content, encoding: 'base64', base: null }))],
      })
    }

    update()
    return {
      editor: { dirty: () => text.value !== saved, save },
      title: t`Edit ${titleOf(path)}`, class: 'editing', crumbs: [h('span', { class: 'crumb' }, ref), ...crumbs(path, titleOf(path))],
      actions: [insertMenu, h('a', { class: 'btn', href: link.doc(path, ref) }, t('Cancel')), button(t('Save'), save, { class: 'primary', title: 'Ctrl S' })],
      body: [text, preview], ready: () => {
        if (!text.isConnected) return
        if (text.scrollHeight > text.clientHeight) text.setSelectionRange(0, 0) // open long documents at the top
        text.focus()
      },
    }
  },

  async reviews() {
    await loadBranches()
    const open = state.branches.filter((b) => b.name !== MAIN)
    return {
      title: t('Reviews'),
      actions: can('contributor') && button(t('New branch'), () => newBranch(MAIN, ''), { icon: 'plus' }),
      body: open.length
        ? h('ul', { class: 'rows' }, open.map((b) => h('li', {}, h('a', { class: 'row', href: link.review(b.name) },
            mark(b), h('strong', {}, b.name), h('span', { class: 'grow dim' }, b.ahead ? b.subject : t('No changes yet')),
            h('span', { class: 'dim wide-only' }, b.author), h('span', { class: 'dim', title: plural(b.ahead, '{n} version not in main', '{n} versions not in main') }, t`${b.ahead} ahead`), b.behind > 0 && h('span', { class: 'dim wide-only', title: plural(b.behind, '{n} version missing from this branch', '{n} versions missing from this branch') }, t`${b.behind} behind`), h('span', { class: 'when' }, time(b.date))))))
        : emptyState(t('Nothing to review'), t('Branches from people and agents appear here with their changes'), can('contributor') && h('a', { class: 'btn', href: '#/settings/agents' }, t('Connect an agent'))),
    }
  },

  async review({ id: name }) {
    await loadBranches()
    const branch = state.branches.find((b) => b.name === name)
    if (!branch || name === MAIN) throw new Error(t`There is no open branch named "${name}"`)
    const review = await get('/api/review', { branch: name })
    const files = parsePatch(review.patch)
    const act = (run, done) => attempt(async () => {
      try {
        await run()
      } catch (error) {
        await render()
        throw error
      }
      await reload()
      done()
    })
    const merge = act(async () => {
      await api('POST', '/api/merge', { branch: name, head: review.head })
      // Somebody may have added to the branch since. Then it stays, for another review.
      await api('DELETE', `/api/branches?${new URLSearchParams({ name, head: review.head })}`).catch((error) => { if (error.status !== 409) throw error })
    }, () => { refreshTheme(); toast(t`Merged ${name} into ${MAIN}`); go('#/tree') })
    const update = act(async () => {
      const { conflicts } = await api('POST', '/api/update-branch', { branch: name })
      if (conflicts.length) go(link.edit(conflicts[0], name))
    }, () => { if (state.route.view === 'review') render() })
    const remove = () => dialog({
      title: t`Delete ${name}?`, action: t('Delete branch'), danger: true, body: h('p', {}, branch.ahead ? plural(branch.ahead, 'Its {n} unmerged version will be lost.', 'Its {n} unmerged versions will be lost.') : t('It has no unmerged changes.')),
      submit: async () => { await api('DELETE', `/api/branches?${new URLSearchParams({ name, head: review.head })}`); await reload(); go('#/reviews'); toast(t`Deleted ${name}`) },
    })
    return {
      title: name, crumbs: [h('a', { class: 'crumb', href: '#/reviews' }, t('Reviews')), h('strong', {}, name)],
      actions: [canWrite(name) && button(t('Delete branch'), remove, { class: 'quiet danger wide-only' }), h('a', { class: 'btn', href: link.doc('', name) }, t('Read branch')), h('a', { class: 'btn', href: `/docs/+${encodeURIComponent(name)}`, target: '_blank', rel: 'noopener' }, t('Preview')), branch.behind > 0 && !review.conflicts.length && canWrite(name) && button(t`Update from ${MAIN}`, update), can('editor') && button(t`Merge into ${MAIN}`, merge, { class: 'primary', disabled: !branch.ahead || review.conflicts.length > 0 })],
      body: h('div', { class: 'column' },
        h('h1', {}, branch.ahead ? branch.subject : name),
        byline(branch, `${plural(branch.ahead, '{n} version ahead of main', '{n} versions ahead of main')}, ${t`${branch.behind} behind`}`),
        !can('editor') && h('p', { class: 'dim' }, canWrite(name) ? t`An editor merges this into ${MAIN}. Until then you can keep changing it.` : t`An editor merges this into ${MAIN}.`),
        review.conflicts.length > 0 && h('div', { class: 'notice warn' }, h('span', { class: 'grow' }, t`${MAIN} changed the same lines in ${review.conflicts.join(', ')}. Update the branch, then choose which text to keep.`), canWrite(name) && button(t`Update from ${MAIN}`, update)),
        review.broken.length > 0 && h('div', { class: 'notice warn' }, h('div', { class: 'grow' }, plural(review.broken.length, 'This change breaks {n} link:', 'This change breaks {n} links:'), h('ul', {}, review.broken.slice(0, 20).map((l) => h('li', {}, h('a', { href: link.doc(l.path, name) }, l.path), ` ${t`points to ${l.href}`}`))))),
        files.length ? diffView(files) : h('p', { class: 'dim' }, t`This branch has the same documents as ${MAIN}`),
        discussion(name, review.comments)),
    }
  },

  async tree() {
    const [log] = await Promise.all([get('/api/log'), loadBranches()])
    return { title: t('Version tree'), body: [graph(log), log.commits.length >= 400 && h('p', { class: 'hint' }, t('Showing the newest 400 versions'))] }
  },

  async version({ id: sha }) {
    const info = await get('/api/commit', { sha })
    const [subject, ...rest] = info.message.split('\n')
    const files = parsePatch(info.patch)
    const target = isVersion(state.ref) ? MAIN : state.ref
    const restore = ({ path }) => change({
      ref: target, title: t`Restore ${path}?`, path, body: h('p', {}, t`Puts this version of the file on ${target}. The current one stays in the version tree.`),
      message: () => `Restore ${path} from ${short(sha)}`, open: (saved) => (saved === target ? link.version(sha) : link.review(saved)),
      changes: async () => {
        const now = await get('/api/file', { ref: target, path }).catch((e) => { if (e.status === 404) return { sha: null }; throw e })
        const old = await fetch(`/raw/${sha}/${encodePath(path)}`)
        if (!old.ok) throw new Error(t`Could not read ${path} from this version`)
        return [{ path, content: await base64(await old.blob()), encoding: 'base64', base: now.sha }]
      },
    })
    return {
      title: subject, crumbs: [h('a', { class: 'crumb', href: '#/tree' }, t('Version tree')), h('strong', {}, h('code', {}, short(sha)))],
      actions: [can('contributor') && button(t('New branch from here'), () => newBranch(sha, ''), { class: 'wide-only' }), h('a', { class: 'btn', href: link.doc('', sha) }, t('Read this version'))],
      body: h('div', { class: 'column' }, h('h1', {}, subject), byline(info), rest.length > 0 && h('p', { class: 'message' }, rest.join('\n').trim()),
        info.parents.length > 1 && h('p', { class: 'dim' }, t('A merge. These are the changes it brought in.')),
        files.length ? diffView(files, (file) => can('contributor') && file.status !== 'deleted' && button(t('Restore'), () => restore(file), { title: t`Put this version of ${file.path} on ${target}` })) : h('p', { class: 'dim' }, t('No files changed'))),
    }
  },

  settings: ({ id }) => {
    const [tab, item] = id.split('/')
    return Object.hasOwn(tabs(), tab) ? settings[tab](item) : settings[Object.keys(tabs())[0]]()
  },
  connect: ({ id }) => agentPages.connect(id),
  empty: () => ({ title: t('Documents'), body: emptyState(t('No documents yet'), t('Create the first one, or let an agent propose it'), can('contributor') && button(t('New document'), newDocument, { class: 'primary', icon: 'plus' })) }),
  design: () => ({ title: t('Design system'), body: designSystem() }),
}

function discussion(branch, comments) {
  const text = h('textarea', { name: 'text', rows: 3, required: true, maxlength: 5000, 'aria-label': t('Comment'), placeholder: t('Ask for a change or leave a note. Connected agents can read this.') })
  const list = h('ul', {}, comments.map(comment))
  return h('section', { class: 'comments' }, h('h2', {}, t('Comments')), list, can('contributor') && h('form', {
    onsubmit: attempt(async (event) => {
      event.preventDefault()
      list.append(comment(await api('POST', '/api/comments', { branch, text: text.value })))
      text.value = ''
    }),
  }, text, h('div', { class: 'inline end' }, h('button', { class: 'btn' }, t('Add comment')))))
}
const comment = (c) => h('li', {}, byline(c), h('p', { class: 'message' }, c.text))

const emptyState = (title, text, action) => h('div', { class: 'empty' }, h('h1', {}, title), h('p', {}, text), action)
const byline = (who, extra) => h('p', { class: 'byline' }, mark(who), h('span', {}, who.author), time(who.date), extra)

function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1] ?? '')
    reader.onerror = () => reject(new Error(t('Could not read that file')))
    reader.readAsDataURL(blob)
  })
}

/* ---------- diff and graph ---------- */

const STATUS = { added: t('New'), deleted: t('Deleted'), renamed: t('Moved') }
function diffView(files, action) {
  return files.map((file) => h('details', { class: 'diff', open: true },
    h('summary', {}, icon('chevron'), h('span', { class: 'grow' }, file.status === 'renamed' ? t`${file.oldPath} to ${file.path}` : file.path), STATUS[file.status] && h('span', { class: 'tag' }, STATUS[file.status]), h('span', { class: 'plus' }, `+${file.added}`), h('span', { class: 'minus' }, `−${file.removed}`), action?.(file)),
    file.binary ? h('p', { class: 'hint' }, t('An image or other file without readable text')) : h('div', { class: 'diff-lines' }, file.lines.map((line) => line.type === 'gap'
      ? h('div', { class: 'line gap' })
      : h('div', { class: `line ${line.type}` }, h('span', { class: 'num' }, String(line.new ?? line.old)), h('span', { class: 'sign' }, { added: '+', removed: '−' }[line.type] ?? ''), h('span', { class: 'text' }, line.text))))))
}

function graph({ commits, trunk }, { compact = false } = {}) {
  const rows = layoutGraph(commits, trunk)
  const [height, step] = compact ? [44, 12] : [36, 16]
  const width = (Math.max(0, ...rows.map((r) => r.lane), ...rows.flatMap((r) => r.edges.flatMap((e) => [e.from, e.to]))) + 1) * step + 10
  const x = (lane) => lane * step + 11
  const y = (row) => row * height + height / 2
  const color = (lane) => `var(--lane-${lane === 0 ? 0 : 1 + ((lane - 1) % 5)})`
  const svg = s('svg', { class: 'graph-lines', width, height: rows.length * height, 'aria-hidden': 'true' })
  rows.forEach((row, i) => row.edges.forEach(({ from, to, color: c }) => {
    const [x1, y1, x2, y2] = [x(from), y(i), x(to), y(i + 1)]
    const path = s('path', { d: x1 === x2 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}C${x1} ${y1 + height * 0.6} ${x2} ${y2 - height * 0.6} ${x2} ${y2}` })
    path.style.stroke = color(c)
    svg.append(path)
  }))
  rows.forEach((row, i) => {
    const [cx, cy] = [x(row.lane), y(i)]
    // People are round, agents are square, merges are hollow.
    const node = isAgent(commits[i].email) ? s('rect', { x: cx - 4.5, y: cy - 4.5, width: 9, height: 9, rx: 1.5 }) : s('circle', { cx, cy, r: commits[i].parents.length > 1 ? 4 : 4.5 })
    node.style.setProperty('--lane', color(row.lane))
    if (commits[i].parents.length > 1) node.classList.add('merge')
    svg.append(node)
  })
  const names = Map.groupBy(state.branches, (b) => b.sha)
  return h('div', { class: `graph ${compact ? 'compact' : ''}`, style: { '--row-height': `${height}px`, '--graph-width': `${width}px` } }, svg,
    h('ol', {}, commits.map((c, i) => h('li', {}, h('a', { class: 'row', href: link.version(c.sha) },
      // A branch without changes sits on main's newest version and must not look like main.
      names.get(c.sha)?.map((b) => h('span', { class: 'branch-tag', style: { '--lane': rows[i].lane || b.name === MAIN ? color(rows[i].lane) : 'var(--text-2)' } }, b.name)),
      h('span', { class: 'grow subject' }, c.subject), h('span', { class: 'dim who' }, c.author), !compact && h('code', { class: 'wide-only' }, short(c.sha)), h('span', { class: 'when' }, time(c.date)))))))
}

/* ---------- settings ---------- */

const TABS = { site: t('Site'), preview: t('Preview'), appearance: t('Appearance'), sidebar: t('Sidebar'), layout: t('Layout'), agents: t('Agents'), security: t('Security'), data: t('Data') }
// The other tabs change the workspace for everyone.
const tabs = () => (can('admin') ? TABS : { layout: TABS.layout, ...(can('contributor') && { agents: TABS.agents }), data: TABS.data })
const settingsPage = (id, ...body) => ({
  title: t('Settings'), crumbs: [h('span', { class: 'crumb' }, t('Settings')), h('strong', {}, TABS[id])],
  body: h('div', { class: 'column' }, h('nav', { class: 'tabs', 'aria-label': t('Settings') }, Object.entries(tabs()).map(([key, label]) => h('a', { href: `#/settings/${key}`, 'aria-current': key === id ? 'page' : undefined }, label))), body),
})

// Previews and saved styles are applied as style sheet objects, which the content security policy allows.
const liveSheet = new CSSStyleSheet()
document.adoptedStyleSheets = [liveSheet]
const themeLink = document.getElementById('theme')
function showTheme(css) {
  themeLink.disabled = true
  liveSheet.replaceSync(css)
}
function refreshTheme() {
  themeLink.disabled = false
  liveSheet.replaceSync('')
  themeLink.href = `/theme.css?${Date.now()}`
}

// Others may have changed the settings since this page loaded, so the patch goes on top of what is saved now.
// A patch that builds on a current value is a function of it. `base` refuses the save if someone else was faster.
async function saveWorkspace(patch, message) {
  const file = await settingsFile(MAIN)
  let now = {}
  try { now = JSON.parse(file.content) } catch { /* edited by hand into invalid JSON: start over, as the server does */ }
  const next = { ...now, ...(typeof patch === 'function' ? patch(now) : patch) }
  await commit(MAIN, message, [{ path: '.informer/workspace.json', content: `${JSON.stringify(next, null, 2)}\n`, base: file.sha }])
  await reload()
}

const agentPages = createAgentSettings({ state, get, api, attempt, commit, loadBranches, render, go, link, settingsPage })
const settings = {
  preview: createLookSettings({ state, get, api, attempt, commit, reload, render, base64, settingsPage }),
  sidebar: createSidebarSettings({ state, get, attempt, saveWorkspace, refreshTheme, showTheme, redrawSidebar, render, settingsPage }),
  agents: agentPages.settings,
  security: createSecurity({ state, get, api, attempt, render, settingsPage }),

  async site() {
    const [deployed] = await Promise.all([get('/api/deploy'), loadBranches(), get('/api/me').then(identify)]) // another admin may have changed what is public
    const { workspace, publicBranches } = state
    const live = workspace.public === true
    const save = (patch, message, done) => async () => {
      await saveWorkspace(patch, message)
      await render()
      toast(done)
    }
    // Turning one on asks first, so the box goes back until that is answered.
    const toggle = (name, on, turnOn, turnOff) => h('label', { class: 'check' }, h('input', {
      type: 'checkbox', role: 'switch', checked: on, 'aria-label': t`Make ${name} public`,
      onchange: attempt(async (event) => {
        event.target.checked = on
        await (on ? turnOff() : turnOn())
      }),
    }), t('Public'))
    const confirmPublic = (title, text, submit) => dialog({ title, action: t('Publish'), body: h('p', {}, text), submit })
    const share = (branch, open, done) => async () => {
      await api('POST', '/api/public', { branch, open })
      await reload()
      await render()
      toast(done)
    }
    const entry = (name, href, on, turnOn, turnOff) => h('li', { class: 'row' }, h('strong', { class: 'grow' }, name),
      h('a', { href, target: '_blank', rel: 'noopener' }, t('Preview')), name !== MAIN && h('a', { href: link.review(name) }, t('Diff')), toggle(name, on, turnOn, turnOff))
    const branches = [
      entry(MAIN, '/docs', live,
        () => confirmPublic(t('Publish the documents?'), t`Anyone who can reach ${location.host} will be able to read every document on ${MAIN} without signing in, including changes merged later. Drafts, comments, history and branches that are not public stay private.`, save({ public: true }, 'Publish the site', t('Published'))),
        save({ public: false }, 'Unpublish the site', t('Unpublished'))),
      ...state.branches.filter((b) => b.name !== MAIN).map(({ name }) => entry(name, `/docs/+${encodeURIComponent(name)}`, publicBranches.includes(name),
        () => confirmPublic(t`Make ${name} public?`, t`Anyone who can reach ${location.host} will be able to read every document on ${name} without signing in, including changes that people and agents make later, without a review. Drafts, comments and history stay private.`, share(name, true, t('Published'))),
        share(name, false, t('Unpublished')))),
    ]
    const website = h('input', { name: 'website', type: 'url', required: true, value: deployed.website ?? '', placeholder: 'https://you.github.io/docs' })
    const exportSite = attempt(async () => {
      if (!website.reportValidity()) return
      toast(t('Making the files'))
      saveFile(await whileStill(() => api('POST', '/api/static', { website: website.value })), 'site.zip')
    })
    const deploySite = attempt(async (event) => {
      event.preventDefault()
      const input = Object.fromEntries(new FormData(event.target))
      toast(t('Making the files'))
      const { unchanged } = await whileStill(() => api('POST', '/api/deploy', input))
      await render()
      toast(unchanged ? t('The static site is up to date') : t('Static site pushed. The host may need a minute to show it.'))
    })
    const forgetDeploy = () => dialog({
      title: t('Forget this repository?'), action: t('Forget'), danger: true, body: h('p', {}, t('Informer deletes the address and the token it keeps. The site stays online until you remove it from its host.')),
      submit: async () => { await api('DELETE', '/api/deploy'); await render() },
    })
    const versions = Object.entries(workspace.versions ?? {})
    const siteLanguage = h('select', { 'aria-label': t('Site language'), onchange: attempt(async (event) => { await saveWorkspace({ language: event.target.value }, 'Set the site language'); toast(t('Language saved')) }) }, Object.entries(LANGUAGES).map(([code, label]) => h('option', { value: code, selected: code === pickLanguage([workspace.language]) }, label)))
    const about = h('input', { value: workspace.description ?? '', maxlength: 200, 'aria-label': t('Description'), placeholder: t('What these documents cover, in one line') })
    const address = (path) => h('li', {}, h('a', { href: path, target: '_blank', rel: 'noopener' }, `${location.origin}${path}`))
    return settingsPage('site',
      h('h1', {}, t('Site')),
      h('p', {}, live ? t`Everyone can read the documents on ${MAIN}. Merging a change updates the site.` : publicBranches.length ? t`Visitors can read the public branches. ${MAIN} is private.` : t('Visitors are told that this instance is private. Only people who sign in can read the documents.')),
      h('section', { class: 'setting' }, h('h2', {}, state.open ? t('Published') : t('Not published')),
        h('ul', { class: 'rows boxed public' }, branches),
        live && h('ul', { class: 'addresses' }, ['/docs', '/llms.txt', '/llms-full.txt', '/sitemap.xml'].map(address)),
        live && h('p', {}, t('Agents without a connection can read the llms.txt addresses, or any page as Markdown by adding .md.'))),
      h('section', { class: 'setting' }, h('h2', {}, t('Static site')),
        h('p', {}, t('Everything visitors can read, as plain files for a host without Informer. Search and editing are left out.')),
        state.open ? h('form', { onsubmit: deploySite },
          field(t('Address of the static site'), website, t('Where people will open it. Links in the files depend on it.')),
          h('div', { class: 'inline' }, button(t('Export static site'), exportSite)),
          h('p', {}, t('Or let Informer push the files to a branch of a git repository, which GitHub Pages, Netlify and Cloudflare Pages can show. Deploy again to update it. Pages you make private here stay online there until you update.')),
          field(t('Repository'), h('input', { name: 'url', type: 'url', required: true, value: deployed.url ?? '', placeholder: 'https://github.com/you/docs.git' })),
          field(t('Branch'), h('input', { name: 'branch', required: true, value: deployed.branch ?? 'gh-pages', autocapitalize: 'off', spellcheck: 'false' }), t('Only for this site. Informer replaces what is in it.')),
          field(t('Access token'), h('input', { name: 'token', type: 'password', required: !deployed.url, autocomplete: 'off', placeholder: deployed.url ? t('Saved. Type a new one to replace it.') : '' }), t('On GitHub, a fine-grained token for this repository that may write its contents. It is kept on the server.')),
          h('div', { class: 'inline' }, h('button', { class: 'btn primary' }, deployed.url ? t('Update static site') : t('Deploy static site')),
            deployed.url && button(t('Forget'), forgetDeploy, { class: 'quiet danger' }),
            deployed.at && h('span', { class: 'dim' }, t('Last deployed'), ' ', time(deployed.at / 1000))))
          : h('p', {}, t('Make a branch public first.'))),
      h('section', { class: 'setting' }, h('h2', {}, t('Description')), h('p', {}, t('Shown to agents at the top of llms.txt')), h('div', { class: 'inline' }, about, button(t('Save description'), attempt(async () => { await saveWorkspace({ description: about.value.trim() }, 'Describe the site'); toast(t('Description saved')) })))),
      h('section', { class: 'setting' }, h('h2', {}, t('Language')), h('p', {}, t('For the buttons and dates of the published site. Documents stay as they are written.')), h('div', { class: 'inline' }, siteLanguage)),
      h('section', { class: 'setting' }, h('h2', {}, t('Versions')), h('p', {}, t`Keep today's documents readable at their own address, for example for people on an older release. A version does not change when ${MAIN} does.`),
        versions.length > 0 && h('ul', { class: 'rows boxed' }, versions.map(([name, sha]) => h('li', { class: 'row' }, h('strong', { class: 'grow' }, name), h('a', { class: 'dim', href: link.version(sha) }, short(sha)),
          button(t('Remove'), () => dialog({ title: t`Remove version ${name}?`, action: t('Remove version'), danger: true, body: h('p', {}, t`/docs/@${name} stops working. The documents stay in the version tree.`), submit: save((now) => ({ versions: Object.fromEntries(Object.entries(now.versions ?? {}).filter(([n]) => n !== name)) }), `Remove version ${name}`, t`Removed ${name}`) }), { class: 'quiet danger' })))),
        h('form', {
          class: 'inline',
          onsubmit: attempt(async (event) => {
            event.preventDefault()
            const name = new FormData(event.target).get('version').trim()
            await loadBranches()
            const { sha } = state.branches.find((b) => b.name === MAIN)
            await save(({ versions }) => {
              if (Object.hasOwn(versions ?? {}, name)) throw new Error(t`Version ${name} already exists`)
              return { versions: { [name]: sha, ...versions } }
            }, `Keep version ${name}`, t`Version ${name} saved`)()
          }),
        }, h('input', { name: 'version', required: true, pattern: '[A-Za-z0-9_][A-Za-z0-9_.\\-]{0,39}', title: t('Letters, numbers, dots, dashes'), placeholder: t('Name, for example 1.0'), 'aria-label': t('Version name'), autocomplete: 'off' }), h('button', { class: 'btn' }, t`Save ${MAIN} as a version`))),
      h('section', { class: 'setting' }, h('h2', {}, t('Updates')), h('p', {}, t('Once a day, the server asks GitHub for newer versions of Informer and tells you in the menu with your name. GitHub sees the address of the server and nothing else.')),
        h('div', { class: 'inline' }, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: workspace.updates === true, onchange: attempt(async (event) => {
          const { checked } = event.target
          await saveWorkspace({ updates: checked || undefined }, checked ? 'Turn on the update check' : 'Turn off the update check')
          state.update = checked ? await get('/api/update').catch(() => null) : null
          await render()
          toast(t('Settings saved'))
        }) }), t('Check for updates every day')))),
      h('section', { class: 'setting' }, h('h2', {}, t('Setup')), h('p', {}, t('Name, language and colors in one step, as in a new workspace')), h('div', { class: 'inline' }, h('a', { class: 'btn', href: '#/setup' }, t('Open setup')))))
  },

  async appearance() {
    const file = await get('/api/file', { ref: MAIN, path: '.informer/theme.css' }).catch((e) => { if (e.status === 404) return { sha: null, content: ':root {\n}\n' }; throw e })
    let base = file.sha
    let savedText = file.content
    const css = h('textarea', { class: 'code', spellcheck: 'false', 'aria-label': t('Workspace CSS'), rows: 16, value: file.content, oninput: show })
    function show() {
      showTheme(sidebarCss(normalizeSidebar(state.workspace.sidebar)) + css.value)
    }
    const save = attempt(async () => {
      const text = css.value
      const { sha } = await commit(MAIN, 'Update theme', [{ path: '.informer/theme.css', content: text, base }])
      base = (await get('/api/file', { ref: sha, path: '.informer/theme.css' })).sha // of this version, as main may have moved on
      savedText = text
      refreshTheme()
      toast(t('Theme saved for everyone'))
    })
    const upload = attempt(async (event) => {
      const image = event.target.files[0]
      if (!image) return
      const path = `.informer/logo.${image.name.split('.').at(-1).toLowerCase()}`
      await commit(MAIN, 'Update logo', [{ path, content: await base64(image), encoding: 'base64' }])
      // The query makes browsers fetch the new file when the name stays the same.
      const line = `--logo: url("/raw/${MAIN}/${path}?${Date.now()}");`
      css.value = /--logo:[^;]*;/.test(css.value) ? css.value.replace(/--logo:[^;]*;/, () => line) : css.value.replace(/:root\s*\{|$/, (open) => `${open || '\n:root {'}\n  ${line}${open ? '' : '\n}\n'}`)
      show()
      await save()
    })
    const name = h('input', { value: state.workspace.name ?? '', maxlength: 60, 'aria-label': t('Workspace name') })
    const picker = h('input', { type: 'file', accept: 'image/svg+xml,image/png,image/webp,image/jpeg', onchange: upload, hidden: true })
    return { editor: { dirty: () => css.value !== savedText, save }, ...settingsPage('appearance',
      h('h1', {}, t('Appearance')),
      h('section', { class: 'setting' }, h('h2', {}, t('Name')), h('div', { class: 'inline' }, name, button(t('Save name'), attempt(async () => { await saveWorkspace({ name: name.value.trim() }, 'Rename workspace'); refresh(); toast(t('Name saved')) })))),
      h('section', { class: 'setting' }, h('h2', {}, t('Logo')), h('p', {}, t('SVG, PNG, WebP or JPEG. The image is saved in the workspace and set through the --logo variable.')), h('div', { class: 'inline' }, h('span', { class: 'logo sample' }), button(t('Upload logo'), () => picker.click()), picker)),
      h('section', { class: 'setting' }, h('h2', {}, 'CSS'), h('p', {}, t('Changes show immediately for you and apply to everyone when you save.'), ' ', h('a', { href: '#/design' }, t('See every variable'))), css,
        h('div', { class: 'inline end' }, button(t('Discard'), () => { css.value = savedText; refreshTheme() }), button(t('Save theme'), save, { class: 'primary' })))) }
  },

  layout() {
    const select = (value, options, set) => h('select', { onchange: (e) => { set(e.target.value); render() }, value: undefined }, Object.entries(options).map(([id, label]) => h('option', { value: id, selected: id === value }, label)))
    const where = (panel) => Object.keys(DOCK_LABELS).find((d) => state.layout[d].includes(panel))
    const names = { left: t('Left'), right: t('Right'), bottom: t('Bottom'), hidden: t('Hidden') }
    return settingsPage('layout',
      h('h1', {}, t('Layout')),
      h('p', {}, t('Your layout is kept in this browser. You can also drag a panel by its title.')),
      h('section', { class: 'setting' }, h('h2', {}, t('Panels')), Object.entries(PANELS).map(([panel, label]) => field(t(label), select(where(panel), Object.fromEntries(Object.entries(names).filter(([d]) => allows(panel, d))), (to) => setLayout(move(state.layout, panel, to)))))),
      h('section', { class: 'setting' }, h('h2', {}, t('Reading')),
        field(t('Text width'), select(state.layout.width, { normal: t('Normal'), wide: t('Wide') }, (width) => setLayout({ ...state.layout, width }))),
        field(t('Language'), select(language, LANGUAGES, (code) => { localStorage.setItem('informer.language', code); location.reload() })),
        field(t('Density'), select(state.layout.density, { compact: t('Compact'), relaxed: t('Relaxed') }, (density) => setLayout({ ...state.layout, density })))),
      h('div', { class: 'inline end' },
        button(t('Use the shared layout'), () => { setLayout(state.workspace.layout); localStorage.removeItem('informer.layout'); render() }),
        can('admin') && button(t('Save for everyone'), attempt(async () => { await saveWorkspace({ layout: state.layout }, 'Update shared layout'); toast(t('Shared layout saved')) }), { class: 'primary' })))
  },

  data() {
    const name = state.workspace.name || 'Informer'
    const download = attempt(async () => {
      saveFile(new Blob([JSON.stringify(await get('/api/export'), null, 1)], { type: 'application/json' }), `informer-${new Date().toISOString().slice(0, 10)}.json`)
    })
    const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: attempt(async () => {
      const file = picker.files[0]
      picker.value = ''
      if (!file) return
      let data
      try { data = JSON.parse(await file.text()) } catch { throw new Error(t('This is not an Informer export')) }
      dialog({
        title: t`Import ${file.name}`, action: t('Import'),
        body: [
          h('p', {}, t('The import becomes one new version on main, so you can compare it and go back. Whether the site is published does not change.')),
          field(t('Documents that are here now'), h('select', { name: 'mode' }, h('option', { value: 'merge' }, t('Keep them, and overwrite those with the same name')), h('option', { value: 'replace' }, t('Remove all that are not in the file')))),
        ],
        submit: async ({ mode }) => {
          const { files } = await api('POST', '/api/import', { mode, data })
          await reload()
          refreshTheme()
          go('#/tree')
          toast(plural(files, 'Imported {n} file', 'Imported {n} files'))
        },
      })
    }) })
    const clear = () => dialog({
      title: t`Delete everything in ${name}?`, action: t('Delete everything'), danger: true,
      body: [
        h('p', {}, t('This deletes all documents, every version and branch, all comments and all agent tokens, for everyone. It cannot be undone. The server password, collaborators and sign-in methods stay the same.')),
        h('div', { class: 'inline' }, button(t('Export first'), download)),
        field(t`Type ${name} to confirm`, h('input', { name: 'name', required: true, autocomplete: 'off' })),
      ],
      submit: async (data) => {
        await api('POST', '/api/clear', data)
        location.assign('/')
      },
    })
    const forget = () => {
      for (const key of Object.keys(localStorage)) if (key.startsWith('informer.')) localStorage.removeItem(key)
      location.reload()
    }
    const browser = h('section', { class: 'setting' }, h('h2', {}, t('This browser')), h('p', {}, t('Forgets your layout, language, colors and closed folders. Documents are not touched.')), h('div', { class: 'inline' }, button(t('Reset this browser'), forget)))
    if (!can('admin')) return settingsPage('data', h('h1', {}, t('Data')), browser)
    return settingsPage('data',
      h('h1', {}, t('Data')),
      h('section', { class: 'setting' }, h('h2', {}, t('Export')), h('p', {}, t('One JSON file with the documents, images and settings on main. It leaves out history, branches, comments and agent tokens. To keep the history too, clone the workspace with git.')), h('div', { class: 'inline' }, button(t('Export'), download))),
      h('section', { class: 'setting' }, h('h2', {}, t('Import')), h('p', {}, t('Reads a file made with Export. You choose what happens to the documents that are here now.')), h('div', { class: 'inline' }, button(t('Choose file'), () => picker.click()), picker)),
      browser,
      h('section', { class: 'setting' }, h('h2', {}, t('Delete everything')), h('p', {}, t('Empties the workspace for everyone and starts again with the setup page.')), h('div', { class: 'inline' }, button(t('Delete everything'), clear, { class: 'danger' }))))
  },
}

/* ---------- design system ---------- */

function designSystem() {
  const swatches = (...names) => h('div', { class: 'swatches' }, names.map((name) => h('div', {}, h('span', { style: { background: `var(--${name})` } }), h('code', {}, `--${name}`))))
  const part = (title, text, ...body) => h('section', { class: 'setting' }, h('h2', {}, title), h('p', {}, text), body)
  const sample = [
    { sha: '1'.repeat(40), parents: ['2'.repeat(40), '3'.repeat(40)], author: 'Ada', email: '', date: Date.now() / 1000, subject: t('A merge is hollow') },
    { sha: '3'.repeat(40), parents: ['4'.repeat(40)], author: 'Claude', email: 'x@agents.informer.local', date: Date.now() / 1000 - 3600, subject: t('An agent is square') },
    { sha: '2'.repeat(40), parents: ['4'.repeat(40)], author: 'Ada', email: '', date: Date.now() / 1000 - 7200, subject: t('A person is round') },
    { sha: '4'.repeat(40), parents: [], author: 'Ada', email: '', date: Date.now() / 1000 - 9000, subject: t('The first version') },
  ]
  const tree = graph({ commits: sample, trunk: sample[0].sha })
  tree.inert = true
  return h('div', { class: 'column design' },
    h('h1', {}, t('Design system')),
    h('p', {}, t('Quiet surfaces, small type and one strong color. The accent marks main, links and the primary action. Every value below is a CSS variable you can set in Settings.'), ' ', h('a', { href: '#/settings/appearance' }, t('Appearance'))),
    part(t('Surfaces'), t('From back to front. Each has a light and a dark value through light-dark().'), swatches('bg', 'surface', 'raised', 'bar', 'panel', 'hover', 'selected', 'border', 'border-strong')),
    part(t('Text'), t('Three strengths: content, support, and incidental'), swatches('text', 'text-2', 'text-3')),
    part(t('Meaning'), t('Accent for main, links and the primary action. Added and removed only appear in differences.'), swatches('accent', 'accent-fill', 'on-accent', 'accent-soft', 'added', 'added-soft', 'removed', 'removed-soft', 'warning-soft')),
    part(t('Version tree'), t('Shape says who, color says which lane'), swatches('lane-0', 'lane-1', 'lane-2', 'lane-3', 'lane-4', 'lane-5'), tree),
    part(t('Type'), t('Set the families with --font, --font-doc and --font-code'), h('div', { class: 'type' }, [['xl', t('Document title')], ['lg', t('Section heading')], ['md', t('Document text')], ['sm', t('Interface text')], ['xs', t('Dates and hints')]].map(([size, label]) => h('div', { style: { 'font-size': `var(--text-${size})` } }, label, h('code', {}, `--text-${size}`))))),
    part(t('Space and shape'), t('Steps --s1 to --s6 (4, 8, 12, 16, 24, 40). Rows use --row, buttons and fields --control. Corners use --radius-s, --radius and --radius-l. Text width is --measure. Movement uses --ease, --quick and --enter.'), h('div', { class: 'steps' }, [1, 2, 3, 4, 5, 6].map((n) => h('span', { style: { width: `var(--s${n})`, height: `var(--s${n})` } })))),
    part(t('Brand'), t('Use --logo, --logo-width and --logo-height. Hide the name with .brand-name { display: none }.'), h('span', { class: 'logo sample' })),
    part(t('Document blocks'), t('What the editor inserts. The text is ordinary Markdown.'), renderMarkdown(Object.values(SNIPPETS).join('\n'), 'index.md', MAIN)),
    part(t('Buttons'), t('One primary button per view'), h('div', { class: 'inline' }, button(t('Primary'), null, { class: 'primary' }), button(t('Default')), button(t('Quiet'), null, { class: 'quiet' }), button(t('Delete'), null, { class: 'danger' }), button(t('Disabled'), null, { disabled: true }), iconButton('edit', t('Icon button')))),
    part(t('Fields'), t('A label above, a hint below'), field(t('Label'), h('input', { placeholder: t('Placeholder') }), t('Hint')), field(t('Choice'), h('select', {}, h('option', {}, t('Option'))))),
    part(t('Notices and tags'), t('Say what happened and what to do next'), h('div', { class: 'notice' }, t('You are reading an older version')), h('div', { class: 'notice warn' }, t`${MAIN} changed the same lines`), h('div', { class: 'inline' }, h('span', { class: 'tag' }, t('New')), h('span', { class: 'count' }, '3'), h('kbd', {}, 'Ctrl K'))))
}

/* ---------- palette ---------- */

function openPalette() {
  if (document.querySelector('.palette')) return
  const actions = [
    ...(!can('contributor') || isVersion(state.ref) ? [] : [{ label: t('New document'), icon: 'plus', run: newDocument }]),
    ...(can('contributor') ? [{ label: t('New branch'), icon: 'branch', run: () => newBranch(state.ref, state.route.path) }] : []),
    { label: t('Preview'), icon: 'eye', run: () => location.assign('/docs') },
    { label: t('Reviews'), icon: 'review', run: () => go('#/reviews') },
    { label: t('Version tree'), icon: 'branch', run: () => go('#/tree') },
    ...Object.entries(tabs()).map(([id, label]) => ({ label: t`Settings: ${label}`, icon: 'settings', run: () => go(`#/settings/${id}`) })),
    { label: t('Statistics'), icon: 'chart', run: () => go('#/statistics') },
    { label: t('Help'), icon: 'help', run: () => go('#/help') },
    { label: t('Tutorials'), icon: 'book', run: () => go('#/tutorials') },
    { label: t('Design system'), icon: 'swatch', run: () => go('#/design') },
    { label: t('About Informer'), icon: 'info', run: () => go('#/about') },
  ]
  let items = []
  let at = 0
  let query = 0
  const list = h('ul', { role: 'listbox', id: 'palette-list' })
  const choose = (item) => { el.close(); item?.run() }
  const draw = () => {
    list.replaceChildren(...items.map((item, i) => h('li', { role: 'option', id: `option-${i}`, 'aria-selected': String(i === at), onclick: () => choose(item), onpointermove: () => { if (at !== i) { at = i; draw() } } },
      icon(item.icon), h('span', { class: 'label' }, item.label), item.detail && h('span', { class: 'dim grow' }, item.detail))), ...(items.length ? [] : [h('li', { class: 'none' }, t('Nothing found'))]))
    input.setAttribute('aria-activedescendant', `option-${at}`)
    list.children[at]?.scrollIntoView({ block: 'nearest' })
  }
  const search = async () => {
    const mine = ++query
    const text = input.value.trim().toLowerCase()
    const matches = (item) => item.label.toLowerCase().includes(text)
    const docs = flatten(navTree(documents())).map((f) => ({ label: titleOf(f.path), detail: f.path, icon: 'doc', run: () => go(link.doc(f.path)) }))
    items = text ? [...docs.filter((d) => matches(d) || d.detail.includes(text)), ...actions.filter(matches)] : [...docs.slice(0, 6), ...actions]
    at = 0
    draw()
    if (text.length < 2) return
    await new Promise((done) => setTimeout(done, 120))
    if (mine !== query) return
    const hits = await get('/api/search', { ref: state.ref, q: text }).catch(() => [])
    if (mine !== query) return
    items = [...items, ...hits.filter((hit) => !hit.path.startsWith('.')).map((hit) => ({ label: hit.text, detail: titleOf(hit.path), icon: 'search', run: () => go(link.doc(hit.path)) }))]
    draw()
  }
  const input = h('input', {
    placeholder: t('Search documents or run a command'), 'aria-label': t('Search'), role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-list', autocomplete: 'off', oninput: search,
    onkeydown: (event) => {
      if (event.key === 'ArrowDown') at = Math.min(items.length - 1, at + 1)
      else if (event.key === 'ArrowUp') at = Math.max(0, at - 1)
      else if (event.key === 'Enter') { event.preventDefault(); return choose(items[at]) }
      else return
      event.preventDefault()
      draw()
    },
  })
  const el = h('dialog', { class: 'palette', 'aria-label': t('Search'), onclose: () => el.remove(), onclick: (event) => { if (event.target === el) el.close() } }, input, list)
  document.body.append(el)
  el.showModal()
  search()
}

/* ---------- start ---------- */

const identify = ({ workspace, password, providers, role, email, open, publicBranches }) => Object.assign(state, { workspace, password, providers, role, email, open, publicBranches })

async function reload() {
  await loadBranches()
  identify(await get('/api/me'))
  if (!isVersion(state.ref) && !state.branches.some((b) => b.name === state.ref)) state.ref = MAIN
  const { ref } = state
  const tree = await get('/api/tree', { ref })
  if (ref === state.ref) state.tree = tree // else another branch was opened meanwhile, with a tree of its own
}

function showLogin() {
  state.user = '' // stops polling, which would draw this form again while someone types
  const wanted = location.hash.startsWith('#/edit/')
  signForm('/api/login', t`Sign in to ${state.workspace.name || 'Informer'}`, t('Sign in'),
    !state.open && h('p', { class: 'notice' }, t('This Informer instance has been made private. Contact the administrator to get access.')),
    wanted && h('p', { class: 'dim' }, t('Sign in, so Informer can check whether you may change this document.')),
    field(t('Your name'), h('input', { name: 'name', required: true, autocomplete: 'username' }), t('Shown on the changes you make')),
    field(t('Password'), h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' })))
  app.firstChild.append(...[
    ...accountButtons({ back: location.hash }),
    state.open && h('a', { class: 'btn quiet', href: '/docs' }, t('Read without signing in')),
  ].filter(Boolean))
}

const accountButtons = (options) => state.providers.map(({ id, name }) => button(t`Continue with ${name}`, async () => {
  const error = app.querySelector('.form-error')
  error.textContent = ''
  try { location.assign((await api('POST', '/api/auth', { provider: id, ...options })).location) } catch (problem) { error.textContent = problem.message }
}))

// An invitation from an admin: whoever opens the link chooses a password or connects an account, and is signed in.
async function showJoin(token) {
  const { name, role, password } = await api('POST', '/api/join', { token })
  signForm('/api/join', t`Welcome, ${name}`, password && t('Save password and sign in'),
    h('p', { class: 'dim' }, t`You join ${state.workspace.name || 'Informer'} as: ${ROLE_NAMES[role]}`),
    password && [h('input', { type: 'hidden', name: 'token', value: token }),
    h('input', { type: 'text', value: name, autocomplete: 'username', readonly: true, hidden: true }), // for password managers
    field(t('Choose a password'), h('input', { name: 'password', type: 'password', required: true, minlength: 12, autocomplete: 'new-password' }), t`Use ${12} characters or more`)])
  app.firstChild.append(...accountButtons({ invite: token }))
}

function signForm(path, title, action, ...fields) {
  document.documentElement.classList.remove('loading')
  const error = h('p', { class: 'form-error', role: 'alert' })
  app.replaceChildren(h('form', {
    class: 'login',
    onsubmit: async (event) => {
      event.preventDefault()
      error.textContent = ''
      try {
        await api('POST', path, Object.fromEntries(new FormData(event.target)))
        if (path === '/api/join') history.replaceState(null, '', '/')
        location.reload()
      } catch (problem) {
        error.textContent = problem.message
      }
    },
  }, h('span', { class: 'logo sample' }), h('h1', {}, title), fields, error, action && h('button', { class: 'btn primary' }, action)))
}

// Agents and other people change branches while the page is open.
async function poll() {
  if (document.hidden || !state.user || document.querySelector('dialog, .menu, .drop-zones')) return
  const before = JSON.stringify(state.branches.map((b) => [b.name, b.sha]))
  try {
    const branches = await get('/api/branches')
    if (JSON.stringify(branches.map((b) => [b.name, b.sha])) === before) return
    await reload()
    if (['doc', 'reviews', 'tree'].includes(state.route.view)) {
      const scroll = app.querySelector('.page')?.scrollTop
      await render()
      app.querySelector('.page').scrollTop = scroll
    }
  } catch { /* offline: the next round tries again */ }
}

addEventListener('hashchange', () => (location.hash.startsWith('#/join/') ? location.reload() : navigate()))
addEventListener('beforeunload', (event) => { if (state.editor?.dirty()) event.preventDefault() })
addEventListener('keydown', (event) => {
  if (!state.user) return
  const mod = event.ctrlKey || event.metaKey
  if (mod && event.key.toLowerCase() === 'k') { event.preventDefault(); return openPalette() }
  if (document.querySelector('dialog')) return
  if (mod && event.key.toLowerCase() === 's' && state.editor) { event.preventDefault(); return state.editor.save() }
  if (mod || event.altKey || event.target.closest('input, textarea, select, .menu')) return
  if (event.key === '[') toggleLeft()
  else if (event.key === ']') toggleRight()
  else if (event.key.toLowerCase() === 'e' && can('contributor') && state.route.view === 'doc' && !isVersion(state.ref)) { event.preventDefault(); go(link.edit(state.route.path)) }
})

try {
  const me = await get('/api/me')
  identify(me)
  if (location.hash.startsWith('#/join/')) await showJoin(location.hash.slice(7))
  else if (!me.user && me.open && location.hash.length < 3) location.replace('/docs') // visitors read, the button there leads back here
  else if (!me.user) showLogin()
  else {
    state.user = me.user
    let own = null
    try { own = JSON.parse(localStorage.getItem('informer.layout')) } catch { /* damaged: use the shared layout */ }
    state.layout = normalize(own ?? me.workspace.layout)
    await reload()
    if (can('admin') && state.workspace.setup === true && location.hash.length < 3) redirect('#/setup')
    shownHash = location.hash
    await render()
    setInterval(poll, 5000)
    // The server asks GitHub at most once a day, and never while the setting is off. A failure stays quiet here; the button in About shows it.
    get('/api/update').then((update) => { if (update) { state.update = update; app.querySelector('.nav-foot')?.replaceChildren(userMenu()) } }, () => {})
  }
} catch (error) {
  console.error(error)
  document.documentElement.classList.remove('loading')
  document.querySelector('.offline')?.remove() // nothing tries again here, the button does
  if (error.status === 410) app.replaceChildren(emptyState(t('This link does not work'), error.message, h('a', { class: 'btn', href: '/' }, t('Open Informer'))))
  else if (!error.signedOut) app.replaceChildren(emptyState(t('Informer did not start'), error.message, button(t('Try again'), () => location.reload())))
}

// Anything that nothing else handled. The page stays as it is, so text in an editor is not lost.
for (const type of ['error', 'unhandledrejection']) addEventListener(type, (event) => {
  const error = event.reason ?? event.error
  if (!error || !app.querySelector('.shell')) return
  rememberError(error, state.route.view)
  toast(t('Something went wrong. What you see is still here. If it happens again, report a bug from About Informer.'), 'error')
})
