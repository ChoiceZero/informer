import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { createApp } from '../server/index.js'

const PASSWORD = 'correct horse battery'
let app, dir, base, cookie
let github = () => assert.fail('nothing may ask GitHub here')

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'informer-test-'))
  app = await createApp({ dataDir: dir, password: PASSWORD, request: async (...args) => github(...args) })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${app.server.address().port}`
  const response = await call('POST', '/api/login', { name: 'Ada <x>', password: PASSWORD })
  cookie = response.headers.get('set-cookie').split(';')[0]
})
after(async () => {
  app.server.close()
  app.server.closeAllConnections()
  await rm(dir, { recursive: true })
})

const call = (method, path, body, headers = { cookie }) =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })
const ok = async (...args) => {
  const response = await call(...args)
  const value = await response.json()
  assert.equal(response.status, 200, JSON.stringify(value))
  return value
}
const status = async (...args) => (await call(...args)).status
const save = (branch, path, content, base) => call('POST', '/api/commit', { branch, message: `Edit ${path}`, changes: [{ path, content, base }] })

test('everything but the sign-in page needs a session', async () => {
  for (const path of ['/api/tree', '/api/file?path=index.md', '/api/agents', '/raw/main/index.md']) assert.equal(await status('GET', path, undefined, {}), 401, path)
  assert.equal(await status('GET', '/api/tree', undefined, { cookie: 'informer=eyJuYW1lIjoiYSJ9.bad' }), 401)
  assert.equal(await status('POST', '/api/login', { name: 'Eve', password: 'wrong' }, {}), 401)
  assert.equal(await status('GET', '/raw/main/.informer/theme.css', undefined, {}), 200)
  assert.equal(await status('GET', '/raw/main/.informer%2F..%2Fa.png', undefined, {}), 400)
})

test('cross-site form posts are refused', async () => {
  assert.equal(await status('POST', '/api/branches', { name: 'x' }, { cookie, 'content-type': 'text/plain' }), 415)
})

test('files outside public and paths that escape are refused', async () => {
  for (const path of ['/vendor/geist/..%2f..%2fpackage.json', '/package.json', '/server/index.js']) assert.notEqual(await status('GET', path), 200, path)
  for (const path of ['../x.md', '/x.md', 'a//b.md', '.git/config', 'a\0b']) assert.equal((await save('main', path, 'x')).status, 400, path)
})

test('an address that cannot be read gets an answer and does not stop the server', async () => {
  for (const path of ['//', '//:x']) {
    const answer = await new Promise((done, fail) => request(base, { path }, (res) => done(res.resume().statusCode)).on('error', fail).end())
    assert.equal(answer, 400, path)
  }
  assert.equal(await status('GET', '/healthz'), 200)
})

test('icons and the manifest are served with their type', async () => {
  const manifest = await (await call('GET', '/manifest.webmanifest', undefined, {})).json()
  for (const path of ['/favicon.ico', '/apple-touch-icon.png', ...manifest.icons.map((i) => i.src)]) assert.match((await call('GET', path, undefined, {})).headers.get('content-type'), /^image\//, path)
})

test('a new workspace asks for setup', async () => {
  assert.equal((await ok('GET', '/api/me')).workspace.setup, true)
})

test('titles, search and a stale save', async () => {
  const doc = (await ok('GET', '/api/tree')).find((f) => f.path === 'index.md')
  assert.equal(doc.title, 'Welcome')
  const hits = await ok('GET', '/api/search?q=ANY%20MCP%20CLIENT')
  assert.deepEqual(hits.map((h) => [h.path, h.line]), [['index.md', 9]])
  assert.equal((await save('main', 'index.md', '# Hello\n', doc.sha)).status, 200)
  const stale = await save('main', 'index.md', '# Other\n', doc.sha)
  assert.equal(stale.status, 409)
  assert.equal((await save('main', 'index.md', '# Other\n', null)).status, 409)
  assert.equal((await ok('GET', '/api/file?path=index.md')).content, '# Hello\n')
  assert.equal((await ok('GET', '/api/branches'))[0].author, 'Ada x')
})

test('a file never takes the place of a folder, or the other way round', async () => {
  await save('main', 'shelf/one.md', '# One\n')
  assert.equal((await save('main', 'shelf', 'x', null)).status, 409)
  assert.equal((await save('main', 'shelf/one.md/two.md', 'x')).status, 409)
  await ok('GET', '/api/file?path=shelf/one.md')
  const moved = { branch: 'main', message: 'Move', changes: [{ path: 'shelf', content: '# Shelf\n' }, { path: 'shelf/one.md', content: null }] }
  await ok('POST', '/api/commit', moved)
  assert.equal((await ok('GET', '/api/file?path=shelf')).content, '# Shelf\n')
  await ok('POST', '/api/commit', { branch: 'main', message: 'Clean up', changes: [{ path: 'shelf', content: null }] })
})

test('one save names each file once', async () => {
  await save('main', 'twice/a.md', 'x')
  const changes = [{ path: 'twice', content: 'x' }, { path: 'twice', content: null }]
  assert.equal(await status('POST', '/api/commit', { branch: 'main', message: 'x', changes }), 400)
  assert.equal(await status('GET', '/api/file?path=twice/a.md'), 200)
})

test('a branch that moved since it was shown is not deleted', async () => {
  const { sha } = await ok('POST', '/api/branches', { name: 'moving' })
  const next = await (await save('moving', 'moving.md', 'x')).json()
  assert.equal(await status('DELETE', `/api/branches?name=moving&head=${sha}`), 409)
  assert.equal(await status('DELETE', `/api/branches?name=moving&head=${next.sha}`), 200)
})

test('search finds text in files with windows line ends', async () => {
  await save('main', 'windows.md', '# Win\r\nA zebra here\r\n')
  assert.deepEqual((await ok('GET', '/api/search?ref=main&q=zebra')).map((h) => h.text), ['A zebra here'])
  await save('main', 'windows.md', null)
})

test('a branch may have the name of a built-in property', async () => {
  await ok('POST', '/api/branches', { name: '__proto__' })
  await ok('POST', '/api/comments', { branch: '__proto__', text: 'Kept' })
  assert.equal((await ok('GET', '/api/review?branch=__proto__')).comments[0].text, 'Kept')
  assert.match((await ok('GET', '/api/branches')).find((b) => b.name === '__proto__').owner, /@/)
  await ok('DELETE', '/api/branches?name=__proto__')
})

test('only the look of the workspace is public before the site is', async () => {
  await save('main', '.informer/private.md', '# Draft\n')
  assert.equal(await status('GET', '/raw/main/.informer/private.md', undefined, {}), 401)
  assert.equal(await status('GET', '/raw/main/.informer/workspace.json', undefined, {}), 401)
  await save('main', '.informer/private.md', null)
})

test('a start that broke off is finished by the next one', async (t) => {
  const { Repo } = await import('../server/git.js')
  const place = await mkdtemp(join(tmpdir(), 'informer-start-'))
  t.after(() => rm(place, { recursive: true }))
  const repo = new Repo(join(place, 'docs.git'))
  await assert.rejects(repo.init(join(place, 'missing')))
  await repo.init('seed')
  assert.ok((await repo.tree('main')).length)
  await Promise.all([repo.clear('seed'), repo.clear('seed')])
  assert.ok((await repo.tree('main')).length, 'two resets at once leave a repository')
})

test('parallel saves all land', async () => {
  const results = await Promise.all([1, 2, 3, 4, 5].map((n) => save('main', `parallel/${n}.md`, `# ${n}\n`)))
  assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200, 200])
  assert.equal((await ok('GET', '/api/tree')).filter((f) => f.path.startsWith('parallel/')).length, 5)
})

