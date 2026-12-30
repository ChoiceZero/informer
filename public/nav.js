// Order of documents, shared by the app and the published site.
export const isDoc = (file) => file.path.endsWith('.md') && !file.path.startsWith('.')
export const isIndex = (path) => /(^|\/)(index|README)\.md$/i.test(path)
export const pretty = (name) => {
  const text = name.replace(/\.md$/, '').replace(/^\d+[-_ ]/, '').replace(/[-_]+/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
export const titleOf = (file) => file.title ?? pretty(file.path.split('/').at(-1))
// The name in the sidebar. The label of an index document names its folder, so the document itself keeps its title.
export const labelOf = (file) => (!isIndex(file.path) && file.label) || titleOf(file)

// Entries are files, or folders as { path, label, items }. An index document comes first in its
// folder, and its position orders the folder among its neighbours.
export function navTree(files, prefix = '') {
  const folders = new Map()
  const entries = []
  for (const file of files) {
    const [name, ...rest] = file.path.slice(prefix.length).split('/')
    if (!rest.length) entries.push(file)
    else if (folders.has(name)) folders.get(name).push(file)
    else folders.set(name, [file])
  }
  for (const [name, inside] of folders) {
    const path = `${prefix}${name}/`
    const index = inside.find((f) => isIndex(f.path) && !f.path.slice(path.length).includes('/'))
    entries.push({ path, label: index?.label ?? pretty(name), icon: index?.icon, position: index?.position, items: navTree(inside, path) })
  }
  return entries.sort((a, b) => isIndex(b.path) - isIndex(a.path) || (a.position ?? 1e9) - (b.position ?? 1e9) || Boolean(a.items) - Boolean(b.items) || a.path.localeCompare(b.path, 'en', { numeric: true }))
}
export const flatten = (entries) => entries.flatMap((e) => (e.items ? flatten(e.items) : e))
