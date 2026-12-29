// Puts the project's page together in _site/, with the documentation, and the colors, fonts, icons and screenshots it shares with the app.
import { cp, mkdir, readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { buildManual } from './manual.mjs'

const root = new URL('../', import.meta.url)
const at = (path) => new URL(path, root)

await rm(at('_site'), { recursive: true, force: true })
await cp(at('site'), at('_site'), { recursive: true })
for (const file of ['tokens.css', 'icon.svg', 'favicon.ico', 'apple-touch-icon.png']) await cp(at(`public/${file}`), at(`_site/${file}`))
for (const [, shot] of (await readFile(at('site/index.html'), 'utf8')).matchAll(/src="(\d\d-[\w-]+\.png)"/g)) await cp(at(`docs/screenshots/${shot}`), at(`_site/${shot}`))
await mkdir(at('_site/fonts'))
for (const font of ['geist', 'geist-mono']) await cp(at(`node_modules/@fontsource-variable/${font}`), at(`_site/fonts/${font}`), { recursive: true, dereference: true })
console.log(`Wrote ${(await buildManual(fileURLToPath(at('_site')))).length} files of the documentation`)
