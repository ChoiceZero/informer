// Settings, Preview: how the published site and its preview look. The form writes .informer/preview.json and
// .informer/preview.css, .informer/preview.html and .informer/preview-home.html, and shows a sample page while you change it.
import { t } from './language.js'
import { normalize } from './layout.js'
import { BARS, COLORS, CORNERS, ELEMENTS, FONTS, PARTS, SCHEMES, SIDES, STYLES, WORDS, imageAddress, normalizeLook, pageOf, slotsOf, unknownSlots } from './look.js'
import { MODES, button, field, h, toast } from './ui.js'

const JSON_FILE = '.informer/preview.json'
const CSS_FILE = '.informer/preview.css'
const PAGE_FILE = '.informer/preview.html'
const HOME_FILE = '.informer/preview-home.html'
const NAMES = {
  scheme: { workspace: t('Colors of the workspace'), ocean: t('Ocean'), forest: t('Forest'), ember: t('Ember'), iris: t('Iris'), ink: t('Ink'), contrast: t('High contrast') },
  style: { cards: t('Page on a background'), boxes: t('Every panel in a box'), flat: t('Flat, divided by lines') },
  corners: { square: t('Square'), small: t('Slightly round'), normal: t('Normal'), round: t('Very round') },
  font: { '': t('Font of the workspace'), geist: 'Geist', system: t('Font of the device'), serif: t('Serif'), mono: t('Monospace') },
  bar: { page: t('Above the page'), full: t('Across the whole window, with the logo'), hidden: t('Hidden') },
  side: { left: t('Left'), right: t('Right'), hidden: t('Hidden') },
  width: { normal: t('Normal'), wide: t('Wide') },
  density: { compact: t('Compact'), relaxed: t('Relaxed') },
  part: { search: t('Search'), mode: t('Switch between light and dark'), copy: t('Copy as Markdown'), edit: t('Edit this page'), updated: t('Last updated'), pager: t('Next and previous') },
  color: { accent: t('Links and buttons'), background: t('Background'), surface: t('Page'), text: t('Text'), bar: t('Top bar'), panel: t('Side panels') },
}
const TOKENS = { accent: '--accent', background: '--bg', surface: '--surface', text: '--text', bar: '--bar', panel: '--panel' }

// What a variable is in light or in dark mode, as #rrggbb, for a color field.
function colorOf(token, mode) {
  const probe = h('span', { style: { 'color-scheme': mode, color: `var(${token})`, display: 'none' } })
  document.body.append(probe)
  const canvas = h('canvas', { width: 1, height: 1 }).getContext('2d')
  canvas.fillStyle = getComputedStyle(probe).color
  probe.remove()
  canvas.fillRect(0, 0, 1, 1)
  return `#${[...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`
}

