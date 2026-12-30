// Facts about Informer itself. package.json is their only source; the About page, the site and the README agree with it.
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
const [, developer, developerUrl] = /^(.*) \((.*)\)$/.exec(pkg.author)

export const about = {
  version: pkg.version,
  license: pkg.license,
  website: pkg.homepage,
  repository: pkg.repository.url.replace(/^git\+|\.git$/g, ''),
  issues: pkg.bugs,
  funding: pkg.funding,
  developer: { name: developer, url: developerUrl },
}
