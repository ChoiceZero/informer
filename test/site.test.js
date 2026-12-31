import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { createSite } from '../server/site.js'

const none = () => { throw Object.assign(new Error('none'), { status: 404 }) }
const nobody = { list: () => [], has: () => false }

test('requests that read different versions of the settings do not mix them', async () => {
  const [before, after] = ['1'.repeat(40), '2'.repeat(40)]
  let head = before
  // The older request gets its settings late, the newer one its other files later still.
  const repo = { resolve: async () => head, read: async (sha) => { await wait(sha === after ? 60 : 5); none() } }
  const site = createSite(repo, async (sha) => { await wait(sha === before ? 40 : 5); return { public: sha === before } }, nobody)
  const old = site.shows('main')
  await wait(10)
  head = after
  await Promise.all([old, site.shows('main')])
  assert.equal(await site.shows('main'), false, 'unpublished stays unpublished')
})

test('drafts do not use up the hits of the public search, and only some pages stay in memory', async () => {
  const files = [...Array.from({ length: 250 }, (_, i) => ({ path: `p${i}.md`, title: `P ${i}` })), { path: 'secret.md', title: 'S', draft: true }]
  let reads = 0
  const repo = {
    resolve: async () => '1'.repeat(40), tree: async () => files, lastChange: async () => 0,
    read: async (_, path) => (path.endsWith('.md') ? (reads++, { content: '# T\n' }) : none()),
    search: async (_, query, shows) => ['secret.md', 'p7.md'].filter(shows).slice(0, 1).map((path) => ({ path, line: 1, text: query })),
  }
  const site = createSite(repo, async () => ({ public: true }), nobody)
  const visit = async (path) => (await site.page(new URL(path, 'http://x'), 'http://x')).body
  assert.match(await visit('/docs?q=zebra'), /<a href="\/docs\/p7">P 7<\/a>/)
  for (let i = 0; i < 250; i++) await visit(`/docs/p${i}`)
  assert.equal(reads, 250)
  await visit('/docs/p249')
  assert.equal(reads, 250, 'a recent page is kept')
  await visit('/docs/p0')
  assert.equal(reads, 251, 'the oldest is not')
})
