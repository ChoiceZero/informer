// Documents live in a bare git repository. Every read and write goes through git plumbing, so there is
// no working tree, and people and agents can work on different branches at the same time.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, readdir, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { say } from '../public/i18n.js'
import { describe } from '../public/markdown.js'

export const MAIN = 'main'
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'
const SHA = /^[0-9a-f]{40}$/

export class HttpError extends Error {
  // A message made with the say tag can be shown in the reader's language.
  constructor(status, message, extra) {
    super(String(message))
    this.said = message.text && { text: message.text, values: message.values }
    this.status = status
    this.extra = extra
  }
}

export function checkPath(path) {
  const bad = typeof path !== 'string' || !path || path.length > 400 || /[\x00-\x1f\x7f\\]/.test(path) ||
    path.split('/').some((part) => !part || part === '.' || part === '..' || part.toLowerCase() === '.git')
  if (bad) throw new HttpError(400, say`"${path}" is not a valid path`)
  return path
}

export class Repo {
  #queue = Promise.resolve()
  #described = new Map() // file id to title and metadata; the same id always has the same content

  constructor(dir) {
    this.dir = dir
  }

  run(args, { input, env, ok = [0], raw = false } = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn('git', ['--literal-pathspecs', ...args], { env: { ...process.env, GIT_DIR: this.dir, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', LC_ALL: 'C', ...env } })
      const out = []
      const err = []
      child.stdout.on('data', (chunk) => out.push(chunk))
      child.stderr.on('data', (chunk) => err.push(chunk))
      child.stdin.on('error', () => {}) // git may exit before reading all input; the exit code reports it
      child.on('error', reject)
      child.on('close', (code) => {
        const stdout = Buffer.concat(out)
        if (!ok.includes(code)) return reject(new Error(`git ${args[0]} failed: ${Buffer.concat(err).toString().trim()}`))
        resolve(ok.length > 1 ? { code, text: stdout.toString() } : raw ? stdout : stdout.toString())
      })
      child.stdin.end(input)
    })
  }

  // One write at a time in this process. update-ref also compares the old value, which covers external pushes.
  #locked(task) {
    const result = this.#queue.then(task)
    this.#queue = result.catch(() => {})
    return result
  }

  async init(seedDir) {
    // A start that broke off can leave a repository without any branch. It gets its documents now.
    if (existsSync(join(this.dir, 'HEAD')) && await this.run(['for-each-ref', '--count=1', 'refs/heads/'])) return
    await this.run(['init', '--bare', '--quiet', '-b', MAIN, this.dir])
    const files = (await readdir(seedDir, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
    const changes = await Promise.all(files.map(async (entry) => {
      const full = join(entry.parentPath, entry.name)
      return { path: full.slice(seedDir.length + 1), content: await readFile(full) }
    }))
    await this.commit(MAIN, changes, { message: 'Start the workspace', author: { name: 'Informer', email: 'informer@informer.local' } })
  }

  // Deletes every document, branch and version, and starts again from the seed.
  clear(seedDir) {
    return this.#locked(async () => {
      const [fresh, old] = [new Repo(`${this.dir}.new`), `${this.dir}.old`]
      for (const dir of [fresh.dir, old]) await rm(dir, { recursive: true, force: true })
      await fresh.init(seedDir)
      await rename(this.dir, old)
      try {
        await rename(fresh.dir, this.dir)
      } catch (error) {
        await rename(old, this.dir)
        throw error
      }
      await rm(old, { recursive: true })
    })
  }

  async resolve(ref) {
    const name = SHA.test(ref) ? `${ref}^{commit}` : `refs/heads/${ref}`
    const { code, text } = await this.run(['rev-parse', '--verify', '--quiet', '--end-of-options', name], { ok: [0, 1, 128] })
    if (code) throw new HttpError(404, say`No branch or version named "${ref}"`)
    return text.trim()
  }

  // For writes: only a real branch name, not a version id or an expression such as main~1.
  async #tip(branch) {
    if (SHA.test(branch) || /[\^~:@{]/.test(branch)) throw new HttpError(400, say`"${branch}" is not a branch`)
    return this.resolve(branch)
  }

  async tree(ref) {
    return this.files(await this.resolve(ref))
  }

