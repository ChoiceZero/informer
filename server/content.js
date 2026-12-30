import { Marked } from 'marked'
import sanitizeHtml from 'sanitize-html'
import { createMarkdown, findFile, isExternal, resolveLink } from '../public/markdown.js'
import { MAIN } from './git.js'

const markdown = createMarkdown(Marked)
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']

// Safe HTML for the published site. `linkTo(path, anchor)` and `fileAt(path)` give public addresses.
export function publicHtml(source, path, { linkTo, fileAt, t }) {
  const redirect = (attribute, address) => (tagName, attribs) => {
    const href = attribs[attribute]
    if (!href || isExternal(href)) return { tagName, attribs: href && tagName === 'a' ? { ...attribs, rel: 'noopener noreferrer' } : attribs }
    const to = resolveLink(href, path)
    return { tagName, attribs: { ...attribs, [attribute]: href.startsWith('#') ? `#${encodeURIComponent(to?.anchor ?? '')}` : to ? address(to) : '' } }
  }
  return sanitizeHtml(markdown.toHtml(source, t), {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'input', 'details', 'summary', 'del', 'ins'],
    allowedAttributes: {
      '*': ['data-*', 'role', 'align'], a: ['href', 'title', 'rel'], img: ['src', 'alt', 'title', 'width', 'height'], ol: ['start'],
      input: ['type', 'checked', 'disabled'], details: ['open'], th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'], ...Object.fromEntries(HEADINGS.map((h) => [h, ['id']])),
    },
    transformTags: { a: redirect('href', (to) => linkTo(to.path, to.anchor)), img: redirect('src', (to) => fileAt(to.path)) },
    exclusiveFilter: (frame) => frame.tag === 'input' && frame.attribs.type !== 'checkbox',
  })
}

// The page template of .informer/preview.html. It may hold any structure, but nothing that runs or loads a page from elsewhere:
// a template can come from an agent, and the site shares its address with the app.
export const publicPage = (source) => sanitizeHtml(source, {
  allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'picture', 'source', 'video', 'audio', 'details', 'summary', 'del', 'ins', 'form', 'input', 'label', 'button',
    'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'title'],
  allowedAttributes: {
    '*': ['class', 'id', 'title', 'role', 'lang', 'dir', 'hidden', 'tabindex', 'aria-*', 'data-*'], a: ['href', 'target', 'rel'],
    img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading'], source: ['src', 'srcset', 'sizes', 'media', 'type'],
    video: ['src', 'poster', 'width', 'height', 'controls', 'autoplay', 'loop', 'muted', 'playsinline'], audio: ['src', 'controls'],
    details: ['open', 'name'], form: ['action'], input: ['type', 'name', 'value', 'placeholder'], label: ['for'], button: ['type'], ol: ['start'], th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'],
    ...Object.fromEntries(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'].map((tag) => [tag, ['viewbox', 'width', 'height', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'clip-rule', 'opacity', 'transform', 'd', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry']])),
  },
  allowedSchemesAppliedToAttributes: ['href', 'src', 'action', 'poster'],
  parser: { recognizeSelfClosing: true },
})

const linksByFile = new Map() // file id to its links; the same id always has the same content

async function brokenLinks(repo, files) {
  const paths = new Set(files.map((f) => f.path))
  const docs = files.filter((f) => f.path.endsWith('.md'))
  if (linksByFile.size > 50_000) linksByFile.clear()
  for (const [sha, text] of await repo.contents(docs.filter((f) => !linksByFile.has(f.sha)).map((f) => f.sha))) linksByFile.set(sha, markdown.links(text))
  return docs.flatMap((f) => (linksByFile.get(f.sha) ?? []).filter((href) => {
    if (isExternal(href) || href.startsWith('#') || href.startsWith('/raw/')) return false
    const to = resolveLink(href, f.path)
    return !to || !findFile(paths, to.path)
  }).map((href) => ({ path: f.path, href })))
}

// The branch difference plus the links that work on main but not once the branch is merged.
export async function reviewOf(repo, branch) {
  const { tree, ...review } = await repo.branchDiff(branch)
  const [before, after] = await Promise.all([repo.tree(MAIN), repo.files(tree)].map(async (files) => brokenLinks(repo, await files)))
  const known = new Set(before.map((l) => `${l.path}\n${l.href}`))
  return { ...review, broken: after.filter((l) => !known.has(`${l.path}\n${l.href}`)) }
}
