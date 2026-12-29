import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, mock, test } from 'node:test'
import { createApp } from '../server/index.js'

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
  assert.deepEqual(await ok('', 'POST', '/api/join', { token }), { name, role })
  assert.equal(await status('', 'POST', '/api/join', { token, password: 'short' }), 400)
  const joined = await call('', 'POST', '/api/join', { token, password: `password of ${name}` })
  assert.equal(joined.status, 200)
  assert.equal(await status('', 'POST', '/api/join', { token, password: `another for ${name}` }), 410, 'a link works once')
  return session(joined)
}
const idOf = async (name) => (await ok(people.admin, 'GET', '/api/people')).people.find((p) => p.name === name).id

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'informer-roles-'))
  app = await createApp({ dataDir: dir, password: PASSWORD, request: async (...args) => github(...args) })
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
  const adminOnly = ['GET /api/export', 'POST /api/clear', 'POST /api/import', 'GET /api/people', 'POST /api/people/role', 'POST /api/methods', 'POST /api/tokens']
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

test('a name of a collaborator opens only with their password', async () => {
  assert.equal((await signIn('some EDITOR', PASSWORD)).status, 401)
  assert.equal((await signIn('Some editor', 'password of Some editor')).status, 200)
  assert.equal(await status(people.admin, 'POST', '/api/people', { name: 'Some-Editor', role: 'viewer' }), 409)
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

test('GitHub signs in the accounts an admin added', async () => {
  assert.equal(await status('', 'GET', '/auth/github'), 404)
  assert.equal(await status(people.admin, 'POST', '/api/methods', { github: { on: true, clientId: 'abc' } }), 400)
  await ok(people.admin, 'POST', '/api/methods', { github: { on: true, clientId: 'abc', clientSecret: 'hush' } })
  assert.doesNotMatch(JSON.stringify(await ok(people.admin, 'GET', '/api/people')), /hush/)
  assert.deepEqual(await ok(people.admin, 'POST', '/api/people', { name: 'Octo', role: 'editor', github: '@Octo-Cat' }), { name: 'Octo' })

  let profile = { id: 7, login: 'octo-cat' }
  github = async (url, options) => {
    if (!url.includes('access_token')) return Response.json(profile)
    assert.deepEqual(JSON.parse(options.body), { client_id: 'abc', client_secret: 'hush', code: 'c1' })
    return Response.json({ access_token: 't' })
  }
  const visit = async (back, { state, code = 'c1' } = {}) => {
    const start = await call('', 'GET', `/auth/github?back=${encodeURIComponent(back)}`)
    const to = new URL(start.headers.get('location'))
    assert.deepEqual([to.host, to.searchParams.get('client_id'), start.status], ['github.com', 'abc', 302])
    return call(start.headers.getSetCookie()[0].split(';')[0], 'GET', `/auth/github/callback?code=${code}&state=${state ?? to.searchParams.get('state')}`)
  }
  const done = await visit('#/edit/main/index.md')
  assert.deepEqual([done.status, done.headers.get('location')], [302, '/#/edit/main/index.md'])
  const octo = session(done)
  assert.deepEqual([(await ok(octo, 'GET', '/api/me')).user, (await ok(octo, 'GET', '/api/me')).role], ['Octo', 'editor'])
  assert.equal((await visit('//evil.example')).headers.get('location'), '/')
  assert.equal((await visit('', { state: 'forged' })).status, 502)
  assert.equal(await status('', 'GET', '/auth/github/callback?code=c1&state='), 502)

  // The account counts, not its name: someone else can take a name that was given up.
  profile = { id: 7, login: 'renamed' }
  assert.equal((await visit('')).status, 302)
  profile = { id: 8, login: 'octo-cat' }
  assert.equal((await visit('')).status, 403)
  await ok(people.admin, 'POST', '/api/methods', { github: { on: false } })
  assert.equal(await status(octo, 'GET', '/api/tree'), 401)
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
