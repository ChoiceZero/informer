import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, mock, test } from 'node:test'
import { Agents } from '../server/agents.js'
import { Auth } from '../server/auth.js'
import { Repo } from '../server/git.js'
import { createApp } from '../server/index.js'
import { Owners } from '../server/owners.js'

const PASSWORD = 'correct horse battery'
const people = {}
let app, dir, base
let github = () => assert.fail('nothing may ask GitHub here')

const call = (who, method, path, body) => fetch(base + path, {
  method, redirect: 'manual', headers: { ...(body && { 'content-type': 'application/json' }), ...(who && { cookie: who }) }, body: body && JSON.stringify(body),
})
const status = async (...args) => (await call(...args)).status
const ok = async (...args) => {
  const response = await call(...args)
  const value = await response.json()
  assert.equal(response.status, 200, JSON.stringify(value))
  return value
}
const session = (response) => response.headers.getSetCookie().find((c) => c.startsWith('informer=')).split(';')[0]
const signIn = (name, password) => call('', 'POST', '/api/login', { name, password })
const change = (branch, path, content, base) => ({ branch, message: `Edit ${path}`, changes: [{ path, content, base }] })
const head = async (name) => (await ok(people.admin, 'GET', '/api/branches')).find((b) => b.name === name).sha

async function invite(name, role) {
  const { token } = await ok(people.admin, 'POST', '/api/people', { name, role })
  assert.deepEqual(await ok('', 'POST', '/api/join', { token }), { name, role, password: true })
  assert.equal(await status('', 'POST', '/api/join', { token, password: 'short' }), 400)
  const joined = await call('', 'POST', '/api/join', { token, password: `password of ${name}` })
  assert.equal(joined.status, 200)
  assert.equal(await status('', 'POST', '/api/join', { token, password: `another for ${name}` }), 410, 'a link works once')
  return session(joined)
}
const idOf = async (name) => (await ok(people.admin, 'GET', '/api/people')).people.find((p) => p.name === name).id

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'informer-roles-'))
  app = await createApp({ proxies: 1, dataDir: dir, password: PASSWORD, request: async (...args) => github(...args) })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${app.server.address().port}`
  people.admin = session(await signIn('Root', PASSWORD))
  for (const role of ['viewer', 'contributor', 'editor']) people[role] = await invite(`Some ${role}`, role)
})
after(async () => {
  app.server.close()
  app.server.closeAllConnections()
  await rm(dir, { recursive: true })
})

test('every route has a least role, and lower roles are refused', async () => {
  const source = await readFile(new URL('../server/index.js', import.meta.url), 'utf8')
  const routes = [...source.matchAll(/^ {4}(viewer|contributor|editor|admin): \{$|^ {6}'((?:GET|POST|DELETE) \/api\/[\w/-]+)':/gm)]
  const order = ['viewer', 'contributor', 'editor', 'admin']
  let least
  let refused = 0
  for (const [, role, address] of routes) {
    if (role) { least = role; continue }
    const [method, path] = address.split(' ')
    assert.equal(await status('', method, path, method === 'POST' ? {} : undefined), 401, address)
    for (const lower of order.slice(0, order.indexOf(least))) {
      assert.equal(await status(people[lower], method, path, method === 'POST' ? {} : undefined), 403, `${lower}: ${address}`)
      refused++
    }
  }
  assert.ok(refused > 40, `only ${refused} checked`)
  const adminOnly = ['GET /api/export', 'POST /api/clear', 'POST /api/import', 'GET /api/people', 'POST /api/people/role', 'POST /api/methods']
  for (const address of adminOnly) {
    const [method, path] = address.split(' ')
    assert.equal(await status(people.editor, method, path, method === 'POST' ? {} : undefined), 403, address)
  }
})

test('contributors write to the branches they started and nowhere else', async () => {
  assert.equal(await status(people.contributor, 'POST', '/api/commit', change('main', 'x.md', '# X\n')), 403)
  await ok(people.editor, 'POST', '/api/branches', { name: 'theirs' })
  assert.equal(await status(people.contributor, 'POST', '/api/commit', change('theirs', 'x.md', '# X\n')), 403)
  assert.equal(await status(people.contributor, 'POST', '/api/update-branch', { branch: 'theirs' }), 403)
  assert.equal(await status(people.contributor, 'DELETE', '/api/branches?name=theirs'), 403)
  assert.equal(await status(people.contributor, 'POST', '/api/commit', change('no-such-branch', 'x.md', '# X\n')), 403)

  await ok(people.contributor, 'POST', '/api/branches', { name: 'mine' })
  await ok(people.contributor, 'POST', '/api/commit', change('mine', 'x.md', '# X\n'))
  await ok(people.contributor, 'POST', '/api/comments', { branch: 'mine', text: 'Ready' })
  assert.equal((await ok(people.viewer, 'GET', '/api/branches')).find((b) => b.name === 'mine').owner, 'some-contributor@people.informer.local')
  assert.equal(await status(people.contributor, 'POST', '/api/merge', { branch: 'mine', head: await head('mine') }), 403)
  await ok(people.editor, 'POST', '/api/merge', { branch: 'mine', head: await head('mine') })
  assert.equal((await ok(people.viewer, 'GET', '/api/file?path=x.md')).content, '# X\n')

  // A name that is used again belongs to whoever started it last.
  await ok(people.contributor, 'DELETE', '/api/branches?name=mine')
  await ok(people.editor, 'POST', '/api/branches', { name: 'mine' })
  assert.equal(await status(people.contributor, 'POST', '/api/commit', change('mine', 'y.md', '# Y\n')), 403)
})

test('only admins change settings, by commit or by merge', async () => {
  const path = '.informer/workspace.json'
  const file = await ok(people.admin, 'GET', `/api/file?path=${path}`)
  const config = JSON.parse(file.content)
  const text = (patch) => JSON.stringify({ ...config, ...patch })
  assert.equal(await status(people.editor, 'POST', '/api/commit', change('main', path, text({ public: true }))), 403)
  assert.equal(await status(people.editor, 'POST', '/api/commit', change(['main'], path, text({ public: true }))), 403)
  assert.equal(await status(people.editor, 'POST', '/api/commit', change('main', path, null)), 403)
  assert.equal(await status(people.editor, 'POST', '/api/commit', change('main', '.informer/theme.css', ':root {}')), 403)
  assert.equal(await status(people.editor, 'POST', '/api/commit', change('main', '.informer/new.css', 'x')), 403)
  await ok(people.editor, 'POST', '/api/commit', change('main', path, text({ redirects: { 'old.md': 'x.md' } })))

  await ok(people.contributor, 'POST', '/api/branches', { name: 'sneaky' })
  await ok(people.contributor, 'POST', '/api/commit', change('sneaky', path, text({ public: true })))
  assert.equal(await status(people.editor, 'POST', '/api/merge', { branch: 'sneaky', head: await head('sneaky') }), 403)
  assert.equal(await status('', 'GET', '/docs'), 404)
  await ok(people.admin, 'DELETE', '/api/branches?name=sneaky')

  await ok(people.contributor, 'POST', '/api/branches', { name: 'moves' })
  await ok(people.contributor, 'POST', '/api/commit', change('moves', path, text({ redirects: { 'old.md': 'x.md', 'older.md': 'x.md' } })))
  await ok(people.editor, 'POST', '/api/merge', { branch: 'moves', head: await head('moves') })
  assert.deepEqual(Object.keys((await ok(people.viewer, 'GET', '/api/me')).workspace.redirects), ['old.md', 'older.md'])
})

test('a new role, a new password and a removal count at once', async () => {
  const ben = await invite('Ben', 'viewer')
  const id = await idOf('Ben')
  await ok(people.admin, 'POST', '/api/people/role', { id, role: 'editor' })
  assert.equal((await ok(ben, 'GET', '/api/me')).role, 'editor')
  assert.equal(await status(people.admin, 'POST', '/api/people/role', { id, role: 'owner' }), 400)

  const { token } = await ok(people.admin, 'POST', '/api/people/invite', { id })
  assert.equal(await status(ben, 'GET', '/api/tree'), 200, 'an unused link changes nothing')
  const fresh = session(await call('', 'POST', '/api/join', { token, password: 'a new password' }))
  assert.equal(await status(ben, 'GET', '/api/tree'), 401)
  assert.equal(await status(fresh, 'GET', '/api/tree'), 200)
  assert.equal((await signIn('Ben', 'password of Ben')).status, 401)

  await ok(people.admin, 'DELETE', `/api/people?id=${id}`)
  assert.equal(await status(fresh, 'GET', '/api/tree'), 401)
  assert.equal((await signIn('Ben', 'a new password')).status, 401)
})

test('the next person with a name does not get the branches of the last one', async () => {
  const first = await invite('Sam', 'contributor')
  await ok(first, 'POST', '/api/branches', { name: 'sam/work' })
  const remove = ['DELETE', `/api/people?id=${await idOf('Sam')}`]
  mock.method(Agents.prototype, 'leave', () => { throw new Error('The disk is full') }, { times: 1 })
  assert.equal(await status(people.admin, ...remove), 500)
  await ok(people.admin, ...remove)
  const second = await invite('Sam', 'contributor')
  assert.equal(await status(second, 'POST', '/api/commit', change('sam/work', 'z.md', 'z')), 403)
  assert.equal(await status(people.editor, 'POST', '/api/commit', change('sam/work', 'z.md', 'z')), 200)
})

test('a branch started while its person is removed belongs to nobody', async () => {
  const { move } = Owners.prototype
  const { createBranch } = Repo.prototype
  const removal = async (name) => ['DELETE', `/api/people?id=${await idOf(name)}`]

  const tim = await invite('Tim', 'contributor')
  mock.method(Owners.prototype, 'move', async function (...args) {
    await move.apply(this, args)
    await ok(tim, 'POST', '/api/branches', { name: 'tim/before' })
  }, { times: 1 })
  await ok(people.admin, ...await removal('Tim'))

  const ute = await invite('Ute', 'contributor')
  const remove = await removal('Ute')
  mock.method(Repo.prototype, 'createBranch', async function (...args) {
    const branch = await createBranch.apply(this, args)
    await ok(people.admin, ...remove)
    return branch
  }, { times: 1 })
  await ok(ute, 'POST', '/api/branches', { name: 'ute/after' })

  const branches = await ok(people.admin, 'GET', '/api/branches')
  assert.deepEqual(['tim/before', 'ute/after'].map((name) => branches.find((b) => b.name === name).owner), [undefined, undefined])
})

test('a failed save while a person is removed leaves none of their branches in the file', async () => {
  const { move } = Owners.prototype
  const una = await invite('Una', 'contributor')
  const remove = ['DELETE', `/api/people?id=${await idOf('Una')}`]
  const failing = mock.method(Owners.prototype, 'move', async function (...args) {
    await move.apply(this, args)
    await ok(una, 'POST', '/api/branches', { name: 'una/work' })
    failing.mock.restore()
    failing.save = mock.method(Owners.prototype, 'save', async () => { throw new Error('The disk is full') }, { times: 1 })
  })
  await status(people.admin, ...remove)
  failing.save.mock.restore()
  assert.doesNotMatch(await readFile(join(dir, 'owners.json'), 'utf8'), /una@/)
  assert.doesNotMatch(await readFile(join(dir, 'auth.json'), 'utf8'), /"Una"/)
})

test('many guesses at once are refused, for one name from one address', async () => {
  await invite('Target', 'viewer')
  const from = (address, name, password) => fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': address }, body: JSON.stringify({ name, password }) }).then((r) => r.status)
  const guesses = await Promise.all(Array.from({ length: 30 }, () => from('203.0.113.7', 'Target', 'a wrong password')))
  assert.deepEqual([guesses.filter((s) => s === 401).length, guesses.filter((s) => s === 429).length], [10, 20])
  assert.equal(await from('203.0.113.7', 'target', 'password of Target'), 429, 'also with the right one')
  assert.equal(await from('203.0.113.8', 'Target', 'password of Target'), 200, 'others are not locked out')
})

test('a name of a collaborator opens only with their password', async () => {
  assert.equal((await signIn('some EDITOR', PASSWORD)).status, 401)
  assert.equal((await signIn('Some editor', 'password of Some editor')).status, 200)
  assert.equal(await status(people.admin, 'POST', '/api/people', { name: 'Some-Editor', role: 'viewer' }), 409)
})

test('of two people with one link, only the first gets in', async () => {
  const { token } = await ok(people.admin, 'POST', '/api/people', { name: 'Shared link', role: 'viewer' })
  const both = await Promise.all(['one password here', 'two password here'].map((password) => status('', 'POST', '/api/join', { token, password })))
  assert.deepEqual(both.sort(), [200, 410])
})

test('two saves of the sign-in methods both count', async () => {
  const shared = { on: true, viewer: 'a shared password' }
  await Promise.all([ok(people.admin, 'POST', '/api/methods', { shared }), ok(people.admin, 'POST', '/api/methods', { accounts: false })])
  const { methods } = await ok(people.admin, 'GET', '/api/people')
  assert.deepEqual([methods.accounts, methods.shared.on], [false, true])
  await ok(people.admin, 'POST', '/api/methods', { accounts: true, shared: { on: false, viewer: null } })
})

test('an invitation runs out after a week', async () => {
  const { token } = await ok(people.admin, 'POST', '/api/people', { name: 'Late', role: 'viewer' })
  mock.timers.enable({ apis: ['Date'], now: Date.now() + 8 * 24 * 3600 * 1000 })
  try {
    assert.equal(await status('', 'POST', '/api/join', { token }), 410)
  } finally {
    mock.timers.reset()
  }
  assert.equal(await status('', 'POST', '/api/join', { token }), 200)
})

test('shared passwords give their role until they are turned off', async () => {
  const methods = (shared) => call(people.admin, 'POST', '/api/methods', { shared })
  assert.equal((await methods({ on: true })).status, 400, 'on without any password')
  assert.equal((await methods({ on: true, editor: PASSWORD })).status, 400, 'the admin password')
  assert.equal((await methods({ on: true, editor: 'for the editors', viewer: 'for the editors' })).status, 400, 'twice the same')
  assert.equal((await methods({ on: true, contributor: 'for contributors', viewer: 'for all viewers' })).status, 200)
  const guest = session(await signIn('Guest', 'for contributors'))
  assert.deepEqual([(await ok(guest, 'GET', '/api/me')).role, await status(guest, 'POST', '/api/commit', change('main', 'g.md', 'x'))], ['contributor', 403])
  assert.equal((await signIn('Some admin', 'for all viewers')).status, 200)
  assert.equal((await signIn('Some editor', 'for contributors')).status, 401)
  const { methods: shown } = await ok(people.admin, 'GET', '/api/people')
  assert.deepEqual(shown.shared, { on: true, editor: false, contributor: true, viewer: true })
  assert.equal((await methods({ on: true, contributor: 'another for them' })).status, 200)
  assert.equal(await status(guest, 'GET', '/api/tree'), 401)
  const other = session(await signIn('Guest', 'another for them'))
  assert.equal((await methods({ on: false })).status, 200)
  assert.equal(await status(other, 'GET', '/api/tree'), 401)
})

// Goes to the provider and comes back, as a browser would.
async function visit(provider, options = {}, { state, returning = provider, change = (query) => query } = {}) {
  const begun = await fetch(`${base}/api/auth`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://docs.example' }, body: JSON.stringify({ provider, ...options }) })
  const { location, error } = await begun.json()
  if (error) return { status: begun.status, error }
  const to = new URL(location)
  assert.equal(to.searchParams.get('redirect_uri'), `https://docs.example/auth/${provider}/callback`)
  asked = change(Object.fromEntries(to.searchParams))
  return call(begun.headers.getSetCookie()[0].split(';')[0], 'GET', `/auth/${returning}/callback?code=c1&state=${state ?? asked.state}`)
}
let asked
const providers = (patch) => call(people.admin, 'POST', '/api/methods', { providers: patch })