  // The files of a version, or of a tree that is not a version yet, such as the result of a merge.
  async files(id) {
    const files = (await this.run(['ls-tree', '-r', '-z', id])).split('\0').filter(Boolean).map((line) => {
      const [meta, path] = line.split('\t')
      return { path, sha: meta.split(' ')[2] }
    })
    if (this.#described.size > 50_000) this.#described.clear()
    // Held here too, as another call may empty the shared map meanwhile, and a draft must not lose its mark.
    const found = new Map(files.filter((f) => f.path.endsWith('.md')).map((f) => [f.sha, this.#described.get(f.sha)]))
    for (const [sha, content] of await this.contents([...found.keys()].filter((sha) => !found.get(sha)))) {
      found.set(sha, describe(content))
      this.#described.set(sha, found.get(sha))
    }
    return files.map((file) => ({ ...file, ...(file.path.endsWith('.md') && found.get(file.sha)) }))
  }

  // Text of many files in one call, by file id.
  async contents(shas, { raw = false } = {}) {
    const found = new Map()
    if (!shas.length) return found
    const out = await this.run(['cat-file', '--batch'], { input: `${[...new Set(shas)].join('\n')}\n`, raw: true })
    for (let at = 0; at < out.length;) {
      const end = out.indexOf(10, at)
      const [sha, , size] = out.toString('utf8', at, end).split(' ')
      if (!size) { at = end + 1; continue } // "<id> missing", for example a submodule
      const content = out.subarray(end + 1, end + 1 + Number(size))
      found.set(sha, raw ? content : content.toString())
      at = end + 2 + Number(size)
    }
    return found
  }

  async blob(ref, path) {
    const commit = await this.resolve(ref)
    const out = await this.run(['cat-file', '--batch'], { input: `${commit}:${checkPath(path)}\n`, raw: true })
    const start = out.indexOf(10) + 1
    const [, sha, type, size] = /^([0-9a-f]{40}) (\w+) (\d+)\n$/.exec(out.toString('utf8', 0, start)) ?? []
    if (!sha) throw new HttpError(404, say`"${path}" does not exist in ${ref}`)
    if (type !== 'blob') throw new HttpError(404, say`"${path}" is a folder`)
    return { sha, content: out.subarray(start, start + Number(size)) }
  }

  async read(ref, path) {
    const { sha, content } = await this.blob(ref, path)
    return { path, sha, content: content.toString() }
  }

  async #commitTree(tree, parents, message, author) {
    const env = {
      GIT_AUTHOR_NAME: author.name, GIT_AUTHOR_EMAIL: author.email,
      GIT_COMMITTER_NAME: author.name, GIT_COMMITTER_EMAIL: author.email,
    }
    return (await this.run(['commit-tree', tree, ...parents.flatMap((p) => ['-p', p])], { input: message, env })).trim()
  }

  async #move(branch, to, from) {
    try {
      await this.run(['update-ref', `refs/heads/${branch}`, to, from ?? '0'.repeat(40)])
    } catch {
      throw new HttpError(409, say`${branch} changed while saving. Try again.`)
    }
  }

  // changes: [{ path, content: string | Buffer | null, base? }]. null deletes. `base` is the blob sha the
  // editor started from (null for "must not exist yet"); a mismatch means someone else saved first.
  // `settings: false` refuses a commit that changes .informer/ on the way.
  commit(branch, changes, { message, author, settings = true }) {
    return this.#locked(async () => {
      if (!changes.length) throw new HttpError(400, 'Nothing to save')
      const parent = await this.#tip(branch).catch((error) => {
        if (branch === MAIN && error.status === 404) return null
        throw error
      })
      const index = { GIT_INDEX_FILE: join(tmpdir(), `informer-${randomUUID()}`) }
      try {
        await this.run(parent ? ['read-tree', parent] : ['read-tree', '--empty'], { env: index })
        let entries = ''
        const seen = new Set()
        for (const { path, content, base } of changes) {
          checkPath(path)
          if (seen.has(path)) throw new HttpError(400, 'Invalid changes')
          seen.add(path)
          if (base !== undefined) {
            const current = await this.blob(branch, path).then((b) => b.sha, (error) => {
              if (error.status === 404) return null
              throw error
            })
            if (current !== base) {
              throw new HttpError(409, current ? say`Someone else saved "${path}" first` : say`"${path}" was deleted or moved`, { path, current })
            }
          }
          if (content === null) entries += `0 ${'0'.repeat(40)}\t${path}\0`
          else {
            const sha = (await this.run(['hash-object', '-w', '--stdin'], { input: content })).trim()
            entries += `100644 ${sha}\t${path}\0`
          }
        }
        await this.#fits(changes, index)
        await this.run(['update-index', '-z', '--index-info'], { input: entries, env: index })
        // git leaves out names such as "git~1", which mean .git on some systems, without an error.
        const kept = new Set((await this.run(['ls-files', '-z'], { env: index })).split('\0'))
        for (const { path, content } of changes) if (content !== null && !kept.has(path)) throw new HttpError(400, say`"${path}" is not a valid path`)
        const tree = (await this.run(['write-tree'], { env: index })).trim()
        if (parent && tree === (await this.run(['rev-parse', `${parent}^{tree}`])).trim()) return { sha: parent, unchanged: true }
        if (!settings) await this.#sameSettings(parent, tree)
        const sha = await this.#commitTree(tree, parent ? [parent] : [], message, author)
        await this.#move(branch, sha, parent)
        return { sha }
      } finally {
        await rm(index.GIT_INDEX_FILE, { force: true })
      }
    })
  }

  // git would drop "a" without a word to make room for "a/b", and the other way round.
  async #fits(changes, env) {
    const paths = new Set((await this.run(['ls-files', '-z'], { env })).split('\0').filter(Boolean))
    for (const { path, content } of changes) content === null ? paths.delete(path) : paths.add(path)
    for (const path of paths) {
      for (let at = path.indexOf('/'); at > 0; at = path.indexOf('/', at + 1)) {
        if (paths.has(path.slice(0, at))) throw new HttpError(409, say`"${path.slice(0, at)}" would be a file and a folder. Nothing was saved.`)
      }
    }
  }

  // The look, layout and publishing of the workspace are files on main, so writing to main could change them.
  // Redirects are the exception: moving a document adds one.
  async #sameSettings(before, after) {
    const file = '.informer/workspace.json'
    const changed = (await this.run(['diff-tree', '-r', '-z', '--name-only', before ?? EMPTY_TREE, after, '--', '.informer'])).split('\0').filter(Boolean)
    if (!changed.length) return
    const read = async (tree) => {
      const { code, text } = await this.run(['cat-file', 'blob', `${tree}:${file}`], { ok: [0, 128] })
      if (code) return {}
      const { redirects, ...rest } = JSON.parse(text)
      return rest
    }
    const allowed = changed.every((path) => path === file) && await Promise.all([read(before), read(after)]).then(([a, b]) => isDeepStrictEqual(a, b), () => false)
    if (!allowed) throw new HttpError(403, 'This changes the settings of the workspace. Only an admin can do that.')
  }

  async branches() {
    const fields = ['refname:lstrip=2', 'objectname', 'authorname', 'authoremail:trim', 'authordate:unix', 'subject', `ahead-behind:refs/heads/${MAIN}`]
    const text = await this.run(['for-each-ref', '--sort=-authordate', `--format=${fields.map((f) => `%(${f})`).join('%00')}`, 'refs/heads/'])
    return text.split('\n').filter(Boolean).map((line) => {
      const [name, sha, author, email, date, subject, counts] = line.split('\0')
      const [ahead, behind] = counts.split(' ').map(Number)
      return { name, sha, author, email, date: Number(date), subject, ahead, behind }
    })
  }

  async createBranch(name, from = MAIN) {
    const { code } = await this.run(['check-ref-format', '--branch', String(name)], { ok: [0, 1, 128] })
    if (code || SHA.test(name) || name.length > 120) throw new HttpError(400, say`"${name}" is not a valid branch name`)
    if ((await this.branches()).some((b) => b.name === name)) throw new HttpError(409, say`Branch "${name}" already exists`)
    const sha = await this.resolve(from)
    await this.#move(name, sha)
    return { name, sha }
  }

  // `head` is the version that was on screen. If the branch moved since, it stays, as nobody saw what is new.
  async deleteBranch(name, head) {
    if (name === MAIN) throw new HttpError(400, say`${MAIN} cannot be deleted`)
    const tip = await this.#tip(name)
    if (head && head !== tip) throw new HttpError(409, say`${name} has new changes since you opened this review`)
    await this.run(['update-ref', '-d', `refs/heads/${name}`, tip])
  }

  // With a path, git drops commits that did not touch it and reconnects the parents, so the graph stays whole.
  async log({ path, limit = 400 } = {}) {
    const args = ['log', '--branches', '--topo-order', `--max-count=${limit}`, '-z', '--format=%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%s']
    const text = await this.run(path ? [...args, '--parents', '--', checkPath(path)] : args)
    return text.split('\0').filter(Boolean).map((line) => {
      const [sha, parents, author, email, date, subject] = line.split('\x1f')
      return { sha, parents: parents.split(' ').filter(Boolean), author, email, date: Number(date), subject }
    })
  }

  // Every file that a commit between two versions changed, also when a later one took it back.
  async touched(from, to) {
    const text = await this.run(['log', '-c', '--no-renames', '--name-only', '-z', '--format=', `${await this.resolve(from)}..${await this.resolve(to)}`])
    return [...new Set(text.split('\0').filter(Boolean))]
  }

  async lastChange(ref, path) {
    return Number(await this.run(['log', '-1', '--format=%at', await this.resolve(ref), '--', checkPath(path)]))
  }

  // The version of main (or of one file on main) that the graph draws its trunk from.
  async trunk(path) {
    return (await this.run(['rev-list', '-1', '--parents', `refs/heads/${MAIN}`, ...(path ? ['--', checkPath(path)] : [])])).trim().split(' ')[0]
  }

  async commitInfo(sha) {
    if (!SHA.test(sha)) throw new HttpError(400, 'Not a version id')
    const text = await this.run(['show', '-s', '--format=%P%x1f%an%x1f%ae%x1f%at%x1f%B', await this.resolve(sha)])
    const [parents, author, email, date, message] = text.split('\x1f')
    const list = parents.split(' ').filter(Boolean)
    return { sha, parents: list, author, email, date: Number(date), message: message.trim(), patch: await this.#diff(list[0] ?? EMPTY_TREE, sha) }
  }

  #diff(from, to) {
    return this.run(['diff', '--no-color', '--no-ext-diff', '--no-textconv', '-M', from, to])
  }

  async branchDiff(name) {
    const [main, head] = [await this.resolve(MAIN), await this.resolve(name)]
    const base = await this.run(['merge-base', main, head], { ok: [0, 1] })
    return { head, patch: await this.#diff(base.text.trim() || EMPTY_TREE, head), ...await this.#mergeTree(main, head) }
  }

  async #mergeTree(ours, theirs) {
    const { text } = await this.run(['merge-tree', '--write-tree', '--allow-unrelated-histories', '--no-messages', '--name-only', '-z', ours, theirs], { ok: [0, 1] })
    const [tree, ...conflicts] = text.split('\0').filter(Boolean)
    return { tree, conflicts }
  }

  // `head` is the version the reviewer looked at. If the branch moved since, the merge is refused.
  merge(name, head, author, { settings = true } = {}) {
    return this.#locked(async () => {
      if (name === MAIN) throw new HttpError(400, say`${MAIN} cannot be merged into itself`)
      const [main, tip] = [await this.resolve(MAIN), await this.#tip(name)]
      if (tip !== head) throw new HttpError(409, say`${name} has new changes since you opened this review`)
      const { tree, conflicts } = await this.#mergeTree(main, tip)
      if (conflicts.length) throw new HttpError(409, say`${name} conflicts with ${MAIN}`, { conflicts })
      const marked = await this.run(['grep', '-l', '-z', '-I', '-E', '^(<<<<<<<|>>>>>>>) ', tree], { ok: [0, 1] })
      if (marked.text) {
        // Only what this merge changes counts: a document on main may explain conflicts.
        const changed = new Set((await this.run(['diff-tree', '-r', '-z', '--name-only', main, tree])).split('\0'))
        const left = marked.text.split('\0').map((line) => line.slice(tree.length + 1)).find((path) => path && changed.has(path))
        if (left) throw new HttpError(409, say`"${left}" still contains conflict markers. Edit it first.`)
      }
      if (!settings) await this.#sameSettings(main, tree)
      const sha = await this.#commitTree(tree, [main, tip], `Merge ${name}`, author)
      await this.#move(MAIN, sha, main)
      return { sha }
    })
  }

  // Merges main into the branch. Conflicts are committed with markers, for someone to settle in the editor.
  updateFromMain(name, author) {
    return this.#locked(async () => {
      if (name === MAIN) throw new HttpError(400, say`${MAIN} is already up to date`)
      const [main, tip] = [await this.resolve(MAIN), await this.#tip(name)]
      const { tree, conflicts } = await this.#mergeTree(tip, main)
      const sha = await this.#commitTree(tree, [tip, main], `Bring ${MAIN} into ${name}`, author)
      await this.#move(name, sha, tip)
      return { sha, conflicts }
    })
  }

  // `reads` says which files the reader may know about.
  async search(ref, query, reads = () => true) {
    if (!query?.trim() || query.includes('\0')) return []
    const commit = await this.resolve(ref)
    const { text } = await this.run(['grep', '-z', '-n', '-I', '-i', '-F', '-m5', '-e', query.trim(), commit], { ok: [0, 1] })
    return [...text.matchAll(/[0-9a-f]{40}:([^\0]+)\0(\d+)\0([^\n]*)\n/g)]
      .map(([, path, line, body]) => ({ path, line: Number(line), text: body.trim().slice(0, 200) }))
      .filter((hit) => hit.path.endsWith('.md') && reads(hit.path)).slice(0, 60)
  }
}
