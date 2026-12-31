// The published site: plain HTML pages for readers and search engines, without signing in.
// main is off until workspace.json has "public": true. Other branches have their pages at /docs/+name, each off until made public.
import { readFileSync } from 'node:fs'
import { LANGUAGES, pickLanguage, translator } from '../public/i18n.js'
import { normalize } from '../public/layout.js'
import { cssOf, fillPage, imageAddress, normalizeLook, normalizeSidebar, pageOf, slotsOf } from '../public/look.js'
import { esc, findFile } from '../public/markdown.js'
import { flatten, isDoc, isIndex, labelOf, navTree, titleOf } from '../public/nav.js'
import { ICONS } from '../public/ui.js'
import { publicHtml, publicPage } from './content.js'
import { HttpError, MAIN } from './git.js'

const PAGES = 200 // how many pages of a version stay in memory
const VERSION = /^[\w][\w.-]{0,39}$/
const NOTICE = '<!-- notice -->' // where the note of an unpublished site goes
const TEXT = 'text/plain; charset=utf-8'
const encode = (path) => path.split('/').map(encodeURIComponent).join('/')
const icon = (name) => `<svg viewBox="0 0 16 16" class="icon" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`

// workspace.json can be edited by hand or by an agent, so keep only what has the right shape.
const entries = (value) => Object.entries(value && typeof value === 'object' ? value : {}).filter(([, v]) => typeof v === 'string')
export const versionsOf = (config) => entries(config.versions).filter(([name, sha]) => VERSION.test(name) && /^[0-9a-f]{40}$/.test(sha))

const translators = Object.fromEntries(Object.keys(LANGUAGES).map((code) => [code, translator(code, code === 'en' ? {} : JSON.parse(readFileSync(new URL(`../public/languages/${code}.json`, import.meta.url))))]))