test('merge refuses unseen changes, conflicts and leftover markers', async () => {
  await save('main', 'plan.md', '# Plan\n\none\n')
  await ok('POST', '/api/branches', { name: 'docs/plan' })
  await save('docs/plan', 'plan.md', '# Plan\n\ntwo\n')
  const { head, patch } = await ok('GET', '/api/review?branch=docs/plan')
  assert.match(patch, /-one\n\+two/)
  await save('docs/plan', 'extra.md', '# Extra\n')
  assert.equal(await status('POST', '/api/merge', { branch: 'docs/plan', head }), 409)

  await save('main', 'plan.md', '# Plan\n\nthree\n')
  const review = await ok('GET', '/api/review?branch=docs/plan')
  assert.deepEqual(review.conflicts, ['plan.md'])
  assert.equal(await status('POST', '/api/merge', { branch: 'docs/plan', head: review.head }), 409)

  const updated = await ok('POST', '/api/update-branch', { branch: 'docs/plan' })
  assert.deepEqual(updated.conflicts, ['plan.md'])
  assert.equal(await status('POST', '/api/merge', { branch: 'docs/plan', head: updated.sha }), 409)
  const { sha } = await (await save('docs/plan', 'plan.md', '# Plan\n\ntwo and three\n')).json()
  await ok('POST', '/api/merge', { branch: 'docs/plan', head: sha })
  assert.equal((await ok('GET', '/api/file?path=plan.md')).content, '# Plan\n\ntwo and three\n')

  const { commits: log, trunk } = await ok('GET', '/api/log?path=plan.md')
  const known = new Set(log.map((c) => c.sha))
  assert.ok(known.has(trunk))
  assert.ok(log.length >= 5 && log.every((c) => c.parents.every((p) => known.has(p))), 'the filtered graph stays connected')
})

