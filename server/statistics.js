// Figures about the documents on main, read from git on every request. Nothing is recorded for them.
import { splitMeta } from '../public/markdown.js'
import { MAIN } from './git.js'

const DAYS = 90
const STALE = 8

export async function statistics(repo, now = Date.now() / 1000) {
  const main = await repo.resolve(MAIN) // one version for all of it, while others go on saving
  const [tree, recent, log, branches] = await Promise.all([
    repo.files(main),
    repo.run(['log', main, '--no-merges', '-z', '--format=%at%x1f%ae%x1f%an']),
    // Along main only: a document changed when the change reached main, not when a branch started.
    repo.run(['log', main, '--first-parent', '-m', '--no-renames', '--name-only', '-z', '--format=%x01%at']),
    repo.branches(),
  ])
  const docs = tree.filter((f) => f.path.endsWith('.md'))
  const texts = await repo.contents(docs.map((f) => f.sha))

  const changed = new Map()
  let date
  for (const part of log.split('\0')) {
    const text = part.replace(/^\n/, '')
    if (text.startsWith('\x01')) date = Number(text.slice(1))
    else if (text && !changed.has(text)) changed.set(text, date)
  }
  return {
    documents: docs.length,
    // shortcut: scripts without spaces, such as Chinese, count each run as one word; use Intl.Segmenter when someone needs them
    words: docs.reduce((sum, f) => sum + (splitMeta(texts.get(f.sha)).body.match(/[\p{L}\p{N}]+(['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0), 0),
    reviews: branches.length - 1,
    changes: recent.split('\0').filter(Boolean).map((line) => {
      const [at, email, author] = line.split('\x1f')
      return { date: Number(at), email, author }
    }).filter((c) => c.date > now - DAYS * 86400),
    stale: docs.map(({ path, title }) => ({ path, title, date: changed.get(path) })).sort((a, b) => a.date - b.date).slice(0, STALE),
  }
}