test('GitHub signs in the accounts an admin added', async () => {
  assert.equal((await visit('github')).status, 404)
  assert.equal(await status('', 'GET', '/auth/github/callback'), 404)
  assert.equal((await providers({ github: { on: true, clientId: 'abc' } })).status, 400)
  assert.equal((await providers({ github: { on: true, clientId: 'abc', clientSecret: 'hush' } })).status, 200)
  assert.equal((await providers({ github: { on: true, clientId: 'older', was: 'older' } })).status, 409, 'a page from before that')
  assert.doesNotMatch(JSON.stringify(await ok(people.admin, 'GET', '/api/people')), /hush/)
  assert.deepEqual(await ok(people.admin, 'POST', '/api/people', { name: 'Octo', role: 'editor', github: '@Octo-Cat' }), { name: 'Octo' })

  let profile = { id: 7, login: 'octo-cat' }
  github = async (url, options) => {
    if (!url.includes('access_token')) return Response.json(profile)
    const sent = Object.fromEntries(new URLSearchParams(options.body))
    assert.deepEqual([sent.client_id, sent.client_secret, sent.code], ['abc', 'hush', 'c1'])
    return Response.json({ access_token: 't' })
  }
  const done = await visit('github', { back: '#/edit/main/index.md' })
  assert.deepEqual([done.status, done.headers.get('location')], [302, '/#/edit/main/index.md'])
  const octo = session(done)
  assert.deepEqual([(await ok(octo, 'GET', '/api/me')).user, (await ok(octo, 'GET', '/api/me')).role], ['Octo', 'editor'])
  assert.equal((await visit('github', { back: '//evil.example' })).headers.get('location'), '/')
  assert.equal((await visit('github', {}, { state: 'forged' })).status, 502)
  assert.equal(await status('', 'GET', '/auth/github/callback?code=c1&state='), 502)

  // The account counts, not its name: someone else can take a name that was given up.
  profile = { id: 7, login: 'renamed' }
  assert.equal((await visit('github')).status, 302)
  profile = { id: 8, login: 'octo-cat' }
  assert.equal((await visit('github')).status, 403)
  await providers({ github: { on: false } })
  assert.equal(await status(octo, 'GET', '/api/tree'), 401)
})

