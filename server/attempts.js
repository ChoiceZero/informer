import { say } from '../public/i18n.js'
import { addressOf } from './agents.js'
import { person } from './auth.js'
import { HttpError } from './git.js'

const MINUTES = 15
const PER_NAME = 10
const PER_ADDRESS = 100 // people in one office can share an address
const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd])/i

// Where a sign-in comes from. When nobody set INFORMER_PROXIES, but the request was forwarded from a private address, a
// proxy here sent it. Without this, everybody behind that proxy would share one limit.
export const visitorOf = (req, proxies) => addressOf(req, proxies || (req.headers['x-forwarded-for'] && PRIVATE.test(addressOf(req)) ? 1 : 0))

// Limits wrong passwords, per address and per name typed there. Held in memory, so a restart forgets them.
// shortcut: counts every IPv6 address on its own, count whole /64 networks if someone guesses from many of them
export function createAttempts(now = Date.now) {
  const tries = new Map() // key to { count, until }, oldest first
  // Counts before the password is checked, so that many guesses at once count too. Returns what to call when it was right.
  return (address, name) => {
    for (const [key, { until }] of tries) {
      if (until > now()) break
      tries.delete(key)
    }
    const limits = [[`${address} ${person(name).email}`, PER_NAME], [address, PER_ADDRESS]]
    if (limits.some(([key, most]) => tries.get(key)?.count >= most)) throw new HttpError(429, say`Too many wrong passwords. Try again in ${MINUTES} minutes.`)
    const counted = limits.map(([key]) => {
      if (!tries.has(key)) tries.set(key, { count: 0, until: now() + MINUTES * 60_000 })
      const entry = tries.get(key)
      entry.count++
      return entry
    })
    return () => {
      counted[0].count = 0
      counted[1].count--
    }
  }
}
