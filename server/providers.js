// Signing in with an account from somewhere else. An admin registers Informer there and enters its client ID and secret
// in Settings, Security. Informer asks only who someone is, once per sign-in, and keeps no token.
import { createHash, randomBytes } from 'node:crypto'
import { say } from '../public/i18n.js'
import { PROVIDERS } from '../public/providers.js'
import { HttpError } from './git.js'

const secret = () => randomBytes(24).toString('base64url')
const bare = (address) => String(address).replace(/\/$/, '')
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
const decode = (text) => { try { return JSON.parse(Buffer.from(text ?? '', 'base64url')) } catch { return null } }

export const issuerOf = (id, { tenant, issuer }) => PROVIDERS[id].issuer ?? (id === 'microsoft' ? `https://login.microsoftonline.com/${tenant}/v2.0` : issuer)
export const nameOf = (id, { name } = {}) => (id === 'oidc' && name) || PROVIDERS[id].name

async function ask(request, url, options) {
  const response = await request(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(10_000) }).catch(() => { throw new HttpError(502, say`The server cannot reach ${new URL(url).host}`) })
  return response.ok ? response.json().catch(() => null) : null
}

// Where this provider signs people in. Also run when an admin saves the settings, to catch a wrong address early.
export async function discover(id, method, request) {
  if (id === 'github') return { authorization_endpoint: 'https://github.com/login/oauth/authorize', token_endpoint: 'https://github.com/login/oauth/access_token', token_endpoint_auth_methods_supported: ['client_secret_post'] }
  const issuer = issuerOf(id, method)
  const found = await ask(request, `${issuer}/.well-known/openid-configuration`)
  const safe = found && [found.authorization_endpoint, found.token_endpoint].every((url) => URL.canParse(url) && url.startsWith('https://'))
  if (!safe || bare(found.issuer) !== issuer) throw new HttpError(502, say`${issuer} did not answer as an OpenID Connect server. Check what you entered.`)
  return found
}

// Where to send the browser, and what to remember in a cookie until it comes back.
export async function start(id, method, { back, invite, callback }, request) {
  const { authorization_endpoint } = await discover(id, method, request)
  const kept = { id, state: secret(), nonce: secret(), verifier: secret() + secret(), back: String(back ?? '').slice(0, 1000), invite, callback }
  const location = new URL(authorization_endpoint)
  const query = {
    response_type: 'code', client_id: method.clientId, redirect_uri: callback, state: kept.state,
    code_challenge: createHash('sha256').update(kept.verifier).digest('base64url'), code_challenge_method: 'S256',
    ...(id !== 'github' && { scope: 'openid', nonce: kept.nonce }),
  }
  for (const [key, value] of Object.entries(query)) location.searchParams.set(key, value)
  return { location: location.href, cookie: encode(kept) }
}

// The account that signed in, as the issuer and its number there: the only pair that never moves to someone else.
export async function finish(id, method, query, cookie, request) {
  const failed = () => new HttpError(502, say`${nameOf(id, method)} did not confirm the sign-in. Try again.`)
  const kept = decode(cookie)
  if (!kept?.state || kept.id !== id || query.get('state') !== kept.state || !query.get('code')) throw failed()
  const { token_endpoint, issuer, token_endpoint_auth_methods_supported: ways = ['client_secret_basic'] } = await discover(id, method, request)
  const { clientId, clientSecret } = method
  const post = ways.includes('client_secret_post')
  const grant = await ask(request, token_endpoint, {
    method: 'POST',
    headers: {
      accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded',
      ...(!post && { authorization: `Basic ${Buffer.from([clientId, clientSecret].map(encodeURIComponent).join(':')).toString('base64')}` }),
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: query.get('code'), redirect_uri: kept.callback, code_verifier: kept.verifier, client_id: clientId, ...(post && { client_secret: clientSecret }) }).toString(),
  })
  const back = /^#\/[\x21-\x7e]*$/.test(kept.back) ? kept.back : ''
  const result = (number, login) => ({ account: `${issuerOf(id, method)} ${number}`, login, back, invite: kept.invite })

  if (id === 'github') {
    const profile = typeof grant?.access_token === 'string' && await ask(request, 'https://api.github.com/user', { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Informer', authorization: `Bearer ${grant.access_token}` } })
    if (!Number.isInteger(profile?.id) || typeof profile.login !== 'string') throw failed()
    return result(profile.id, profile.login)
  }
  // The token comes straight from the provider over HTTPS, which the standard accepts in place of checking its
  // signature (OpenID Connect Core, 3.1.3.7).
  const token = decode(grant?.id_token?.split?.('.')[1])
  const meant = token && [token.aud].flat().includes(clientId) && (token.azp ?? clientId) === clientId
  if (!meant || token.iss !== issuer || token.nonce !== kept.nonce || !(token.exp * 1000 > Date.now()) || typeof token.sub !== 'string' || !token.sub) throw failed()
  return result(token.sub)
}
