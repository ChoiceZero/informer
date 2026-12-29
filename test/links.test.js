import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { about } from '../server/about.js'

const root = new URL('..', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

test('the README and the site give the same links as package.json', () => {
  for (const file of ['README.md', 'site/index.html']) {
    for (const link of [about.repository, about.issues, ...about.funding]) assert.ok(read(file).includes(link), `${file}: ${link}`)
  }
  for (const link of [about.website, about.developer.url]) assert.ok(read('site/index.html').includes(`"${link}"`), link)
  for (const link of about.funding) assert.ok(read('.github/FUNDING.yml').includes(link.split('/').at(-1)), link)
})

test('links to files of this repository lead somewhere', () => {
  for (const file of ['README.md', 'CONTRIBUTING.md', 'SECURITY.md']) {
    for (const [, path] of read(file).matchAll(/\]\((?!https?:|#)([^)#]+)/g)) assert.ok(existsSync(new URL(path, root)), `${file}: ${path}`)
  }
  for (const [, path] of read('site/index.html').matchAll(/\/blob\/main\/([^"]+)"/g)) assert.ok(existsSync(new URL(path, root)), path)
})
