// Connecting an agent without copying a token: it opens a page here, the person who is signed in there allows it, and
// the agent gets its secrets. This is OAuth 2.1 as the MCP specification asks for, for clients that register themselves:
// https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
import { createHash, randomBytes } from 'node:crypto'
import { cleanName } from './auth.js'
import { HttpError } from './git.js'

const REQUEST = 10 * 60_000 // time to sign in and decide
const CODE = 60_000
const secret = () => randomBytes(24).toString('base64url')
const LOCAL = ['localhost', '127.0.0.1', '[::1]']

// Where a client wants the browser sent back to: a page with https, a program on the person's own computer, or an app
// with its own kind of address, such as cursor://
function isPlace(text) {
  if (typeof text !== 'string' || text.length > 500 || !URL.canParse(text)) return false
  const { protocol, hostname, hash, username, password } = new URL(text)
  if (hash || username || password) return false
  if (protocol === 'http:') return LOCAL.includes(hostname)
  return protocol === 'https:' || (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^(javascript|data|vbscript|file|blob|about|filesystem|view-source|wss?|ftp):$/.test(protocol))
}

// A program picks a free port each time, so for this computer the port does not count.
function samePlace(registered, asked) {
  if (registered === asked) return true
  if (!isPlace(asked)) return false
  const [a, b] = [new URL(registered), new URL(asked)]
  if (a.protocol !== 'http:' || b.protocol !== 'http:') return false
  a.port = b.port = ''
  return a.href === b.href
}

// Errors in the form that OAuth clients read.
export class OAuthProblem extends Error {
  constructor(code, text, status = 400) {
    super(text)
    Object.assign(this, { code, status })
  }
}

