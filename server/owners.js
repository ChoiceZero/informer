import { say } from '../public/i18n.js'
import { atLeast } from '../public/roles.js'
import { HttpError, MAIN } from './git.js'
import { Store, plain } from './store.js'

// Who started each branch, by address. Contributors may only write to their own.
// A branch that arrives by git push has nobody here, so only editors can change it.
export class Owners extends Store {
  of(branch) {
    return Object.hasOwn(this.data, branch) ? this.data[branch] : undefined
  }

  async set(branch, email) {
    if (email) this.data[branch] = email
    else delete this.data[branch]
    await this.save()
  }

  // Everything of one address goes to another, or to nobody.
  async move(from, to) {
    const names = Object.keys(this.data).filter((name) => this.data[name] === from)
    if (!names.length || from === to) return
    for (const name of names) {
      if (to) this.data[name] = to
      else delete this.data[name]
    }
    await this.save()
  }

  async clearAll() {
    this.data = plain()
    await this.save()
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
