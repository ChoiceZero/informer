import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Marked } from 'marked'
import { parsePatch } from '../public/diff.js'
import { rememberError, reportUrl } from '../public/report.js'
import { layoutGraph } from '../public/graph.js'
import { DOCKS, PANELS, move, normalize } from '../public/layout.js'
import { BARS, COLORS, SCHEMES, contrast, cssOf, normalizeLook, normalizeSidebar, pageOf, sidebarCss, slotsOf, unknownSlots } from '../public/look.js'
import { createMarkdown, describe, findFile, lineNumbers, resolveLink } from '../public/markdown.js'
import { axisTop, mostActive, weeksOf } from '../public/statistics.js'
import { compareVersions, updateFor } from '../public/versions.js'
import { flatten, labelOf, navTree } from '../public/nav.js'

const commit = (sha, ...parents) => ({ sha, parents })

test('main keeps lane 0; a branch leaves and returns', () => {
  const rows = layoutGraph([commit('m', 'b', 'x'), commit('x', 'a'), commit('b', 'a'), commit('a')], 'm')
  assert.deepEqual(rows.map((r) => r.lane), [0, 1, 0, 0])
  assert.deepEqual(rows[0].edges, [{ from: 0, to: 0, color: 0 }, { from: 0, to: 1, color: 1 }])
  assert.deepEqual(rows[2].edges, [{ from: 0, to: 0, color: 0 }, { from: 1, to: 0, color: 1 }])
})

test('an unmerged branch above main draws no trunk before main starts', () => {
  const rows = layoutGraph([commit('x', 'm'), commit('m', 'a'), commit('a')], 'm')
  assert.deepEqual(rows.map((r) => r.lane), [1, 0, 0])
  assert.deepEqual(rows[0].edges, [{ from: 1, to: 0, color: 1 }])
})

test('main stays drawn between a branch that leads to it and its newest version', () => {
  const rows = layoutGraph([commit('x', 'b', 'm'), commit('b', 'a'), commit('y', 'a'), commit('m', 'a'), commit('a')], 'm')
  for (const at of [0, 1, 2]) assert.ok(rows[at].edges.some((e) => e.to === 0), `row ${at}`)
})

test('any layout input becomes one with every panel placed once', () => {
  for (const input of [null, 'x', [], {}, { left: 'docs', right: [null, 'nope', 'docs', 'docs'] }, { hidden: ['docs', 'outline', 'toString'], sizes: { left: 9999, right: 'x' } }, { left: [{ toString: null }, ['docs']], sizes: { left: { toString: null } } }]) {
    const layout = normalize(input)
    assert.deepEqual(DOCKS.flatMap((d) => layout[d]).sort(), Object.keys(PANELS).sort())
    assert.ok(layout.left.includes('docs') || layout.right.includes('docs'))
    assert.ok(layout.sizes.left <= 460 && layout.sizes.right > 0)
  }
  assert.deepEqual(move(normalize({}), 'history', 'bottom').bottom, ['history'])
  assert.deepEqual(move(normalize({}), 'docs', 'hidden').left, ['docs'])
})

test('patches: content that looks like a header, renames, unusual names, binary', () => {
  const files = parsePatch([
    'diff --git a/a.md b/a.md', 'index 1..2 100644', '--- a/a.md', '+++ b/a.md', '@@ -1,2 +1,2 @@', ' keep', '--- old', '+++ new', '\\ No newline at end of file',
    'diff --git a/old.md b/new.md', 'similarity index 100%', 'rename from old.md', 'rename to new.md',
    'diff --git "a/caf\\303\\251.md" "b/caf\\303\\251.md"', 'new file mode 100644', '--- /dev/null', '+++ "b/caf\\303\\251.md"', '@@ -0,0 +1 @@', '+hi',
    'diff --git a/x y.png b/x y.png', 'new file mode 100644', 'Binary files /dev/null and b/x y.png differ',
    'diff --git "a/caf\\303\\251.png" "b/caf\\303\\251.png"', 'index 1..2 100644', 'Binary files differ', '',
  ].join('\n'))
  assert.deepEqual(files.map((f) => [f.path, f.status, f.added, f.removed]), [['a.md', 'changed', 1, 1], ['new.md', 'renamed', 0, 0], ['café.md', 'added', 1, 0], ['x y.png', 'added', 0, 0], ['café.png', 'changed', 0, 0]])
  assert.deepEqual(files[0].lines.map((l) => l.text), ['keep', '-- old', '++ new'])
  assert.equal(files[3].binary, true)
  assert.deepEqual(parsePatch(''), [])
})

