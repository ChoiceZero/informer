// Signing in with GitHub. An admin registers an OAuth app there and enters its ID and secret in Settings, Security.
// Informer asks for no permissions, reads the public name once, and keeps no GitHub token.
import { randomBytes } from 'node:crypto'
import { HttpError } from './git.js'

const HOME = 'https://github.com/login/oauth'
const failed = () => new HttpError(502, 'GitHub did not confirm the sign-in. Try again.')

// Where to send the browser, and what to remember until it comes back. GitHub uses the callback address registered
// there, so nothing in this request can lead it elsewhere.
export function start({ clientId }, back) {
  const state = randomBytes(24).toString('base64url')
  return { location: `${HOME}/authorize?${new URLSearchParams({ client_id: clientId, state })}`, cookie: `${state}.${Buffer.from(back ?? '').toString('base64url')}` }
}

// The profile and the place in the app to return to.
export async function finish({ clientId, clientSecret }, query, cookie, request) {
  const [state, back = ''] = (cookie ?? '').split('.')
  if (!state || query.get('state') !== state || !query.get('code')) throw failed()
  const ask = async (url, options) => {
    const response = await request(url, { ...options, signal: AbortSignal.timeout(10_000) }).catch(() => { throw new HttpError(502, 'The server cannot reach GitHub') })
    return response.ok ? response.json().catch(() => null) : null
  }
  const grant = await ask(`${HOME}/access_token`, {
    method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code: query.get('code') }),
  })
  const profile = typeof grant?.access_token === 'string' && await ask('https://api.github.com/user', { headers: { accept: 'application/vnd.github+json', 'user-agent': 'Informer', authorization: `Bearer ${grant.access_token}` } })
  if (!Number.isInteger(profile?.id) || typeof profile.login !== 'string') throw failed()
  const hash = Buffer.from(back, 'base64url').toString()
  return { profile: { id: profile.id, login: profile.login }, back: /^#\/[\x21-\x7e]*$/.test(hash) ? hash : '' }
}
