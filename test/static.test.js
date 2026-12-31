import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { createApp } from '../server/index.js'

const AUTHOR = { name: 'Ada', email: 'ada@informer.local' }
const TOKEN = 'secret-token'
let app, dir, base, host, remote
const git = (...args) => execFileSync('git', ['-C', join(dir, 'host.git'), ...args], { encoding: 'utf8' })

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'informer-test-'))
  app = await createApp({ dataDir: join(dir, 'data') })
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${app.server.address().port}`

  // A git server that asks for the token, as GitHub does.
  execFileSync('git', ['init', '--bare', '--quiet', join(dir, 'host.git')])
  git('config', 'http.receivepack', 'true')
  host = createServer((req, res) => {
    const [, given = ''] = Buffer.from((req.headers.authorization ?? '').replace('Basic ', ''), 'base64').toString().split(':')
    if (given !== TOKEN) return res.writeHead(401, { 'www-authenticate': 'Basic realm="git"' }).end()
    const url = new URL(req.url, 'http://x')
    const child = spawn('git', ['http-backend'], { env: {
      ...process.env, GIT_PROJECT_ROOT: dir, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: url.pathname, QUERY_STRING: url.search.slice(1), REMOTE_USER: 'x',
      REQUEST_METHOD: req.method, CONTENT_TYPE: req.headers['content-type'] ?? '', HTTP_CONTENT_ENCODING: req.headers['content-encoding'] ?? '',
    } })
    req.pipe(child.stdin)
    const out = []
    child.stdout.on('data', (chunk) => out.push(chunk))
    child.on('close', () => {
      const all = Buffer.concat(out)
      const end = all.indexOf('\r\n\r\n')
      const headers = Object.fromEntries(all.toString('utf8', 0, end).split('\r\n').map((line) => line.split(/: (.*)/).slice(0, 2)))
      const { Status: status = '200', ...rest } = headers
      res.writeHead(parseInt(status), rest).end(all.subarray(end + 4))
    })
  })
  await new Promise((done) => host.listen(0, '127.0.0.1', done))
  remote = `http://127.0.0.1:${host.address().port}/host.git`
})
after(async () => {
  for (const server of [app.server, host]) { server.close(); server.closeAllConnections() }
  await rm(dir, { recursive: true })
})

const call = (method, path, body) => fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
const save = (files, branch = 'main') => app.repo.commit(branch, Object.entries(files).map(([path, content]) => ({ path, content })), { message: 'Edit', author: AUTHOR })
const configure = (config) => save({ '.informer/workspace.json': JSON.stringify(config) })
const site = async (website = 'https://example.com/below') => new Map((await app.build(website)).files.map(({ path, content }) => [path, String(content)]))

test('nothing is exported while nothing is public', async () => {
  for (const path of ['/api/static', '/api/deploy']) assert.equal((await call('POST', path, { website: 'https://example.com', url: remote, branch: 'pages', token: TOKEN })).status, 400, path)
  assert.throws(() => git('rev-parse', '--verify', 'refs/heads/pages'))
})