test('an account from an OpenID Connect provider is connected by an invitation', async () => {
  const issuer = 'https://login.example/realm'
  let claims = {}
  let found = { issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token` }
  github = async (url, options) => {
    if (url.endsWith('/.well-known/openid-configuration')) return Response.json(found)
    assert.equal(url, `${issuer}/token`)
    const sent = Object.fromEntries(new URLSearchParams(options.body))
    assert.equal(createHash('sha256').update(sent.code_verifier).digest('base64url'), asked.code_challenge)
    assert.equal(options.headers.authorization, `Basic ${Buffer.from('abc:hu%2Fsh').toString('base64')}`)
    const token = { iss: issuer, aud: 'abc', sub: 'u1', exp: Date.now() / 1000 + 60, nonce: asked.nonce, ...claims }
    return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(token)).toString('base64url')}.x` })
  }
  const server = { on: true, name: 'Acme', issuer: `${issuer}/`, clientId: 'abc', clientSecret: 'hu/sh' }
  assert.equal((await providers({ oidc: { ...server, issuer: 'http://login.example' } })).status, 400)
  assert.equal((await providers({ oidc: { ...server, issuer: 'https://other.example' } })).status, 502, 'the server names another issuer')
  assert.equal((await providers({ microsoft: { on: true, tenant: 'common', clientId: 'a', clientSecret: 'b' } })).status, 400)
  assert.equal((await providers({ constructor: { on: true } })).status, 400)
  assert.equal((await providers({ oidc: server })).status, 200)
  assert.deepEqual((await ok('', 'GET', '/api/me')).providers, [{ id: 'oidc', name: 'Acme' }])

  assert.equal((await visit('oidc')).status, 403, 'nobody invited this account')
  const { token } = await ok(people.admin, 'POST', '/api/people', { name: 'Uma', role: 'editor' })
  for (const wrong of [{ aud: 'other' }, { iss: 'https://evil.example' }, { nonce: 'old' }, { exp: 1 }, { sub: '' }, { azp: 'other' }]) {
    claims = wrong
    assert.equal((await visit('oidc', { invite: token })).status, 502, JSON.stringify(wrong))
  }
  claims = {}
  const uma = session(await visit('oidc', { invite: token }))
  assert.deepEqual([(await ok(uma, 'GET', '/api/me')).user, (await ok(uma, 'GET', '/api/me')).role], ['Uma', 'editor'])
  assert.equal((await visit('oidc')).status, 302, 'later without the invitation')
  claims = { sub: 'u2' }
  assert.equal((await visit('oidc', { invite: token })).status, 410, 'the invitation works once')

  claims = {}
  const other = await ok(people.admin, 'POST', '/api/people', { name: 'Vic', role: 'admin' })
  assert.equal((await visit('oidc', { invite: other.token })).status, 409, 'one account, one collaborator')

  // The answer of one provider does not count for another, and a new server does not inherit accounts or the secret.
  await providers({ github: { on: true, clientId: 'abc', clientSecret: 'hush' } })
  assert.equal((await visit('oidc', {}, { returning: 'github' })).status, 502)
  const moved = 'https://new.example'
  found = { issuer: moved, authorization_endpoint: `${moved}/a`, token_endpoint: `${moved}/t` }
  assert.equal((await providers({ oidc: { on: true, issuer: moved } })).status, 400)
  assert.equal((await providers({ oidc: { on: true, issuer: moved, clientSecret: 'new' } })).status, 200)
  assert.equal(await status(uma, 'GET', '/api/tree'), 401)
  await providers({ oidc: { on: false }, github: { on: false } })
})

