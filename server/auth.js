import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { Store } from './store.js'

const WEEK = 7 * 24 * 3600 * 1000
const hash = (text) => createHash('sha256').update(text).digest('hex')
const same = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)))
const slug = (name) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'someone'

export const person = (name) => ({ name, email: `${slug(name)}@people.informer.local` })
export const agent = (name) => ({ name, email: `${slug(name)}@agents.informer.local` })
// Names end up in git author lines, where these characters are not allowed.
export const cleanName = (name) => String(name ?? '').replace(/[<>\x00-\x1f\x7f]/g, '').trim().slice(0, 60)

export class Auth extends Store {
  constructor(file, password) {
    super(file)
    this.password = password
  }

  load() {
    return super.load(() => ({ secret: randomBytes(32).toString('hex'), tokens: [] }))
  }

  checkPassword(password) {
    return same(String(password ?? ''), this.password)
  }

  // The password is part of the signing key, so changing it signs everyone out.
  #sign(body) {
    return createHmac('sha256', this.data.secret + this.password).update(body).digest('base64url')
  }

  session(name) {
    const body = Buffer.from(JSON.stringify({ name, until: Date.now() + WEEK })).toString('base64url')
    return `${body}.${this.#sign(body)}`
  }

  readSession(cookie) {
    const [body, signature] = (cookie ?? '').split('.')
    if (!body || !signature || !same(signature, this.#sign(body))) return null
    const { name, until } = JSON.parse(Buffer.from(body, 'base64url'))
    return until > Date.now() ? name : null
  }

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
