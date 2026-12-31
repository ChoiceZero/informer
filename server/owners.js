import { say } from '../public/i18n.js'
import { atLeast } from '../public/roles.js'
import { HttpError, MAIN } from './git.js'
import { Store } from './store.js'

// Who started each branch, by address. Contributors may only write to their own.
// A branch that arrives by git push has nobody here, so only editors can change it.
export class Owners extends Store {
  #leaving = new Set()

  of(branch) {
    return Object.hasOwn(this.data, branch) ? this.data[branch] : undefined
  }

  async set(branch, email) {
    if (email && !this.#leaving.has(email)) this.data[branch] = email
    else delete this.data[branch]
    await this.save()
  }

  // Everything of one address goes to another, or to nobody. Saves even without a change, as an earlier save may have failed.
  async move(from, to) {
    const names = Object.keys(this.data).filter((name) => this.data[name] === from)
    if (from === to) return
    for (const name of names) {
      if (to && !this.#leaving.has(to)) this.data[name] = to
      else delete this.data[name]
    }
    await this.save()
  }

  // Runs `remove` once the file says that nobody owns the branches of this address, which gets no new ones meanwhile.
  // So whatever fails, the next person with the name cannot find branches of the last one.
  async retire(email, remove) {
    this.#leaving.add(email)
    try {
      await this.move(email)
      await remove()
    } finally {
      this.#leaving.delete(email)
    }
  }

  // `agents` are the addresses of the agents of this person.
  isOf({ email, agents = [] }, branch) {
    const owner = this.of(branch)
    return owner !== undefined && (owner === email || agents.includes(owner))
  }

  check(user, branch) {
    if (atLeast(user.role, 'editor')) return
    if (branch === MAIN) throw new HttpError(403, say`Only editors can commit to ${MAIN}. Send your change for review instead.`)
    if (!this.isOf(user, branch)) throw new HttpError(403, say`Only editors and the person who started "${branch}" can change it`)
  }
}

// Branches that anyone may read. Kept outside git, so that no commit, merge or import can publish one.
export class Shared extends Store {
  constructor(file, repo) {
    super(file)
    this.repo = repo
  }

  // Forgets branches that git push deleted, so one made later under the same name starts private.
  // shortcut: one deleted and made again before the next visit stays public. Track branch ids if people push that way.
  async list() {
    const names = Object.keys(this.data).sort()
    if (!names.length) return names
    const real = new Set((await this.repo.run(['for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads/'])).split('\n'))
    const gone = names.filter((name) => !real.has(name))
    for (const name of gone) delete this.data[name]
    if (gone.length) await this.save().catch(console.error) // the next change saves it too
    return names.filter((name) => real.has(name))
  }

  // Saves even without a change, as an earlier save may have failed.
  async set(branch, open) {
    if (open) this.data[branch] = true
    else delete this.data[branch]
    try {
      await this.save()
    } catch (error) {
      delete this.data[branch] // whoever asked sees an error, so it must not be public
      await this.save().catch(console.error) // a save that ran meanwhile may have written it
      throw error
    }
  }
}
