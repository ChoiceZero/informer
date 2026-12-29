// Runs before first paint so a chosen light or dark mode does not flash.
document.documentElement.dataset.mode = localStorage.getItem('informer.mode') ?? 'system'
