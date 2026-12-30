// Compares versions such as 0.1.2 and 0.1.2-nightly.10 part by part, as numbers where both parts are numbers.
export function compareVersions(a, b) {
  const [[mainA, preA], [mainB, preB]] = [a, b].map((v) => v.split(/-(.*)/))
  const parts = (one, two) => {
    const [x, y] = [one.split('.'), two.split('.')]
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === y[i]) continue
      if (x[i] === undefined || y[i] === undefined) return x[i] === undefined ? -1 : 1
      return (Number(x[i]) - Number(y[i])) || (x[i] < y[i] ? -1 : 1)
    }
    return 0
  }
  // A prerelease comes before the release it leads to.
  return parts(mainA, mainB) || (preA && preB ? parts(preA, preB) : preA ? -1 : preB ? 1 : 0)
}

// The newest release above `version`. Someone on a stable release hears about stable releases only.
export function updateFor(version, releases) {
  const newer = releases.filter((r) => (version.includes('-') || !r.prerelease) && compareVersions(r.version, version) > 0)
  return newer.sort((a, b) => compareVersions(b.version, a.version))[0] ?? null
}
