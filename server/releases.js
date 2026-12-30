// The releases of Informer on GitHub. Apart from signing in with GitHub, this is the only request the server makes to
// another machine. It happens when someone opens the changelog or presses the button in About, and once a day if the
// workspace turned that on.
import { HttpError } from './git.js'

const HOUR = 3600_000

export function createReleases(repository, request = fetch, now = Date.now) {
  const address = `https://api.github.com/repos${new URL(repository).pathname}/releases`
  let last // { at, answer }, where answer is a promise of the list

  async function ask(path) {
    try {
      return await request(address + path, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Informer' }, signal: AbortSignal.timeout(10_000) })
    } catch {
      throw new HttpError(502, 'The server cannot reach GitHub')
    }
  }

  const refusal = ({ status }) => (status === 403 || status === 429 ? new HttpError(502, 'GitHub answers no more requests for now. Try again in an hour.') : new HttpError(502, 'GitHub sent an answer that Informer cannot read'))

  async function load() {
    const response = await ask('?per_page=100')
    if (response.status === 404) throw new HttpError(502, 'GitHub shows no public releases of Informer')
    const list = response.ok && await response.json().catch(() => null)
    if (!Array.isArray(list)) throw refusal(response)
    // More nightlies than fit on one page can hide the newest stable release.
    if (list.length >= 100 && list.every((r) => r.draft || r.prerelease)) {
      const latest = await ask('/latest')
      if (latest.ok) list.push(await latest.json())
      else if (latest.status !== 404) throw refusal(latest)
    }
    return list.filter((r) => !r.draft).map((r) => ({
      version: String(r.tag_name).replace(/^v/, ''), prerelease: Boolean(r.prerelease), date: Date.parse(r.published_at) / 1000, url: `${repository}/releases/tag/${encodeURIComponent(r.tag_name)}`, notes: String(r.body ?? ''),
    }))
  }

  // Answers from memory while the last answer, or the last failure, is younger than `age`.
  return async function releases(age = HOUR) {
    if (!last || now() - last.at >= age) {
      const entry = last = { at: now() }
      entry.answer = load()
    }
    return last.answer
  }
}
