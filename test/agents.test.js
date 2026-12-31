import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, mock, test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { Activity } from '../server/activity.js'
import { addressOf } from '../server/agents.js'
import { Repo } from '../server/git.js'
import { createApp } from '../server/index.js'
import { Owners } from '../server/owners.js'

const PASSWORD = 'correct horse battery'
const DAY = 24 * 3600 * 1000
const people = {}
const ids = {}
let app, dir, base

const call = (who, method, path, body, headers) => fetch(base + path, {
  method, redirect: 'manual', headers: { ...(body && { 'content-type': 'application/json' }), ...(who && { cookie: who }), ...headers }, body: body && JSON.stringify(body),
})
const status = async (...args) => (await call(...args)).status
const ok = async (...args) => {
  const response = await call(...args)
  const value = await response.json()
  assert.equal(response.status, 200, JSON.stringify(value))
  return value
}
const session = (response) => response.headers.getSetCookie().find((c) => c.startsWith('informer=')).split(';')[0]
const write = (who, branch, path, content) => ok(who, 'POST', '/api/commit', { branch, message: `Edit ${path}`, changes: [{ path, content }] })
const seen = async (who, id) => (await ok(who, 'GET', '/api/agents')).agents.find((a) => a.id === id)

async function connect(token, headers) {
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}`, ...headers } } }))
  const run = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args })
    return { failed: Boolean(result.isError), text: result.content[0].text }
  }
  return { client, run, tools: async () => (await client.listTools()).tools.map((t) => t.name) }
}
// Without the client library, to see the status.
const knock = (token, headers) => status('', 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'ping' }, { authorization: `Bearer ${token}`, accept: 'application/json, text/event-stream', ...headers })
const make = (who, name, limits) => ok(who, 'POST', '/api/agents', { name, days: 0, ...limits })

async function start() {
  app = await createApp({ dataDir: dir, password: PASSWORD, proxies: 1 })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${app.server.address().port}`
}
function stop() {
  app.server.close()
  app.server.closeAllConnections()
}
const ownerOf = async (branch) => (await ok(people.admin, 'GET', '/api/branches')).find((b) => b.name === branch).owner

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'informer-agents-'))
  await start()
  people.admin = session(await call('', 'POST', '/api/login', { name: 'Root', password: PASSWORD }))
  for (const role of ['viewer', 'contributor', 'editor']) {
    const { token } = await ok(people.admin, 'POST', '/api/people', { name: `Some ${role}`, role })
    people[role] = session(await call('', 'POST', '/api/join', { token, password: `password of ${role}` }))
  }
  for (const p of (await ok(people.admin, 'GET', '/api/people')).people) ids[p.role] = p.id
  await write(people.admin, 'main', 'secret/plan.md', '# Plan\n\nThe launch is in May.\n')
  await write(people.admin, 'main', 'guides/launch.md', '# Launch\n\nThe launch is soon.\n')
})
after(async () => {
  stop()
  await rm(dir, { recursive: true })
})

test('an agent gets the tools of its access level, and no others', async () => {
  const { id, token } = await make(people.admin, 'Levels', { access: 'read' })
  const { tools, run, client } = await connect(token)
  assert.ok(!(await tools()).some((name) => /add_|write_|edit_|delete_/.test(name)))
  assert.match(client.getInstructions(), /You can only read/)
  assert.ok((await run('write_doc', { branch: 'x', path: 'a.md', content: 'x', message: 'x' }).catch(() => ({ failed: true }))).failed)
  await ok(people.admin, 'POST', '/api/agents/change', { id, access: 'comment' })
  assert.deepEqual((await tools()).filter((name) => /add_|write_|edit_|delete_/.test(name)), ['add_comment'], 'counts from the next request')
})

test('an agent writes only to branches it started, unless it is allowed all', async () => {
  await write(people.admin, 'main', 'own.md', 'one\n')
  await ok(people.editor, 'POST', '/api/branches', { name: 'by-editor' })
  const { id, token } = await make(people.admin, 'Branches')
  const { run } = await connect(token)
  const change = { branch: 'by-editor', path: 'own.md', message: 'x' }
  for (const [name, args] of [['write_doc', { content: 'two' }], ['edit_doc', { old_text: 'one', new_text: 'two' }], ['delete_doc', {}]]) {
    assert.match((await run(name, { ...change, ...args })).text, /You did not start "by-editor"/, name)
  }
  assert.ok(!(await run('write_doc', { ...change, branch: 'by-agent', content: 'two' })).failed)
  assert.ok(!(await run('write_doc', { ...change, branch: 'by-agent', content: 'three' })).failed)
  await ok(people.admin, 'POST', '/api/agents/change', { id, branches: 'all' })
  assert.ok(!(await run('write_doc', { ...change, content: 'two' })).failed)
  assert.ok((await run('write_doc', { ...change, branch: 'main', content: 'two' })).failed)
})