export function createConnect(auth, agents) {
  // Both live for minutes only, so a restart just means starting again.
  const requests = new Map()
  const codes = new Map()
  const keep = (map, value, time) => {
    for (const [id, { until }] of map) if (until <= Date.now() || map.size >= 1000) map.delete(id) // oldest first
    const id = secret()
    map.set(id, { ...value, until: Date.now() + time })
    return id
  }
  const take = (map, id) => {
    const found = map.get(String(id))
    return found?.until > Date.now() ? found : null
  }

  // A client id carries what the client registered, signed. So nothing is stored for clients that nobody allowed yet.
  const read = (id) => {
    const [body, signature] = String(id ?? '').split('.')
    if (!signature || !auth.vouches(body, signature)) return null
    const { name, places } = JSON.parse(Buffer.from(body, 'base64url'))
    return { id, name, places }
  }

  const back = ({ place, state, issuer }, params) => {
    const url = new URL(place)
    for (const [key, value] of Object.entries({ ...params, state, iss: issuer })) if (value) url.searchParams.set(key, value)
    return url.href
  }

  const open = (id) => {
    const found = take(requests, id)
    if (!found) throw new HttpError(410, 'This request to connect ran out or was answered already. Start it again from the agent.')
    return found
  }

  return {
    // What clients read first, to find the addresses below.
    document(path, origin) {
      if (/^\/\.well-known\/oauth-protected-resource(\/mcp)?$/.test(path)) return { resource: `${origin}/mcp`, authorization_servers: [origin], bearer_methods_supported: ['header'], resource_name: 'Informer' }
      if (path === '/.well-known/oauth-authorization-server') return {
        issuer: origin, authorization_endpoint: `${origin}/oauth/authorize`, token_endpoint: `${origin}/oauth/token`, registration_endpoint: `${origin}/oauth/register`,
        response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'], authorization_response_iss_parameter_supported: true,
      }
    },
    challenge: (origin, sent) => `Bearer ${sent ? 'error="invalid_token", ' : ''}resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`,

    register({ client_name: name, redirect_uris: places }) {
      if (!Array.isArray(places) || !places.length || places.length > 10 || !places.every(isPlace) || places.join('').length > 2000) throw new OAuthProblem('invalid_redirect_uri', 'redirect_uris must hold 1 to 10 addresses with https, on localhost, or of an app')
      const client = { name: cleanName(name) || 'Agent', places }
      const body = Buffer.from(JSON.stringify(client)).toString('base64url')
      return {
        client_id: `${body}.${auth.vouch(body)}`, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: client.name, redirect_uris: places,
        grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
      }
    },

    // The browser arrives. Returns where to send it: to the page that asks, or back with an error.
    begin(query, origin) {
      const client = read(query.get('client_id'))
      const place = query.get('redirect_uri') ?? (client?.places.length === 1 ? client.places[0] : null)
      // Without a known client and place nothing is sent anywhere.
      if (!client || !client.places.some((known) => samePlace(known, place))) throw new HttpError(400, 'This request to connect is not valid. Start it again from the agent.')
      const request = { client, place, state: query.get('state')?.slice(0, 2000), issuer: origin, challenge: query.get('code_challenge') }
      // Only a program on this computer is sent its error unasked. Any other place could use this server to forward people.
      const fail = (error, text) => {
        if (new URL(place).protocol !== 'http:') throw new HttpError(400, 'This request to connect is not valid. Start it again from the agent.')
        return back(request, { error, error_description: text })
      }
      if (query.get('response_type') !== 'code') return fail('unsupported_response_type', 'Only code is supported')
      if (!/^[\w-]{43}$/.test(request.challenge ?? '') || query.get('code_challenge_method') !== 'S256') return fail('invalid_request', 'PKCE with S256 is required')
      if (query.has('resource') && !isHere(query.get('resource'), origin)) return fail('invalid_target', `The resource here is ${origin}/mcp`)
      return `/#/connect/${keep(requests, request, REQUEST)}`
    },

    // For the page that asks. The name comes from the client itself, so the place is what people can go by.
    show(id) {
      const { client, place } = open(id)
      const { protocol, host, hostname } = new URL(place)
      const local = protocol === 'http:'
      return { name: client.name, place: protocol === 'https:' ? host : local ? hostname : protocol.slice(0, -1), kind: local ? 'computer' : protocol === 'https:' ? 'site' : 'app' }
    },

    // `again` is the id of an agent that connects anew instead of a new one.
    answer(user, { id, allow, again, ...input }) {
      const request = open(id)
      if (allow !== true) {
        requests.delete(id)
        return { location: back(request, { error: 'access_denied' }) }
      }
      const plan = again ? { again: agents.mine(user, again), days: agents.days(input.days) } : agents.plan(user, input)
      requests.delete(id)
      return { location: back(request, { code: keep(codes, { ...request, plan, user: { id: user.id, name: user.name, role: user.role } }, CODE) }) }
    },

    // A client trades the code for its secrets, or an old secret for the next.
    async token(form, origin, address) {
      const client = read(form.get('client_id'))
      if (!client) throw new OAuthProblem('invalid_client', 'Unknown client. Register again.', 401)
      if (form.has('resource') && !isHere(form.get('resource'), origin)) throw new OAuthProblem('invalid_target', `The resource here is ${origin}/mcp`)
      if (form.get('grant_type') === 'refresh_token') {
        const pair = await agents.renew(form.get('refresh_token') ?? '', client.id, address)
        if (!pair) throw new OAuthProblem('invalid_grant', 'This connection ended. Connect again.')
        return pair
      }
      if (form.get('grant_type') !== 'authorization_code') throw new OAuthProblem('unsupported_grant_type', 'Use authorization_code or refresh_token')
      const code = form.get('code')
      const found = take(codes, code)
      codes.delete(code) // works once, also when the rest is wrong
      const proven = found && createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url') === found.challenge
      // Read again, as the person may have been removed or got another role since they allowed it.
      const user = found && (found.user.id === undefined ? found.user : auth.user(found.user.id))
      if (!proven || !user || found.client.id !== client.id || (form.get('redirect_uri') ?? found.place) !== found.place) throw new OAuthProblem('invalid_grant', 'This code is not valid')
      try {
        return await agents.connect(user, found.plan, client)
      } catch (error) {
        if (error instanceof HttpError) throw new OAuthProblem('invalid_grant', error.message) // for example a name that was taken meanwhile
        throw error
      }
    },

    clear() {
      requests.clear()
      codes.clear()
    },
  }
}

// Clients name the server they want secrets for, with or without the path.
function isHere(resource, origin) {
  return URL.canParse(resource) && [origin, `${origin}/mcp`].includes(new URL(resource).href.replace(/\/$/, ''))
}
