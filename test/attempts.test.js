import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAttempts } from '../server/attempts.js'

test('wrong passwords count per name and per address, and are forgotten after a while', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const attempt = createAttempts()
  const refused = (...who) => { try { attempt(...who); return false } catch (error) { return error.status === 429 } }
  for (let i = 0; i < 10; i++) attempt('a', 'Ada')
  assert.ok(refused('a', 'ADA'), 'the same person')
  assert.ok(!refused('a', 'Ben') && !refused('b', 'Ada'))
  for (let i = 0; i < 89; i++) attempt('a', `name ${i}`)
  assert.ok(refused('a', 'one more name'))
  t.mock.timers.tick(15 * 60_000 - 1)
  assert.ok(refused('a', 'Ada'))
  t.mock.timers.tick(1)
  assert.ok(!refused('a', 'Ada'))
})

test('right passwords use up nothing, and do not forgive wrong ones for other names', (t) => {
  const attempt = createAttempts()
  const stopped = t.mock.method(globalThis, 'clearTimeout')
  for (let i = 0; i < 500; i++) attempt('a', 'Ada')()
  assert.equal(stopped.mock.callCount(), 1000, 'no timer stays behind')
  for (let i = 0; i < 100; i++) {
    attempt('a', `name ${i}`)
    if (i < 99) attempt('a', 'Ada')()
  }
  assert.throws(() => attempt('a', 'Ada'), { status: 429 })
})