test('folders hide documents from every tool', async () => {
  const { id, token } = await make(people.admin, 'Folders', { read: ['/guides/', 'index.md'], branches: 'all' })
  await ok(people.admin, 'POST', '/api/branches', { name: 'mixed' })
  await write(people.admin, 'mixed', 'secret/plan.md', '# Plan\n\nThe launch is in June. See [gone](gone.md).\n')
  await write(people.admin, 'mixed', 'guides/launch.md', '# Launch\n\nThe launch is in summer.\n')
  await ok(people.admin, 'POST', '/api/comments', { branch: 'mixed', text: 'June is a secret' })
  // Taking the hidden change back does not show what was said about it.
  await ok(people.admin, 'POST', '/api/branches', { name: 'undone' })
  const { content: plan } = await ok(people.admin, 'GET', '/api/file?path=secret/plan.md')
  await write(people.admin, 'undone', 'secret/plan.md', '# Plan\n\nJune\n')
  await ok(people.admin, 'POST', '/api/comments', { branch: 'undone', text: 'June again' })
  await write(people.admin, 'undone', 'secret/plan.md', plan)
  // This folder starts with a space, so it is another one.
  await ok(people.admin, 'POST', '/api/branches', { name: 'spaced' })
  await write(people.admin, 'spaced', ' guides/plan.md', '# Plan\n\nJune\n')
  await ok(people.admin, 'POST', '/api/comments', { branch: 'spaced', text: 'June, with a space' })
  await ok(people.admin, 'POST', '/api/branches', { name: 'plain' })
  await write(people.admin, 'plain', 'guides/launch.md', '# Launch\n\nChanged\n')
  await ok(people.admin, 'POST', '/api/comments', { branch: 'plain', text: 'Reads well' })
  const { run, client } = await connect(token)
  assert.match((await run('list_comments', { branch: 'plain' })).text, /Reads well/)
  const texts = [client.getInstructions()]
  for (const [name, args] of [
    ['list_docs', {}], ['read_doc', { path: 'secret/plan.md' }], ['read_doc', { path: 'secret/plan.md', branch: 'mixed' }], ['read_doc', { path: 'guides/../secret/plan.md' }],
    ['search_docs', { query: 'launch' }], ['list_branches', {}], ['doc_history', { path: 'secret/plan.md' }], ['diff_branch', { branch: 'mixed' }], ['list_comments', { branch: 'mixed' }],
    ['list_comments', { branch: 'undone' }], ['list_comments', { branch: 'spaced' }], ['diff_branch', { branch: 'spaced' }], ['search_docs', { branch: 'spaced', query: 'june' }], ['doc_history', { path: 'guides/launch.md' }], ['read_doc', { path: '.informer/theme.css' }], ['read_doc', { path: 'guidesx/a.md' }], ['delete_doc', { branch: 'mixed', path: 'secret/plan.md', message: 'x' }],
  ]) texts.push((await run(name, args)).text)
  const all = texts.join('\n')
  assert.doesNotMatch(all, /in May|June|gone\.md|Edit secret/)
  assert.match(all, /guides\/launch\.md:3: The launch is soon/)
  assert.match(all, /in summer/)
  assert.match(all, /"hiddenFiles": 1/)
  assert.match(all, /"hiddenComments": 1/)
  assert.doesNotMatch(all, /"subject"/)
  assert.ok(!(await run('read_doc', { path: 'index.md' })).failed)

  await ok(people.admin, 'POST', '/api/agents/change', { id, write: ['guides/api', 'secret'] })
  const put = async (path) => !(await run('write_doc', { branch: 'folders', path, content: 'x', message: 'x' })).failed
  assert.deepEqual([await put('guides/api/a.md'), await put('guides/launch.md'), await put('secret/plan.md'), await put('.informer/theme.css')], [true, false, false, false])
  assert.equal(await status(people.admin, 'POST', '/api/agents/change', { id, read: ['../x'] }), 400)
  await ok(people.admin, 'POST', '/api/agents/change', { id, read: [' guides', ' '], write: [] })
  assert.deepEqual([(await seen(people.admin, id)).read, (await run('read_doc', { path: 'guides/launch.md' })).failed, (await run('read_doc', { path: ' guides/plan.md', branch: 'spaced' })).failed], [[' guides'], true, false])
})

