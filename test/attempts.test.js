import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAttempts, visitorOf } from '../server/attempts.js'

test('wrong passwords count per name and per address, and are forgotten after a while', () => {
  let now = 0
  const attempt = createAttempts(() => now)
  const refused = (...who) => { try { attempt(...who); return false } catch (error) { return error.status === 429 } }
  for (let i = 0; i < 10; i++) attempt('a', 'Ada')
  assert.ok(refused('a', 'ADA'), 'the same person')
  assert.ok(!refused('a', 'Ben') && !refused('b', 'Ada'))
  for (let i = 0; i < 89; i++) attempt('a', `name ${i}`)
  assert.ok(refused('a', 'one more name'))
  now = 16 * 60_000
  assert.ok(!refused('a', 'Ada'))
  for (let i = 0; i < 500; i++) attempt('c', 'Cleo')() // right each time
  assert.ok(!refused('c', 'Cleo'))
})

test('a proxy nobody configured does not make everyone one visitor, and strangers cannot choose their address', () => {
  const from = (remoteAddress, forwarded, proxies = 0) => visitorOf({ headers: { 'x-forwarded-for': forwarded }, socket: { remoteAddress } }, proxies)
  assert.equal(from('::ffff:172.18.0.1', '6.6.6.6, 203.0.113.7'), '203.0.113.7')
  assert.equal(from('198.51.100.4', '6.6.6.6'), '198.51.100.4')
  assert.equal(from('127.0.0.1', undefined), '127.0.0.1')
  assert.equal(from('10.0.0.2', '203.0.113.7, 10.0.0.1', 2), '203.0.113.7')
})
