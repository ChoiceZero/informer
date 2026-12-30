import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { say } from '../public/i18n.js'
import { PROVIDERS } from '../public/providers.js'
import { ROLES } from '../public/roles.js'
import { HttpError } from './git.js'
import { issuerOf, nameOf } from './providers.js'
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
    // people: { id, name, role, hash?, invite?: { hash, until }, github?, links?: { provider: 'issuer number' } }
    this.data.people ??= []
    this.data.methods ??= { accounts: true, shared: { on: false } }
    // Before there were other providers, GitHub had fields of its own.
    const { github, ...methods } = this.data.methods
    this.data.methods = { ...methods, providers: methods.providers ?? (github ? { github } : {}) }
    for (const p of this.data.people) if (p.githubId) {
      p.links = { github: `${PROVIDERS.github.issuer} ${p.githubId}` }
      delete p.githubId
    }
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

  // `account` is the issuer and the number from the provider. An invitation connects it to a collaborator. On GitHub, a
  // name that an admin entered does so too, but only the first time, because names there can change hands.
  async signInWith(provider, { account, login, invite }) {
    const owner = this.data.people.find((p) => p.links?.[provider] === account)
    const found = invite ? this.#invited(invite)
      : owner ?? (login && this.data.people.find((p) => p.github && !p.links?.github && p.github.toLowerCase() === login.toLowerCase()))
    const name = nameOf(provider, this.data.methods.providers[provider])
    if (!found) throw new HttpError(403, say`This ${name} account has no access here. Ask an admin for an invitation link.`)
    if (owner && owner !== found) throw new HttpError(409, say`This ${name} account already belongs to another collaborator`)
    if (!owner || invite) {
      found.links = { ...found.links, [provider]: account }
      if (invite) delete found.invite
      await this.save()
    }
    return this.#session({ via: 'link', provider, id: found.id })
  }

  // What a session depends on. Changing it, for example with a new password, ends the session.
  #basis({ via, id, role, name, provider }) {
    const { accounts, shared } = this.data.methods
    const found = this.data.people.find((p) => p.id === id)
    if (via === 'server') return this.password && { key: this.password, name, role: 'admin' }
    if (via === 'shared') return shared.on && SHARED.includes(role) && shared[role] && !this.#named(name) && { key: shared[role], name, role }
    if (via === 'account') return accounts && found?.hash && { key: found.hash, name: found.name, role: found.role }
    if (via === 'link') {
      const account = found && this.provider(String(provider)) && this.#linked(found, provider)
      return account && { key: account, name: found.name, role: found.role }
    }
  }

  // After an admin enters another server, accounts of the old one do not count: numbers may repeat there.
  #linked({ links }, provider) {
    const issuer = issuerOf(provider, this.data.methods.providers[provider] ?? {})
    return links?.[provider]?.startsWith(`${issuer} `) && links[provider]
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
    if (!login && !this.data.methods.accounts && !this.signIns().length) throw new HttpError(400, 'Turn on personal passwords or another account first')
    if (login && this.data.people.some((p) => p.github?.toLowerCase() === login.toLowerCase())) throw new HttpError(409, say`There is already a collaborator named ${login}`)
    const added = { id: randomBytes(6).toString('hex'), name: clean, role: known(role), ...(login && { github: login }) }
    this.data.people.push(added)
    if (!login) return this.invite(added.id)
    await this.save()
    return { name: clean }
  }

  // A link for choosing a password or connecting an account. Works once, for a week.
  async invite(id) {
    const found = this.#byId(id)
    const token = randomBytes(24).toString('base64url')
    found.invite = { hash: hash(token), until: Date.now() + WEEK }
    await this.save()
    return { name: found.name, token }
  }

  #invited(token) {
    const found = this.data.people.find((p) => p.invite?.hash === hash(String(token)) && p.invite.until > Date.now())
    if (!found) throw new HttpError(410, 'This link was used already or is older than a week. Ask an admin for a new one.')
    return found
  }

  // Without a password it only tells whose link this is, and whether a password can be chosen.
  async join(token, password) {
    const found = this.#invited(token)
    const { accounts } = this.data.methods
    if (password === undefined) return { name: found.name, role: found.role, password: accounts }
    if (!accounts) throw new HttpError(403, 'Personal passwords are off')
    const hashed = await lock(strong(password))
    const person = this.#invited(token) // again, as the link may have been used while the password was hashed
    person.hash = hashed
    delete person.invite
    await this.save()
    return { session: this.#session({ via: 'account', id: person.id }) }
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
    const { accounts, providers, shared } = this.data.methods
    return {
      people: this.data.people.map((p) => ({
        id: p.id, name: p.name, email: person(p.name).email, role: p.role, github: p.github,
        password: Boolean(p.hash), links: Object.keys(p.links ?? {}).filter((id) => this.#linked(p, id)), invited: p.invite && p.invite.until > Date.now(),
      })),
      methods: {
        accounts,
        providers: Object.fromEntries(Object.keys(PROVIDERS).map((id) => {
          const { clientSecret, on = false, ...rest } = providers[id] ?? {}
          return [id, { ...rest, on, ready: Boolean(clientSecret) }]
        })),
        shared: { on: shared.on, ...Object.fromEntries(SHARED.map((role) => [role, Boolean(shared[role])])) },
      },
    }
  }

  // Takes only what should change. An empty secret or password keeps the one that is there, null removes it.
  // `check(id, provider)` may refuse a provider before anything is saved.
  setMethods(input, check) {
    const saved = this.#methods.then(() => this.#setMethods(input, check))
    this.#methods = saved.catch(() => {})
    return saved
  }

  #methods = Promise.resolve() // one save at a time, so each starts from what the one before it saved

  async #setMethods({ accounts, providers = {}, shared }, check) {
    const next = structuredClone(this.data.methods)
    if (accounts !== undefined) next.accounts = accounts === true
    for (const [id, input] of Object.entries(providers)) {
      if (!Object.hasOwn(PROVIDERS, id)) throw new HttpError(400, 'Not found')
      const old = next.providers[id] ?? {}
      // `was` is the client ID on the page. A page opened before another admin saved would mix their secret with an old ID.
      if (input.was !== undefined && input.was !== (old.clientId ?? '')) throw new HttpError(409, 'Another admin changed this provider. Open this page again.')
      const text = (key) => String(input[key] ?? old[key] ?? '').trim()
      const set = { on: input.on === true, clientId: text('clientId') }
      if (id === 'microsoft') set.tenant = text('tenant').toLowerCase()
      if (id === 'oidc') Object.assign(set, { name: cleanName(text('name')), issuer: text('issuer').replace(/(\/\.well-known\/openid-configuration)?\/?$/, '') })
      // A secret belongs to one server and is never sent to the next one.
      set.clientSecret = String(input.clientSecret ?? '').trim() || (issuerOf(id, set) === issuerOf(id, old) ? old.clientSecret : undefined)
      if (set.on) {
        if (id === 'microsoft' && !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(set.tenant)) throw new HttpError(400, 'Enter the directory (tenant) ID from Microsoft, a code with four dashes')
        if (id === 'oidc' && !/^https:\/\/[^\s?#@]+$/.test(set.issuer)) throw new HttpError(400, 'Enter the address of the sign-in server. It starts with https://')
        if (!set.clientId || !set.clientSecret) throw new HttpError(400, 'Enter the client ID and the client secret')
        await check?.(id, set)
      }
      next.providers[id] = set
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

  // The settings of a provider people can use now, or null.
  provider(id) {
    const { providers } = this.data.methods
    return this.password && Object.hasOwn(providers, id) && providers[id].on ? providers[id] : null
  }

  signIns() {
    return Object.keys(PROVIDERS).filter((id) => this.provider(id)).map((id) => ({ id, name: nameOf(id, this.provider(id)) }))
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