const { toHtml } = createMarkdown(Marked)

test('callouts from GitHub, Docusaurus and GitBook look the same', () => {
  const inside = (html) => /data-kind="(\w+)"[\s\S]*?title">([^<]*)<\/p>([\s\S]*)<\/div>/.exec(html)?.slice(1).map((t) => t.trim())
  assert.deepEqual(inside(toHtml('text\n\n> [!TIP]\n> Use **this**\n')), ['tip', 'Tip', '<p>Use <strong>this</strong></p>'])
  assert.deepEqual(inside(toHtml(':::caution[Hot <i>]\nUse **this**\n:::')), ['warning', 'Hot &#60;i&#62;', '<p>Use <strong>this</strong></p>'])
  assert.deepEqual(inside(toHtml('{% hint style="info" %}\nUse **this**\n{% endhint %}')), ['note', 'Info', '<p>Use <strong>this</strong></p>'])
  assert.match(toHtml('::::note\n:::tip\nin\n:::\n::::'), /data-kind="note"[\s\S]*data-kind="tip"/)
  assert.match(toHtml('> plain quote'), /<blockquote>/)
  assert.match(toHtml('```\n:::note\nx\n:::\n```'), /<code>:::note/)
})

test('tabs, steps, code details, math and prices', () => {
  const tabs = toHtml('{% tabs %}\n{% tab title="A" %}\n```js title="x.js" {1,3-4}\n1\n```\n{% endtab %}\n\n{% tab title="B" %}\nb\n{% endtab %}\n{% endtabs %}\n\nafter')
  assert.equal(tabs.match(/data-block="tab"/g).length, 2)
  assert.match(tabs, /data-lang="js" data-title="x.js" data-lines="1,3-4"/)
  assert.match(tabs, /<p>after<\/p>/)
  assert.deepEqual(lineNumbers('1,3-4,9-2,x'), [1, 3, 4])
  assert.match(toHtml('Euler: $a_1 + b$.'), /data-math="inline">a_1 \+ b</)
  assert.doesNotMatch(toHtml('From $5 to $10, or $ 3 $'), /data-math/)
  assert.match(toHtml('## Go & `stop` {#custom}\n\n## Same\n\n## Same'), /id="custom"[\s\S]*id="same"[\s\S]*id="same-1"/)
})

test('metadata: titles, folded text, nested order, windows line ends', () => {
  assert.deepEqual(describe('---\r\ntitle: "A: b"\r\ndescription: >-\r\n  one\r\n  two\r\nsidebar_position: 2\r\nsidebar_label: C\r\nicon: book\r\ndraft: true\r\n---\r\n# Other\r\n'), { title: 'A: b', description: 'one two', position: 2, draft: true, label: 'C', icon: 'book' })
  assert.equal(describe('---\nsidebar:\n  order: 3\n---\n').position, 3)
  assert.equal(describe('```sh\n# not a title\n```\n# Real `code`\n').title, 'Real code')
  assert.match(toHtml('---\ntitle: T\ndescription: D\n---\ntext'), /^<h1>T<\/h1>\n<p data-block="lead">D<\/p>\n<p>text/)
})

test('a draft stays one however it is written', () => {
  for (const value of ['true', 'True', 'yes', '"true"', '"true" # not ready', '\'"false" # not ready\'', '"false # not ready"', 'true # not ready']) assert.equal(describe(`---\ndraft: ${value}\n---\n`).draft, true, value)
  for (const text of ['draft : true', '"draft": true', "'draft': yes", 'draft: # why\n  true', 'draft:\n\n  true', 'draft:\n# why\n  true', 'draft: >-\n  true', 'draft: true\ndraft: false']) assert.equal(describe(`---\ntitle: T\n${text}\norder: 1\n---\n`).draft, true, text)
  for (const text of ['draft : false', '"draft": no', 'draft: # why\n  false', 'draft:\n\n# later\n', 'draft: >-\n  false', 'not-draft: true', 'more:\n  draft: true']) assert.equal(describe(`---\ntitle: T\n${text}\norder: 1\n---\n`).draft, undefined, text)
  assert.equal(describe('\uFEFF---\r\ndraft: true\r\n---\r\n').draft, true, 'after the mark that Windows editors add')
  for (const text of ['draft: false', 'draft: "False"', 'draft: no # ready', 'draft: "false" # ready', 'draft:', 'draft: # later', 'title: T']) assert.equal(describe(`---\n${text}\n---\n`).draft, undefined, text)
})

