import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, mock, test } from 'node:test'
import { Client, StreamableHTTPClientTransport, UnauthorizedError } from '@modelcontextprotocol/client'
import { createApp } from '../server/index.js'

const PASSWORD = 'correct horse battery'
const BACK = 'http://localhost:7777/callback'
const VERIFIER = 'v'.repeat(43)
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url')
let app, dir, base, admin, person

const call = (who, method, path, body) => fetch(base + path, { method, redirect: 'manual', headers: { ...(body && { 'content-type': 'application/json' }), ...(who && { cookie: who }) }, body: body && JSON.stringify(body) })
const ok = async (...args) => {
  const response = await call(...args)
  const value = await response.json()
  assert.ok(response.ok, JSON.stringify(value))
  return value
}
const session = (response) => response.headers.getSetCookie().find((c) => c.startsWith('informer=')).split(';')[0]
const register = async (places, name = 'Tool') => (await ok('', 'POST', '/oauth/register', { client_name: name, redirect_uris: places })).client_id
const authorize = (id, more) => call('', 'GET', `/oauth/authorize?${new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: BACK, code_challenge: CHALLENGE, code_challenge_method: 'S256', state: 's1', ...more })}`)
const requestOf = (response) => { assert.equal(response.status, 302); return /^\/#\/connect\/([\w-]+)$/.exec(response.headers.get('location'))[1] }
const allow = (who, id, input) => ok(who, 'POST', '/api/connect', { id, allow: true, ...input }).then(({ location }) => new URL(location).searchParams)
const token = async (form) => {
  const response = await fetch(`${base}/oauth/token`, { method: 'POST', body: new URLSearchParams(form) })
  return { status: response.status, ...await response.json() }
}
const knock = async (secret) => (await fetch(`${base}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' })).status
async function connected(name) {
  const id = await register([BACK])
  const code = (await allow(admin, requestOf(await authorize(id)), { name })).get('code')
  return { id, code, ...await token({ grant_type: 'authorization_code', client_id: id, code, code_verifier: VERIFIER, redirect_uri: BACK }) }
}
const renew = (client, refresh) => token({ grant_type: 'refresh_token', client_id: client, refresh_token: refresh })

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'informer-connect-'))
  app = await createApp({ dataDir: dir, password: PASSWORD })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${app.server.address().port}`
  admin = session(await call('', 'POST', '/api/login', { name: 'Root', password: PASSWORD }))
  const { token } = await ok(admin, 'POST', '/api/people', { name: 'Ada', role: 'contributor' })
  person = session(await call('', 'POST', '/api/join', { token, password: 'a password of Ada' }))
})
after(async () => {
  app.server.close()
  app.server.closeAllConnections()
  await rm(dir, { recursive: true })
})

test('a client that knows only the address connects after a person allows it, and stays connected', async () => {
  const kept = {}
  let page
  const provider = {
    redirectUrl: BACK, clientMetadata: { client_name: 'Test tool', redirect_uris: [BACK], grant_types: ['authorization_code', 'refresh_token'], token_endpoint_auth_method: 'none' },
    state: () => 'my-state', clientInformation: () => kept.client, saveClientInformation: (v) => { kept.client = v }, tokens: () => kept.tokens, saveTokens: (v) => { kept.tokens = v },
    codeVerifier: () => kept.verifier, saveCodeVerifier: (v) => { kept.verifier = v }, discoveryState: () => kept.found, saveDiscoveryState: (v) => { kept.found = v }, redirectToAuthorization: (url) => { page = url },
  }
  const transport = () => new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { authProvider: provider })
  const first = transport()
  await assert.rejects(new Client({ name: 'test', version: '1' }).connect(first), UnauthorizedError)

  const request = requestOf(await fetch(page, { redirect: 'manual' }))
  assert.deepEqual(await ok(person, 'GET', `/api/connect?id=${request}`), { name: 'Test tool', place: 'localhost', kind: 'computer' })
  assert.equal((await call('', 'POST', '/api/connect', { id: request, allow: true, name: 'x' })).status, 401)
  const answer = await allow(person, request, { name: 'Ada tool', days: 7, access: 'comment' })
  assert.equal(answer.get('state'), 'my-state')
  await first.finishAuth(answer)

  const client = new Client({ name: 'test', version: '1' })
  await client.connect(transport())
  assert.ok(!(await client.listTools()).tools.some((tool) => tool.name === 'write_doc'))
  const [agent] = (await ok(person, 'GET', '/api/agents')).agents
  assert.deepEqual([agent.name, agent.browser, agent.access, agent.state, agent.owner.name], ['Ada tool', 'Test tool', 'comment', 'on', 'Ada'])

  // An hour later the client gets new secrets by itself.
  const before = kept.tokens.access_token
  app.auth.data.tokens[0].session.accessUntil = 0
  await client.listTools()
  assert.notEqual(kept.tokens.access_token, before)
  await client.close()
})