test('GitHub accounts from before other providers still work', async () => {
  const file = join(dir, 'old-auth.json')
  await writeFile(file, JSON.stringify({ secret: 's', tokens: [], people: [{ id: 'p', name: 'Old', role: 'editor', github: 'old', githubId: 7 }], methods: { accounts: true, github: { on: true, clientId: 'a', clientSecret: 'b' }, shared: { on: false } } }))
  const auth = new Auth(file, PASSWORD)
  await auth.load()
  assert.equal(auth.readSession(await auth.signInWith('github', { account: 'https://github.com 7', login: 'renamed' })).name, 'Old')
})

test('without personal passwords, an invitation only connects an account', async () => {
  await ok(people.admin, 'POST', '/api/methods', { accounts: false })
  assert.equal(await status(people.admin, 'POST', '/api/people', { name: 'Wes', role: 'viewer' }), 400, 'no way to sign in')
  await providers({ github: { on: true } })
  const { token } = await ok(people.admin, 'POST', '/api/people', { name: 'Wes', role: 'viewer' })
  assert.equal((await ok('', 'POST', '/api/join', { token })).password, false)
  assert.equal(await status('', 'POST', '/api/join', { token, password: 'long enough to work' }), 403)
  await providers({ github: { on: false } })
  await ok(people.admin, 'POST', '/api/methods', { accounts: true })
})