// `without` are parts of the page that never show, such as search in a copy that has no server.
export function createSite(repo, workspace, shared, { without = [] } = {}) {
  let config = {}
  let language = 'en'
  let { t, plural } = translators.en
  let look = normalizeLook({}, normalize())
  let own = { page: '', home: '' } // page templates, already safe
  let open = [] // the public branches
  let read // the version of main and the public branches that the settings were read with
  let shown // the settings the kept pages were made with
  let editions = new Map() // version id to { files, order, pages }
  const tips = new Map() // branch to the version id its pages were made from

  async function current() {
    const sha = await repo.resolve(MAIN)
    open = await shared.list()
    const key = JSON.stringify([sha, open])
    if (key !== read) {
      const [saved, preview, ...pages] = await Promise.all([
        workspace(sha), repo.read(sha, '.informer/preview.json').then((f) => JSON.parse(f.content)).catch(() => ({})),
        ...['', '-home'].map((kind) => repo.read(sha, `.informer/preview${kind}.html`).then((f) => f.content, () => '')),
      ])
      // All at once: requests that read different versions at the same time must not mix them.
      read = key
      config = saved
      look = normalizeLook(preview, normalize(config.layout))
      look.hide = [...look.hide, ...without]
      own = templates(...pages)
      language = pickLanguage([config.language])
      ;({ t, plural } = translators[language])
      const settings = JSON.stringify([config, look, own, open])
      if (settings !== shown) editions.clear()
      shown = settings
      const keep = new Set([sha, ...versionsOf(config).map(([, v]) => v)])
      editions = new Map([...editions].filter(([id]) => keep.has(id)))
    }
    return sha
  }

  const hidden = () => (config.public === true || open.length
    ? new HttpError(404, 'Nothing is published here')
    : new HttpError(404, 'This Informer instance has been made private. Contact the administrator to get access.'))
  const branchOf = (base) => (base.startsWith('/docs/+') ? decodeURIComponent(base.slice(7)) : undefined)

  // Without a place for the document every page would look the same, so such a template counts as none. A start page may go without.
  const templates = (page, home) => ({ page: slotsOf(page).includes('content') ? publicPage(page) : '', home: home.trim() && publicPage(home) })

  async function edition(sha) {
    if (!editions.has(sha)) {
      const files = await repo.tree(sha)
      const nav = navTree(files.filter((f) => isDoc(f) && !f.draft))
      const order = flatten(nav)
      editions.set(sha, { nav, order, docs: new Set(order.map((f) => f.path)), pages: new Map() })
    }
    return editions.get(sha)
  }

  // Without the names that findFile adds, unless `docs` has another document at that shorter address.
  const address = (base, path, docs) => {
    const full = path.replace(/\.md$/, '')
    const short = full.replace(/(^|\/)(index|README)$/, '')
    return `${base}/${encode(findFile(docs, short) === path ? short : full)}`.replace(/\/$/, '')
  }

  // `draft` is a look that is not saved yet. Its page has no style sheet for it: the settings page adds one.
  function shell({ base, version, nav, path, home, title, description = '', article, outline = '', copy = '', updated = '', pager = '', index = true, draft }) {
    const now = draft?.look ?? look
    const docs = new Set(flatten(nav).map((f) => f.path))
    const pages = draft?.pages ?? own
    const has = (part) => !now.hide.includes(part)
    const name = now.name || config.name || 'Informer'
    // Links and title of the app's sidebar are for people who sign in, so the site only shows its own.
    const { icons = normalizeSidebar(config.sidebar).icons, folders = normalizeSidebar(config.sidebar).folders, links: ownLinks = [], title: ownTitle = '', items: order = [] } = now.sidebar
    const sign = (e, fallback) => (icons !== false && Object.hasOwn(ICONS, e.icon ?? '') ? icon(e.icon) : icons && fallback ? icon(fallback) : '')
    const list = (items) => `<ul class="tree">${items.map((e) => (e.items
      ? `<li><details${folders !== 'closed' || path?.startsWith(e.path) ? ' open' : ''}><summary class="nav-item">${icon('chevron')}${sign(e)}<span class="grow">${esc(e.label)}</span></summary>${list(e.items)}</details></li>`
      : `<li><a class="nav-item" href="${esc(address(base, e.path, docs))}"${e.path === path ? ' aria-current="page"' : ''}>${sign(e, 'doc')}<span class="grow">${esc(labelOf(e))}</span></a></li>`)).join('')}</ul>`
    const versions = versionsOf(config)
    const branch = branchOf(base)
    const main = config.public === true || !branch // whether links to main and its versions lead anywhere
    const search = has('search') ? `<form class="site-search" role="search" action="${esc(base)}"><input name="q" type="search" placeholder="${t('Search')}" aria-label="${t('Search documents')}"></form>` : ''
    const links = (attributes) => now.links.map(({ text, url }) => `<a${attributes} href="${esc(url)}">${esc(text)}</a>`).join('')
    const template = (home && pages.home) || pages.page || pageOf(now)
    const notice = `${version ? `<div class="notice"><span class="grow">${t`You are reading version ${esc(version)}`}</span><a class="btn" href="/docs">${t('Latest version')}</a></div>` : ''}${branch ? `<div class="notice"><span class="grow">${t`You are reading the branch ${esc(branch)}`}</span>${main ? `<a class="btn" href="/docs">${t('Latest version')}</a>` : ''}</div>` : ''}${NOTICE}`
    const body = fillPage(template, {
      name: esc(name), home: esc(base), title: esc(title), description: esc(description), version: esc(version ?? ''),
      notice, content: article, updated, pager, copy,
      logo: `<a class="brand" href="${esc(base)}" aria-label="${esc(name)}"><span class="logo"></span>${now.showName ? `<span class="brand-name">${esc(name)}</span>` : ''}</a>`,
      documents: ((parts) => (order.indexOf('links') > order.indexOf('documents') ? parts.reverse() : parts).join(''))([
        ownLinks.length ? `<nav class="nav-group" aria-label="${t('Links')}">${ownLinks.map(({ text, url }) => `<a class="nav-item" href="${esc(url)}"><span class="grow">${esc(text)}</span></a>`).join('')}</nav>` : '',
        `${ownTitle && `<div class="nav-title">${esc(ownTitle)}</div>`}<nav aria-label="${t('Documents')}">${list(nav)}</nav>`,
      ]),
      outline: outline && `<section class="panel panel-outline"><header class="panel-head"><h2>${t('On this page')}</h2></header><div class="panel-body">${outline}</div></section>`,
      search, 'phone-search': search && `<div class="narrow-only">${search}</div>`,
      links: now.links.length ? `<nav class="bar-links" aria-label="${t('Links')}">${links('')}</nav>` : '',
      'phone-links': now.links.length ? `<nav class="narrow-only" aria-label="${t('Links')}">${links(' class="nav-item"')}</nav>` : '',
      versions: (main && versions.length) || open.length ? `<details class="versions"><summary class="nav-item">${icon('branch')}<span class="grow">${esc(version ?? branch ?? t('Latest'))}</span>${icon('down')}</summary><ul>${[
        ...(main ? [[t('Latest'), '/docs'], ...versions.map(([v]) => [v, `/docs/@${v}`])] : []),
        ...open.map((b) => [b, `/docs/+${encodeURIComponent(b)}`]),
      ].map(([label, href]) => `<li><a class="nav-item" href="${esc(href)}">${esc(label)}</a></li>`).join('')}</ul></details>` : '',
      menu: `<button type="button" class="icon-btn nav-toggle" aria-label="${t('Show documents')}">${icon('left')}</button>`,
      mode: has('mode') ? `<button type="button" class="icon-btn mode-toggle" aria-label="${t('Switch between light and dark')}">${icon('mode')}</button>` : '',
      edit: has('edit') ? `<div class="nav-foot"><a class="nav-item" rel="nofollow" href="${esc(path && !version ? `/#/edit/${encodeURIComponent(branch ?? MAIN)}/${encode(path)}` : '/#/signin')}">${icon('edit')}<span class="grow">${path && !version ? t('Edit this page') : t('Sign in to edit')}</span></a></div>` : '',
      banner: now.banner && `<p class="banner">${esc(now.banner)}</p>`, footer: now.footer && `<footer class="site-footer">${esc(now.footer)}</footer>`,
    })
    return `<!doctype html>
<html lang="${language}" data-density="${now.density}" data-width="${now.textWidth}" data-look="${now.style}" data-mode="${now.mode}"${now.scheme !== 'workspace' || now.colors.panel ? ' data-colors' : ''}${has('mode') || now.mode === 'system' ? '' : ' data-fixed'}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title === name ? name : `${title} · ${name}`)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n<meta property="og:description" content="${esc(description)}">` : ''}
<meta property="og:title" content="${esc(title)}">
${index ? '' : '<meta name="robots" content="noindex">'}
${path ? `<link rel="alternate" type="text/markdown" href="${esc(`${base}/${encode(path)}`)}">` : ''}
${now.icon ? `<link rel="icon" href="${esc(imageAddress(now.icon))}">` : `<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">`}
<link rel="stylesheet" href="/vendor/geist/index.css">
<link rel="stylesheet" href="/vendor/geist-mono/index.css">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/app.css">
<link rel="stylesheet" href="/theme.css">
${draft ? '' : `<link rel="stylesheet" href="/preview.css">
<script src="/mode.js"></script>
<script type="module" src="/site.js"></script>`}
</head>
<body class="site" data-page="${esc(path ?? '')}"${home ? ' data-home' : ''}><div id="app">${slotsOf(template).includes('notice') ? '' : notice}${body}</div></body></html>`
  }

  async function render(sha, base, version, path, draft) {
    const book = await edition(sha)
    const kept = `${base}/${path}` // two versions can hold the same documents
    if (!draft && book.pages.has(kept)) return book.pages.get(kept)
    const [{ content }, changed] = await Promise.all([repo.read(sha, path), repo.lastChange(sha, path)])
    const paths = new Set((await repo.tree(sha)).map((f) => f.path))
    const branch = branchOf(base)
    const ref = version ? sha : branch ? encodeURIComponent(branch) : MAIN
    const html = publicHtml(content, path, {
      t,
      linkTo(target, anchor) {
        const found = findFile(book.docs, target)
        if (found) return `${address(base, found, book.docs)}${anchor ? `#${encodeURIComponent(anchor)}` : ''}`
        return paths.has(target) && !target.endsWith('.md') ? `/raw/${ref}/${encode(target)}` : ''
      },
      fileAt: (target) => `/raw/${ref}/${encode(target)}`,
    })
    const at = book.order.findIndex((f) => f.path === path)
    const near = (file, label, side) => (file ? `<a class="${side}" href="${esc(address(base, file.path, book.docs))}"><small>${label}</small>${esc(titleOf(file))}</a>` : '<span></span>')
    const headings = [...html.matchAll(/<h([23]) id="([^"]*)"[^>]*>([\s\S]*?)<\/h\1>/g)]
    const date = new Date(changed * 1000)
    const { hide } = draft?.look ?? look
    const updated = hide.includes('updated') ? '' : `<p class="dim">${t('Last updated')} <time datetime="${date.toISOString()}">${date.toLocaleDateString(language, { dateStyle: 'long', timeZone: 'UTC' })}</time></p>`
    const pager = hide.includes('pager') ? '' : `<nav class="pager" aria-label="${t('Next and previous')}">${near(book.order[at - 1], t('Previous'), 'before')}${near(book.order[at + 1], t('Next'), 'after')}</nav>`
    const page = shell({
      draft, base, version, nav: book.nav, path, home: at === 0, title: titleOf(book.order[at]), description: book.order[at].description, index: !version && !branch,
      updated, pager, copy: hide.includes('copy') ? '' : `<a class="btn quiet copy-page" href="${esc(`${base}/${encode(path)}`)}">${t('Copy as Markdown')}</a>`,
      article: `<article class="doc">${html}</article>`,
      outline: headings.length ? `<ul class="outline">${headings.map(([, level, id, text]) => `<li class="h${level}"><a href="#${id}">${text.replace(/<[^>]*>/g, '')}</a></li>`).join('')}</ul>` : '',
    })
    if (!draft) {
      if (book.pages.size >= PAGES) book.pages.delete(book.pages.keys().next().value)
      book.pages.set(kept, page)
    }
    return page
  }

  async function searchPage(sha, base, version, query) {
    const book = await edition(sha)
    const titles = new Map(book.order.map((f) => [f.path, f]))
    const hits = Map.groupBy(await repo.search(sha, query.slice(0, 200), (path) => titles.has(path)), (h) => h.path)
    for (const f of book.order) if (!hits.has(f.path) && titleOf(f).toLowerCase().includes(query.trim().toLowerCase())) hits.set(f.path, [])
    const article = `<article class="doc"><h1>${t('Search')}</h1><p>${hits.size ? plural(hits.size, '{n} document mentions', '{n} documents mention') : t('No document mentions')} “${esc(query)}”</p>${[...hits].map(([path, lines]) =>
      `<h2><a href="${esc(address(base, path, book.docs))}">${esc(titleOf(titles.get(path)))}</a></h2>${lines.slice(0, 2).map((l) => `<p>${esc(l.text)}</p>`).join('')}`).join('')}</article>`
    return shell({ base, version, nav: book.nav, title: t('Search'), article, index: false })
  }

  return {
    // An error for someone who opened an address in a browser.
    async problem(text, values = []) {
      await current().catch(() => {}) // may be what failed; the last known language is good enough
      const live = config.public === true || open.length > 0
      return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(t(text, ...values))}</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/vendor/geist/index.css">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/app.css">
<link rel="stylesheet" href="/theme.css">
${live ? '<link rel="stylesheet" href="/preview.css">' : ''}
<script src="/mode.js"></script>
</head>
<body><div id="app"><main class="empty"><h1>${esc(t(text, ...values))}</h1>${live ? `<a class="btn" href="/docs">${t('Open the documents')}</a>` : `<a class="btn" href="/">${t('Open Informer')}</a>`}</main></div></body></html>`
    },

    // The style sheet of the site: the options, then the free CSS, which wins.
    async css() {
      await current()
      return cssOf(look) + await repo.read(MAIN, '.informer/preview.css').then((f) => f.content, () => '')
    },

    // The start page, or with `other` another document, with a look that is not saved yet. For the settings page.
    async draft({ look: input, page = '', home = '', other }) {
      const sha = await current()
      const draft = { look: normalizeLook(input, normalize(config.layout)), pages: templates(String(page), String(home)) }
      const { order, nav } = await edition(sha)
      const { path } = (other && order[1]) || order[0] || {}
      const html = path ? await render(sha, '/docs', undefined, path, draft) : shell({ draft, base: '/docs', nav, title: t('Documents'), article: '' })
      return { html, css: cssOf(draft.look) }
    },

    // Where a visitor can enter, the start page first. The other pages are linked from these. Empty while nothing is public.
    async entrances() {
      await current()
      const live = config.public === true
      const branches = open.map((b) => `/docs/+${encodeURIComponent(b)}`)
      if (!live && !branches.length) return []
      return [
        ...(live ? ['/docs', '/llms.txt', '/llms-full.txt', '/sitemap.xml', ...versionsOf(config).map(([name]) => `/docs/@${name}`)] : []), ...branches, ...(live ? [] : ['/docs']),
        ...(live ? entries(config.redirects).map(([from]) => new URL(`/docs/${encode(from.replace(/\.md$/, ''))}`, 'http://x').pathname) : []),
        '/robots.txt', ...(language === 'en' ? [] : [`/languages/${language}.json`]),
      ]
    },

    // Whether files of this branch or version may be shown to people who are not signed in.
    async shows(ref) {
      await current()
      if (ref === MAIN) return config.public === true
      return open.includes(ref) || (config.public === true && versionsOf(config).some(([, sha]) => sha === ref))
    },

    // The response for a published address, or null if the address is not part of the site.
    // What is not public yet can be previewed by people who signed in.
    async page(url, origin, { preview = false } = {}) {
      const special = ['/llms.txt', '/llms-full.txt', '/sitemap.xml', '/robots.txt'].includes(url.pathname)
      if (!special && !/^\/docs(\/|$)/.test(url.pathname)) return null
      const latest = await current()
      const live = config.public === true
      if (url.pathname === '/robots.txt') return { type: TEXT, body: live ? `User-agent: *\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n' }
      const branch = /^\/docs\/\+([^/]+)/.exec(url.pathname)?.[1]
      const name = branch && decodeURIComponent(branch)
      const seen = name ? open.includes(name) : live
      if (!seen && (special || !preview)) {
        // With main private, the address of the site leads to a public branch.
        const [first] = open
        if (!preview && first && /^\/docs\/?$/.test(url.pathname)) return { status: 302, headers: { location: `/docs/+${encodeURIComponent(first)}` } }
        throw hidden()
      }

      if (special) {
        const { order, docs } = await edition(latest)
        const full = (path) => `${origin}${address('/docs', path, docs)}`
        if (url.pathname === '/sitemap.xml') return { type: 'application/xml', body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${order.map((f) => `<url><loc>${esc(full(f.path))}</loc></url>`).join('\n')}\n</urlset>\n` }
        const head = `# ${config.name || 'Informer'}\n\n${config.description ? `> ${config.description}\n\n` : ''}`
        if (url.pathname === '/llms.txt') return { type: TEXT, body: `${head}## Documents\n\n${order.map((f) => `- [${titleOf(f)}](${origin}/docs/${encode(f.path)})${f.description ? `: ${f.description}` : ''}`).join('\n')}\n` }
        const texts = await repo.contents(order.map((f) => f.sha))
        return { type: TEXT, body: `${head}${order.map((f) => `<!-- ${full(f.path)} -->\n\n${texts.get(f.sha).trim()}\n`).join('\n')}` }
      }

      const page = await answer(url, latest)
      if (seen && !(preview && name)) return page
      const headers = { ...page.headers, 'cache-control': 'private, no-store' }
      if (page.type || !page.body) return { ...page, headers }
      const why = seen ? '' : name ? t('A preview. Only people who signed in can see it until this branch is public.') : t('A preview. Only people who signed in can see it until the site is published.')
      const diff = name && name !== MAIN ? `<a class="btn" href="/#/review/${encodeURIComponent(name)}">${t('Show changes')}</a>` : ''
      return { ...page, body: page.body.replace(NOTICE, `<div class="notice"><span class="grow">${why}</span>${diff}</div>`), headers }
    },
  }

  async function answer(url, latest) {
    // Decoded after the match: "/@" starts a version, "/%40" a document whose name begins with it.
    // "/+" starts a branch in the same way.
    const [version, branch, rest] = /^\/docs(?:\/@([^/]+)|\/\+([^/]+))?\/?(.*?)\/?$/.exec(url.pathname).slice(1).map((part) => part && decodeURIComponent(part))
    let sha = version ? versionsOf(config).find(([name]) => name === version)?.[1] : latest
    const base = version ? `/docs/@${version}` : branch ? `/docs/+${encodeURIComponent(branch)}` : '/docs'
    if (branch) {
      sha = await repo.resolve(branch).catch((error) => { throw error.status === 404 ? hidden() : error })
      if (tips.get(branch) !== sha) editions.delete(tips.get(branch)) // or every push would leave pages behind
      tips.set(branch, sha)
    }
    if (sha) {
      const book = await edition(sha)
      if (!rest && url.searchParams.get('q')) return { body: await searchPage(sha, base, version, url.searchParams.get('q')) }
      if (book.docs.has(rest)) return { type: 'text/markdown; charset=utf-8', body: (await repo.read(sha, rest)).content }
      const path = findFile(book.docs, rest) ?? (rest ? undefined : book.order[0]?.path)
      if (path) return { body: await render(sha, base, version, path) }
      const moved = !version && !branch && entries(config.redirects).find(([from]) => from.replace(/\.md$/, '') === rest.replace(/\.md$/, ''))?.[1]
      const target = moved && findFile(book.docs, moved)
      if (target) return { status: 301, headers: { location: rest.endsWith('.md') ? `/docs/${encode(target)}` : address('/docs', target, book.docs) } }
    }
    // Of the branch, as the list of main may be private.
    const { nav } = await edition(branch ? sha : latest)
    return { status: 404, body: shell({ base: branch ? base : '/docs', nav, title: t('Not found'), index: false, article: `<article class="doc"><h1>${t('Not found')}</h1><p>${look.hide.includes('search') ? t('This page was moved or never existed. Pick a document from the list.') : t('This page was moved or never existed. Search, or pick a document from the list.')}</p></article>` }) }
  }
}