test('only addresses that belong to the client get an answer', async () => {
  for (const place of ['http://example.com/cb', 'javascript://x/%0aalert(1)', 'data:text/html,x', 'JavaScript:alert(1)', 'https://a:b@example.com/', 'https://example.com/#x', 'not an address', 5]) {
    assert.equal((await call('', 'POST', '/oauth/register', { redirect_uris: [place] })).status, 400, String(place))
  }
  const id = await register([BACK, 'https://example.com/cb', 'cursor://app/cb'])
  requestOf(await authorize(id, { redirect_uri: 'http://localhost:9999/callback' })) // any free port
  requestOf(await authorize(id, { redirect_uri: 'cursor://app/cb' }))
  for (const place of ['http://localhost:7777/other', 'http://127.0.0.1:7777/callback', 'https://example.com/cb2', 'https://example.com:444/cb', 'https://example.org/cb']) assert.equal((await authorize(id, { redirect_uri: place })).status, 400, place)
  const [body, signature] = id.split('.')
  const forged = Buffer.from(JSON.stringify({ name: 'Tool', places: ['https://example.org/cb'] })).toString('base64url')
  for (const other of [`${forged}.${signature}`, body, `${body}.`, '']) assert.equal((await authorize(other)).status, 400)

  // A mistake is told to a program on this computer. Another place is not sent anybody before a person agrees.
  const wrong = { code_challenge_method: 'plain' }
  assert.match((await authorize(id, wrong)).headers.get('location'), /^http:\/\/localhost:7777\/callback\?error=invalid_request/)
  assert.equal((await authorize(id, { ...wrong, redirect_uri: 'https://example.com/cb' })).status, 400)
  assert.match((await authorize(id, { resource: 'https://example.com/mcp' })).headers.get('location'), /invalid_target/)
})

test('a code works once, for the client that asked, with its proof', async () => {
  const id = await register([BACK])
  const fresh = async (name) => (await allow(admin, requestOf(await authorize(id)), { name })).get('code')
  const form = { grant_type: 'authorization_code', client_id: id, code_verifier: VERIFIER, redirect_uri: BACK }
  const wrong = { code_verifier: 'w'.repeat(43), client_id: await register([BACK], 'Other'), redirect_uri: 'http://localhost:1/callback' }
  for (const [key, value] of Object.entries(wrong)) {
    const code = await fresh(`Wrong ${key}`)
    assert.equal((await token({ ...form, code, [key]: value })).error, 'invalid_grant', key)
    assert.equal((await token({ ...form, code })).error, 'invalid_grant', `${key}: the code is used up`)
  }
  const done = await connected('Once')
  assert.equal(await knock(done.access_token), 200)
  assert.equal((await token({ ...form, client_id: done.id, code: done.code })).error, 'invalid_grant')
  const { agents } = await ok(admin, 'GET', '/api/agents')
  assert.ok(!agents.some((a) => a.name.startsWith('Wrong')), 'nothing is added before the client is there')
})

test('a request is answered once, and no is no', async () => {
  const id = await register([BACK])
  const request = requestOf(await authorize(id))
  const { location } = await ok(admin, 'POST', '/api/connect', { id: request, allow: false })
  assert.match(location, /error=access_denied/)
  assert.doesNotMatch(location, /code=/)
  assert.equal((await call(admin, 'POST', '/api/connect', { id: request, allow: true, name: 'Late' })).status, 410)
  // A name that is taken can be corrected.
  const second = requestOf(await authorize(id))
  assert.equal((await call(admin, 'POST', '/api/connect', { id: second, allow: true, name: 'Once' })).status, 409)
  assert.ok((await allow(admin, second, { name: 'Free' })).get('code'))
})