export function createLookSettings({ state, get, api, attempt, commit, reload, render, base64, settingsPage }) {
  const read = (path) => get('/api/file', { path }).catch((error) => { if (error.status === 404) return { sha: null, content: '' }; throw error })

  return async function preview() {
    const [json, css, page, home] = await Promise.all([JSON_FILE, CSS_FILE, PAGE_FILE, HOME_FILE].map(read))
    const layout = normalize(state.workspace.layout)
    let stored = {}
    let broken = false
    try { stored = JSON.parse(json.content || '{}') } catch { broken = true }
    let look = normalizeLook(stored, layout)
    const held = new Map() // images chosen here, sent with Save
    const form = h('form', { onsubmit: (event) => { event.preventDefault(); save() }, oninput: () => { clearTimeout(timer); timer = setTimeout(show, 250) } })
    const frame = h('iframe', { title: t('Sample page'), sandbox: 'allow-same-origin', tabindex: '-1' })
    const box = h('div', { class: 'look' }, frame)
    new ResizeObserver(() => { frame.style.transform = `scale(${box.clientWidth / 1280})` }).observe(box)
    let timer
    let turn = 0
    let shown
    let sampleMode = ''
    let other = false // the sample shows a document instead of the start page

    const select = (name, names, value, keys = Object.keys(names)) => h('select', { name }, keys.map((key) => h('option', { value: key, selected: key === value }, names[key])))
    const number = (name, value, min, max) => h('input', { name, type: 'number', value, min, max, required: true })
    const colors = h('div')
    const drawColors = (scheme, own) => colors.replaceChildren(...COLORS.map((key) => h('div', { class: 'color-row' }, h('span', {}, NAMES.color[key]), ['light', 'dark'].map((mode, i) => {
      // The bar and the panels follow the page and the background until they get a color of their own.
      const follows = { bar: 'surface', panel: 'background' }[key]
      const colorsNow = { ...SCHEMES[scheme], ...own }
      const start = (colorsNow[key] ?? colorsNow[follows])?.[i] ?? colorOf(TOKENS[key], mode)
      return h('input', { type: 'color', name: `${key}.${i}`, value: start, 'data-start': own[key] ? '' : start, 'aria-label': `${NAMES.color[key]}: ${MODES[mode]}`, title: MODES[mode] })
    }))))

    const image = (key, label) => {
      const name = h('span', { class: 'dim grow' }, look[key] || t('Not set'))
      const picker = h('input', { type: 'file', accept: 'image/svg+xml,image/png,image/webp,image/jpeg', hidden: true, onchange: attempt(async () => {
        const file = picker.files[0]
        picker.value = ''
        if (!file) return
        const path = `.informer/preview-${{ logo: 'logo', logoDark: 'logo-dark', icon: 'icon' }[key]}.${file.name.split('.').at(-1).toLowerCase()}`
        held.set(path, { type: file.type, content: await base64(file) })
        set(path)
      }) })
      const set = (path) => { look[key] = path; name.textContent = path || t('Not set'); show() }
      return h('div', { class: 'color-row' }, h('strong', {}, label), name, button(t('Choose file'), () => picker.click()), button(t('Remove'), () => set(''), { class: 'quiet danger' }), picker)
    }

    // The form as a look. Images are not form fields, so they come from `look`.
    const collect = () => {
      const data = Object.fromEntries(new FormData(form))
      const own = {}
      for (const key of COLORS) {
        const fields = [0, 1].map((i) => form.elements[`${key}.${i}`])
        if (fields.some((el) => el.value !== el.dataset.start)) own[key] = fields.map((el) => el.value)
      }
      const parts = PARTS.filter((part) => !form.elements[`show.${part}`].checked)
      return normalizeLook({
        ...data, logo: look.logo, logoDark: look.logoDark, icon: look.icon, colors: own, hide: parts, showName: 'showName' in data,
        logoWidth: Number(data.logoWidth), logoHeight: Number(data.logoHeight), barHeight: Number(data.barHeight),
        documents: { side: data['documents.side'], width: Number(data['documents.width']) }, outline: { side: data['outline.side'], width: Number(data['outline.width']) },
        links: data.links.split('\n').map((line) => /^(.*)\s(\S+)$/.exec(line.trim())).filter(Boolean).map(([, text, url]) => ({ text, url })),
      }, layout)
    }
    // Only what differs from the defaults, so the file stays short and new defaults reach it.
    const compact = (value) => {
      const plain = normalizeLook({}, layout)
      return Object.fromEntries(Object.entries(value).filter(([key, part]) => JSON.stringify(part) !== JSON.stringify(plain[key])))
    }

    async function show() {
      const mine = ++turn
      try {
        const draft = collect()
        checkPages()
        let page = await api('POST', '/api/preview', { look: draft, page: whole.value, home: start.value, other })
        if (mine !== turn) return
        // Images that are not saved yet have no address, so the sample carries them itself.
        for (const [path, { type, content }] of held) page = { html: page.html.replaceAll(imageAddress(path), `data:${type};base64,${content}`), css: page.css.replaceAll(imageAddress(path), `data:${type};base64,${content}`) }
        const dress = () => {
          const { contentDocument: doc, contentWindow: view } = frame
          const sheet = new view.CSSStyleSheet()
          sheet.replaceSync(`${page.css}\n${free.value}\na, button, summary, input { pointer-events: none; }`)
          doc.adoptedStyleSheets = [sheet]
          doc.documentElement.dataset.mode = sampleMode || (draft.mode === 'system' ? document.documentElement.dataset.mode : draft.mode)
        }
        frame.onload = dress
        // Most options only change the style sheet. Loading the page again for those would flicker.
        if (page.html === shown && frame.contentDocument?.readyState === 'complete') dress()
        else frame.srcdoc = shown = page.html
      } catch (error) {
        toast(error.message, 'error')
      }
    }

    const code = (name, label, value) => h('textarea', { class: 'code', name, spellcheck: 'false', rows: 12, 'aria-label': label, value })
    const whole = code('page', t('Every page'), page.content)
    const start = code('home', t('Start page'), home.content)
    const problems = h('div', { role: 'status' })
    function checkPages() {
      const unknown = [...new Set([whole, start].flatMap((el) => unknownSlots(el.value)))]
      problems.replaceChildren(...[
        whole.value.trim() && !slotsOf(whole.value).includes('content') && t`Every page needs ${'{{content}}'}, the document itself. Without it the built-in page is used.`,
        unknown.length && t`Not a part of the page: ${unknown.map((name) => `{{${name}}}`).join(', ')}`,
      ].filter(Boolean).map((text) => h('p', { class: 'notice warn' }, text)))
    }
    const begin = (el) => button(t('Start from the built-in page'), () => {
      if (el.value.trim() && !confirm(t('Replace the HTML in this field?'))) return
      el.value = pageOf(collect())
      show()
    })
    const free = h('textarea', { class: 'code', name: 'css', spellcheck: 'false', rows: 12, 'aria-label': 'CSS', value: css.content, placeholder: ':root { --bar-height: 56px; }\n.bar { }\n.panel-docs { }' })
    const files = [[CSS_FILE, free, css], [PAGE_FILE, whole, page], [HOME_FILE, start, home]]
    const save = attempt(async () => {
      if (!form.reportValidity()) return
      const value = collect()
      const used = [value.logo, value.logoDark, value.icon]
      await commit('main', 'Change the look of the preview', [
        { path: JSON_FILE, content: `${JSON.stringify(compact(value), null, 2)}\n`, base: json.sha },
        ...files.filter(([, el, file]) => el.value !== file.content).map(([path, el, file]) => ({ path, content: el.value, base: file.sha })),
        ...[...held].filter(([path]) => used.includes(path)).map(([path, { content }]) => ({ path, content, encoding: 'base64' })),
      ])
      state.editor = null
      await reload()
      await render()
      toast(t('Preview saved'))
    })

    const part = (title, text, ...body) => h('section', { class: 'setting' }, h('h2', {}, title), text && h('p', {}, text), body)
    const fill = () => {
      const has = (key) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name: `show.${key}`, checked: !look.hide.includes(key) }), NAMES.part[key])
      drawColors(look.scheme, look.colors)
      const panel = (key, label) => [field(label, select(`${key}.side`, NAMES.side, look[key].side, SIDES)), field(t('Width in pixels'), number(`${key}.width`, look[key].width, 160, 460))]
      form.replaceChildren(
        part(t('Logo and name'), t('SVG, PNG, WebP or JPEG. Without a logo here, the one of the workspace is used.'),
          image('logo', t('Logo')), image('logoDark', t('Logo for dark mode')), image('icon', t('Icon of the browser tab')),
          h('div', { class: 'pair' }, field(t('Logo width in pixels'), number('logoWidth', look.logoWidth, 12, 240)), field(t('Logo height in pixels'), number('logoHeight', look.logoHeight, 12, 80)),
            field(t('Name'), h('input', { name: 'name', value: look.name, maxlength: 60, placeholder: state.workspace.name || 'Informer', autocomplete: 'off' }))),
          h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'showName', checked: look.showName }), t('Show the name next to the logo'))),
        part(t('Colors'), t('A color scheme sets all colors. Below, change single ones: light mode on the left, dark mode on the right.'),
          h('div', { class: 'pair' }, field(t('Color scheme'), h('select', { name: 'scheme', onchange: (event) => drawColors(event.target.value, {}) }, Object.keys(SCHEMES).map((key) => h('option', { value: key, selected: key === look.scheme }, NAMES.scheme[key])))),
            field(t('Visitors start in'), select('mode', MODES, look.mode))), colors),
        part(t('Style'), '', h('div', { class: 'pair' }, field(t('Panels and page'), select('style', NAMES.style, look.style, STYLES)), field(t('Corners'), select('corners', NAMES.corners, look.corners, Object.keys(CORNERS))),
          field(t('Font'), select('font', NAMES.font, look.font, ['', ...Object.keys(FONTS)])), field(t('Font of the documents'), select('docFont', { ...NAMES.font, '': t('Same as above') }, look.docFont, ['', ...Object.keys(FONTS)])),
          field(t('Text width'), select('textWidth', NAMES.width, look.textWidth)), field(t('Density'), select('density', NAMES.density, look.density)))),
        part(t('Side panels'), t('A hidden list of documents stays behind the menu button on phones.'), h('div', { class: 'pair' }, panel('documents', t('List of documents')), panel('outline', t('On this page')))),
        part(t('Bars'), '', h('div', { class: 'pair' }, field(t('Top bar'), select('bar', NAMES.bar, look.bar, BARS)), field(t('Height in pixels'), number('barHeight', look.barHeight, 36, 120))),
          field(t('Links in the top bar'), h('textarea', { name: 'links', rows: 3, value: look.links.map((link) => `${link.text} ${link.url}`).join('\n'), placeholder: 'Blog https://example.com/blog' }), t('One per line: the text, a space, the address')),
          field(t('Banner above everything'), h('input', { name: 'banner', value: look.banner, maxlength: 300, autocomplete: 'off' }), t('Empty hides it')),
          field(t('Line below every document'), h('input', { name: 'footer', value: look.footer, maxlength: 300, autocomplete: 'off' }), t('Empty hides it'))),
        part(t('Shown on the page'), '', h('div', { class: 'checks' }, PARTS.map(has))),
        part('HTML', t('Moves, adds or removes any part of the page. Bars and panels then stay where the HTML puts them. Empty keeps the built-in page. Scripts and embedded pages are taken out.'),
          field(t('Every page'), whole), begin(whole),
          field(t('Start page'), start, t('Only for the first document. Empty uses the same as every page.')), begin(start), problems,
          h('details', {}, h('summary', {}, t('Parts you can use')), h('p', {}, [...ELEMENTS, ...WORDS].flatMap((name) => [h('code', {}, `{{${name}}}`), ' '])))),
        part('CSS', t('Loads last, so it wins over everything above. It only changes the preview and the published site.'), free))
      show()
    }

    const first = () => JSON.stringify([compact(collect()), files.map(([, el]) => el.value), held.size])
    fill()
    const original = first()
    state.editor = { dirty: () => first() !== original, save }

    return {
      ...settingsPage('preview',
        h('h1', {}, t('Preview')),
        h('p', {}, t('How the published site looks, and its preview. Nothing changes for others until you save.')),
        broken && h('p', { class: 'notice warn' }, t`${JSON_FILE} is not valid JSON, so the defaults are used. Saving here replaces it.`),
        box,
        h('div', { class: 'inline' }, button(t('Light'), () => { sampleMode = 'light'; show() }), button(t('Dark'), () => { sampleMode = 'dark'; show() }), button(t('Start page'), () => { other = false; show() }), button(t('Document'), () => { other = true; show() }), h('span', { class: 'grow' }),
          button(t('Use the defaults'), () => { look = normalizeLook({}, layout); held.clear(); files.forEach(([, el]) => { el.value = '' }); fill() }, { class: 'quiet' })),
        form),
      actions: [h('a', { class: 'btn', href: '/docs' }, t('Open preview')), button(t('Save'), save, { class: 'primary' })],
    }
  }
}
