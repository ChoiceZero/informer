// The published site as files, for a host without Informer: to download, or to push to a branch that a host such as GitHub Pages shows.
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { say } from '../public/i18n.js'
import { esc } from '../public/markdown.js'
import { HttpError, MAIN, Repo, checkPath } from './git.js'
import { Store } from './store.js'

export const ORIGIN = 'https://site.invalid' // stands for the address of the site while its pages are read
const MARK = '.nojekyll' // GitHub Pages leaves out some files without it. Its text tells an update that the branch may be replaced.
const MARK_TEXT = 'Informer made this branch. Every update replaces everything in it except CNAME.\n'

const OF_SITE = /^\/(docs|raw|vendor|languages|brands|help)(\/|$)|^\/[\w-]+\.\w+$/
const isPage = (path) => /^\/docs(\/|$)/.test(path) && !path.endsWith('.md')
const plain = (text) => text.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code)).replaceAll('&quot;', '"').replaceAll('&amp;', '&')
const forward = (to) => `<!doctype html>\n<meta charset="utf-8">\n<meta name="robots" content="noindex">\n<meta http-equiv="refresh" content="0; url=${esc(to)}">\n<title>${esc(to)}</title>\n<a href="${esc(to)}">${esc(to)}</a>\n`

// The address the files will have, without a slash at the end.
export function websiteOf(value) {
  const url = URL.canParse(String(value)) ? new URL(String(value)) : {}
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new HttpError(400, 'Enter the full address of the site, such as https://example.com/docs')
  return (url.origin + url.pathname).replace(/\/+$/, '')
}