test('the files hold what a visitor sees, and nothing else, also when the person exporting may see more', async () => {
  const old = await app.repo.resolve('main')
  await save({
    'index.md': '# Start\n\n[café](caf%C3%A9%20it\'s.md#bar) [drafted](plan.md) [data](data.json) ![a](a.png) ![gone](gone.png)\n\n```html\n<a href="/docs/example">\n```\n',
    "café it's.md": '# Café\n', 'plan.md': '---\ndraft: true\n---\n# Secret plan\n', 'data.json': '"secret data"', 'a.png': 'image',
  })
  await app.repo.createBranch('feature/closed')
  await save({ 'closed.md': '# Secret branch\n' }, 'feature/closed')
  await app.repo.createBranch('feature/open')
  await save({ 'news.md': '# News\n' }, 'feature/open')
  await call('POST', '/api/public', { branch: 'feature/open', open: true })
  await configure({ public: true, language: 'es', versions: { '1.0': old }, redirects: { 'old/place.md': "café it's.md", 'lost.md': 'plan.md' } })
  const files = await site()

  const start = files.get('docs/index.html')
  assert.match(start, /href="\/below\/docs\/caf%C3%A9%20it&#39;s\/#bar"/)
  assert.match(start, /src="\/below\/raw\/main\/a\.png"/)
  assert.match(start, /a href="\/docs\/example"/, 'an example stays as it was written')
  assert.doesNotMatch(start, /site-search|nav-foot|#\/signin|#\/review/)
  assert.match(files.get("docs/café it's/index.html"), /<h1 [^>]*>Café/)
  assert.equal(files.get('raw/main/a.png'), 'image')
  assert.match(files.get('docs/old/place/index.html'), /url=\/below\/docs\/caf%C3%A9%20it&#39;s\/"/)
  assert.match(files.get('docs/+feature/open/news/index.html'), /<h1 [^>]*>News/)
  assert.match(files.get('docs/@1.0/index.html'), /Welcome/)
  assert.match(files.get('index.html'), /url=\/below\/docs\/"/)
  assert.match(files.get('404.html'), /href="\/below\/docs\//)
  assert.match(files.get('sitemap.xml'), /<loc>https:\/\/example\.com\/below\/docs\/<\/loc>/)
  assert.ok(files.has('languages/es.json') && files.has('language.js') && files.has('vendor/katex.js'))
  for (const [path, text] of files) assert.ok(!/secret (plan|data|branch)|site\.invalid/i.test(text) && !/closed|plan|data\.json|lost|\.informer/.test(path), path)

  // Below no path, the same addresses start at the root.
  assert.match((await site('https://example.com/')).get('docs/index.html'), /src="\/raw\/main\/a\.png"/)
})

test('with main private, only the public branch is exported', async () => {
  await configure({ public: false })
  const files = await site()
  assert.match(files.get('index.html'), /url=\/below\/docs\/\+feature%2Fopen\/"/)
  assert.match(files.get('docs/index.html'), /url=\/below\/docs\/\+feature%2Fopen\/"/)
  assert.ok(files.has('docs/+feature/open/news/index.html') && !files.has('llms.txt') && !files.has('docs/index.md'))
  assert.match(files.get('robots.txt'), /Disallow: \/\n/)
  await configure({ public: true })
})

test('the export is a zip that git and other tools can read', async () => {
  const response = await call('POST', '/api/static', { website: 'https://example.com' })
  assert.equal(response.headers.get('content-type'), 'application/zip')
  const file = Buffer.from(await response.arrayBuffer())
  assert.equal(file.toString('latin1', 0, 4), 'PK\x03\x04')
  assert.ok(file.includes('docs/news.md') || file.includes('docs/index.html'))
  for (const website of ['', 'example.com', 'ftp://example.com', 'javascript:alert(1)']) assert.equal((await call('POST', '/api/static', { website })).status, 400, website)
})

test('a deploy makes the branch, an update changes it, and the token is never shown', async () => {
  const input = { website: 'https://example.com', url: remote, branch: 'pages', token: TOKEN }
  const wrong = await call('POST', '/api/deploy', { ...input, token: 'wrong-token' })
  assert.equal(wrong.status, 502)
  assert.doesNotMatch(await wrong.text(), /wrong-token/)
  assert.deepEqual(await (await call('GET', '/api/deploy')).json(), {}, 'what failed is not kept')

  assert.deepEqual(await (await call('POST', '/api/deploy', input)).json(), { unchanged: false })
  assert.match(git('show', 'pages:docs/index.html'), /Start/)
  const shown = await (await call('GET', '/api/deploy')).text()
  assert.ok(shown.includes('pages') && !shown.includes(TOKEN))

  // Without the token from now on. A domain that was set on the host stays.
  const again = { ...input, token: '' }
  assert.deepEqual(await (await call('POST', '/api/deploy', again)).json(), { unchanged: true })
  const work = join(dir, 'work')
  execFileSync('git', ['clone', '--quiet', '--branch', 'pages', join(dir, 'host.git'), work])
  await writeFile(join(work, 'CNAME'), 'docs.example.com')
  for (const args of [['add', '.'], ['-c', 'user.name=x', '-c', 'user.email=x', 'commit', '--quiet', '-m', 'Domain'], ['push', '--quiet']]) execFileSync('git', ['-C', work, ...args])
  await save({ 'index.md': '# Changed\n', 'a.png': null })
  assert.deepEqual(await (await call('POST', '/api/deploy', again)).json(), { unchanged: false })
  assert.match(git('show', 'pages:docs/index.html'), /Changed/)
  assert.equal(git('show', 'pages:CNAME'), 'docs.example.com')
  assert.throws(() => git('show', 'pages:raw/main/a.png'), 'what is gone here is gone there')
  assert.equal(git('rev-list', '--count', 'pages').trim(), '3', 'earlier versions stay in the history')

  // Another repository needs its own token, or this one would be sent there.
  assert.equal((await call('POST', '/api/deploy', { ...again, url: `${remote}/` })).status, 400)
})

test('a deploy refuses a branch with other files, and addresses it must not use', async () => {
  const input = { website: 'https://example.com', url: remote, branch: 'code', token: TOKEN }
  const tree = execFileSync('git', ['-C', join(dir, 'host.git'), 'mktree'], { input: `100644 blob ${execFileSync('git', ['-C', join(dir, 'host.git'), 'hash-object', '-w', '--stdin'], { input: 'code', encoding: 'utf8' }).trim()}\tmain.c\n`, encoding: 'utf8' }).trim()
  const before = git('-c', 'user.name=x', '-c', 'user.email=x', 'commit-tree', tree, '-m', 'Code').trim()
  git('update-ref', 'refs/heads/code', before)
  assert.equal((await call('POST', '/api/deploy', input)).status, 409)
  assert.equal(git('rev-parse', 'code').trim(), before)
  for (const url of ['http://example.com/a.git', 'file:///tmp/a.git', 'ext::sh -c true', '--upload-pack=true', '/tmp/a.git', 'https://me:pass@example.com/a.git']) assert.equal((await call('POST', '/api/deploy', { ...input, url })).status, 400, url)
  for (const branch of ['', 'a b', 'x:y', '../x', '-x~1']) assert.equal((await call('POST', '/api/deploy', { ...input, branch })).status, 400, branch)
})

test('the kept token can be removed', async () => {
  assert.equal((await call('DELETE', '/api/deploy')).status, 200)
  assert.doesNotMatch(await readFile(join(dir, 'data/deploy.json'), 'utf8'), new RegExp(TOKEN))
  assert.deepEqual(await (await call('GET', '/api/deploy')).json(), {})
})
