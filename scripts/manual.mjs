// The documentation on the project's page. It gives Informer an empty workspace, commits the documents, publishes
// them, and exports the site as files.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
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
  const dataDir = await mkdtemp(join(tmpdir(), 'informer-manual-'))
  try {
    const { repo, build } = await createApp({ dataDir })
    const documentation = {
      ...await documents(),
      '.informer/workspace.json': JSON.stringify({ name: 'Informer', description: 'Self-hosted documentation where agents propose and people merge', public: true }),
      // The dates would all be the day of the build.
      '.informer/preview.json': JSON.stringify({ hide: ['updated'], links: [{ text: 'About', url: website }, { text: 'Source code', url: about.repository }] }),
    }
    await repo.commit('main', Object.entries(documentation).map(([path, content]) => ({ path, content })), { message: 'Add the documentation', author: { name: 'Informer', email: 'informer@informer.local' } })
    const { files, missing } = await build(website)
    if (missing.length) throw new Error(`These addresses lead nowhere: ${missing.join(', ')}`)
    // The page of the project is the start page here.
    const own = files.filter(({ path }) => path !== 'index.html')
    for (const { path, content } of own) {
      await mkdir(dirname(join(out, path)), { recursive: true })
      await writeFile(join(out, path), content)
    }
    return own.map(({ path }) => path)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
}
