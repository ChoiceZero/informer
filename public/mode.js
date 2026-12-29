// Runs before first paint so a chosen light or dark mode does not flash. A site can start in one mode, or stay in it.
const { dataset } = document.documentElement
dataset.mode = (!('fixed' in dataset) && localStorage.getItem('informer.mode')) || dataset.mode || 'system'