test('an agent of a person never does more than that person', async () => {
  const { id, token } = await make(people.contributor, 'Helper', { branches: 'all' })
  const { run, tools } = await connect(token)
  await ok(people.contributor, 'POST', '/api/branches', { name: 'by-contributor' })
  const put = async (branch) => !(await run('write_doc', { branch, path: 'help.md', content: `for ${branch}`, message: 'x' })).failed
  assert.deepEqual([await put('by-contributor'), await put('by-helper'), await put('by-editor'), await put('main')], [true, true, false, false])

  // Agents of one person can work on each other's branches, when they are allowed more than their own.
  const other = await make(people.contributor, 'Second', { branches: 'all' })
  assert.ok(!(await (await connect(other.token)).run('write_doc', { branch: 'by-helper', path: 'b.md', content: 'x', message: 'x' })).failed)
  await ok(people.contributor, 'DELETE', `/api/agents?id=${other.id}`)

  // The person can finish what their agent started. Others cannot see or change the agent.
  assert.ok((await ok(people.contributor, 'GET', '/api/branches')).find((b) => b.name === 'by-helper').mine)
  await write(people.contributor, 'by-helper', 'help.md', 'by hand')
  assert.equal(await seen(people.editor, id), undefined)
  for (const [method, path, body] of [['POST', '/api/agents/change', { id, access: 'read' }], ['POST', '/api/agents/token', { id, days: 7 }], ['DELETE', `/api/agents?id=${id}`]]) {
    assert.equal(await status(people.editor, method, path, body), 404, path)
  }
  assert.equal((await ok(people.editor, 'GET', `/api/activity?agent=${id}`)).entries.length, 0)
  assert.ok((await ok(people.contributor, 'GET', '/api/activity')).entries.every((e) => e.agent === id))
  assert.equal((await seen(people.admin, id)).owner.name, 'Some contributor')

  // A lower role counts at once.
  await ok(people.admin, 'POST', '/api/people/role', { id: ids.contributor, role: 'viewer' })
  assert.ok(!(await tools()).includes('write_doc'))
  assert.equal((await seen(people.admin, id)).now.access, 'read')
  await ok(people.admin, 'POST', '/api/people/role', { id: ids.contributor, role: 'contributor' })
  assert.ok(await put('by-helper'))

  // What an admin stops, the owner cannot start.
  await ok(people.admin, 'POST', '/api/agents/change', { id, paused: true })
  assert.equal(await knock(token), 403)
  assert.equal(await status(people.contributor, 'POST', '/api/agents/change', { id, paused: false }), 403)
  await ok(people.admin, 'POST', '/api/agents/change', { id, paused: false })
  assert.equal(await knock(token), 200)
})

test('names are not taken twice, and a new name keeps the branches', async () => {
  const { id, token } = await make(people.editor, 'Writer One')
  const { run } = await connect(token)
  await run('write_doc', { branch: 'writer', path: 'w.md', content: 'x', message: 'x' })
  assert.equal(await status(people.admin, 'POST', '/api/agents', { name: 'writer  one!' }), 409)
  await ok(people.editor, 'POST', '/api/agents/change', { id, name: 'Writer Two' })
  assert.ok(!(await run('write_doc', { branch: 'writer', path: 'w.md', content: 'y', message: 'x' })).failed)
  const [one, two] = [await make(people.contributor, 'Writer One'), 'writer']
  assert.ok((await (await connect(one.token)).run('write_doc', { branch: two, path: 'w.md', content: 'z', message: 'x' })).failed)

  await ok(people.editor, 'DELETE', `/api/agents?id=${id}`)
  assert.equal(await knock(token), 401)
  assert.equal((await ok(people.admin, 'GET', '/api/branches')).find((b) => b.name === 'writer').owner, 'some-editor@people.informer.local')
})

test('an agent stops when its time runs out, and a new token brings it back with its limits', async () => {
  const { id, token } = await make(people.admin, 'Brief', { days: 7, access: 'read' })
  assert.equal(await knock(token), 200)
  const kept = app.auth.data.tokens.find((t) => t.id === id)
  assert.ok(Math.abs(kept.until - Date.now() - 7 * DAY) < 60_000)
  kept.until = Date.now() - 1
  assert.equal(await knock(token), 401)
  assert.equal((await seen(people.admin, id)).state, 'expired')
  const next = await ok(people.admin, 'POST', '/api/agents/token', { id, days: 30 })
  assert.equal(await knock(token), 401, 'the old token')
  assert.equal(await knock(next.token), 200)
  const { access, state } = await seen(people.admin, id)
  assert.deepEqual([access, state], ['read', 'on'])
  for (const days of [8, '30', -1]) assert.equal(await status(people.admin, 'POST', '/api/agents/token', { id, days }), 400, String(days))
})

