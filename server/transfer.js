// One file with everything on main: documents, images and workspace settings. History, branches, comments and
// tokens are not in it; a git clone has the first two.
import { isUtf8 } from 'node:buffer'
import { say } from '../public/i18n.js'
import { HttpError, MAIN, checkPath } from './git.js'

const FORMAT = 1
const SETTINGS = '.informer/workspace.json'
export const MAX_TRANSFER = 100 * 1024 * 1024

export async function exportFiles(repo) {
  const tree = await repo.tree(MAIN)
  const blobs = await repo.contents(tree.map((f) => f.sha), { raw: true })
  const files = tree.filter((f) => blobs.has(f.sha)).map(({ path, sha }) => {
    const content = blobs.get(sha)
    return isUtf8(content) ? { path, encoding: 'utf8', content: content.toString() } : { path, encoding: 'base64', content: content.toString('base64') }
  })
  if (files.reduce((sum, f) => sum + f.content.length, 0) > MAX_TRANSFER) throw new HttpError(413, 'This workspace is too large for one file. Clone it with git instead.')
  return { app: 'Informer', formatVersion: FORMAT, exportedAt: new Date().toISOString(), files }
}

// Checks every field before anything is written. Returns [{ path, content }].
export function readExport(value) {
  if (value?.app !== 'Informer' || !(value.formatVersion >= 1) || !Array.isArray(value.files) || !value.files.length) throw new HttpError(400, 'This is not an Informer export')
  if (value.formatVersion > FORMAT) throw new HttpError(400, 'This file comes from a newer version of Informer. Update this one first.')
  const paths = new Set()
  return value.files.map((file) => {
    const path = checkPath(file?.path)
    const bytes = file.encoding === 'base64' && typeof file.content === 'string' ? Buffer.from(file.content, 'base64') : null
    const damaged = typeof file.content !== 'string' || paths.has(path) || (bytes ? bytes.toString('base64') !== file.content : file.encoding !== 'utf8')
    if (damaged) throw new HttpError(400, say`"${path}" is damaged in this file. Nothing was imported.`)
    paths.add(path)
    return { path, content: bytes ?? file.content }
  })
}

export async function importFiles(repo, workspace, { mode, data }, author) {
  const files = readExport(data)
  const settings = files.find((f) => f.path === SETTINGS)
  if (settings) {
    let imported
    try { imported = JSON.parse(settings.content) } catch { throw new HttpError(400, say`"${SETTINGS}" is damaged in this file. Nothing was imported.`) }
    // An import must not publish private documents, and kept versions point into the history of this workspace.
    const { public: live, versions } = await workspace()
    settings.content = `${JSON.stringify({ ...imported, public: live, versions, setup: undefined }, null, 2)}\n`
  }
  const names = new Set(files.map((f) => f.path))
  const others = (await repo.tree(MAIN)).map((f) => f.path).filter((path) => !names.has(path))
  // A file without settings keeps the present ones, or the site would go offline and its versions would be lost.
  const removed = mode === 'replace' ? others.filter((path) => path !== SETTINGS) : []
  const all = new Set([...names, ...others])
  for (const path of removed) all.delete(path)
  for (const path of all) {
    for (let at = path.indexOf('/'); at > 0; at = path.indexOf('/', at + 1)) {
      if (all.has(path.slice(0, at))) throw new HttpError(409, say`"${path.slice(0, at)}" would be a file and a folder. Nothing was imported.`)
    }
  }
  const changes = [...removed.map((path) => ({ path, content: null })), ...files]
  const { unchanged } = await repo.commit(MAIN, changes, { message: `Import ${files.length} files`, author })
  return { files: files.length, removed: removed.length, unchanged }
}
