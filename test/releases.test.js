import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createReleases } from '../server/releases.js'

test('answers and failures are remembered, so GitHub is not asked again too soon', async () => {
  let asked = 0, clock = 1e6, answer = () => new Response('', { status: 404 })
  const releases = createReleases('https://github.com/a/b', async () => { asked++; return answer() }, () => clock)
  await assert.rejects(releases(1000), /no public releases/)
  await assert.rejects(releases(1000), /no public releases/)
  assert.equal(asked, 1)
  clock += 1000
  for (const [reply, message] of [[() => new Response('', { status: 403 }), /no more requests/], [() => { throw new TypeError('fetch failed') }, /cannot reach GitHub/], [() => new Response('<html>'), /cannot read/], [() => new Response('', { status: 500 }), /cannot read/]]) {
    answer = reply
    await assert.rejects(releases(0), message)
  }
  // A page full of nightlies, behind which the stable release cannot be asked for.
  const nightlies = Array.from({ length: 100 }, (_, i) => ({ tag_name: `v2.0.0-n.${i}`, prerelease: true, published_at: '2026-01-01T00:00:00Z' }))
  let second = 0
  answer = () => (second++ ? new Response('', { status: 429 }) : Response.json(nightlies))
  await assert.rejects(releases(0), /no more requests/)
  second = 0
  answer = () => (second++ ? new Response('', { status: 404 }) : Response.json(nightlies))
  assert.equal((await releases(0)).length, 100)
  answer = () => Response.json([{ tag_name: 'v1.2.3', published_at: '2026-01-01T00:00:00Z', body: null }])
  assert.deepEqual(await releases(0), [{ version: '1.2.3', prerelease: false, date: 1767225600, url: 'https://github.com/a/b/releases/tag/v1.2.3', notes: '' }])
})
