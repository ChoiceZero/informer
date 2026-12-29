// Groups changes for the statistics page.
export const isAgent = (email) => email.endsWith('@agents.informer.local')

// The last `count` weeks, oldest first. `firstDay` is 1 for Monday to 7 for Sunday. Dates are local.
export function weeksOf(changes, { count = 12, firstDay = 1, now = new Date() } = {}) {
  const start = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() - firstDay + 7) % 7 - 7 * n)
  const weeks = Array.from({ length: count }, (_, i) => ({ start: start(count - 1 - i), people: 0, agents: 0 }))
  for (const { date, email } of changes) {
    const week = weeks.findLast((w) => w.start.getTime() / 1000 <= date)
    if (week) week[isAgent(email) ? 'agents' : 'people']++
  }
  return weeks
}

export function mostActive(changes) {
  const byEmail = new Map()
  for (const { email, author } of changes) {
    if (!byEmail.has(email)) byEmail.set(email, { email, author, changes: 0 })
    byEmail.get(email).changes++
  }
  return [...byEmail.values()].sort((a, b) => b.changes - a.changes)
}

// The top of the axis: the next round number whose half is a whole number.
export function axisTop(value) {
  for (let size = 1; ; size *= 10) for (const step of [2, 4, 6, 10]) if (step * size >= value) return step * size
}
