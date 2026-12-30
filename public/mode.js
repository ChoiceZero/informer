// Some browsers and settings block storage, and reading it throws. Choices then last until the page is loaded again.
try { localStorage.length } catch {
  const kept = {}
  Object.defineProperty(window, 'localStorage', { value: { getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = String(value) }, removeItem: (key) => { delete kept[key] } } })
}

// Runs before first paint so a chosen light or dark mode does not flash. A site can start in one mode, or stay in it.
const { dataset } = document.documentElement
dataset.mode = (!('fixed' in dataset) && localStorage.getItem('informer.mode')) || dataset.mode || 'system'