test('a renewal gives the same answer for a minute, and later use ends the connection', async () => {
  const { id, access_token: access, refresh_token: refresh } = await connected('Renewer')
  assert.equal(await knock(refresh), 401, 'a renewal secret does not open the door')
  const [one, two] = await Promise.all([renew(id, refresh), renew(id, refresh)])
  assert.equal(one.access_token, two.access_token)
  assert.deepEqual([await knock(access), await knock(one.access_token)], [401, 200])
  assert.equal((await renew(await register([BACK], 'Other'), one.refresh_token)).error, 'invalid_grant', 'another client')

  const third = await renew(id, one.refresh_token)
  const real = Date.now
  mock.method(Date, 'now', () => real() + 61_000)
  try {
    assert.equal((await renew(id, refresh)).error, 'invalid_grant')
    assert.equal((await renew(id, third.refresh_token)).error, 'invalid_grant', 'an old secret ends the whole connection')
    assert.equal(await knock(third.access_token), 401)
  } finally { mock.restoreAll() }
  const agent = (await ok(admin, 'GET', '/api/agents')).agents.find((a) => a.name === 'Renewer')
  assert.equal(agent.state, 'ended')

  // Allowing it again keeps the agent. A person cannot take over the agent of somebody else.
  const request = requestOf(await authorize(id))
  assert.equal((await call(person, 'POST', '/api/connect', { id: request, allow: true, again: agent.id })).status, 404)
  const code = (await allow(admin, request, { again: agent.id, days: 7 })).get('code')
  const next = await token({ grant_type: 'authorization_code', client_id: id, code, code_verifier: VERIFIER, redirect_uri: BACK })
  assert.equal(await knock(next.access_token), 200)
  const now = (await ok(admin, 'GET', '/api/agents')).agents.filter((a) => a.name === 'Renewer')
  assert.deepEqual([now.length, now[0].id, now[0].state], [1, agent.id, 'on'])
  await ok(admin, 'DELETE', `/api/agents?id=${agent.id}`)
  assert.equal((await renew(id, next.refresh_token)).error, 'invalid_grant')
})

test('a renewal that could not be saved works on the next try', async () => {
  const { id, access_token: access, refresh_token: refresh } = await connected('Full disk')
  const agent = (await ok(admin, 'GET', '/api/agents')).agents.find((a) => a.name === 'Full disk')
  const code = (await allow(admin, requestOf(await authorize(id)), { again: agent.id })).get('code')
  await mkdir(join(dir, 'auth.json.tmp')) // nothing can be written there now
  const errors = mock.method(console, 'error', () => {})
  try {
    assert.equal((await renew(id, refresh)).access_token, undefined)
    assert.equal((await token({ grant_type: 'authorization_code', client_id: id, code, code_verifier: VERIFIER, redirect_uri: BACK })).access_token, undefined)
    assert.equal((await call(admin, 'POST', '/api/agents/token', { id: agent.id })).status, 500)
    assert.equal((await call(admin, 'POST', '/api/agents', { name: 'Half made' })).status, 500)
  } finally {
    errors.mock.restore()
    await rm(join(dir, 'auth.json.tmp'), { recursive: true })
  }
  assert.equal(await knock(access), 200)
  assert.equal(await knock((await renew(id, refresh)).access_token), 200)
  await ok(admin, 'POST', '/api/agents', { name: 'Half made' })
})

test('a person who is removed before the client comes back connects nothing', async () => {
  const { token: link } = await ok(admin, 'POST', '/api/people', { name: 'Brief', role: 'editor' })
  const brief = session(await call('', 'POST', '/api/join', { token: link, password: 'a password of Brief' }))
  const id = await register([BACK])
  const code = (await allow(brief, requestOf(await authorize(id)), { name: 'Too late' })).get('code')
  const { people } = await ok(admin, 'GET', '/api/people')
  await ok(admin, 'DELETE', `/api/people?id=${people.find((p) => p.name === 'Brief').id}`)
  assert.equal((await token({ grant_type: 'authorization_code', client_id: id, code, code_verifier: VERIFIER, redirect_uri: BACK })).error, 'invalid_grant')
})

test('a pause does not lose the connection', async () => {
  const { id, access_token: access, refresh_token: refresh } = await connected('Resting')
  const agent = (await ok(admin, 'GET', '/api/agents')).agents.find((a) => a.name === 'Resting')
  await ok(admin, 'POST', '/api/agents/change', { id: agent.id, paused: true })
  assert.equal(await knock(access), 403)
  const next = await renew(id, refresh)
  await ok(admin, 'POST', '/api/agents/change', { id: agent.id, paused: false })
  assert.equal(await knock(next.access_token), 200)
})
