import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import { LANGUAGES, pickLanguage, say, translator } from '../public/i18n.js'
import { PANELS } from '../public/layout.js'
import { KINDS } from '../public/markdown.js'

const root = new URL('..', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

// Every text the code passes to t, plural, say or HttpError. MCP messages stay in English, for agents.
export function textsIn(source) {
  const found = new Set()
  const add = (pattern, group = 1) => { for (const match of source.matchAll(pattern)) found.add(match[group].replaceAll("\\'", "'")) }
  add(/\b(?:t|say)\('((?:[^'\\]|\\.)*)'/g)
  add(/HttpError\(\d+, '([^']*)'/g)
  add(/\bplural\([^']+'([^']*)', '([^']*)'\)/g, 2)
  for (const match of source.matchAll(/\b(?:t|say)`/g)) {
    let text = ''
    let n = 0
    for (let at = match.index + match[0].length; at < source.length && source[at] !== '`'; at++) {
      if (!source.startsWith('${', at)) { text += source[at]; continue }
      text += `{${n++}}`
      for (let depth = 0; at < source.length; at++) {
        if (source[at] === '{') depth++
        if (source[at] === '}' && --depth === 0) break
      }
    }
    found.add(text)
  }
  return found
}

const files = [...readdirSync(new URL('public', root)).filter((f) => f.endsWith('.js')).map((f) => `public/${f}`), ...readdirSync(new URL('server', root)).filter((f) => f !== 'mcp.js').map((f) => `server/${f}`)]
const expected = new Set([
  ...files.filter((f) => f !== 'public/i18n.js').flatMap((f) => [...textsIn(read(f))]),
  ...Object.values(PANELS), ...Object.keys(KINDS).map((k) => k[0].toUpperCase() + k.slice(1)),
  'Details', 'Tab', 'Something failed on the server. The log has the details.',
])
const placeholders = (text) => [...text.matchAll(/\{\w+\}/g)].map(String).sort()

for (const code of Object.keys(LANGUAGES).filter((c) => c !== 'en')) {
  test(`${LANGUAGES[code]} has every text and the same placeholders`, () => {
    const texts = JSON.parse(read(`public/languages/${code}.json`))
    assert.deepEqual([...expected].filter((text) => !Object.hasOwn(texts, text)), [], 'missing')
    assert.deepEqual(Object.keys(texts).filter((text) => !expected.has(text)), [], 'no longer used')
    for (const [text, value] of Object.entries(texts)) {
      for (const form of [value].flat()) assert.deepEqual(placeholders(form), placeholders(text), text)
      assert.equal(Array.isArray(value), text.includes('{n}'), text)
    }
  })
}

// Bold words in the help are names of buttons and pages. They must match what the reader sees.
for (const code of Object.keys(LANGUAGES)) {
  test(`${LANGUAGES[code]} help names buttons as the app does`, () => {
    const texts = code === 'en' ? [...expected] : Object.values(JSON.parse(read(`public/languages/${code}.json`))).flat()
    const shown = new Set(texts.map((text) => text.replace('{0}', 'main')))
    for (const file of ['help', 'tutorials', 'privacy']) {
      for (const [, name] of read(`public/help/${file}-${code}.md`).matchAll(/\*\*(.+?)\*\*/g)) assert.ok(shown.has(name), `${file}-${code}.md: ${name}`)
    }
  })
}

test('translation fills values, counts and falls back to English', () => {
  const { t, plural } = translator('fr', { 'Deleted {0}': '{0} supprimé', '{n} words': ['{n} mot', '{n} mots'] })
  assert.equal(t`Deleted ${'a{0}b'}`, 'a{0}b supprimé')
  assert.equal(t('Unknown'), 'Unknown')
  assert.deepEqual([0, 1, 2].map((n) => plural(n, '{n} word', '{n} words')), ['0 mot', '1 mot', '2 mots'])
  assert.equal(translator('en').plural(1, '{n} word', '{n} words'), '1 word')
  assert.equal(String(say`Move ${'x'} to ${'y'}`), 'Move x to y')
  assert.equal(pickLanguage([null, 'pt-BR', 'de-AT', 'en']), 'de')
  assert.equal(pickLanguage([undefined]), 'en')
})

test('the crash screen speaks every language, without the files that may be missing', () => {
  const source = read('public/crash.js')
  for (const code of Object.keys(LANGUAGES)) assert.match(source, new RegExp(`^    ${code}: \\[`, 'm'))
  assert.doesNotMatch(source, /^import /m)
})
