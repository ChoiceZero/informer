import { randomBytes } from 'node:crypto'
import { say } from '../public/i18n.js'
import { HttpError, MAIN } from './git.js'
import { Store, plain } from './store.js'

// Review comments, by branch. They live beside the repository because they are about a change, not part of it.
export class Comments extends Store {
  constructor(file, repo) {
    super(file)
    this.repo = repo
  }

  list(branch) {
    return Object.hasOwn(this.data, branch) ? this.data[branch] : []
  }

  async add(branch, text, author) {
    const body = String(text ?? '').trim()
    if (!body) throw new HttpError(400, 'Write a comment first')
    if (body.length > 5000) throw new HttpError(400, 'Keep a comment under 5000 characters')
    const open = branch !== MAIN && (await this.repo.branches()).find((b) => b.name === branch)
    if (!open) throw new HttpError(404, say`There is no open branch named "${branch}"`)
    const comment = { id: randomBytes(6).toString('hex'), author: author.name, email: author.email, date: Math.floor(Date.now() / 1000), text: body, main: await this.repo.resolve(MAIN), head: open.sha }
    this.data[branch] = [...this.list(branch), comment]
    await this.save()
    return comment
  }

  // What somebody may see who can only read some files. A comment may quote any file that its branch had changed by
  // then. Comments from before that was noted are left out.
  async visible(branch, reads) {
    const answers = new Map() // many comments are about the same version
    const shown = []
    for (const comment of this.list(branch)) {
      const { main, head } = comment
      const range = `${main}..${head}`
      if (main && !answers.has(range)) answers.set(range, await this.repo.touched(main, head).then((paths) => paths.every(reads), () => false))
      if (answers.get(range)) shown.push(comment)
    }
    return shown
  }

  async clear(branch) {
    if (!Object.hasOwn(this.data, branch)) return
    delete this.data[branch]
    await this.save()
  }

  async clearAll() {
    this.data = plain()
    await this.save()
  }
}