// Follows every address from the first ones on, as a visitor. `visit(path)` gives { status, headers, body }.
// Pages become folders with an index.html, which every host can show. Returns [{ path, content }] and the addresses that lead nowhere.
export async function crawl(visit, starts, website) {
  const base = new URL(website).pathname.replace(/\/$/, '')
  const queue = [...starts]
  const seen = new Set(queue)
  const files = new Map()
  const missing = []
  const save = (path, content) => files.set(checkPath(decodeURIComponent(path).slice(1)), content)
  // Adds an address to the queue and returns the one it has among the files.
  const follow = (address, from) => {
    if (!URL.canParse(address, ORIGIN + from)) return address
    const { origin, pathname, search, hash } = new URL(address, ORIGIN + from)
    if (origin !== ORIGIN) return address
    const path = pathname.replace(/(.)\/+$/, '$1')
    if (OF_SITE.test(path) && !seen.has(path)) { seen.add(path); queue.push(path) }
    return address.startsWith('/') ? `${base}${path}${isPage(path) ? '/' : ''}${search}${hash}` : address
  }
  const page = (text, from) => text.replace(/<\w[^>]*>/g, (tag) => tag
    .replace(/ (href|src|poster)="([^"#][^"]*)"/g, (_, name, address) => ` ${name}="${esc(follow(plain(address), from))}"`)
    .replace(/ srcset="([^"]*)"/g, (_, set) => ` srcset="${esc(plain(set).replace(/(^|,\s*)(\/[^\s,]+)/g, (_, before, address) => before + follow(address, from)))}"`))

  const first = starts[0]
  save('/index.html', forward(`${base}${first}/`))
  save('/404.html', page(String((await visit(`${first}/there-is-no-such-page`)).body), first))
  for (const path of queue) {
    const { status, headers, body } = await visit(path)
    const type = headers['content-type'] ?? ''
    if (headers.location) save(`${path.replace(/\.md$/, '')}/index.html`, forward(follow(headers.location, path)))
    else if (status !== 200) missing.push(path)
    else if (/html/.test(type)) save(`${path}/index.html`, page(String(body), path))
    else if (/css/.test(type)) save(path, String(body).replace(/url\((["']?)(?!data:)([^"')]+)\1\)/g, (_, q, address) => `url(${q}${follow(address, path)}${q})`))
    // Imports, written out by hand or by a bundler: from"./a.js", import("/vendor/b.js")
    else if (/javascript/.test(type)) save(path, String(body).replace(/(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{0,2}\/[^"'\s]+)\2/g, (_, before, q, address) => `${before}${q}${follow(address, path)}${q}`))
    else if (/xml$/.test(type) && path === '/sitemap.xml') save(path, String(body).replace(/<loc>(.*?)<\/loc>/g, (_, address) => `<loc>${esc(new URL(website).origin + follow(new URL(plain(address)).pathname, path))}</loc>`))
    else if (/^text\/(plain|markdown)/.test(type)) save(path, String(body).replaceAll(ORIGIN, website))
    else save(path, body)
  }
  // Mermaid puts the names of these together while it runs, so they cannot be followed.
  const chunks = fileURLToPath(new URL('../node_modules/mermaid/dist/chunks', import.meta.url))
  for (const name of (await readdir(chunks)).filter((name) => name.endsWith('.mjs'))) save(`/vendor/mermaid/chunks/${name}`, await readFile(join(chunks, name)))
  return { files: [...files].map(([path, content]) => ({ path, content })), missing }
}

// git packs and sends the files, in a repository that lasts as long as the task.
async function inRepo(task) {
  const dir = await mkdtemp(join(tmpdir(), 'informer-static-'))
  try {
    const repo = new Repo(dir)
    await repo.run(['init', '--bare', '--quiet', '-b', MAIN, dir])
    return await task(repo)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// One commit with these files in place of all others, by a single git process, as a site has hundreds of them.
function store(repo, files, { parent, kept = [] } = {}) {
  const name = (path) => `"${path.replaceAll('"', '\\"')}"` // checkPath() refused everything else that needs care
  const parts = [`commit refs/heads/${MAIN}\ncommitter Informer <informer@informer.local> now\ndata 15\nUpdate the site\n${parent ? `from ${parent}\n` : ''}deleteall\n`]
  for (const { path, sha } of kept) parts.push(`M 100644 ${sha} ${name(path)}\n`)
  for (const { path, content } of files) {
    const bytes = Buffer.from(content)
    parts.push(`M 100644 inline ${name(path)}\ndata ${bytes.length}\n`, bytes, '\n')
  }
  return repo.run(['fast-import', '--quiet', '--date-format=now'], { input: Buffer.concat(parts.map((part) => Buffer.from(part))) })
}

export const zip = (files) => inRepo(async (repo) => {
  await store(repo, files)
  return repo.run(['archive', '--format=zip', MAIN], { raw: true })
})

// Where the site was last deployed to, with the token for it.
export class Deploy extends Store {
  // The token stays on the server.
  show() {
    const { url, branch, website, at } = this.data
    return url ? { url, branch, website, at } : {}
  }

  // `build(website)` makes the files. What worked is remembered for the next update.
  async run(input, build) {
    const website = websiteOf(input.website)
    const branch = String(input.branch ?? '').trim()
    const url = String(input.url ?? '').trim()
    const address = URL.canParse(url) ? new URL(url) : {}
    // Without encryption the token could be read on the way, so only to this machine.
    const safe = address.protocol === 'https:' || (address.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(address.hostname))
    if (!safe || address.username || address.password) throw new HttpError(400, 'Enter the https address of the repository, without a name or password in it')
    // A kept token goes only to the repository it was entered for.
    const token = String(input.token ?? '').trim() || (url === this.data.url ? this.data.token : '')
    if (!token) throw new HttpError(400, 'Enter the access token for this repository')
    if (!/^[\x21-\x7e]+$/.test(token)) throw new HttpError(400, 'The access token contains characters that no token has')

    const unchanged = await inRepo(async (repo) => {
      const ref = `refs/heads/${branch}`
      if ((await repo.run(['check-ref-format', ref], { ok: [0, 1] })).code) throw new HttpError(400, say`"${branch}" is not a valid branch name`)
      // Through the environment, as other people on this machine can read the arguments of a command.
      const config = [
        [`credential.${address.origin}.helper`, '!f() { echo username=x-access-token; echo "password=$INFORMER_DEPLOY_TOKEN"; }; f'],
        ['http.lowSpeedLimit', '1000'], ['http.lowSpeedTime', '60'],
      ]
      const env = {
        INFORMER_DEPLOY_TOKEN: token, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '', SSH_ASKPASS: '', GIT_ALLOW_PROTOCOL: 'https:http',
        GIT_CONFIG_COUNT: String(config.length), ...Object.fromEntries(config.flatMap(([key, value], i) => [[`GIT_CONFIG_KEY_${i}`, key], [`GIT_CONFIG_VALUE_${i}`, value]])),
      }
      const remote = (...args) => repo.run(args, { env }).catch((error) => {
        const reasons = error.message.split('\n').map((line) => line.replace(/^git [\w-]+ failed: /, '')).filter((line) => /^(fatal|error|remote|!| !)/.test(line))
        throw new HttpError(502, say`The git server did not accept this: ${(reasons.slice(0, 3).join(' ') || error.message).slice(0, 400)}`)
      })

      const idOf = async (what) => (await repo.run(['rev-parse', what])).trim()
      let parent
      let kept = [] // a domain set on GitHub is in this file
      if (await remote('ls-remote', '--heads', url, ref)) {
        await remote('fetch', '--quiet', '--no-tags', '--depth=1', url, `+${ref}:refs/heads/${MAIN}`)
        const old = await repo.tree(MAIN)
        kept = old.filter((f) => f.path === 'CNAME')
        const mark = await repo.read(MAIN, MARK).then((f) => f.content, () => '')
        if (old.length > kept.length && mark !== MARK_TEXT) throw new HttpError(409, say`The branch "${branch}" holds other files. Choose one that is new, so nothing gets lost.`)
        parent = await idOf(MAIN)
      }
      await store(repo, [{ path: MARK, content: MARK_TEXT }, ...await build(website)], { parent, kept })
      if (parent && await idOf(`${MAIN}^{tree}`) === await idOf(`${parent}^{tree}`)) return true
      // Not forced: if someone else pushed meanwhile, this is refused and nothing is overwritten.
      await remote('push', '--quiet', url, `refs/heads/${MAIN}:${ref}`)
      return false
    })
    Object.assign(this.data, { url, branch, website, token, at: Date.now() })
    await this.save()
    return { unchanged }
  }
}
