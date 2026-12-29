// A prefilled bug report. Issues are public, so it holds the kind and place of an error and never its message,
// which can quote documents, names or addresses. The person reads and sends it themselves.
let last

export function rememberError(error, place = '') {
  last = { kind: error?.status ? `HTTP ${error.status}` : error?.name ?? 'Error', place: place || /([\w.-]+\.m?js:\d+)/.exec(error?.stack ?? '')?.[1] || 'unknown' }
}

export function reportUrl({ issues, version }, browser = navigator.userAgent, error = last) {
  const body = `**What happened**\n\n\n**What you expected**\n\n\n**Steps**\n\n1. \n\n---\nInformer ${version}\nBrowser: ${browser}\n${error ? `Last error: ${error.kind} at ${error.place}\n` : ''}`
  return `${issues}/new?${new URLSearchParams({ labels: 'bug', body })}`
}
