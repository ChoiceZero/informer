import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { say } from '../public/i18n.js'
import { ROLES } from '../public/roles.js'
import { HttpError } from './git.js'
import { Store } from './store.js'

const WEEK = 7 * 24 * 3600 * 1000
const SHARED = ['editor', 'contributor', 'viewer'] // the shared admin password is INFORMER_PASSWORD
export const MIN_PASSWORD = 12
const derive = promisify(scrypt)
const hash = (text) => createHash('sha256').update(text).digest('hex')
const same = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)))
const slug = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  || name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'someone' // names without Latin letters

export const person = (name) => ({ name, email: `${slug(name)}@people.informer.local` })
export const agent = (name) => ({ name, email: `${slug(name)}@agents.informer.local` })
// Names end up in git author lines, where these characters are not allowed.
export const cleanName = (name) => String(name ?? '').replace(/[<>\x00-\x1f\x7f]/g, '').trim().slice(0, 60)

async function lock(password) {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}.${(await derive(password, salt, 32)).toString('base64')}`
}
async function opens(password, stored) {
  const [salt, key] = stored.split('.').map((part) => Buffer.from(part, 'base64'))
  return timingSafeEqual(await derive(password, salt, 32), key)
}
function strong(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw new HttpError(400, say`Use ${MIN_PASSWORD} characters or more`)
  return password
}
function known(role) {
  if (!ROLES.includes(role)) throw new HttpError(400, 'Choose a role')
  return role
}

// People, how they sign in, and agent tokens. This lives outside the repository, where no commit can change it.
export class Auth extends Store {
  constructor(file, password) {
    super(file)
    this.password = password
  }

  async load() {
    await super.load(() => ({ secret: randomBytes(32).toString('hex'), tokens: [] }))
    // people: { id, name, role, hash?, invite?: { hash, until }, github?, githubId? }
    this.data.people ??= []
    this.data.methods ??= { accounts: true, github: { on: false }, shared: { on: false } }
  }

  /* ---------- signing in ---------- */

  // The server password always works and is always an admin, so nobody can be locked out of their own server.
  // A name that belongs to a collaborator only opens with that collaborator's own password.
  async signIn(name, password) {
    const { accounts, shared } = this.data.methods
    const text = String(password ?? '')
    const found = this.#named(name)
    if (found) return accounts && found.hash && await opens(text, found.hash) ? this.#session({ via: 'account', id: found.id }) : null
    if (this.password && same(text, this.password)) return this.#session({ via: 'server', name })
    if (shared.on) for (const role of SHARED) if (shared[role] && await opens(text, shared[role])) return this.#session({ via: 'shared', role, name })
    return null
  }

  // `profile` is what GitHub says about whoever signed in there. Login names can change hands, so after the
  // first time only the number of the account counts.
  async signInWithGitHub({ id, login }) {
    const found = this.data.people.find((p) => p.githubId === id) ?? this.data.people.find((p) => p.github && !p.githubId && p.github.toLowerCase() === login.toLowerCase())
    if (!found) throw new HttpError(403, say`The GitHub account ${login} has no access here. Ask an admin to add it.`)
    if (found.githubId !== id) {
      found.githubId = id
      await this.save()
    }
    return this.#session({ via: 'github', id: found.id })
  }

  // What a session depends on. Changing it, for example with a new password, ends the session.
  #basis({ via, id, role, name }) {
    const { accounts, github, shared } = this.data.methods
    const found = this.data.people.find((p) => p.id === id)
    if (via === 'server') return this.password && { key: this.password, name, role: 'admin' }
    if (via === 'shared') return shared.on && SHARED.includes(role) && shared[role] && !this.#named(name) && { key: shared[role], name, role }
    if (via === 'account') return accounts && found?.hash && { key: found.hash, name: found.name, role: found.role }
    if (via === 'github') return github.on && found?.githubId && { key: `github ${found.githubId}`, name: found.name, role: found.role }
  }

  #sign(body, key) {
    return createHmac('sha256', `${this.data.secret} ${key}`).update(body).digest('base64url')
  }

  #session(who) {
    const body = Buffer.from(JSON.stringify({ ...who, until: Date.now() + WEEK })).toString('base64url')
    return `${body}.${this.#sign(body, this.#basis(who).key)}`
  }

  // { name, email, role }, read again on every request, so a new role or a removal counts at once.
  readSession(cookie) {
    const [body, signature] = (cookie ?? '').split('.')
    let who
    try { who = JSON.parse(Buffer.from(body, 'base64url')) } catch { return null }
    const basis = who && typeof who === 'object' && this.#basis(who)
    if (!basis || !signature || !same(signature, this.#sign(body, basis.key)) || !(who.until > Date.now())) return null
    return { ...person(basis.name), role: basis.role }
  }

  /* ---------- people ---------- */

  // Two names that git would record with the same address count as one name.
  #named(name) {
    return this.data.people.find((p) => person(p.name).email === person(String(name ?? '')).email)
  }

  #byId(id) {
    const found = this.data.people.find((p) => p.id === id)
    if (!found) throw new HttpError(404, 'This collaborator was removed')
    return found
  }

  async addPerson({ name, role, github }) {
    const clean = cleanName(name)
    if (!clean) throw new HttpError(400, 'Enter a name')
    if (this.#named(clean)) throw new HttpError(409, say`There is already a collaborator named ${clean}`)
    const login = String(github ?? '').trim().replace(/^@/, '')
    if (login && !/^[a-z\d](-?[a-z\d]){0,38}$/i.test(login)) throw new HttpError(400, 'This is not a GitHub name')
    if (login && this.data.people.some((p) => p.github?.toLowerCase() === login.toLowerCase())) throw new HttpError(409, say`There is already a collaborator named ${login}`)
    if (!login && !this.data.methods.accounts) throw new HttpError(400, 'Personal passwords are off, so enter a GitHub name')
    const added = { id: randomBytes(6).toString('hex'), name: clean, role: known(role), ...(login && { github: login }) }
    this.data.people.push(added)
    if (!login) return this.invite(added.id)
    await this.save()
    return { name: clean }
  }

  // A link for choosing a password, the first one or a new one. Works once, for a week.
  async invite(id) {
    const found = this.#byId(id)
    const token = randomBytes(24).toString('base64url')
    found.invite = { hash: hash(token), until: Date.now() + WEEK }
    await this.save()
    return { name: found.name, token }
  }

  // Without a password it only tells whose link this is.
  async join(token, password) {
    const found = this.data.methods.accounts && this.data.people.find((p) => p.invite?.hash === hash(String(token)) && p.invite.until > Date.now())
    if (!found) throw new HttpError(410, 'This link was used already or is older than a week. Ask an admin for a new one.')
    if (password === undefined) return { name: found.name, role: found.role }
    found.hash = await lock(strong(password))
    delete found.invite
    await this.save()
    return { session: this.#session({ via: 'account', id: found.id }) }
  }

  async setRole(id, role) {
    this.#byId(id).role = known(role)
    await this.save()
  }

  async removePerson(id) {
    this.data.people = this.data.people.filter((p) => p.id !== id)
    await this.save()
  }

  /* ---------- sign-in methods ---------- */

  // For the settings page. Secrets never leave the server, only whether they are set.
  overview() {
    const { accounts, github, shared } = this.data.methods
    return {
      people: this.data.people.map((p) => ({
        id: p.id, name: p.name, email: person(p.name).email, role: p.role, github: p.github,
        status: p.github ? 'github' : p.hash ? 'active' : p.invite?.until > Date.now() ? 'invited' : 'expired',
      })),
      methods: {
        accounts,
        github: { on: github.on, clientId: github.clientId ?? '', ready: Boolean(github.clientSecret) },
        shared: { on: shared.on, ...Object.fromEntries(SHARED.map((role) => [role, Boolean(shared[role])])) },
      },
    }
  }

  // Takes only what should change. An empty secret or password keeps the one that is there, null removes it.
  async setMethods({ accounts, github, shared }) {
    const next = structuredClone(this.data.methods)
    if (accounts !== undefined) next.accounts = accounts === true
    if (github) {
      next.github = { on: github.on === true, clientId: String(github.clientId ?? next.github.clientId ?? '').trim(), clientSecret: String(github.clientSecret ?? '').trim() || next.github.clientSecret }
      if (next.github.on && !(next.github.clientId && next.github.clientSecret)) throw new HttpError(400, 'Enter the client ID and the client secret from GitHub')
    }
    if (shared) {
      next.shared.on = shared.on === true
      for (const role of SHARED) {
        if (shared[role] === null) delete next.shared[role]
        if (!shared[role]) continue
        const text = strong(shared[role])
        const others = await Promise.all(SHARED.filter((other) => other !== role && next.shared[other]).map((other) => opens(text, next.shared[other])))
        if (same(text, this.password) || others.includes(true)) throw new HttpError(400, 'Use a different password for each role')
        next.shared[role] = await lock(text)
      }
      if (next.shared.on && !SHARED.some((role) => next.shared[role])) throw new HttpError(400, 'Set a password for at least one role')
    }
    this.data.methods = next
    await this.save()
  }

  get github() {
    return this.password && this.data.methods.github.on ? this.data.methods.github : null
  }

  /* ---------- agents ---------- */

  listTokens() {
    return this.data.tokens.map(({ id, name, created }) => ({ id, name, created }))
  }

  async createToken(name) {
    const token = `inf_${randomBytes(24).toString('base64url')}`
    this.data.tokens.push({ id: randomBytes(6).toString('hex'), name, hash: hash(token), created: Date.now() })
    await this.save()
    return token
  }

  async revokeToken(id) {
    this.data.tokens = this.data.tokens.filter((t) => t.id !== id)
    await this.save()
  }

  async revokeAll() {
    this.data.tokens = []
    await this.save()
  }

  agentFor(header) {
    const token = /^Bearer (\S+)$/i.exec(header ?? '')?.[1]
    const found = token && this.data.tokens.find((t) => t.hash === hash(token))
    return found ? agent(found.name) : null
  }
}