test('a document on main that explains conflicts does not stop other merges', async () => {
  await save('main', 'git-help.md', '# Conflicts\n\n```\n<<<<<<< HEAD\nmine\n=======\ntheirs\n>>>>>>> other\n```\n')
  await ok('POST', '/api/branches', { name: 'typo' })
  const clean = await (await save('typo', 'typo.md', '# Typo\n')).json()
  await ok('POST', '/api/merge', { branch: 'typo', head: clean.sha })
  const marked = await (await save('typo', 'left.md', '<<<<<<< a\n=======\n>>>>>>> b\n')).json()
  const refused = await call('POST', '/api/merge', { branch: 'typo', head: marked.sha })
  assert.equal(refused.status, 409)
  assert.match((await refused.json()).error, /"left\.md" still contains conflict markers/)
  await ok('DELETE', '/api/branches?name=typo')
})

test('a name that git leaves out is refused, not lost', async () => {
  const both = { branch: 'main', message: 'x', changes: [{ path: 'git~1/a.md', content: 'a' }, { path: 'beside.md', content: 'b' }] }
  assert.equal(await status('POST', '/api/commit', both), 400)
  assert.equal(await status('GET', '/api/file?path=beside.md'), 404)
  assert.equal(await status('GET', '/api/file?path=guides'), 404, 'a folder is not a file')
  assert.deepEqual(await ok('GET', '/api/search?q=%00'), [])
})

