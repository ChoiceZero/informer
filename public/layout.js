// Where each panel sits. Layouts come from localStorage and from a file people and agents can edit,
// so normalize() accepts anything and always returns a usable layout.
export const PANELS = { docs: 'Documents', outline: 'On this page', history: 'Versions' }
export const DOCKS = ['left', 'right', 'bottom', 'hidden']
export const LIMITS = { left: [200, 460], right: [200, 520], bottom: [120, 520] }
const DEFAULT = { left: ['docs'], right: ['outline', 'history'], bottom: [], hidden: [], sizes: { left: 244, right: 292, bottom: 240 }, width: 'normal', density: 'compact' }

export const allows = (panel, dock) => panel !== 'docs' || dock === 'left' || dock === 'right' // navigation always stays reachable

export function normalize(input) {
  const source = input && typeof input === 'object' ? input : {}
  const layout = { left: [], right: [], bottom: [], hidden: [], sizes: {} }
  const placed = new Set()
  for (const from of [source, DEFAULT]) {
    for (const dock of DOCKS) {
      for (const panel of Array.isArray(from[dock]) ? from[dock] : []) {
        if (typeof panel !== 'string' || !Object.hasOwn(PANELS, panel) || placed.has(panel) || !allows(panel, dock)) continue
        placed.add(panel)
        layout[dock].push(panel)
      }
    }
  }
  for (const [dock, [min, max]] of Object.entries(LIMITS)) {
    const given = source.sizes?.[dock]
    const size = typeof given === 'number' ? given : NaN
    layout.sizes[dock] = size ? Math.min(max, Math.max(min, size)) : DEFAULT.sizes[dock]
  }
  layout.width = source.width === 'wide' ? 'wide' : 'normal'
  layout.density = source.density === 'relaxed' ? 'relaxed' : 'compact'
  return layout
}

export function move(layout, panel, dock) {
  if (!allows(panel, dock)) return layout
  const next = { ...layout }
  for (const d of DOCKS) next[d] = layout[d].filter((p) => p !== panel)
  next[dock] = [...next[dock], panel]
  return next
}