test('code between fences is neither a title nor the end of a block', () => {
  assert.equal(describe('```md\n```not-the-end\n# In code\n```\n\n# Title\n').title, 'Title')
  assert.equal(describe('```md\n# In code\n').title, undefined)
  assert.equal(describe('````\n```\n# In code\n````\n# Title\n').title, 'Title')
  assert.equal(describe('```\n```\n# Title\n').title, 'Title')
  assert.equal(describe('```md\n```\u00a0\n# In code\n```\n# Title\n').title, 'Title')
  for (const [open, close] of [[':::note', ':::'], ['{% hint %}', '{% endhint %}']]) {
    const html = toHtml(`${open}\n\`\`\`md\n${close}\n\`\`\`\nstill inside\n${close}\nafter\n`)
    assert.match(html, /still inside[\s\S]*<\/div>\s*<p>after<\/p>/, open)
    assert.ok(html.includes(`<code>${close}\n</code>`), open)
  }
})

test('a long document full of fences is read in one pass', () => {
  const start = performance.now()
  assert.equal(describe(`${'~~~ x\n'.repeat(100_000)}# In code\n`).title, undefined)
  assert.equal(describe(`${'`'.repeat(100_000)}\n# In code\n`).title, undefined)
  assert.ok(performance.now() - start < 2000)
})

test('a long document full of blocks does not keep the server busy', () => {
  for (const text of [':::note\ntext\n:::\n\n', ':::note\ntext\n\n', ':::note\n', '{% hint %}\n\n', '$$x\n']) {
    const start = performance.now()
    toHtml(text.repeat(20_000))
    assert.ok(performance.now() - start < 5000, JSON.stringify(text))
  }
  const long = `:::note\n${'~~~\n:::\n~~~\ntext\n'.repeat(2000)}:::\n\nafter`
  assert.match(toHtml(long), /<\/div>\n<p>after<\/p>\n$/, 'an end far away is found, and those in code are not')
})

test('headings never share an address', () => {
  const ids = [...toHtml('# Same\n# Same\n# Same-1\n# Same\n').matchAll(/ id="([^"]+)"/g)].map(([, id]) => id)
  assert.equal(ids[0], 'same')
  assert.equal(new Set(ids).size, 4, String(ids))
})

test('order: index, then position, documents, folders', () => {
  const files = [{ path: 'b/x.md' }, { path: 'b/index.md', position: 1 }, { path: '10.md' }, { path: '9.md' }, { path: 'index.md' }, { path: 'a/z.md' }]
  assert.deepEqual(flatten(navTree(files)).map((f) => f.path), ['index.md', 'b/index.md', 'b/x.md', '9.md', '10.md', 'a/z.md'])
})

test('links resolve from the document and may leave out .md', () => {
  assert.deepEqual(resolveLink('../b%20c.md#d', 'x/y.md'), { path: 'b c.md', anchor: 'd' })
  assert.equal(resolveLink('mailto:a@b.c', 'x.md'), null)
  assert.equal(resolveLink('%E0%A4%A', 'x.md'), null)
  const paths = new Set(['a.md', 'g/index.md', 'README.md'])
  assert.deepEqual(['a', 'a.md', 'g', 'g/', '', 'zz'].map((p) => findFile(paths, p)), ['a.md', 'a.md', 'g/index.md', 'g/index.md', 'README.md', undefined])
})

test('a bug report names the error but not its message', () => {
  rememberError(new Error('"plan.js:7" is damaged'))
  assert.doesNotMatch(reportUrl({ issues: 'https://example.org/issues', version: '1' }, 'B'), /plan/)
  rememberError(Object.assign(new TypeError('secret-plan.md is broken'), { stack: 'TypeError: secret-plan.md is broken\n at http://docs.internal:4600/app.js:12:3' }))
  const url = reportUrl({ issues: 'https://example.org/issues', version: '1.2.3' }, 'Browser 1')
  const { template, ...fields } = Object.fromEntries(new URL(url).searchParams)
  assert.deepEqual(fields, { version: '1.2.3', browser: 'Browser 1', error: 'TypeError at app.js:12' })
  const form = readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${template}`, import.meta.url), 'utf8')
  for (const id of Object.keys(fields)) assert.match(form, new RegExp(`^    id: ${id}$`, 'm'), 'the form has this field')
})

test('changes fall into local weeks, also across a clock change, and older ones are left out', () => {
  const at = (...when) => new Date(...when).getTime() / 1000
  const person = 'ada@people.informer.local', agent = 'claude@agents.informer.local'
  const now = new Date(2026, 3, 8, 12) // a Wednesday; clocks change in March in many places
  const changes = [[at(2026, 3, 6), person], [at(2026, 3, 5, 23, 59), agent], [at(2026, 2, 23), person], [at(2026, 2, 22, 23, 59), person]].map(([date, email]) => ({ date, email }))
  assert.deepEqual(weeksOf(changes, { count: 3, now }).map((w) => [w.start.getDate(), w.start.getHours(), w.people, w.agents]), [[23, 0, 1, 0], [30, 0, 0, 1], [6, 0, 1, 0]])
  assert.deepEqual(weeksOf(changes, { count: 2, firstDay: 7, now }).map((w) => [w.start.getDate(), w.people, w.agents]), [[29, 0, 0], [5, 1, 1]])
})

test('the most active come first, and the axis ends on a round number', () => {
  const by = (email, author) => ({ email, author })
  assert.deepEqual(mostActive([by('a', 'Ada'), by('b', 'Bo'), by('b', 'Bo')]).map((w) => [w.author, w.changes]), [['Bo', 2], ['Ada', 1]])
  assert.deepEqual([0, 1, 3, 7, 10, 11, 45, 101].map(axisTop), [2, 2, 4, 10, 10, 20, 60, 200])
})

test('versions compare as numbers, and a prerelease comes before its release', () => {
  const sorted = ['0.0.2-beta.1', '0.0.2-nightly.2', '0.0.2-nightly.10', '0.0.2', '0.0.9', '0.0.10', '0.1.0', '1.0.0']
  assert.deepEqual(sorted.toReversed().sort(compareVersions), sorted)
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0)
  const releases = ['0.2.0-nightly.1', '0.1.2', '0.1.10'].map((version) => ({ version, prerelease: version.includes('-') }))
  assert.equal(updateFor('0.1.1', releases).version, '0.1.10')
  assert.equal(updateFor('0.1.1-nightly.4', releases).version, '0.2.0-nightly.1')
  assert.equal(updateFor('0.1.10', releases), null)
})

test('a look keeps only what is safe to use, whatever the file says', () => {
  const plain = normalizeLook({}, normalize())
  for (const input of [null, 'x', 7, [], { colors: null, links: 'x', documents: 3, hide: {}, bar: 'constructor', scheme: '__proto__', font: 'toString' }]) assert.deepEqual(normalizeLook(input, normalize()), plain)
  const look = normalizeLook({
    logo: '../../etc/passwd.svg', logoDark: 'https://evil.test/a.svg', icon: 'images/a b.png', bar: 'full', barHeight: 9999, logoWidth: '20px', banner: 'x'.repeat(999),
    colors: { accent: ['#123456', '#abcdef'], text: ['red', '#ffffff'], bar: ['#000000'], other: ['#000000', '#000000'], surface: ['#000000; } body { display: none', '#000000'] },
    links: [{ text: 'A', url: 'javascript:alert(1)' }, { text: '', url: '/x' }, null, { text: 'B', url: 'https://example.com' }], hide: ['search', 'main', 'pager'],
  }, normalize())
  assert.deepEqual([look.logo, look.logoDark, look.icon, look.bar, look.barHeight, look.logoWidth, look.banner.length], ['', '', 'images/a b.png', BARS[1], 120, 20, 300])
  assert.deepEqual([look.colors, look.links, look.hide], [{ accent: ['#123456', '#abcdef'] }, [{ text: 'B', url: 'https://example.com' }], ['search', 'pager']])
  assert.deepEqual(normalizeLook(look, normalize()), look, 'normalizing twice changes nothing')
})

test('the default look adds no colors, and every scheme can be read', () => {
  assert.equal(cssOf(normalizeLook({}, normalize())).replace(/\s+/g, ' '), '.site .dock-left { width: 244px; } .site .dock-right { width: 240px; } ')
  for (const [name, colors] of Object.entries(SCHEMES)) {
    for (const mode of name === 'workspace' ? [] : [0, 1]) for (const [front, back] of [['text', 'background'], ['text', 'surface'], ['accent', 'surface'], ['accent', 'background']]) {
      assert.ok(contrast(colors[front][mode], colors[back][mode]) >= 4.5, `${name}: ${front} on ${back}`)
    }
    assert.ok(Object.keys(colors).every((key) => COLORS.includes(key)))
  }
  const css = cssOf(normalizeLook({ logo: 'a").svg', colors: { bar: ['#ffff00', '#000000'] }, barHeight: 60 }, normalize()))
  assert.match(css, /--logo: url\("\/raw\/main\/a%22\)\.svg"\)/)
  assert.match(css, /\.site \.bar \{\s+--text: light-dark\(#171717, #ededed\)/)
  assert.match(css, /--bar-height: 60px/)
})

test('the built-in page has every part once, whatever the options', () => {
  for (const bar of BARS) for (const side of ['left', 'right', 'hidden']) {
    const page = pageOf(normalizeLook({ bar, documents: { side }, outline: { side: 'right' } }, normalize()))
    assert.deepEqual(unknownSlots(page), [])
    for (const name of ['content', 'notice', 'documents', 'outline', 'logo', 'search', 'menu', 'mode', 'banner', 'footer']) assert.equal(slotsOf(page).filter((slot) => slot === name).length, 1, `${name} with ${bar}, ${side}`)
    assert.equal(page.match(/<(aside|section|div|header|main|footer|span)\b/g).length, page.match(/<\/(aside|section|div|header|main|footer|span)>/g).length)
  }
  assert.deepEqual(unknownSlots('{{content}} {{ foo }} {{foo}} {{title}}'), ['foo'])
})

test('sidebar options keep only what is safe, and stay sparse', () => {
  for (const input of [undefined, null, 'x', [], { colors: 'red', items: 'x', links: {}, font: 'toString', active: '__proto__', rowHeight: '40', icons: 'no', title: '  ' }]) assert.deepEqual(normalizeSidebar(input), {})
  const options = normalizeSidebar({ colors: { background: ['#112233', '#000000'], text: ['x', '#000000'], other: ['#000000', '#000000'] }, rowHeight: 999, icons: false, links: [{ text: 'A', url: 'javascript:alert(1)' }, { text: 'B', url: '/x' }], items: ['documents', 'nope', 'search', 'search'] })
  assert.deepEqual(options, { colors: { background: ['#112233', '#000000'] }, rowHeight: 56, icons: false, links: [{ text: 'B', url: '/x' }], items: ['documents', 'search', 'settings'] })
  assert.deepEqual(normalizeSidebar(options), options, 'normalizing twice changes nothing')
  assert.equal(sidebarCss({}), '')
  assert.match(sidebarCss(options), /--panel: light-dark\(#112233, #000000\);[\s\S]*--text: light-dark\(#ffffff, #ededed\)[\s\S]*--row: 56px/)
  assert.match(sidebarCss({ colors: { selected: ['#ffffff', '#000000'] } }), /\[aria-current\] \{\s+color: light-dark\(#111111, #ffffff\)/)
})

test('an index document names its folder, other documents name themselves', () => {
  const [folder] = navTree([{ path: 'a/index.md', title: 'Start', label: 'Handbook', icon: 'book' }, { path: 'a/b.md', title: 'A long title', label: 'Short' }])
  assert.deepEqual([folder.label, folder.icon, ...folder.items.map(labelOf)], ['Handbook', 'book', 'Start', 'Short'])
})