test('an agent only connects from its addresses, as the proxy saw them', async () => {
  const { id, token } = await make(people.admin, 'Placed', { addresses: ['10.0.0.0/8', '2001:db8::/32', '203.0.113.7'] })
  const from = (chain) => knock(token, { 'x-forwarded-for': chain })
  for (const chain of ['10.1.2.3', '203.0.113.7', '2001:db8::1', '198.51.100.1, 10.1.2.3', '::ffff:10.1.2.3']) assert.equal(await from(chain), 200, chain)
  for (const chain of ['11.1.2.3', '10.1.2.3, 198.51.100.1', '2001:db9::1', 'nonsense']) assert.equal(await from(chain), 403, chain)
  for (const address of ['10.0.0.0/33', 'example.com', '10.0.0', '::/129']) assert.equal(await status(people.admin, 'POST', '/api/agents/change', { id, addresses: [address] }), 400, address)
  const req = { headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }, socket: { remoteAddress: '::ffff:3.3.3.3' } }
  assert.deepEqual([0, 1, 2, 3].map((n) => addressOf(req, n)), ['3.3.3.3', '2.2.2.2', '1.1.1.1', ''], 'nothing before the proxies counts')
})

test('too many requests in a minute are refused, and recorded once', async () => {
  const { id, token } = await make(people.admin, 'Eager', { perMinute: 3 })
  const { run } = await connect(token)
  const results = []
  for (let i = 0; i < 6; i++) results.push((await run('list_branches')).failed)
  assert.deepEqual(results, [false, false, false, true, true, true])
  assert.equal((await ok(people.admin, 'GET', `/api/activity?agent=${id}`)).entries.filter((e) => e.refused).length, 1)
})

test('the activity shows what was read, written and refused, page by page', async () => {
  const { id, token } = await make(people.admin, 'Logged')
  const { run } = await connect(token)
  await run('read_doc', { path: 'index.md' })
  await run('write_doc', { branch: 'main', path: 'a.md', content: 'x', message: 'x' })
  const { entries } = await ok(people.admin, 'GET', `/api/activity?agent=${id}`)
  assert.deepEqual(entries.map((e) => [e.what, e.branch, e.path, Boolean(e.refused)]), [['write_doc', 'main', 'a.md', true], ['read_doc', 'main', 'index.md', false]])
  assert.ok((await seen(people.admin, id)).used > Date.now() - DAY)

  const folder = await mkdtemp(join(tmpdir(), 'informer-activity-'))
  await writeFile(join(folder, '2020-01-01.jsonl'), '{"at":1}\n')
  const log = new Activity(folder)
  await log.load()
  assert.deepEqual(await readdir(folder), [], 'old days are removed')
  await Promise.all(Array.from({ length: 5 }, (_, i) => log.add({ agent: 'a', what: String(i) })))
  await writeFile(join(folder, new Date().toISOString().slice(0, 10) + '.jsonl'), '{"at":17', { flag: 'a' })
  const first = await log.list(() => true, undefined, 2)
  const second = await log.list(() => true, first.entries.at(-1).at, 9)
  assert.deepEqual([first.more, second.more, ...first.entries, ...second.entries].map((e) => e.what ?? e), [true, false, '4', '3', '2', '1', '0'])

  // After a crash in the middle of a line, and with the clock set back.
  const again = new Activity(folder)
  mock.method(Date, 'now', () => first.entries[0].at - 5000)
  try {
    await again.load()
    await again.add({ agent: 'a', what: '5' })
  } finally { mock.restoreAll() }
  const newest = await again.list(() => true, undefined, 1)
  assert.deepEqual([...newest.entries, ...(await again.list(() => true, newest.entries[0].at, 9)).entries].map((e) => e.what), ['5', '4', '3', '2', '1', '0'])

  // A clock that had been far ahead does not date what comes after it was corrected.
  const real = Date.now
  mock.method(Date, 'now', () => real() + 60 * DAY)
  try { await again.add({ agent: 'a', what: 'ahead' }) } finally { mock.restoreAll() }
  const corrected = new Activity(folder)
  await corrected.load()
  for (const log of [again, corrected]) await log.add({ agent: 'a', what: 'now' })
  const { entries: now } = await corrected.list(() => true, Date.now() + DAY, 2)
  assert.deepEqual(now.map((e) => e.what), ['now', 'now'])
  await rm(folder, { recursive: true })
})