test('people who signed in can preview the site before it is published', async () => {
  assert.equal(await status('', 'GET', '/docs'), 404)
  const page = await call(people.viewer, 'GET', '/docs/x')
  const text = await page.text()
  assert.equal(page.status, 200)
  assert.match(page.headers.get('cache-control'), /no-store/)
  assert.match(text, /A preview\. Only people who signed in/)
  assert.match(text, /href="\/#\/edit\/main\/x\.md"/)
  assert.equal(await status(people.viewer, 'GET', '/llms.txt'), 404)

  const { workspace } = await ok(people.admin, 'GET', '/api/me')
  await ok(people.admin, 'POST', '/api/commit', change('main', '.informer/workspace.json', JSON.stringify({ ...workspace, public: true })))
  assert.doesNotMatch(await (await call('', 'GET', '/docs/x')).text(), /A preview\./)
  const me = await ok('', 'GET', '/api/me')
  assert.deepEqual([me.user, Object.keys(me.workspace)], [null, ['name', 'public'].filter((key) => key in me.workspace)])
})

test('admins change the look of the site with a config file and a style sheet', async () => {
  const look = { name: 'Acme <b>', bar: 'full', banner: '<script>alert(1)</script>', footer: 'The end', links: [{ text: 'Blog & more', url: 'https://example.com/?a=1&b="' }, { text: 'Bad', url: 'javascript:alert(1)' }], hide: ['search', 'pager'], outline: { side: 'left' }, mode: 'dark' }
  const page = async () => (await call('', 'GET', '/docs/x')).text()
  const before = await page()
  assert.doesNotMatch(before, /bar-full/)

  for (const who of ['', people.viewer, people.contributor, people.editor]) assert.equal(await status(who, 'POST', '/api/preview', { look }), who ? 403 : 401)
  const draft = await ok(people.admin, 'POST', '/api/preview', { look: { ...look, barHeight: 64 } })
  assert.match(draft.html, /bar-full/)
  assert.match(draft.css, /--bar-height: 64px/)
  assert.equal(await page(), before, 'trying a look changes nothing for visitors')

  const files = [['.informer/preview.json', JSON.stringify(look)], ['.informer/preview.css', '.bar { letter-spacing: 1px }']]
  for (const [path, content] of files) {
    assert.equal(await status(people.editor, 'POST', '/api/commit', change('main', path, content)), 403)
    await ok(people.admin, 'POST', '/api/commit', change('main', path, content))
  }
  const text = await page()
  for (const part of [/bar-full/, /Acme &#60;b&#62;/, /&#60;script&#62;alert/, /The end/, /Blog &#38; more/, /data-mode="dark"/, /class="dock dock-left has-docs"/]) assert.match(text, part)
  for (const part of [/<script>alert/, /javascript:/, /site-search/, /class="pager"/, /dock-right/]) assert.doesNotMatch(text, part)
  const css = await call('', 'GET', '/preview.css')
  assert.match(css.headers.get('content-type'), /text\/css/)
  assert.match(await css.text(), /dock-left[\s\S]*letter-spacing: 1px/)
  assert.equal(await status('', 'GET', '/raw/main/.informer/preview.json'), 401)

  await ok(people.admin, 'POST', '/api/commit', change('main', '.informer/preview.json', '{ broken', (await ok(people.admin, 'GET', '/api/file?ref=main&path=.informer/preview.json')).sha))
  assert.doesNotMatch(await page(), /bar-full/, 'a broken file means the defaults')
})

test('admins write the page of the site in HTML, and nothing in it can run', async () => {
  const get = async (path) => (await call('', 'GET', path)).text()
  const put = async (file, content) => {
    const old = await call(people.admin, 'GET', `/api/file?ref=main&path=${file}`)
    assert.equal(await status(people.editor, 'POST', '/api/commit', change('main', file, content)), 403)
    await ok(people.admin, 'POST', '/api/commit', change('main', file, content, old.ok ? (await old.json()).sha : undefined))
  }
  await ok(people.admin, 'POST', '/api/commit', change('main', 'tricky.md', '---\ntitle: javascript:alert(1)\n---\nKeeps `{{name}}` and {{pager}}'))
  const page = `<header class="top" onclick="alert(2)"><a href="{{home}}" title="{{title}}">{{ name }}</a></header>
<script>alert(3)</script><style>p{}</style><iframe src="https://example.com"></iframe><a class="t" href="{{title}}">x</a><a href="javascript:alert(4)">y</a><img src="x" onerror="alert(5)">
<svg viewBox="0 0 9 9"><path d="M0 0h9"/><path d="M0 9h9"/></svg><h6>{{title}}</h6>{{content}}{{nothing}}{{documents}}`
  await put('.informer/preview.html', page)
  const text = await get('/docs/tricky')
  for (const part of [/<a href="\/docs" title="">/, /<h6>javascript:alert\(1\)<\/h6>/, /<a class="t"/, /<path d="M0 0h9"><\/path><path d="M0 9h9">/, /<nav aria-label="Documents">/, /data-page="tricky\.md"/]) assert.match(text, part)
  assert.match(text, /Keeps <code>\{\{name\}\}<\/code> and \{\{pager\}\}/, 'documents may mention the parts')
  assert.doesNotMatch(text.split('<body')[1], /onclick|onerror|<script|<style|<iframe|href="javascript|\{\{nothing|class="shell"/)

  await put('.informer/preview-home.html', '<h1>Hello</h1>{{search}}')
  assert.match(await get('/docs'), /data-home><div id="app">.*<h1>Hello<\/h1><form class="site-search"/s)
  assert.doesNotMatch(await get('/docs/tricky'), /<h1>Hello/)
  assert.equal(await status('', 'GET', '/raw/main/.informer/preview.html'), 401)

  await put('.informer/preview.html', '<p>No document</p>')
  assert.match(await get('/docs/tricky'), /class="shell"/, 'a page without the document means the built-in one')
  for (const other of [false, true]) {
    const { html } = await ok(people.admin, 'POST', '/api/preview', { look: {}, page: '<b>Mine</b>{{content}}', home: '', other })
    assert.match(html, /<b>Mine<\/b>/)
    assert.equal(/data-home/.test(html), !other)
  }
})

test('the site takes the look of the sidebar, not its private links', async () => {
  const get = async (path) => (await call('', 'GET', path)).text()
  const put = async (file, value) => {
    const old = await call(people.admin, 'GET', `/api/file?ref=main&path=${file}`)
    await ok(people.admin, 'POST', '/api/commit', change('main', file, typeof value === 'string' ? value : JSON.stringify(value), old.ok ? (await old.json()).sha : undefined))
  }
  const { workspace } = await ok(people.admin, 'GET', '/api/me')
  await put('.informer/preview.html', '')
  await put('.informer/workspace.json', { ...workspace, public: true, sidebar: { rowHeight: 44, folders: 'closed', icons: true, title: 'Internal', links: [{ text: 'Secret', url: 'https://example.com/secret' }] } })
  assert.match(await get('/theme.css'), /--row: 44px/)
  const page = await get('/docs/x')
  assert.doesNotMatch(page, /Secret|Internal|<details open><summary class="nav-item"/)
  assert.match(page, /aria-current="page"><svg/)
  assert.match(await get('/docs/guides/writing'), /<details open><summary class="nav-item"/, 'the folder of this document is open')

  await put('.informer/preview.json', { scheme: 'ocean', sidebar: { icons: false, title: 'Guide <1>', rowHeight: 30, links: [{ text: 'Shop', url: 'https://example.com/shop' }], items: ['documents', 'links'] } })
  const own = await get('/docs/x')
  assert.match(own, / data-colors[\s\S]*Guide &#60;1&#62;[\s\S]*Shop/)
  assert.doesNotMatch(own, /aria-current="page"><svg/)
  assert.match(await get('/preview.css'), /\.site \.panel-docs \{\s+--row: 30px/)
})

test('without a server password whoever opens it is the admin, and there are no collaborators', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'informer-local-'))
  const local = await createApp({ dataDir: folder })
  await new Promise((done) => local.server.listen(0, '127.0.0.1', done))
  const at = `http://127.0.0.1:${local.server.address().port}`
  try {
    assert.equal((await (await fetch(`${at}/api/me`)).json()).role, 'admin')
    const response = await fetch(`${at}/api/people`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"A","role":"viewer"}' })
    assert.equal(response.status, 400)
  } finally {
    local.server.close()
    local.server.closeAllConnections()
    await rm(folder, { recursive: true })
  }
})
