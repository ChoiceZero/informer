import { createServer } from 'node:http'
import { mkdir, readFile } from 'node:fs/promises'
import { userInfo } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { about } from './about.js'
import { Activity } from './activity.js'
import { Agents, addressOf } from './agents.js'
import { createAttempts } from './attempts.js'
import { say } from '../public/i18n.js'
import { updateFor } from '../public/versions.js'
import { reviewOf } from './content.js'
import { Comments } from './comments.js'
import { OAuthProblem, createConnect } from './connect.js'
import { createReleases } from './releases.js'
import { createSite } from './site.js'
import { Deploy, ORIGIN, crawl, websiteOf, zip } from './static.js'
import { statistics } from './statistics.js'
import { Auth, cleanName, hash, person } from './auth.js'
import { HttpError, MAIN, Repo, checkPath } from './git.js'
import { licenses } from './licenses.js'
import { mcpFor } from './mcp.js'
import { Owners, Shared } from './owners.js'
import { discover, finish, start } from './providers.js'
import { normalizeSidebar, sidebarCss } from '../public/look.js'
import { atLeast } from '../public/roles.js'
import { MAX_TRANSFER, exportFiles, importFiles } from './transfer.js'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const MAX_BODY = 12 * 1024 * 1024
const MAX_COMMIT = 4 * MAX_BODY // a document with the images added to it
const SMALL = 1024 * 1024
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
}
const CSP = "default-src 'self'; img-src 'self' data: blob: https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
const VENDOR_FOLDERS = { '/vendor/geist/': '@fontsource-variable/geist', '/vendor/geist-mono/': '@fontsource-variable/geist-mono', '/vendor/mermaid/': 'mermaid/dist' }
const VENDOR = {
  '/vendor/marked.js': 'marked/lib/marked.esm.js',
  '/vendor/purify.js': 'dompurify/dist/purify.es.mjs',
  '/vendor/highlight.js': '@highlightjs/cdn-assets/es/highlight.min.js',
  '/vendor/katex.js': 'katex/dist/katex.mjs',
}

