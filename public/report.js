// A prefilled bug report. Issues are public, so it holds the kind and place of an error and never its message,
// which can quote documents, names or addresses. The person reads and sends it themselves.
// The names are the ids in .github/ISSUE_TEMPLATE/bug.yml.
let last

export function rememberError(error, place = '') {
  last = { kind: error?.status ? `HTTP ${error.status}` : error?.name ?? 'Error', place: place || /([\w.-]+\.m?js:\d+)/.exec(error?.stack ?? '')?.[1] || 'unknown' }
}

export function reportUrl({ issues, version }, browser = navigator.userAgent, error = last) {
  const fields = { template: 'bug.yml', version, browser, ...(error && { error: `${error.kind} at ${error.place}` }) }
  return `${issues}/new?${new URLSearchParams(fields)}`
}
