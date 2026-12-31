import { say } from '../public/i18n.js'
import { person } from './auth.js'
import { HttpError } from './git.js'

const MINUTES = 15
const PER_NAME = 10
const PER_ADDRESS = 100 // people in one office can share an address

// Limits wrong passwords, per address and per name typed there. Held in memory, so a restart forgets them.
// shortcut: counts every IPv6 address on its own, count whole /64 networks if someone guesses from many of them
export function createAttempts() {
  const tries = new Map() // key to { count, timer }
  const forget = (key, entry) => {
    clearTimeout(entry.timer)
    if (tries.get(key) === entry) tries.delete(key)
  }
  // Counts before the password is checked, so that many guesses at once count too. Returns what to call when it was right.
  return (address, name) => {
    const limits = [[`${address} ${person(name).email}`, PER_NAME], [address, PER_ADDRESS]]
    if (limits.some(([key, most]) => tries.get(key)?.count >= most)) throw new HttpError(429, say`Too many wrong passwords. Try again in ${MINUTES} minutes.`)
    const [named, whole] = limits.map(([key]) => {
      const entry = tries.get(key) ?? { count: 0 }
      if (!entry.count++) {
        tries.set(key, entry)
        entry.timer = setTimeout(forget, MINUTES * 60_000, key, entry)
        entry.timer.unref()
      }
      return [key, entry]
    })
    return () => {
      forget(...named)
      if (!--whole[1].count) forget(...whole)
    }
  }
}
