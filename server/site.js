// The published site: plain HTML pages of main, for readers and search engines, without signing in.
// It is off until workspace.json has "public": true.
import { readFileSync } from 'node:fs'
import { LANGUAGES, pickLanguage, translator } from '../public/i18n.js'
import { normalize } from '../public/layout.js'
import { esc, findFile } from '../public/markdown.js'
import { flatten, isDoc, isIndex, navTree, titleOf } from '../public/nav.js'
import { ICONS } from '../public/ui.js'
import { publicHtml } from './content.js'
import { HttpError, MAIN } from './git.js'

const VERSION = /^[\w][\w.-]{0,39}$/
const TEXT = 'text/plain; charset=utf-8'
const encode = (path) => path.split('/').map(encodeURIComponent).join('/')
const icon = (name) => `<svg viewBox="0 0 16 16" class="icon" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`

// workspace.json can be edited by hand or by an agent, so keep only what has the right shape.
const entries = (value) => Object.entries(value && typeof value === 'object' ? value : {}).filter(([, v]) => typeof v === 'string')
export const versionsOf = (config) => entries(config.versions).filter(([name, sha]) => VERSION.test(name) && /^[0-9a-f]{40}$/.test(sha))

const translators = Object.fromEntries(Object.keys(LANGUAGES).map((code) => [code, translator(code, code === 'en' ? {} : JSON.parse(readFileSync(new URL(`../public/languages/${code}.json`, import.meta.url))))]))

