import { appendFile, mkdir, readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

const DAY = 24 * 3600 * 1000
export const KEPT = 30 // days

// What agents did, one line of JSON per call and one file per day, so that old days are removed without rewriting anything.
export class Activity {
  #writes = Promise.resolve()
  #last = 0

  constructor(dir) {
    this.dir = dir
  }

  async load() {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })
    await this.prune()
    this.#last = (await this.list((entry) => entry.at < Date.now() + DAY, Infinity, 1)).entries[0]?.at ?? 0
  }

  async #days() {
    return (await readdir(this.dir)).filter((name) => /^\d{4}-\d\d-\d\d\.jsonl$/.test(name)).sort().reverse()
  }

  async prune() {
    const oldest = new Date(Date.now() - KEPT * DAY).toISOString().slice(0, 10)
    for (const name of await this.#days()) if (name.slice(0, 10) < oldest) await rm(join(this.dir, name))
  }

  // `entry` is { agent, name, what, branch?, path?, query?, refused? }. Its time is also its id, so no two are the same.
  add(entry) {
    // When the clock was set back a little, the last entry still counts, so that the order holds. When it had been more
    // than a day ahead it was wrong, and new entries would be kept too long under its date.
    const now = Date.now()
    const at = this.#last = this.#last > now + DAY ? now : Math.max(now, this.#last + 1)
    const short = Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value).slice(0, 300)]))
    // The line break in front ends a line that a crash cut off.
    const write = this.#writes.then(() => appendFile(join(this.dir, `${new Date(at).toISOString().slice(0, 10)}.jsonl`), `\n${JSON.stringify({ at, ...short })}\n`, { mode: 0o600 }))
    this.#writes = write.catch(() => {})
    return write
  }

  // Newest first, `size` at a time. `shows` picks the entries this reader may see.
  // shortcut: reads whole days into memory, index them when a day grows past some 100 MB
  async list(shows, before = Infinity, size = 50) {
    const found = []
    for (const day of await this.#days()) {
      if (Date.parse(day.slice(0, 10)) >= before) continue
      const text = await readFile(join(this.dir, day), 'utf8').catch((error) => {
        if (error.code === 'ENOENT') return '' // removed since the days were listed
        throw error
      })
      for (const line of text.split('\n').reverse()) {
        let entry
        try { entry = JSON.parse(line) } catch { continue } // an empty line, or one cut off by a crash
        if (entry.at >= before || !shows(entry)) continue
        found.push(entry)
        if (found.length > size) return { entries: found.slice(0, size), more: true }
      }
    }
    return { entries: found, more: false }
  }

  clearAll() {
    const cleared = this.#writes.then(async () => { for (const name of await this.#days()) await rm(join(this.dir, name)) })
    this.#writes = cleared.catch(() => {})
    return cleared
  }
}
