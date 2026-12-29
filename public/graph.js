// Assigns each version a lane. `commits` is newest first, children before parents. Lane 0 belongs to
// main from top to bottom, so branches always leave from and return to a straight trunk.
// Returns rows of { lane, edges: [{ from, to, color }] }; edges run from a row to the next one.
export function layoutGraph(commits, trunk) {
  const waiting = [trunk ?? null] // waiting[lane] = the version that lane leads down to
  const rows = commits.map((commit) => {
    let lane = waiting.indexOf(commit.sha)
    if (lane < 0) {
      lane = waiting.findIndex((sha, i) => i > 0 && !sha)
      if (lane < 0) lane = Math.max(1, waiting.length)
    }
    for (let i = 0; i < waiting.length; i++) if (waiting[i] === commit.sha) waiting[i] = null
    const starts = new Map() // lanes that begin at this version
    commit.parents.forEach((parent, n) => {
      if (n === 0) {
        waiting[lane] = parent
        starts.set(lane, [lane])
        return
      }
      let target = waiting.indexOf(parent)
      if (target < 0) {
        target = waiting.findIndex((sha, i) => i > 0 && !sha)
        if (target < 0) target = Math.max(1, waiting.length)
        waiting[target] = parent
        starts.set(target, [lane])
      } else starts.set(target, [...(starts.get(target) ?? [target]), lane])
    })
    return { lane, starts, waiting: [...waiting] }
  })
  return rows.map((row, i) => {
    const next = rows[i + 1]
    const edges = []
    row.waiting.forEach((sha, lane) => {
      if (!sha || !next) return
      // Lane 0 is reserved for main even above its newest version; nothing to draw there yet.
      if (lane === 0 && sha === trunk && !row.starts.has(0) && !commits.slice(0, i + 1).some((c) => c.sha === trunk)) return
      const to = commits[i + 1].sha === sha ? next.lane : lane
      for (const from of row.starts.get(lane) ?? [lane]) edges.push({ from, to, color: lane === 0 && from !== 0 ? from : lane })
    })
    return { lane: row.lane, edges }
  })
}