test('browsers ask whether a file changed instead of loading it again', async () => {
  for (const path of ['/app.js', '/theme.css', '/vendor/katex.js']) {
    const first = await fetch(base + path)
    const etag = first.headers.get('etag')
    assert.ok((await first.text()).length)
    const again = (tag) => fetch(base + path, { headers: { 'if-none-match': tag } })
    assert.deepEqual([(await again(etag)).status, await (await again(etag)).text()], [304, ''], path)
    for (const tag of [etag.replace(/"$/, '-gzip"'), `W/${etag}`, `"other", ${etag}`, '*']) assert.equal((await again(tag)).status, 304, tag)
    for (const tag of ['"other"', etag.replace(/^"/, '"x')]) assert.equal((await again(tag)).status, 200, tag)
  }
})

test('another forwarded address does not buy more guesses when no proxy is set', async () => {
  const guess = (n) => status('POST', '/api/login', { name: 'Guessed', password: 'a wrong password' }, { 'x-forwarded-for': `203.0.113.${n}` })
  const guesses = await Promise.all(Array.from({ length: 30 }, (_, n) => guess(n)))
  assert.equal(guesses.filter((s) => s === 429).length, 20)
})

test('only documents have a title and a draft mark, also when another file has the same text', async () => {
  const content = '---\ntitle: Twin\ndraft: true\n---\n'
  await ok('POST', '/api/commit', { branch: 'main', message: 'Twins', changes: ['twin.md', 'twin.txt'].map((path) => ({ path, content })) })
  const [doc, other] = (await ok('GET', '/api/tree')).filter((f) => f.path.startsWith('twin.'))
  assert.deepEqual([doc.title, doc.draft, Object.keys(other)], ['Twin', true, ['path', 'sha']])
})

test('strangers cannot send large forms', async () => {
  for (const path of ['/api/login', '/api/join', '/api/auth']) assert.equal(await status('POST', path, { password: 'x'.repeat(2 * 1024 * 1024) }, {}), 413, path)
})

test('version ids and expressions cannot be written to', async () => {
  const { sha } = (await ok('GET', '/api/branches')).find((b) => b.name === 'main')
  for (const name of [sha, 'main~1', 'main^{commit}']) assert.equal((await save(name, 'x.md', 'x')).status, 400, name)
  assert.equal(await status('DELETE', '/api/branches?name=main'), 400)
  for (const name of ['', '-x', 'a..b', 'a b', sha]) assert.equal(await status('POST', '/api/branches', { name }), 400, name)
})

test('an agent works on branches, never on main, until its token is revoked', async () => {
  assert.equal(await status('POST', '/mcp', {}, {}), 401)
  const { token } = await ok('POST', '/api/agents', { name: 'Claude' })
  const connect = async () => {
    const client = new Client({ name: 'test', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { authorization: `Bearer ${token}` } } }))
    return client
  }
  const client = await connect()
  const run = async (name, args) => {
    const result = await client.callTool({ name, arguments: args })
    return { failed: Boolean(result.isError), text: result.content[0].text }
  }
  assert.equal((await client.listTools()).tools.length, 11)
  assert.match((await run('list_docs', {})).text, /guides\/agents\.md: Connect an agent/)
  for (const branch of ['main', 'MAIN~0', 'main^{commit}']) {
    assert.ok((await run('write_doc', { branch, path: 'a.md', content: 'x', message: 'x' })).failed, branch)
  }
  const edit = { branch: 'claude/fix', path: 'guides/agents.md', message: 'Clarify', new_text: 'Informer is a remote MCP server.' }
  assert.ok((await run('edit_doc', { ...edit, old_text: 'the' })).failed)
  assert.match((await run('edit_doc', { ...edit, old_text: 'Informer is an MCP server.' })).text, /waiting for review/)
  const branch = (await ok('GET', '/api/branches')).find((b) => b.name === 'claude/fix')
  assert.deepEqual([branch.ahead, branch.behind, branch.email], [1, 0, 'claude@agents.informer.local'])
  assert.match((await run('diff_branch', { branch: 'claude/fix' })).text, /remote MCP server/)

  await ok('POST', '/api/comments', { branch: 'claude/fix', text: 'Say which clients work.' })
  assert.match((await run('list_comments', { branch: 'claude/fix' })).text, /which clients/)
  await run('add_comment', { branch: 'claude/fix', text: 'Done.' })
  assert.deepEqual((await ok('GET', '/api/review?branch=claude/fix')).comments.map((c) => c.author), ['Ada x', 'Claude'])
  assert.ok((await run('add_comment', { branch: 'main', text: 'x' })).failed)
  await client.close()

  const { agents: [{ id }] } = await ok('GET', '/api/agents')
  await ok('DELETE', `/api/agents?id=${id}`)
  await assert.rejects(connect())
})

test('images round-trip and are served without script access', async () => {
  const bytes = Buffer.from([0, 255, 10, 13, 128])
  await ok('POST', '/api/commit', { branch: 'main', message: 'Add', changes: [{ path: 'assets/a.png', content: bytes.toString('base64'), encoding: 'base64' }] })
  const response = await call('GET', '/raw/main/assets/a.png')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes)
  assert.match(response.headers.get('content-security-policy'), /sandbox/)
})

test('a review lists only the links it breaks', async () => {
  await save('main', 'links/old.md', '# Old\n\n[gone](missing.md)\n')
  await save('main', 'links/start.md', '# Start\n\n[a](old.md#x) [b](old) [c](https://example.com) [d](#here) [e](../guides/)\n\n:::note\n[f](old.md)\n:::\n')
  await save('main', 'guides/index.md', '# Guides\n')
  await ok('POST', '/api/branches', { name: 'drop-old' })
  assert.deepEqual((await ok('GET', '/api/review?branch=drop-old')).broken, [])
  await save('drop-old', 'links/old.md', null)
  assert.deepEqual((await ok('GET', '/api/review?branch=drop-old')).broken.map((l) => [l.path, l.href]), [['links/start.md', 'old.md#x'], ['links/start.md', 'old'], ['links/start.md', 'old.md']])
})

test('a review also finds links that main got after the branch started', async () => {
  await save('main', 'links/target.md', '# Target\n')
  await ok('POST', '/api/branches', { name: 'drop-target' })
  await save('drop-target', 'links/target.md', null)
  await save('main', 'links/late.md', '[t](target.md)\n')
  assert.deepEqual((await ok('GET', '/api/review?branch=drop-target')).broken, [{ path: 'links/late.md', href: 'target.md' }])
})

test('the site is private until published, and then shows main without drafts', async () => {
  const visit = async (path) => {
    const response = await fetch(base + path, { redirect: 'manual' })
    return { status: response.status, text: await response.text(), to: response.headers.get('location') }
  }
  const configure = (config) => save('main', '.informer/workspace.json', JSON.stringify(config))
  await save('main', 'site/secret.md', '---\ndraft: true\n---\n# Secret plan\n')
  await save('main', 'site/page.md', '---\ntitle: "A & <b>"\ndescription: About it\n---\n[s](secret.md) [g](../guides/writing.md#branches) ![p](../assets/a.png)\n\n<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">j</a><input type=password><style>*{}</style>\n')
  await save('main', 'assets/a.png', 'x')
  for (const path of ['/docs', '/docs/site/page', '/docs/site/page.md', '/llms.txt', '/llms-full.txt', '/sitemap.xml']) assert.equal((await visit(path)).status, 404, path)
  assert.equal((await visit('/raw/main/assets/a.png')).status, 401)
  await configure({ public: 'yes' })
  assert.equal((await visit('/docs')).status, 404)

  const old = (await ok('GET', '/api/branches')).find((b) => b.name === 'main').sha
  await configure({ name: 'Docs', public: true, versions: { '1.0': old, '../x': old, bad: 'main' }, redirects: { 'was/here.md': 'site/page.md', 'to/draft.md': 'site/secret.md' } })
  const page = await visit('/docs/site/page')
  assert.equal(page.status, 200)
  assert.match(page.text, /<h1>A &amp; &lt;b&gt;<\/h1>/)
  assert.match(page.text, /href="\/docs\/guides\/writing#branches"/)
  assert.match(page.text, /src="\/raw\/main\/assets\/a\.png"/)
  assert.doesNotMatch(page.text.slice(page.text.indexOf('<article')), /<script|onerror|javascript:|type="password"|<style/)
  for (const path of ['/docs', '/docs/site/page', '/docs?q=secret', '/llms.txt', '/llms-full.txt', '/sitemap.xml']) assert.doesNotMatch((await visit(path)).text, /Secret plan|site\/secret/, path)
  for (const path of ['/docs/site/secret', '/docs/site/secret.md', '/docs/to/draft', '/docs/.informer/workspace.json', '/docs/@bad', '/docs/@9']) assert.equal((await visit(path)).status, 404, path)
  assert.match((await visit('/docs/site/page.md')).text, /^---\ntitle/)
  assert.match((await visit('/llms.txt')).text, /\/docs\/site\/page\.md\): About it/)
  assert.match((await visit('/docs?q=%3Ci%3Ebranches')).text, /&#60;i&#62;branches/)
  assert.deepEqual([(await visit('/docs/was/here')).status, (await visit('/docs/was/here')).to], [301, '/docs/site/page'])

  assert.equal((await visit('/raw/main/assets/a.png')).status, 200)
  assert.equal((await visit(`/raw/${old}/assets/a.png`)).status, 200)
  assert.equal((await visit('/raw/main/site/secret.md')).status, 401)
  assert.equal((await visit('/raw/drop-old/assets/a.png')).status, 401)
  assert.equal((await visit('/api/tree')).status, 401)

  await save('main', 'site/page.md', '# New text\n')
  assert.match((await visit('/docs/site/page')).text, /New text/)
  assert.match((await visit('/docs/@1.0/site/page')).text, /A &#38;/)
  for (const path of ['@road.md', 'big/Index.md']) await save('main', path, `# At ${path}\n`)
  await configure({ public: true, versions: { one: old, two: old } })
  for (const [address, path] of [['/docs/%40road', '@road.md'], ['/docs/big/Index', 'big/Index.md']]) {
    assert.ok((await visit('/docs')).text.includes(`href="${address}"`), address)
    assert.ok((await visit(address)).text.includes(`At ${path}`), address)
  }
  for (const name of ['one', 'two']) assert.match((await visit(`/docs/@${name}/index`)).text, new RegExp(`reading version ${name}`))
  await configure({ public: false })
  assert.equal((await visit('/docs')).status, 404)
})

test('documents with clashing names have addresses of their own, and a moved one is found with .md too', async () => {
  for (const path of ['clash.md', 'clash/index.md', 'alone/README.md']) await save('main', path, `# From ${path}`)
  const { content, sha } = await ok('GET', '/api/file?path=.informer/workspace.json')
  await save('main', '.informer/workspace.json', JSON.stringify({ ...JSON.parse(content), public: true, redirects: { 'before.md': 'clash/index.md' } }), sha)
  const site = async (path) => (await fetch(base + path, { redirect: 'manual' }))
  const page = await (await site('/docs/clash')).text()
  assert.match(page, /<h1[^>]*>From clash\.md/)
  for (const href of ['/docs/clash"', '/docs/clash/index"', '/docs/alone"']) assert.ok(page.includes(`href="${href}`), href)
  assert.match(await (await site('/docs/clash/index')).text(), /<h1[^>]*>From clash\/index\.md/)
  assert.deepEqual([(await site('/docs/before')).headers.get('location'), (await site('/docs/before.md')).headers.get('location')], ['/docs/clash/index', '/docs/clash/index.md'])

  // Settings that are not an object count as none.
  const now = await ok('GET', '/api/file?path=.informer/workspace.json')
  await save('main', '.informer/workspace.json', 'null', now.sha)
  assert.deepEqual((await ok('GET', '/api/me')).workspace, {})
  assert.equal((await fetch(`${base}/docs/x`, { headers: { accept: 'text/html' } })).status, 404)
  await save('main', '.informer/workspace.json', content, (await ok('GET', '/api/file?path=.informer/workspace.json')).sha)
  for (const path of ['clash.md', 'clash/index.md', 'alone/README.md']) await call('POST', '/api/commit', { branch: 'main', message: 'x', changes: [{ path, content: null }] })
})

test('the published site and error messages can be translated', async () => {
  const file = await ok('GET', '/api/file?path=.informer/workspace.json')
  await save('main', file.path, JSON.stringify({ ...JSON.parse(file.content), public: true, language: 'es' }))
  const page = await (await call('GET', '/docs', undefined, {})).text()
  assert.match(page, /<html lang="es"/)
  assert.match(page, /Buscar documentos/)
  await save('main', file.path, file.content)
  const error = await (await call('GET', '/api/tree?ref=nope')).json()
  assert.deepEqual(error, { error: 'No branch or version named "nope"', text: 'No branch or version named "{0}"', values: ['nope'] })
})

test('about facts are complete', async () => {
  const facts = await ok('GET', '/api/about')
  assert.match(facts.version, /^\d+\.\d+\.\d+/)
  for (const link of [facts.website, facts.repository, facts.issues, facts.developer.url, ...facts.funding]) assert.match(link, /^https:\/\/\S+(?<!\.git)$/, link)
})

test('every shipped package comes with its license text', async () => {
  const list = await ok('GET', '/api/licenses')
  assert.ok(list.some((p) => p.name === 'marked') && !list.some((p) => p.name === '@modelcontextprotocol/client'))
  for (const p of list) assert.ok(p.license && p.text.length > 200, p.name)
})

test('export, delete everything, import: the documents come back, and nothing gets published by it', async () => {
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  await ok('POST', '/api/commit', { branch: 'main', message: 'Add a pixel', changes: [{ path: 'assets/pixel.png', content: pixel, encoding: 'base64' }] })
  await ok('POST', '/api/agents', { name: 'Robot' })
  const list = async () => (await ok('GET', '/api/tree')).filter((f) => !f.path.startsWith('.informer/')).map((f) => [f.path, f.sha])
  const before = await list()
  const file = await ok('GET', '/api/export')
  assert.equal(file.files.find((f) => f.path === 'assets/pixel.png').content, pixel)

  assert.equal(await status('POST', '/api/clear', { name: 'wrong' }), 400)
  await ok('POST', '/api/clear', { name: (await ok('GET', '/api/me')).workspace.name || 'Informer' })
  assert.deepEqual([(await ok('GET', '/api/me')).workspace.setup, (await ok('GET', '/api/log')).commits.length, (await ok('GET', '/api/agents')).agents, (await ok('GET', '/api/activity')).entries], [true, 1, [], []])

  const settings = file.files.find((f) => f.path === '.informer/workspace.json')
  settings.content = JSON.stringify({ name: 'Back', public: true, versions: { x: '0'.repeat(40) } })
  const add = (path, content = 'x', encoding = 'utf8') => ({ ...file, files: [...file.files, { path, content, encoding }] })
  const bad = [{}, [], { ...file, app: 'Other' }, { ...file, formatVersion: 2 }, { ...file, files: [] }, { ...file, files: [null] }, add('../x.md'), add('index.md'), add('x.md', 5), add('x.png', '!!', 'base64'), add('x.md', 'x', 'rot13')]
  for (const data of bad) assert.equal(await status('POST', '/api/import', { mode: 'replace', data }), 400, JSON.stringify(data).slice(-80))
  assert.equal(await status('POST', '/api/import', { mode: 'merge', data: add('index.md/x.md') }), 409)
  assert.equal((await ok('GET', '/api/log')).commits.length, 1)

  await save('main', 'extra.md', '# Extra\n')
  await ok('POST', '/api/import', { mode: 'merge', data: file })
  assert.ok((await list()).some(([path]) => path === 'extra.md'))
  await ok('POST', '/api/import', { mode: 'replace', data: file })
  assert.deepEqual(await list(), before)
  assert.deepEqual((await ok('GET', '/api/me')).workspace, { name: 'Back' })
  await ok('POST', '/api/import', { mode: 'replace', data: { ...file, files: file.files.filter((f) => f !== settings) } })
  assert.deepEqual((await ok('GET', '/api/me')).workspace, { name: 'Back' }, 'a file without settings keeps the present ones')
})

test('an import does not undo what an admin publishes or unpublishes meanwhile', async () => {
  const data = await ok('GET', '/api/export')
  const settings = async () => (await ok('GET', '/api/me')).workspace
  const before = await settings()
  const { commit } = app.repo
  app.repo.commit = async (...args) => {
    delete app.repo.commit
    await save('main', '.informer/workspace.json', JSON.stringify({ ...before, versions: { new: '1'.repeat(40) } }))
    return commit.apply(app.repo, args)
  }
  assert.equal(await status('POST', '/api/import', { mode: 'merge', data }), 409)
  assert.deepEqual(Object.keys((await settings()).versions), ['new'])
  await save('main', '.informer/workspace.json', JSON.stringify(before))
})

test('statistics count what reached main, and the oldest document comes first', async () => {
  const before = await ok('GET', '/api/statistics')
  await ok('POST', '/api/branches', { name: 'count' })
  await save('count', 'counted.md', '---\ntitle: Not counted\n---\nThree little words\n')
  const during = await ok('GET', '/api/statistics')
  assert.deepEqual([during.documents, during.reviews, during.changes.length], [before.documents, before.reviews + 1, before.changes.length])
  await ok('POST', '/api/merge', { branch: 'count', head: (await ok('GET', '/api/review?branch=count')).head })
  const after = await ok('GET', '/api/statistics')
  assert.deepEqual([after.documents, after.words, after.changes.length], [before.documents + 1, before.words + 3, before.changes.length + 1])
  assert.ok(after.stale.length <= 8 && after.stale.every((d, i, all) => d.date > 0 && (!i || d.date >= all[i - 1].date)))
})

test('GitHub is asked only when the workspace turned that on, or by the button', async () => {
  const release = (tag_name, prerelease = false) => ({ tag_name, prerelease, published_at: '2026-01-02T03:04:05Z', body: `Notes of ${tag_name}` })
  let asked = 0
  assert.equal(await ok('GET', '/api/update'), null)
  github = async (url) => { asked++; assert.match(url, /^https:\/\/api\.github\.com\/repos\/[\w-]+\/informer\/releases\?/); return Response.json([release('9.0.1-nightly.1', true), release('9.0.0'), { ...release('10.0.0'), draft: true }]) }
  assert.equal(await ok('GET', '/api/update'), null)
  assert.equal(asked, 0)
  const found = await ok('GET', '/api/update?now=1')
  assert.deepEqual([found.version, found.notes, found.url.endsWith('/informer/releases/tag/9.0.0')], ['9.0.0', 'Notes of 9.0.0', true])
  assert.deepEqual((await ok('GET', '/api/releases')).map((r) => r.version), ['9.0.1-nightly.1', '9.0.0'])
  assert.equal(asked, 1)
  const { workspace } = await ok('GET', '/api/me')
  await save('main', '.informer/workspace.json', JSON.stringify({ ...workspace, updates: true }))
  assert.equal((await ok('GET', '/api/update')).version, '9.0.0')
  assert.equal(asked, 1)
})

test('the newest stable release is found behind a page full of nightlies', async () => {
  const { createReleases } = await import('../server/releases.js')
  const release = (tag_name, prerelease) => ({ tag_name, prerelease, published_at: '2026-01-02T03:04:05Z' })
  const nightlies = Array.from({ length: 100 }, (_, i) => release(`v1.2.0-nightly.${i}`, true))
  const list = await createReleases('https://github.com/a/b', async (url) => Response.json(url.endsWith('/latest') ? release('v1.1.0', false) : nightlies))()
  assert.equal(list.find((r) => !r.prerelease).version, '1.1.0')
})

test('a browser gets a page for an address that does not work, a program gets JSON', async () => {
  const visit = (path, accept) => fetch(base + path, { headers: { accept } })
  const page = await visit('/nope<b>', 'text/html,*/*')
  assert.equal(page.status, 404)
  assert.match(await page.text(), /<h1>Not found<\/h1>/)
  assert.deepEqual(await (await visit('/nope', '*/*')).json(), { error: 'Not found' })
  assert.match((await visit('/api/tree', 'text/html')).headers.get('content-type'), /json/)
})

test('a branch is public only once an admin says so, and with nothing public visitors are told', async () => {
  const visit = async (path, headers = {}) => {
    const response = await fetch(base + path, { redirect: 'manual', headers })
    return { status: response.status, text: await response.text(), to: response.headers.get('location'), cache: response.headers.get('cache-control') }
  }
  const settings = await ok('GET', '/api/file?path=.informer/workspace.json')
  await save('main', settings.path, JSON.stringify({ ...JSON.parse(settings.content), public: false }), settings.sha)
  const publish = (branch, open) => call('POST', '/api/public', { branch, open })
  await ok('POST', '/api/branches', { name: 'team/next' })
  await save('team/next', 'next.md', '# Coming soon\n\n![p](next.png)\n')
  await save('team/next', 'next.png', 'x')
  await save('team/next', 'hidden.md', '---\ndraft: true\n---\n# Not yet\n')
  const at = '/docs/+team%2Fnext'
  const private_ = /This Informer instance has been made private\. Contact the administrator to get access\./

  for (const path of ['/docs', at, `${at}/next`, '/llms.txt']) assert.match((await visit(path, { accept: 'text/html' })).text, private_, path)
  assert.equal((await visit('/raw/team%2Fnext/next.png')).status, 401)
  const preview = await visit(`${at}/next`, { cookie })
  assert.match(preview.text, /Coming soon[\s\S]*/)
  assert.match(preview.text, /href="\/#\/review\/team%2Fnext"/)
  assert.equal(preview.cache, 'private, no-store')

  assert.equal((await publish('main', true)).status, 404)
  assert.equal((await publish('nope', true)).status, 404)
  assert.equal((await publish('team/next', true)).status, 200)
  assert.deepEqual([(await visit('/docs')).status, (await visit('/docs')).to], [302, at])
  const page = await visit(`${at}/next`)
  assert.equal(page.status, 200)
  assert.match(page.text, /src="\/raw\/team%2Fnext\/next\.png"/)
  assert.doesNotMatch(page.text, /#\/review|Not yet/)
  assert.equal((await visit('/raw/team%2Fnext/next.png')).status, 200)
  assert.equal((await visit('/docs/next')).status, 404)
  assert.equal((await visit(`${at}/hidden`)).status, 404)
  assert.equal((await ok('GET', '/api/me', undefined, {})).open, true)

  await ok('DELETE', '/api/branches?name=team/next')
  await ok('POST', '/api/branches', { name: 'team/next' })
  assert.match((await visit(at, { accept: 'text/html' })).text, private_, 'a new branch of the same name starts private')
  assert.equal((await ok('GET', '/api/me', undefined, {})).open, false)

  // Creating a branch that exists is refused and leaves it public.
  await publish('team/next', true)
  assert.equal(await status('POST', '/api/branches', { name: 'team/next' }), 409)
  assert.equal((await visit(at)).status, 200)

  // A public branch that git push deleted does not hold up the others, and is private when it comes back.
  await ok('POST', '/api/branches', { name: 'a-first' })
  await publish('a-first', true)
  assert.equal((await visit('/docs')).to, '/docs/+a-first')
  await app.repo.run(['update-ref', '-d', 'refs/heads/a-first'])
  assert.equal((await visit('/docs')).to, at)
  await app.repo.run(['update-ref', 'refs/heads/a-first', 'refs/heads/main'])
  assert.equal((await visit('/docs/+a-first')).status, 404)
  for (const name of ['a-first', 'team/next']) await ok('DELETE', `/api/branches?name=${name}`)
  await save('main', settings.path, settings.content, (await ok('GET', `/api/file?path=${settings.path}`)).sha)
})

test('what is public is saved again after a failed save, and a failed save publishes nothing', async () => {
  const { Shared } = await import('../server/owners.js')
  const place = await mkdtemp(join(tmpdir(), 'informer-shared-'))
  const repo = { run: async () => 'one\ntwo\n' }
  const shared = new Shared(join(place, 'public.json'), repo)
  await shared.load(() => ({}))
  await shared.set('one', true)
  const { save } = shared
  shared.save = async () => { throw new Error('disk full') }
  await assert.rejects(shared.set('two', true))
  await assert.rejects(shared.set('one', false))
  assert.deepEqual(await shared.list(), [])
  shared.save = save
  await shared.set('one', false)
  const reloaded = async () => {
    const next = new Shared(shared.file, repo)
    await next.load(() => ({}))
    return next.list()
  }
  assert.deepEqual(await reloaded(), [])

  // Another save starts before the first one fails, and takes its branch along.
  let fail
  shared.save = () => new Promise((_, reject) => { fail = reject })
  const failed = assert.rejects(shared.set('two', true))
  shared.save = save
  await shared.set('one', true)
  assert.deepEqual(await reloaded(), ['one', 'two'])
  fail(new Error('disk full'))
  await failed
  assert.deepEqual(await reloaded(), ['one'])
  await rm(place, { recursive: true })
})
