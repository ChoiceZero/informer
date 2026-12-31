import { randomBytes } from 'node:crypto'
import { BlockList, isIP } from 'node:net'
import { say } from '../public/i18n.js'
import { ACCESS, DAYS, atLeast } from '../public/roles.js'
import { agent as identity, cleanName, hash } from './auth.js'
import { HttpError, checkPath } from './git.js'
import { allSaved } from './store.js'

const DAY = 24 * 3600 * 1000
const MINUTE = 60_000
const HOUR = 3600_000
const secret = () => randomBytes(24).toString('base64url')
const inside = (path, folders) => folders.some((f) => path === f || path.startsWith(`${f}/`))

// The address a request came from. Each proxy adds the address it saw to the end of the header, so only as many
// entries as there are proxies can be believed. Anyone can send the ones before them.
export function addressOf(req, proxies = 0) {
  const chain = [...String(req.headers['x-forwarded-for'] ?? '').split(',').map((part) => part.trim()).filter(Boolean), req.socket.remoteAddress ?? '']
  return (chain.at(-1 - proxies) ?? '').replace(/^::ffff:(?=\d+\.)/i, '')
}

function blockList(addresses) {
  const list = new BlockList()
  for (const entry of addresses) {
    const [ip, bits] = entry.split('/')
    const family = isIP(ip) === 6 ? 'ipv6' : 'ipv4'
    if (bits === undefined) list.addAddress(ip, family)
    else list.addSubnet(ip, Number(bits), family)
  }
  return list
}
const reaches = (addresses, address) => !addresses?.length || (isIP(address) > 0 && blockList(addresses).check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4'))

const lines = (value) => {
  if (!Array.isArray(value) || value.length > 50) throw new HttpError(400, 'Use at most 50 lines')
  return [...new Set(value.map(String).filter((line) => line.trim()))]
}
const CHECKS = {
  access: (value) => {
    if (!ACCESS.includes(value)) throw new HttpError(400, 'Choose what the agent may do')
    return value
  },
  branches: (value) => (value === 'all' ? 'all' : 'own'),
  // Spaces stay, as they are part of the name of a folder.
  read: (value) => lines(value).map((line) => line.replace(/^(\.?\/)+|\/+$/g, '')).filter(Boolean).map(checkPath),
  write: (value) => CHECKS.read(value),
  addresses: (value) => lines(value).map((line) => line.trim()).map((line) => {
    const [, ip, bits] = /^([^/]+)(?:\/(\d{1,3}))?$/.exec(line) ?? []
    const family = isIP(ip ?? '')
    if (!family || Number(bits ?? 0) > (family === 6 ? 128 : 32)) throw new HttpError(400, say`"${line}" is not an address like 203.0.113.7 or 10.0.0.0/8`)
    return line
  }),
  perMinute: (value) => {
    if (!Number.isInteger(value) || value < 0 || value > 6000) throw new HttpError(400, 'Requests per minute is a whole number up to 6000')
    return value
  },
}

// The agents that may connect: whose they are, what they may do, and what they prove themselves with. They are kept
// in auth.json, because they stand and fall with the people there.
//   { id, name, created, until, by, owner?, paused?, used?, hash | session, access, branches, read, write, addresses, perMinute }
// Without an owner an agent belongs to the workspace, and all admins look after it.
export class Agents {
  #calls = new Map() // agent id to the times of its calls in the last minute
  #answers = new Map() // renewals of the last minute, see renew()

  constructor(auth, owners) {
    Object.assign(this, { auth, owners })
  }

  get #all() {
    return this.auth.data.tokens
  }

  /* ---------- looking after them ---------- */

  // People see their own agents, admins all of them.
  #sees(user, agent) {
    return user.role === 'admin' || (user.id !== undefined && agent.owner === user.id)
  }

  #find(user, id) {
    const found = this.#all.find((a) => a.id === id && this.#sees(user, a))
    if (!found) throw new HttpError(404, 'This agent was disconnected')
    return found
  }

  // The id, if this person looks after that agent.
  mine(user, id) {
    return this.#find(user, id).id
  }

  days(value = 90) {
    if (!DAYS.includes(value)) throw new HttpError(400, 'Choose how long it may connect')
    return value
  }

  list(user) {
    return this.#all.filter((a) => this.#sees(user, a)).map((a) => {
      const { hash, session, ...agent } = a
      const owner = this.auth.user(agent.owner)
      const { access, branches } = this.#limits(agent)
      return {
        read: [], write: [], addresses: [], perMinute: 0, ...agent, access: agent.access ?? 'suggest', branches: agent.branches ?? 'all',
        email: identity(agent.name).email, mine: agent.owner === user.id, owner: owner && agent.owner ? { name: owner.name, role: owner.role } : null,
        // What is left of its access while its owner has a lower role.
        now: { access, branches }, browser: session ? session.name : null, state: this.#state(a),
      }
    })
  }

  // The addresses under which this person's agents sign their changes.
  emailsOf(user) {
    return user.id === undefined ? [] : this.#all.filter((a) => a.owner === user.id).map((a) => identity(a.name).email)
  }

  emailOf(id) {
    const found = this.#all.find((a) => a.id === id)
    return found && identity(found.name).email
  }

  // Checks a new agent without adding it.
  plan(user, { name, days, ...input }) {
    if (user.id === undefined && user.role !== 'admin') throw new HttpError(403, 'Sign in with an account of your own to connect agents. A shared password does not say who you are.')
    return { name: this.#free(name), days: this.days(days), ...this.#checked({ access: 'suggest', branches: 'own', ...input }) }
  }

  async create(user, input) {
    const { days, ...plan } = this.plan(user, input)
    const token = `inf_${secret()}`
    const added = this.#add(user, plan, days)
    added.hash = hash(token)
    await this.#keep(added)
    return { id: added.id, name: added.name, token }
  }

  // Saves the new secrets of an agent. Nobody gets them when that fails, so the ones from `before` have to go on
  // working, unless they changed again meanwhile. An agent without any before was new, and goes. A new one starts
  // without branches, whatever an earlier one with its name left behind.
  async #keep(agent, before) {
    const { hash, session } = agent
    try {
      if (!before) await this.owners.move(identity(agent.name).email)
      await this.auth.save()
    } catch (error) {
      if (!before) this.auth.data.tokens = this.#all.filter((a) => a !== agent)
      else if (agent.hash === hash && agent.session === session) Object.assign(agent, before)
      throw error
    }
  }

  #add(user, plan, days) {
    const added = { id: randomBytes(6).toString('hex'), created: Date.now(), until: until(days), by: user.name, owner: user.id, ...plan }
    this.#all.push(added)
    return added
  }

  // Two agents that git would record with the same address could write to each other's branches.
  #free(name, except) {
    const clean = cleanName(name)
    if (!clean) throw new HttpError(400, 'Give the agent a name')
    if (this.#all.some((a) => a !== except && identity(a.name).email === identity(clean).email)) throw new HttpError(409, say`There is already an agent named ${clean}`)
    return clean
  }

  #checked(input) {
    return Object.fromEntries(Object.entries(CHECKS).filter(([key]) => input[key] !== undefined).map(([key, check]) => [key, check(input[key])]))
  }

  // Takes only what should change.
  async change(user, id, { name, paused, ...input }) {
    const found = this.#find(user, id)
    const next = this.#checked(input)
    if (name !== undefined && name !== found.name) next.name = this.#free(name, found)
    if (paused !== undefined) {
      // An agent that an admin stopped starts again only with an admin.
      if (found.paused === 'admin' && user.role !== 'admin') throw new HttpError(403, 'An admin stopped this agent')
      next.paused = paused ? (user.role === 'admin' && found.owner !== user.id ? 'admin' : 'owner') : undefined
    }
    const before = identity(found.name).email
    Object.assign(found, next)
    const after = identity(found.name).email
    // What an earlier agent with the new name left behind goes first.
    if (after !== before) await allSaved([this.owners.move(after), this.#hand(before, after)])
    await this.auth.save()
  }

  // A new token for the same agent. The old one stops now.
  async replace(user, id, days) {
    const found = this.#find(user, id)
    const token = `inf_${secret()}`
    const before = secrets(found)
    Object.assign(found, { until: until(this.days(days)), hash: hash(token), session: undefined })
    await this.#keep(found, before)
    return { id, name: found.name, token }
  }

  async remove(user, id) {
    await this.#drop([this.#find(user, id)])
  }

  // With a person go their agents.
  async leave(owner) {
    await this.#drop(this.#all.filter((a) => a.owner === owner))
  }

  async removeAll() {
    this.auth.data.tokens = []
    this.#answers.clear()
    await this.auth.save()
  }

  // The branches of an agent go to its owner, so that they can still finish them, and no later agent with the same name gets them.
  async #drop(agents) {
    this.auth.data.tokens = this.#all.filter((a) => !agents.includes(a))
    // At once, so that one failed save does not keep the other from the disk.
    await allSaved([this.auth.save(), ...agents.map(({ name, owner }) => this.#hand(identity(name).email, this.auth.user(owner)?.email))])
  }

  async #hand(from, to) {
    if (!this.#all.some((a) => identity(a.name).email === from)) await this.owners.move(from, to)
  }

  /* ---------- letting them in ---------- */

  #state(agent) {
    if (!this.auth.user(agent.owner)) return 'gone'
    if (agent.until && agent.until <= Date.now()) return 'expired'
    if (!agent.hash && !agent.session?.renewal) return 'ended' // its secret was used twice, see renew()
    return agent.paused ? 'paused' : 'on'
  }

  // An agent never does more than its owner: viewers only read, and contributors write only to branches of their own.
  #limits(agent) {
    const owner = this.auth.user(agent.owner)
    return { access: atLeast(owner?.role, 'contributor') ? agent.access ?? 'suggest' : 'read', branches: agent.branches ?? 'all', owner }
  }

  // Who sends this request, or why they may not: { refused: { status, message, agent? } }.
  async open(header, address) {
    const key = hash(/^Bearer (\S+)$/i.exec(header ?? '')?.[1] ?? '')
    const agent = header && this.#all.find((a) => a.hash === key || (a.session?.access === key && a.session.accessUntil > Date.now()))
    const refuse = (status, message) => ({ refused: { status, message, agent } })
    if (!agent) return refuse(401, 'Missing or unknown agent token')
    const state = this.#state(agent)
    if (state === 'gone') return refuse(401, 'The person who connected this agent was removed')
    if (state === 'expired') return refuse(401, 'The time of this agent ran out. Give it a new token, or connect it again.')
    if (!reaches(agent.addresses, address)) return refuse(403, `This agent may not connect from ${address || 'an unknown address'}`)
    if (state === 'paused') return refuse(403, 'This agent is paused')
    if (!(agent.used > Date.now() - MINUTE)) {
      agent.used = Date.now()
      await this.auth.save()
    }
    const { access, branches, owner } = this.#limits(agent)
    const [read, write] = [agent.read ?? [], agent.write ?? []]
    const reads = (path) => !read.length || inside(path, read)
    return {
      id: agent.id, ...identity(agent.name), access, branches, read, write, owner: owner && { ...owner, agents: this.emailsOf(owner) }, reads,
      may: (action) => ACCESS.indexOf(access) >= ACCESS.indexOf(action),
      writes: (path) => reads(path) && (!write.length || inside(path, write)),
      wait: () => this.#wait(agent.id, agent.perMinute ?? 0),
    }
  }

  // Counts a call. Returns the seconds to wait when there were too many.
  #wait(id, limit) {
    if (!limit) return 0
    const now = Date.now()
    const recent = (this.#calls.get(id) ?? []).filter((at) => at > now - MINUTE)
    this.#calls.set(id, recent)
    if (recent.length >= limit) return Math.ceil((recent[0] + MINUTE - now) / 1000)
    recent.push(now)
    return 0
  }

  /* ---------- agents that were approved in the browser ---------- */

  // Those hold two short secrets instead of a token: one that opens /mcp for an hour, and one that gets the next pair.
  // `again` is the id of an agent of this person that connects anew and keeps its name, limits and history.
  async connect(user, { again, days, ...plan }, client) {
    const known = again && this.#find(user, again)
    const before = known && secrets(known)
    const found = known || this.#add(user, { ...plan, name: this.#free(plan.name) }, days)
    if (again) Object.assign(found, { hash: undefined, until: until(days) })
    found.session = { name: client.name, client: hash(client.id) }
    return this.#pair(found, before)
  }

  async #pair(agent, before) {
    // The first part stays for as long as the connection does, so that an old secret of it is still recognized.
    const family = agent.session.family ?? secret()
    const [access, renewal] = [`ina_${secret()}`, `inr_${family}.${secret()}`]
    agent.session = { ...agent.session, family, access: hash(access), accessUntil: Date.now() + HOUR, renewal: hash(renewal) }
    await this.#keep(agent, before)
    return { access_token: access, token_type: 'Bearer', expires_in: HOUR / 1000, refresh_token: renewal }
  }

  // Returns null when the secret is not good. Each works once. For a minute, asking again gets the same answer: the first
  // one may have been lost, or two windows of a client asked at once. After that somebody copied it, so the pair ends.
  async renew(token, clientId, address) {
    const key = hash(token)
    const [client, now] = [hash(clientId), Date.now()]
    const family = /^inr_([\w-]+)\./.exec(token)?.[1]
    const agent = family && this.#all.find((a) => a.session?.client === client && a.session.family === family)
    if (!agent || !['on', 'paused'].includes(this.#state(agent)) || !reaches(agent.addresses, address)) return null
    const known = this.#answers.get(key)
    if (known && known.at > now - MINUTE) return known.answer
    if (agent.session.renewal !== key) {
      agent.session = { name: agent.session.name }
      await this.auth.save()
      return null
    }
    const answer = this.#pair(agent, secrets(agent))
    for (const [old, { at }] of this.#answers) if (at <= now - MINUTE) this.#answers.delete(old)
    this.#answers.set(key, { at: now, answer })
    answer.catch(() => this.#answers.delete(key)) // asking again tries again
    return answer
  }
}

const secrets = ({ hash, session, until }) => ({ hash, session, until })
const until = (days) => (days ? Date.now() + days * DAY : undefined)