export function createSite(repo, workspace) {
  let config = {}
  let language = 'en'
  let { t, plural } = translators.en
  let configSha
  let editions = new Map() // version id to { files, order, pages }

  async function current() {
    const sha = await repo.resolve(MAIN)
    if (sha !== configSha) {
      config = await workspace()
      configSha = sha
      if (language !== pickLanguage([config.language])) {
        language = pickLanguage([config.language])
        ;({ t, plural } = translators[language])
        editions.clear() // their pages were made in the other language
      }
      const keep = new Set([sha, ...versionsOf(config).map(([, v]) => v)])
      editions = new Map([...editions].filter(([id]) => keep.has(id)))
    }
    return sha
  }

  async function edition(sha) {
    if (!editions.has(sha)) {
      const files = await repo.tree(sha)
      const nav = navTree(files.filter((f) => isDoc(f) && !f.draft))
      const order = flatten(nav)
      editions.set(sha, { nav, order, docs: new Set(order.map((f) => f.path)), pages: new Map() })
    }
    return editions.get(sha)
  }

  const address = (base, path) => `${base}/${encode(path.replace(/\.md$/, ''))}`.replace(/\/(index|README)$/i, '')

  function shell({ base, version, nav, path, title, description, article, outline = '', actions = '', index = true }) {
    const name = config.name || 'Informer'
    const list = (items) => `<ul class="tree">${items.map((e) => (e.items
      ? `<li><details open><summary class="nav-item">${icon('chevron')}<span class="grow">${esc(e.label)}</span></summary>${list(e.items)}</details></li>`
      : `<li><a class="nav-item" href="${esc(address(base, e.path))}"${e.path === path ? ' aria-current="page"' : ''}><span class="grow">${esc(titleOf(e))}</span></a></li>`)).join('')}</ul>`
    const versions = versionsOf(config)
    const panels = {
      docs: `<section class="panel panel-docs"><header class="panel-head"><a class="brand" href="${esc(base)}"><span class="logo"></span><span class="brand-name">${esc(name)}</span></a></header>
<div class="panel-body"><form class="site-search" role="search" action="${esc(base)}"><input name="q" type="search" placeholder="${t('Search')}" aria-label="${t('Search documents')}"></form>
${versions.length ? `<details class="versions"><summary class="nav-item">${icon('branch')}<span class="grow">${esc(version ?? t('Latest'))}</span>${icon('down')}</summary><ul><li><a class="nav-item" href="/docs">${t('Latest')}</a></li>${versions.map(([v]) => `<li><a class="nav-item" href="/docs/@${esc(v)}">${esc(v)}</a></li>`).join('')}</ul></details>` : ''}
<nav aria-label="${t('Documents')}">${list(nav)}</nav>
<div class="nav-foot"><a class="nav-item" rel="nofollow" href="${esc(path && !version ? `/#/edit/${MAIN}/${encode(path)}` : '/#/signin')}">${icon('edit')}<span class="grow">${path && !version ? t('Edit this page') : t('Sign in to edit')}</span></a></div></div></section>`,
      outline: outline && `<section class="panel panel-outline"><header class="panel-head"><h2>${t('On this page')}</h2></header><div class="panel-body">${outline}</div></section>`,
    }
    const layout = normalize(config.layout)
    const dock = (side) => {
      const inside = layout[side].map((p) => panels[p]).filter(Boolean)
      return inside.length ? `<aside class="dock dock-${side}${layout[side].includes('docs') ? ' has-docs' : ''}" id="dock-${side}">${inside.join('')}</aside>` : ''
    }
    return `<!doctype html>
<html lang="${language}" data-density="${layout.density}" data-width="${layout.width}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title === name ? name : `${title} · ${name}`)}</title>
${description ? `<meta name="description" content="${esc(description)}">\n<meta property="og:description" content="${esc(description)}">` : ''}
<meta property="og:title" content="${esc(title)}">
${index ? '' : '<meta name="robots" content="noindex">'}
${path ? `<link rel="alternate" type="text/markdown" href="${esc(`${base}/${encode(path)}`)}">` : ''}
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/vendor/geist/index.css">
<link rel="stylesheet" href="/vendor/geist-mono/index.css">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/app.css">
<link rel="stylesheet" href="/theme.css">
<script src="/mode.js"></script>
<script type="module" src="/site.js"></script>
</head>
<body class="site"><div id="app"><div class="shell">${dock('left')}
<main class="center"><header class="bar"><button type="button" class="icon-btn nav-toggle" aria-label="${t('Show documents')}">${icon('left')}</button><div class="crumbs"><strong>${esc(title)}</strong></div><div class="bar-actions">${actions}<button type="button" class="icon-btn mode-toggle" aria-label="${t('Switch between light and dark')}">${icon('mode')}</button></div></header>
<div class="page" tabindex="-1">${version ? `<div class="notice"><span class="grow">${t`You are reading version ${esc(version)}`}</span><a class="btn" href="/docs">${t('Latest version')}</a></div>` : ''}${article}</div></main>
${dock('right')}</div></div></body></html>`
  }

  async function render(sha, base, version, path) {
    const book = await edition(sha)
    if (book.pages.has(path)) return book.pages.get(path)
    const [{ content }, changed] = await Promise.all([repo.read(sha, path), repo.lastChange(sha, path)])
    const paths = new Set((await repo.tree(sha)).map((f) => f.path))
    const html = publicHtml(content, path, {
      t,
      linkTo(target, anchor) {
        const found = findFile(book.docs, target)
        if (found) return `${address(base, found)}${anchor ? `#${encodeURIComponent(anchor)}` : ''}`
        return paths.has(target) && !target.endsWith('.md') ? `/raw/${version ? sha : MAIN}/${encode(target)}` : ''
      },
      fileAt: (target) => `/raw/${version ? sha : MAIN}/${encode(target)}`,
    })
    const at = book.order.findIndex((f) => f.path === path)
    const near = (file, label, side) => (file ? `<a class="${side}" href="${esc(address(base, file.path))}"><small>${label}</small>${esc(titleOf(file))}</a>` : '<span></span>')
    const headings = [...html.matchAll(/<h([23]) id="([^"]*)"[^>]*>([\s\S]*?)<\/h\1>/g)]
    const date = new Date(changed * 1000)
    const page = shell({
      base, version, nav: book.nav, path, title: titleOf(book.order[at]), description: book.order[at].description, index: !version,
      actions: `<a class="btn quiet copy-page" href="${esc(`${base}/${encode(path)}`)}">${t('Copy as Markdown')}</a>`,
      article: `<article class="doc">${html}</article><footer class="doc-foot"><p class="dim">${t('Last updated')} <time datetime="${date.toISOString()}">${date.toLocaleDateString(language, { dateStyle: 'long', timeZone: 'UTC' })}</time></p><nav class="pager" aria-label="${t('Next and previous')}">${near(book.order[at - 1], t('Previous'), 'before')}${near(book.order[at + 1], t('Next'), 'after')}</nav></footer>`,
      outline: headings.length ? `<ul class="outline">${headings.map(([, level, id, text]) => `<li class="h${level}"><a href="#${id}">${text.replace(/<[^>]*>/g, '')}</a></li>`).join('')}</ul>` : '',
    })
    book.pages.set(path, page)
    return page
  }

  async function searchPage(sha, base, version, query) {
    const book = await edition(sha)
    const titles = new Map(book.order.map((f) => [f.path, f]))
    const hits = Map.groupBy((await repo.search(sha, query.slice(0, 200))).filter((h) => titles.has(h.path)), (h) => h.path)
    for (const f of book.order) if (!hits.has(f.path) && titleOf(f).toLowerCase().includes(query.trim().toLowerCase())) hits.set(f.path, [])
    const article = `<article class="doc"><h1>${t('Search')}</h1><p>${hits.size ? plural(hits.size, '{n} document mentions', '{n} documents mention') : t('No document mentions')} “${esc(query)}”</p>${[...hits].map(([path, lines]) =>
      `<h2><a href="${esc(address(base, path))}">${esc(titleOf(titles.get(path)))}</a></h2>${lines.slice(0, 2).map((l) => `<p>${esc(l.text)}</p>`).join('')}`).join('')}</article>`
    return shell({ base, version, nav: book.nav, title: t('Search'), article, index: false })
  }

  return {
    // An error for someone who opened an address in a browser.
    async problem(text, values = []) {
      await current().catch(() => {}) // may be what failed; the last known language is good enough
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
<script src="/mode.js"></script>
</head>
<body><div id="app"><main class="empty"><h1>${esc(t(text, ...values))}</h1>${config.public === true ? `<a class="btn" href="/docs">${t('Open the documents')}</a>` : `<a class="btn" href="/">${t('Open Informer')}</a>`}</main></div></body></html>`
    },

    // Whether files of this branch or version may be shown to people who are not signed in.
    async shows(ref) {
      await current()
      return config.public === true && (ref === MAIN || versionsOf(config).some(([, sha]) => sha === ref))
    },

    // The response for a published address, or null if the address is not part of the site.
    // Before the site is published, people who signed in can preview it.
    async page(url, origin, { preview = false } = {}) {
      const special = ['/llms.txt', '/llms-full.txt', '/sitemap.xml', '/robots.txt'].includes(url.pathname)
      if (!special && !/^\/docs(\/|$)/.test(url.pathname)) return null
      const latest = await current()
      if (url.pathname === '/robots.txt') return { type: TEXT, body: config.public === true ? `User-agent: *\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n' }
      if (config.public !== true) {
        if (special || !preview) throw new HttpError(404, 'Nothing is published here')
        const page = await answer(url, latest)
        if (page.type || !page.body) return { ...page, headers: { ...page.headers, 'cache-control': 'private, no-store' } }
        const note = `<div class="notice"><span class="grow">${t('A preview. Only people who signed in can see it until the site is published.')}</span></div>`
        return { ...page, body: page.body.replace('<div class="page" tabindex="-1">', (start) => start + note), headers: { 'cache-control': 'private, no-store' } }
      }

      if (special) {
        const { order } = await edition(latest)
        const full = (path) => `${origin}${address('/docs', path)}`
        if (url.pathname === '/sitemap.xml') return { type: 'application/xml', body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${order.map((f) => `<url><loc>${esc(full(f.path))}</loc></url>`).join('\n')}\n</urlset>\n` }
        const head = `# ${config.name || 'Informer'}\n\n${config.description ? `> ${config.description}\n\n` : ''}`
        if (url.pathname === '/llms.txt') return { type: TEXT, body: `${head}## Documents\n\n${order.map((f) => `- [${titleOf(f)}](${origin}/docs/${encode(f.path)})${f.description ? `: ${f.description}` : ''}`).join('\n')}\n` }
        const texts = await repo.contents(order.map((f) => f.sha))
        return { type: TEXT, body: `${head}${order.map((f) => `<!-- ${full(f.path)} -->\n\n${texts.get(f.sha).trim()}\n`).join('\n')}` }
      }

      return answer(url, latest)
    },
  }

  async function answer(url, latest) {
    const [, version, rest] = /^\/docs(?:\/@([^/]+))?\/?(.*?)\/?$/.exec(decodeURIComponent(url.pathname))
    const sha = version ? versionsOf(config).find(([name]) => name === version)?.[1] : latest
    const base = version ? `/docs/@${version}` : '/docs'
    if (sha) {
      const book = await edition(sha)
      if (!rest && url.searchParams.get('q')) return { body: await searchPage(sha, base, version, url.searchParams.get('q')) }
      if (book.docs.has(rest)) return { type: 'text/markdown; charset=utf-8', body: (await repo.read(sha, rest)).content }
      const path = findFile(book.docs, rest) ?? (rest ? undefined : book.order[0]?.path)
      if (path) return { body: await render(sha, base, version, path) }
      const moved = !version && entries(config.redirects).find(([from]) => from.replace(/\.md$/, '') === rest)?.[1]
      const target = moved && findFile(book.docs, moved)
      if (target) return { status: 301, headers: { location: address('/docs', target) } }
    }
    const { nav } = await edition(latest)
    return { status: 404, body: shell({ base: '/docs', nav, title: t('Not found'), index: false, article: `<article class="doc"><h1>${t('Not found')}</h1><p>${t('This page was moved or never existed. Search, or pick a document from the list.')}</p></article>` }) }
  }
}