test('every agent gets the instructions of the team', async () => {
  const { token } = await make(people.admin, 'Told', { read: ['guides'] })
  assert.ok(!(await (await connect(token)).tools()).includes('team_rules'))
  const rules = `Say "sign in".\n${'Keep it short. '.repeat(100)}`
  await write(people.admin, 'main', '.informer/agents.md', rules)
  const { client, run } = await connect(token)
  assert.match(client.getInstructions(), /^Rules of this team.*call team_rules[^]*Say "sign in"/)
  assert.equal((await run('team_rules')).text, rules.trim())
  assert.equal(await status(people.editor, 'POST', '/api/commit', { branch: 'main', message: 'x', changes: [{ path: '.informer/agents.md', content: 'x' }] }), 403)
})

test('agents from before there were limits keep working', async () => {
  const { token } = await make(people.admin, 'Old')
  const old = app.auth.data.tokens.at(-1)
  for (const key of Object.keys(old)) if (!['id', 'name', 'hash', 'created'].includes(key)) delete old[key]
  const { run } = await connect(token)
  assert.ok(!(await run('write_doc', { branch: 'by-editor', path: 'old.md', content: 'x', message: 'x' })).failed)
})

test('an agent stays removed after a restart, also when the branches could not be saved', async () => {
  const { id } = await make(people.admin, 'Sticky')
  mock.method(Owners.prototype, 'save', async () => { throw new Error('The disk is full') }, { times: 1 })
  const { save } = app.auth
  mock.method(app.auth, 'save', async () => { await wait(50); await save.call(app.auth) }, { times: 1 }) // a slow disk: the answer waits for it
  assert.equal(await status(people.admin, 'DELETE', `/api/agents?id=${id}`), 500)
  assert.equal(await seen(people.admin, id), undefined)
  assert.doesNotMatch(await readFile(join(dir, 'auth.json'), 'utf8'), /Sticky/)
})

test('a new agent never gets the branches of an earlier one with its name', async () => {
  const doc = (branch) => ({ branch, path: 'e.md', content: 'x', message: 'x' })
  for (const [name, how] of [['Echo', 'made'], ['Foxtrot', 'renamed']]) {
    const branch = `left by ${name}`.replaceAll(' ', '-')
    const { id, token } = await make(people.editor, name)
    assert.ok(!(await (await connect(token)).run('write_doc', doc(branch))).failed)
    mock.method(Owners.prototype, 'save', async () => { throw new Error('The disk is full') }, { times: 1 })
    assert.equal(await status(people.editor, 'DELETE', `/api/agents?id=${id}`), 500)
    stop()
    await start()
    const next = await make(people.contributor, how === 'made' ? name : 'Golf')
    if (how === 'renamed') await ok(people.contributor, 'POST', '/api/agents/change', { id: next.id, name })
    assert.ok((await (await connect(next.token)).run('write_doc', doc(branch))).failed, how)
    assert.equal(await ownerOf(branch), undefined, how)
  }
})

test('a branch that an agent starts while it is removed or renamed does not stay with its old name', async () => {
  const { createBranch } = Repo.prototype
  const during = async (name, change) => {
    const { id, token } = await make(people.editor, name)
    const { run } = await connect(token)
    mock.method(Repo.prototype, 'createBranch', async function (...args) {
      const branch = await createBranch.apply(this, args)
      await change(id)
      return branch
    }, { times: 1 })
    await run('write_doc', { branch: `by-${name}`, path: 'h.md', content: 'x', message: 'x' })
    return ownerOf(`by-${name}`)
  }
  assert.equal(await during('Hotel', (id) => ok(people.editor, 'DELETE', `/api/agents?id=${id}`)), undefined)
  assert.equal(await during('India', (id) => ok(people.editor, 'POST', '/api/agents/change', { id, name: 'Juliett' })), 'juliett@agents.informer.local')
})

test('a shared password does not connect agents, and with a person go their agents', async () => {
  await ok(people.admin, 'POST', '/api/methods', { shared: { on: true, editor: 'the shared password' } })
  const guest = session(await call('', 'POST', '/api/login', { name: 'Guest', password: 'the shared password' }))
  assert.equal(await status(guest, 'POST', '/api/agents', { name: 'Ghost' }), 403)
  assert.deepEqual([(await ok(guest, 'GET', '/api/agents')).agents, (await ok(guest, 'GET', '/api/activity')).entries], [[], []])

  const { token } = await make(people.editor, 'Orphan')
  await ok(people.admin, 'DELETE', `/api/people?id=${ids.editor}`)
  assert.equal(await knock(token), 401)
  assert.ok(!JSON.parse(await readFile(join(dir, 'auth.json'), 'utf8')).tokens.some((t) => t.name === 'Orphan'))
})
