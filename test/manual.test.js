import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildManual } from '../scripts/manual.mjs'

test('the documentation is saved as files that work below a path', async (t) => {
  const out = await mkdtemp(join(tmpdir(), 'informer-test-'))
  t.after(() => rm(out, { recursive: true, force: true }))
  const files = await buildManual(out, 'https://example.com/below/')
  assert.ok(existsSync(join(out, 'docs/index.html')) && existsSync(join(out, 'docs/guides/index.html')) && existsSync(join(out, '404.html')))
  for (const file of files.filter((f) => f.endsWith('.html'))) {
    const page = await readFile(join(out, file), 'utf8')
    const tags = page.match(/<\w[^>]*>/g).join('') // not the examples in the text
    for (const [, address] of tags.matchAll(/ (?:href|src)="(\/[^"#]*)/g)) {
      const path = address.replace(/^\/below/, '')
      assert.notEqual(path, address, `${file}: ${address} leaves the site`)
      assert.ok(existsSync(join(out, path)) || existsSync(join(out, `${path}.html`)), `${file}: ${address}`)
    }
    // The renderer leaves the address out when a link to another document leads nowhere.
    assert.doesNotMatch(page, /<a href=""|<a>|href="#\//, file)
  }
  assert.match(await readFile(join(out, 'enhance.js'), 'utf8'), /import\('\/below\/vendor\/highlight\.js'\)/)
  const list = await readFile(join(out, 'llms.txt'), 'utf8')
  assert.ok(list.includes('https://example.com/below/docs/install.md') && !list.includes('127.0.0.1:'))
})

test('the site links only to pages of the documentation that exist', async () => {
  const root = new URL('..', import.meta.url)
  const page = await readFile(new URL('site/index.html', root), 'utf8')
  const links = [...page.matchAll(/href="docs\/([\w/-]*)"/g)].map(([, path]) => path)
  assert.ok(links.length)
  for (const path of links) assert.ok(['docs/manual/', 'public/help/'].some((at) => existsSync(new URL(`${at}${path || 'index'}${at.startsWith('public') ? '-en' : ''}.md`, root))), path)
})
