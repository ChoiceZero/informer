// Makes the PNG and ICO icons from public/icon.svg. Needs Chrome or Chromium: CHROME=/path npm run icons
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const folder = new URL('../public/', import.meta.url)
const svg = readFileSync(new URL('icon.svg', folder), 'utf8')
const square = svg.replace(/ rx="\d+"/, '') // phones cut their own corners
// Android cuts to a circle that may leave only the middle 80%, so the mark gets more room there.
const roomy = square.replace('viewBox="0 0 64 64"', 'viewBox="-5 -5 74 74"').replace('<rect width="64" height="64"', '<rect x="-5" y="-5" width="74" height="74"')
const scratch = mkdtempSync(join(tmpdir(), 'informer-icons-'))

function png(source, size) {
  const page = join(scratch, 'icon.html')
  const image = join(scratch, 'icon.png')
  writeFileSync(page, `<style>body { margin: 0 } svg { display: block; width: ${size}px }</style>${source}`)
  execFileSync(process.env.CHROME ?? 'google-chrome', ['--headless', '--no-sandbox', '--hide-scrollbars', '--default-background-color=00000000', `--window-size=${size},${size}`, `--screenshot=${image}`, `file://${page}`], { stdio: 'ignore' })
  return readFileSync(image)
}

const save = (name, data) => writeFileSync(new URL(name, folder), data)
save('icon-192.png', png(svg, 192))
save('icon-512.png', png(svg, 512))
save('icon-maskable.png', png(roomy, 512))
save('apple-touch-icon.png', png(square, 180))
// An ICO file is a small header in front of the PNG.
const small = png(svg, 32)
const header = Buffer.alloc(22)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(1, 4)
header.set([32, 32, 0, 0, 1, 0, 32, 0], 6)
header.writeUInt32LE(small.length, 14)
header.writeUInt32LE(22, 18)
save('favicon.ico', Buffer.concat([header, small]))
rmSync(scratch, { recursive: true })