async function body(req, limit = MAX_BODY) {
  const chunks = []
  let size = 0
  const check = (bytes) => { if (bytes > limit) throw new HttpError(413, say`Too large. The limit is ${limit / 1024 / 1024} MB.`) }
  check(Number(req.headers['content-length'])) // before reading, as stopping halfway cuts the connection and the answer with it
  for await (const chunk of req) {
    size += chunk.length
    check(size)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function json(req, limit) {
  // Browsers send this type cross-site only after a CORS preflight, which is never granted here.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Send JSON')
  try {
    const value = JSON.parse(await body(req, limit))
    if (value && typeof value === 'object') return value
  } catch (error) {
    if (error instanceof HttpError) throw error
  }
  throw new HttpError(400, 'The request is not valid JSON')
}

// `proxies` is how many proxies stand in front, each of which adds an address to X-Forwarded-For.
export async function createApp({ dataDir, password = '', request = fetch, proxies = 0 }) {
  await mkdir(dataDir, { recursive: true })
  const repo = new Repo(join(resolve(dataDir), 'docs.git'))
  await repo.init(join(root, 'seed'))
  const auth = new Auth(join(dataDir, 'auth.json'), password)
  await auth.load()
  const comments = new Comments(join(dataDir, 'comments.json'), repo)
  await comments.load(() => ({}))
  const owners = new Owners(join(dataDir, 'owners.json'))
  await owners.load(() => ({}))
  const shared = new Shared(join(dataDir, 'public.json'), repo)
  await shared.load(() => ({}))
  const deploy = new Deploy(join(dataDir, 'deploy.json'))
  await deploy.load(() => ({}))
  const agents = new Agents(auth, owners)
  const connect = createConnect(auth, agents)
  const attempt = createAttempts()
  let warned = proxies > 0
  const activity = new Activity(join(dataDir, 'activity'))
  await activity.load()
  setInterval(() => activity.prune().catch(console.error), 24 * 3600 * 1000).unref()

  // Missing or edited by hand into something else than an object, it counts as empty: the client falls back to its defaults.
  const workspace = async (ref = MAIN) => {
    const value = await repo.read(ref, '.informer/workspace.json').then((f) => JSON.parse(f.content)).catch(() => null)
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  }

  // An agent that is refused at the door tries again and again. Once a minute is enough to see it.
  const noted = new Map()
  const note = ({ id, name }, message) => {
    if (noted.get(id) > Date.now() - 60_000) return
    noted.set(id, Date.now())
    return activity.add({ agent: id, name, what: 'connect', refused: message })
  }

  const site = createSite(repo, workspace, shared)
  const releases = createReleases(about.repository, request)

  // The published site as files. Search and editing need the server.
  async function build(website) {
    const still = createSite(repo, workspace, shared, { without: ['search', 'edit'] })
    const starts = await still.entrances()
    if (!starts.length) throw new HttpError(400, 'Nothing is public yet. Make main or another branch public first.')
    return crawl((path) => visit(path, still), starts, websiteOf(website))
  }

  // What a visitor gets at an address, whoever asks for it, so that nothing private ends up in the files.
  async function visit(path, still) {
    const answer = { headers: {} }
    const res = {
      writeHead(status, headers = {}) { Object.assign(answer, { status, headers }); return res },
      end(body = '') { answer.body = body },
    }
    await handle({ method: 'GET', url: path, headers: { host: new URL(ORIGIN).host, 'x-forwarded-proto': 'https', accept: 'text/html' } }, res, still)
    return answer
  }

  const secured = () => { if (!password) throw new HttpError(400, 'Set INFORMER_PASSWORD on the server to use this') }

  // Every route sits under the least role that may use it.
  const api = {
    viewer: {
      'GET /api/about': () => about,
      'GET /api/releases': () => releases(),
      // The daily check, answered without any request while it is off. `now` is the button.
      'GET /api/update': async ({ query }) => {
        const now = query.has('now')
        if (!now && (await workspace()).updates !== true) return null
        return updateFor(about.version, await releases(now ? 60_000 : 86400_000))
      },
      'GET /api/statistics': () => statistics(repo),
      'GET /api/licenses': () => licenses(root),
      'GET /api/tree': ({ query }) => repo.tree(query.get('ref') || MAIN),
      'GET /api/file': ({ query }) => repo.read(query.get('ref') || MAIN, query.get('path')),
      'GET /api/search': ({ query }) => repo.search(query.get('ref') || MAIN, query.get('q')),
      'GET /api/branches': async ({ user }) => (await repo.branches()).map((b) => ({ ...b, owner: owners.of(b.name), mine: owners.isOf(user, b.name) })),
      'GET /api/log': async ({ query }) => {
        const path = query.get('path') || undefined
        const [commits, trunk] = await Promise.all([repo.log({ path }), repo.trunk(path)])
        return { commits, trunk }
      },
      'GET /api/commit': ({ query }) => repo.commitInfo(query.get('sha') ?? ''),
      'GET /api/review': async ({ query }) => {
        const branch = query.get('branch') ?? ''
        return { ...(await reviewOf(repo, branch)), comments: comments.list(branch) }
      },
    },
    // Routes that take a branch also check who started it.
    contributor: {
      'POST /api/comments': async ({ req, user }) => {
        const { branch, text } = await json(req)
        return comments.add(String(branch), text, user)
      },
      'POST /api/commit': async ({ req, user }) => {
        const { message, changes, ...input } = await json(req, MAX_COMMIT)
        const branch = String(input.branch) // once, so that every check below sees the branch that is written
        if (!Array.isArray(changes) || !changes.every((c) => c && (c.content === null || typeof c.content === 'string'))) throw new HttpError(400, 'Invalid changes')
        owners.check(user, branch)
        const text = String(message ?? '').trim().slice(0, 2000) || `Update ${changes[0]?.path}`
        return repo.commit(branch, changes.map((c) => ({
          path: c.path, base: c.base, content: c.encoding === 'base64' && c.content !== null ? Buffer.from(c.content, 'base64') : c.content,
        })), { message: text, author: user, settings: branch !== MAIN || user.role === 'admin' })
      },
      'POST /api/branches': async ({ req, user }) => {
        const { from, ...input } = await json(req)
        const name = String(input.name ?? '')
        // One of the same name may have been public. Before it exists, so that no failure leaves the new one public.
        if (!(await repo.branches()).some((b) => b.name === name)) await shared.set(name, false)
        const branch = await repo.createBranch(name, from)
        await owners.set(branch.name, auth.user(user.id) ? user.email : undefined) // they may have been removed meanwhile
        return branch
      },
      'DELETE /api/branches': async ({ query, user }) => {
        const name = query.get('name') ?? ''
        if (name !== MAIN) owners.check(user, name)
        await repo.deleteBranch(name, query.get('head'))
        await shared.set(name, false)
        await comments.clear(name)
        await owners.set(name)
        return {}
      },
      'POST /api/update-branch': async ({ req, user }) => {
        const branch = String((await json(req)).branch)
        owners.check(user, branch)
        return repo.updateFromMain(branch, user)
      },
      // People look after their own agents here, and admins after all of them. Agents checks which.
      'GET /api/agents': ({ req, user }) => ({ agents: agents.list(user), own: user.id !== undefined || user.role === 'admin', address: addressOf(req, proxies), proxied: !proxies && Boolean(req.headers['x-forwarded-for']) }),
      'POST /api/agents': async ({ req, user }) => agents.create(user, await json(req)),
      'POST /api/agents/change': async ({ req, user }) => {
        const { id, ...input } = await json(req)
        await agents.change(user, id, input)
        return {}
      },
      'POST /api/agents/token': async ({ req, user }) => {
        const { id, days } = await json(req)
        return agents.replace(user, id, days)
      },
      'DELETE /api/agents': async ({ query, user }) => (await agents.remove(user, query.get('id')), {}),
      // The page where a person allows an agent that asked to connect.
      'GET /api/connect': ({ query }) => connect.show(query.get('id')),
      'POST /api/connect': async ({ req, user }) => connect.answer(user, await json(req)),
      'GET /api/activity': ({ query, user }) => {
        const [one, mine] = [query.get('agent'), new Set(agents.list(user).map((a) => a.id))]
        return activity.list((entry) => (!one || entry.agent === one) && (user.role === 'admin' || mine.has(entry.agent)), Number(query.get('before')) || undefined)
      },
    },
    editor: {
      'POST /api/merge': async ({ req, user }) => {
        const { branch, head } = await json(req)
        return repo.merge(String(branch), head, user, { settings: user.role === 'admin' })
      },
    },
    admin: {
      'GET /api/export': () => exportFiles(repo),
      'POST /api/import': async ({ req, user }) => importFiles(repo, await json(req, MAX_TRANSFER * 1.4), user),
      'POST /api/clear': async ({ req }) => {
        if ((await json(req)).name !== ((await workspace()).name || 'Informer')) throw new HttpError(400, 'Type the exact name of the workspace')
        await repo.clear(join(root, 'seed'))
        await comments.clearAll()
        await owners.clearAll()
        await shared.clearAll()
        await agents.removeAll()
        connect.clear()
        await activity.clearAll()
        await deploy.clearAll()
        return {}
      },
      'POST /api/static': async ({ req }) => zip((await build((await json(req)).website)).files),
      'GET /api/deploy': () => deploy.show(),
      'POST /api/deploy': async ({ req }) => deploy.run(await json(req), async (website) => (await build(website)).files),
      'DELETE /api/deploy': async () => (await deploy.clearAll(), {}),
      // main is published in the settings of the workspace, other branches here.
      'POST /api/public': async ({ req }) => {
        const { branch, open } = await json(req)
        if (branch === MAIN || !(await repo.branches()).some((b) => b.name === branch)) throw new HttpError(404, say`No branch or version named "${String(branch)}"`)
        await shared.set(branch, open === true)
        return {}
      },
      'POST /api/preview': async ({ req }) => site.draft(await json(req)),
      'GET /api/people': () => auth.overview(),
      'POST /api/people': async ({ req }) => (secured(), auth.addPerson(await json(req))),
      'POST /api/people/invite': async ({ req }) => auth.invite((await json(req)).id),
      'POST /api/people/role': async ({ req }) => {
        const { id, role } = await json(req)
        await auth.setRole(id, role)
        return {}
      },
      'DELETE /api/people': async ({ query }) => {
        const id = query.get('id')
        const gone = auth.user(id)
        if (gone) await owners.retire(gone.email, () => auth.removePerson(id))
        await agents.leave(id)
        return {}
      },
      'POST /api/methods': async ({ req }) => (secured(), await auth.setMethods(await json(req), (id, provider) => discover(id, provider, request)), {}),
    },
  }
  const routes = new Map(Object.entries(api).flatMap(([role, group]) => Object.entries(group).map(([address, run]) => [address, { role, run }])))

  // With `still`, the site to save as files, the request comes from visit() and counts as a visitor's.
  async function handle(req, res, still) {
    if (!URL.canParse(req.url, 'http://informer')) return res.writeHead(400).end('Bad address') // such as "//"
    const url = new URL(req.url, 'http://informer')
    const origin = `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}`
    const send = (status, content, headers = {}) => {
      res.writeHead(status, { 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'cache-control': 'no-cache', ...headers })
      res.end(content)
    }
    const reply = (value, status = 200, headers) => send(status, JSON.stringify(value), { 'content-type': 'application/json', ...headers })
    // Browsers keep these and ask each time whether they changed. A proxy that compresses may turn "tag" into W/"tag" or "tag-gzip".
    const sendKept = (content, headers) => {
      const etag = `"${hash(content)}"`
      const same = req.headers['if-none-match']?.split(',').some((tag) => ['*', etag].includes(tag.trim().replace(/^W\//, '').replace(/-\w+"$/, '"')))
      send(same ? 304 : 200, same ? undefined : content, { ...headers, etag })
    }
    const file = async (path) => sendKept(await readFile(path), { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' })

    try {
      // Without a password the server only listens on this machine. Checking Host stops other sites from
      // reaching it through a DNS name that points at 127.0.0.1.
      if (!still && !password && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')) throw new HttpError(403, 'Set INFORMER_PASSWORD to use Informer from another address')

      if (url.pathname === '/mcp') {
        const { refused, ...author } = await agents.open(req.headers.authorization, addressOf(req, proxies))
        if (refused) {
          if (refused.agent) await note(refused.agent, refused.message)
          return reply({ error: refused.message }, refused.status, refused.status === 401 ? { 'www-authenticate': connect.challenge(origin, req.headers.authorization) } : {})
        }
        const rules = await repo.read(MAIN, '.informer/agents.md').then((f) => f.content.trim(), () => '')
        const record = (did, error) => (error?.status === 429 ? note(author, error.message)
          : activity.add({ agent: author.id, name: author.name, ...did, refused: error && (error instanceof HttpError ? error.message : 'Something failed on the server') }))?.catch(console.error)
        const response = await mcpFor({ repo, comments, owners, shared, agents }, author, rules, record).fetch(new Request(url, {
          method: req.method, headers: Object.entries(req.headers).map(([k, v]) => [k, String(v)]),
          body: ['GET', 'HEAD'].includes(req.method) ? undefined : await body(req),
        }))
        res.writeHead(response.status, Object.fromEntries(response.headers))
        if (response.body) for await (const chunk of response.body) res.write(chunk)
        return res.end()
      }

      const document = req.method === 'GET' && connect.document(url.pathname, origin)
      if (document) return reply(document, 200, { 'access-control-allow-origin': '*' })
      if (url.pathname === '/oauth/authorize' && req.method === 'GET') return send(302, '', { location: connect.begin(url.searchParams, origin) })
      if (url.pathname === '/oauth/register' && req.method === 'POST') return reply(connect.register(await json(req, SMALL)), 201, { 'cache-control': 'no-store' })
      if (url.pathname === '/oauth/token' && req.method === 'POST') return reply(await connect.token(new URLSearchParams(String(await body(req, SMALL))), origin, addressOf(req, proxies)), 200, { 'cache-control': 'no-store' })

      const cookies = Object.fromEntries((req.headers.cookie ?? '').split('; ').map((part) => part.split(/=(.*)/).slice(0, 2)))
      const user = still ? null : password ? auth.readSession(cookies.informer) : { ...person(cleanName(userInfo().username) || 'Local user'), role: 'admin' }
      if (user) user.agents = agents.emailsOf(user)
      const cookieFlags = `HttpOnly; SameSite=Lax${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`
      const signedIn = (session) => `informer=${session}; Max-Age=604800; Path=/; ${cookieFlags}`

      if (req.method === 'GET') {
        if (url.pathname === '/healthz') return send(200, 'ok')
        if (url.pathname === '/') return await file(join(root, 'public/index.html'))
        if (VENDOR[url.pathname]) return await file(join(root, 'node_modules', VENDOR[url.pathname]))
        for (const [prefix, folder] of Object.entries(VENDOR_FOLDERS)) {
          if (url.pathname.startsWith(prefix)) return await file(join(root, 'node_modules', folder, checkPath(url.pathname.slice(prefix.length))))
        }
        if (/^\/((languages|brands|help)\/)?[\w-]+\.(js|css|svg|json|png|ico|webmanifest|md)$/.test(url.pathname) && !['/theme.css', '/preview.css'].includes(url.pathname)) return await file(join(root, 'public', url.pathname))
        const page = await (still ?? site).page(url, origin, { preview: Boolean(user) })
        if (page) return send(page.status ?? 200, page.body ?? '', { 'content-type': page.type ?? TYPES['.html'], ...page.headers })
        if (url.pathname === '/preview.css') return sendKept(await (still ?? site).css(), { 'content-type': TYPES['.css'] })
        // The sign-in page is branded too, so the theme and its images are public.
        if (url.pathname === '/theme.css') {
          const [{ sidebar }, theme] = await Promise.all([workspace(), repo.read(MAIN, '.informer/theme.css').then((f) => f.content, () => '')])
          return sendKept(sidebarCss(normalizeSidebar(sidebar)) + theme, { 'content-type': TYPES['.css'] })
        }
      }

      // Signing in with another account: the first step sends the browser there, the second is where it comes back.
      const kept = (cookie, seconds) => `informer_auth=${cookie}; Max-Age=${seconds}; Path=/auth; ${cookieFlags}`
      if (url.pathname === '/api/auth' && req.method === 'POST') {
        const { provider, back, invite } = await json(req, SMALL)
        const method = auth.provider(String(provider))
        if (!method) throw new HttpError(404, 'Not found')
        // The browser knows the address people use, also behind a proxy. The provider accepts only a registered one.
        const { location, cookie } = await start(provider, method, { back, invite, callback: `${req.headers.origin}/auth/${provider}/callback` }, request)
        return reply({ location }, 200, { 'set-cookie': kept(cookie, 600) })
      }
      const [, provider] = (req.method === 'GET' && /^\/auth\/(\w+)\/callback$/.exec(url.pathname)) || []
      if (provider && auth.provider(provider)) {
        const account = await finish(provider, auth.provider(provider), url.searchParams, cookies.informer_auth, request)
        return send(302, '', { location: `/${account.back}`, 'set-cookie': [signedIn(await auth.signInWith(provider, account)), kept('', 0)] })
      }

      if (url.pathname === '/api/login' && req.method === 'POST') {
        const input = await json(req, SMALL)
        const name = cleanName(input.name)
        if (!warned && req.headers['x-forwarded-for']) {
          warned = true
          console.error('A sign-in came through a proxy, but INFORMER_PROXIES is 0, so everybody behind it shares one limit for wrong passwords. Set it to the number of proxies in front of Informer, such as 1.')
        }
        const right = attempt(addressOf(req, proxies), name)
        const session = password && await auth.signIn(name, input.password)
        if (!session) {
          await new Promise((done) => setTimeout(done, 1000))
          throw new HttpError(401, 'That password is not right')
        }
        right()
        if (!name) throw new HttpError(400, 'Enter your name. It is shown on your changes.')
        return reply({}, 200, { 'set-cookie': signedIn(session) })
      }
      // An invitation: without a password it tells whose it is, with one it signs that person in.
      if (url.pathname === '/api/join' && req.method === 'POST') {
        const input = await json(req, SMALL)
        const { session, ...found } = await auth.join(input.token, input.password)
        return reply(found, 200, session && { 'set-cookie': signedIn(session) })
      }
      if (url.pathname === '/api/logout' && req.method === 'POST') return reply({}, 200, { 'set-cookie': `informer=; Max-Age=0; Path=/; ${cookieFlags}` })
      if (url.pathname === '/api/me') {
        const config = await workspace()
        const shown = user ? config : { name: config.name, public: config.public }
        const publicBranches = await shared.list()
        const open = config.public === true || publicBranches.length > 0 // whether visitors can read anything
        return reply({ user: user?.name ?? null, email: user?.email, role: user?.role, password: Boolean(password), providers: auth.signIns(), workspace: shown, open, publicBranches: user ? publicBranches : undefined })
      }

      // /raw/<branch or version>/<path>: images and other files kept next to the documents.
      const raw = req.method === 'GET' && /^\/raw\/([^/]+)\/(.+)$/.exec(url.pathname)
      if (raw) {
        const [ref, path] = raw.slice(1).map(decodeURIComponent)
        const type = TYPES[extname(path).toLowerCase()]
        const open = (ref === MAIN && path.startsWith('.informer/') && /^(image|font)\/|^text\/css/.test(type)) || (/^(image|font)\/|pdf$/.test(type) && await site.shows(ref))
        if (!user && !open) throw new HttpError(401, 'Sign in first')
        const safe = type && !/html|javascript/.test(type)
        // sandbox: an SVG opened directly must not run scripts on this origin.
        return sendKept((await repo.blob(ref, path)).content, { 'content-type': safe ? type : 'text/plain; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" })
      }

      const route = routes.get(`${req.method} ${url.pathname}`)
      if (!route) throw new HttpError(404, 'Not found')
      if (!user) throw new HttpError(401, 'Sign in first')
      if (!atLeast(user.role, route.role)) throw new HttpError(403, 'Your role does not allow this')
      const value = await route.run({ req, query: url.searchParams, user })
      Buffer.isBuffer(value) ? send(200, value, { 'content-type': 'application/zip' }) : reply(value)
    } catch (error) {
      if (error instanceof OAuthProblem) return reply({ error: error.code, error_description: error.message }, error.status, { 'cache-control': 'no-store' })
      const known = error instanceof HttpError ? error : error.code === 'ENOENT' ? new HttpError(404, 'Not found') : error instanceof URIError ? new HttpError(400, 'Bad address') : null
      if (!known) console.error(error)
      if (res.headersSent) return res.destroy()
      const status = known?.status ?? 500
      const message = known?.message ?? 'Something failed on the server. The log has the details.'
      if (req.method === 'GET' && !url.pathname.startsWith('/api/') && req.headers.accept?.includes('text/html')) return send(status, await site.problem(known?.said?.text ?? message, known?.said?.values), { 'content-type': TYPES['.html'] })
      reply({ error: message, ...known?.said, ...known?.extra }, status)
    }
  }

  return { server: createServer((req, res) => handle(req, res)), repo, auth, build }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const password = process.env.INFORMER_PASSWORD ?? ''
  const host = process.env.HOST ?? '127.0.0.1'
  const port = Number(process.env.PORT ?? 4600)
  if (!password && !['127.0.0.1', 'localhost', '::1'].includes(host)) {
    console.error(`Refusing to listen on ${host} without a password. Set INFORMER_PASSWORD (12 characters or more).`)
    process.exit(1)
  }
  if (password && password.length < 12) {
    console.error('INFORMER_PASSWORD must be 12 characters or more.')
    process.exit(1)
  }
  const proxies = Number(process.env.INFORMER_PROXIES || 0)
  if (!Number.isInteger(proxies) || proxies < 0) {
    console.error('INFORMER_PROXIES is the number of proxies in front of Informer, such as 1.')
    process.exit(1)
  }
  const { server } = await createApp({ dataDir: process.env.INFORMER_DATA ?? join(root, 'data'), password, proxies })
  server.listen(port, host, () => console.log(`Informer is running on http://${host}:${port}`))
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { server.close(() => process.exit(0)); server.closeIdleConnections() })
}
