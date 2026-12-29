// The documentation on the project's page. It starts Informer with an empty workspace, commits the documents, publishes
// them, and saves what the server answers as files. A host without a server, such as GitHub Pages, can show those.
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { about } from '../server/about.js'
import { createApp } from '../server/index.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFile(join(root, path), 'utf8')

// Written for the site in docs/manual, and shared with the app: the guides of a new workspace and the help pages.
async function documents() {
  const docs = {}
  for (const file of (await readdir(join(root, 'docs/manual'), { recursive: true })).filter((name) => name.endsWith('.md'))) docs[file] = await read(`docs/manual/${file}`)
  for (const file of await readdir(join(root, 'seed/guides'))) docs[`guides/${file}`] = await read(`seed/guides/${file}`)
  for (const [at, name] of ['tutorials', 'help', 'privacy'].entries()) {
    // Links such as #/settings/data open pages of the app, which do not exist here.
    const text = (await read(`public/help/${name}-en.md`)).replace(/\[([^\]]+)\]\(#\/([\w/]+)\)/g, (_, label, page) => (/^(tutorials|help|privacy)$/.test(page) ? `[${label}](${page}.md)` : label))
    docs[`${name}.md`] = `---\nsidebar_position: ${[4, 6, 7][at]}\n---\n${text}`
  }
  return docs
}

// `website` is the address the files will have. Returns the paths it wrote.
export async function buildManual(out, website = about.website) {
  const base = new URL(website).pathname.replace(/\/$/, '')
  const dataDir = await mkdtemp(join(tmpdir(), 'informer-manual-'))
  const { server } = await createApp({ dataDir })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const host = `127.0.0.1:${server.address().port}`
  try {
    const files = {
      ...await documents(),
      '.informer/workspace.json': JSON.stringify({ name: 'Informer', description: 'Self-hosted documentation where agents propose and people merge', public: true }),
      // Search and editing need the server. The dates would all be the day of the build.
      '.informer/preview.json': JSON.stringify({ hide: ['search', 'edit', 'updated'], links: [{ text: 'About', url: website }, { text: 'Source code', url: about.repository }] }),
    }
    const commit = await fetch(`http://${host}/api/commit`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ branch: 'main', message: 'Add the documentation', changes: Object.entries(files).map(([path, content]) => ({ path, content })) }),
    })
    if (!commit.ok) throw new Error(`Informer did not take the documents: ${await commit.text()}`)

    // Follow every address from the start page on. Anything that is missing stops the build.
    const queue = ['/docs', '/llms.txt', '/llms-full.txt', '/sitemap.xml']
    const seen = new Set(queue)
    const written = []
    const add = (address, from) => {
      const { origin, pathname } = new URL(address, `http://${host}${from}`)
      if (origin === `http://${host}` && !seen.has(pathname)) { seen.add(pathname); queue.push(pathname) }
    }
    const save = async (path, body) => {
      await mkdir(dirname(join(out, path)), { recursive: true })
      await writeFile(join(out, path), body)
      written.push(path)
    }
    for (const path of queue) {
      const response = await fetch(`http://${host}${path}`, { headers: { 'x-forwarded-proto': 'https' } })
      if (!response.ok) throw new Error(`${path} answers ${response.status}`)
      const type = response.headers.get('content-type')
      if (/html/.test(type)) {
        const page = await response.text()
        await save(`${path.slice(1)}${/ type="text\/markdown" href="[^"]*\/index\.md"/.test(page) ? '/index' : ''}.html`, html(page, path))
      }
      else if (/css/.test(type)) await save(path.slice(1), (await response.text()).replace(/url\((["']?)(?!data:)([^"')]+)\1\)/g, (_, q, address) => { add(address, path); return `url(${q}${rebase(address)}${q})` }))
      else if (/javascript/.test(type)) {
        // Imports, written out by hand or by a bundler: from"./a.js", import("/vendor/b.js")
        await save(path.slice(1), (await response.text()).replace(/(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{0,2}\/[^"'\s]+)\2/g, (_, before, q, address) => { add(address, path); return `${before}${q}${rebase(address)}${q}` }))
      } else if (/^text|xml/.test(type)) await save(path.slice(1), (await response.text()).replaceAll(`https://${host}`, website.replace(/\/$/, '')))
      else await save(path.slice(1), Buffer.from(await response.arrayBuffer()))
    }
    // Mermaid puts the names of these together while it runs, so they cannot be followed.
    await cp(join(root, 'node_modules/mermaid/dist/chunks'), join(out, 'vendor/mermaid/chunks'), { recursive: true })
    await save('404.html', html((await (await fetch(`http://${host}/docs/not-found`)).text()).replace('Search, or pick', 'Pick'), '/docs'))
    return written

    function rebase(address) { return address.startsWith('/') ? base + address : address }
    function html(text, path) {
      return text.replace(/ (href|src)="([^"#][^"]*)"/g, (_, name, address) => {
        const plain = address.replaceAll('&amp;', '&')
        add(plain, path)
        return ` ${name}="${rebase(address)}"`
      })
    }
  } finally {
    server.close()
    server.closeAllConnections()
    await rm(dataDir, { recursive: true, force: true })
  }
}
