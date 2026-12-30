// Settings, Sidebar: colors, sizes and entries of the sidebar. The real sidebar next to the form shows every change at once.
import { t } from './language.js'
import { ACTIVE, FONTS, ITEMS, SIDEBAR_COLORS, SIDEBAR_SIZES, normalizeSidebar, parseLinks, sidebarCss } from './look.js'
import { MODES, button, colorOf, field, h, icon, iconButton, toast, whileStill } from './ui.js'

const NAMES = {
  color: { background: t('Background'), text: t('Text'), strong: t('Name and text under the pointer'), icon: t('Icons'), hover: t('Entry under the pointer'), selected: t('Current entry'), selectedText: t('Text of the current entry'), line: t('Lines') },
  size: { rowHeight: t('Row height'), textSize: t('Text size'), gap: t('Space between rows'), corners: t('Corners'), indent: t('Indent of folders'), padding: t('Space around') },
  active: { fill: t('Filled'), line: t('Line at the side'), text: t('Colored text') },
  font: { '': t('Font of the workspace'), geist: 'Geist', system: t('Font of the device'), serif: t('Serif'), mono: t('Monospace') },
}
export const ENTRIES = { search: t('Search'), reviews: t('Reviews'), tree: t('Version tree'), preview: t('Preview'), settings: t('Settings'), links: t('Own links'), documents: t('Documents') }
const TOKENS = { background: '--panel', text: '--text-2', strong: '--text', icon: '--icon, var(--text-3)', hover: '--hover', selected: '--selected', selectedText: '--text', line: '--border' }
const PROPERTIES = { rowHeight: '--row', textSize: '--text-sm', gap: '--row-gap', corners: '--radius', indent: '--indent', padding: '--panel-padding' }

export function createSidebarSettings({ state, get, attempt, saveWorkspace, refreshTheme, showTheme, redrawSidebar, render, settingsPage }) {
  return async function sidebar() {
    const theme = await get('/api/file', { path: '.informer/theme.css' }).then((file) => file.content, (error) => { if (error.status === 404) return ''; throw error })
    const saved = JSON.stringify(normalizeSidebar(state.workspace.sidebar))
    let draft = JSON.parse(saved)
    const body = h('div')

    const panel = () => document.querySelector('.panel-docs') ?? document.body
    const apply = () => {
      draft = normalizeSidebar(draft)
      state.sidebarDraft = JSON.stringify(draft) === saved ? null : draft
      showTheme(`${sidebarCss(draft)}${theme}`)
      redrawSidebar()
      follow()
    }
    const set = (key, value) => { draft = { ...draft, [key]: value }; apply() }

    // Fields without a value of their own show what the sidebar has now, which other fields can change.
    let following = []
    const follow = () => following.forEach((run) => run())

    const color = (key) => {
      const inputs = ['light', 'dark'].map((mode) => h('input', { type: 'color', 'aria-label': `${NAMES.color[key]}: ${MODES[mode]}`, title: MODES[mode], oninput: () => set('colors', { ...draft.colors, [key]: inputs.map((input) => input.value) }) }))
      const reset = button(t('Reset'), () => { const { [key]: _, ...rest } = draft.colors; set('colors', rest) }, { class: 'quiet', 'aria-label': t`Reset: ${NAMES.color[key]}` })
      following.push(() => {
        const own = draft.colors?.[key]
        reset.style.visibility = own ? '' : 'hidden'
        inputs.forEach((input, i) => { if (document.activeElement !== input || !own) input.value = own?.[i] ?? colorOf(TOKENS[key], ['light', 'dark'][i], panel()) })
      })
      return h('div', { class: 'color-row' }, h('span', {}, NAMES.color[key]), reset, inputs)
    }
    const size = (key) => {
      const [min, max] = SIDEBAR_SIZES[key]
      const input = h('input', { type: 'number', min, max, value: draft[key] ?? '', onchange: () => { set(key, input.value === '' ? undefined : Number(input.value)); input.value = draft[key] ?? '' } })
      following.push(() => { input.placeholder = parseFloat(getComputedStyle(panel()).getPropertyValue(PROPERTIES[key])) || 0 })
      return field(NAMES.size[key], input)
    }
    const select = (label, key, names, value = draft[key] ?? '') => field(label, h('select', { onchange: (event) => set(key, event.target.value || undefined) }, Object.entries(names).map(([id, name]) => h('option', { value: id, selected: id === value }, name))))
    const toggle = (label, key) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: draft[key] !== false, onchange: (event) => set(key, event.target.checked ? undefined : false) }), label)

    // Entries that are off go to the end of the list, where they can be turned on again.
    const entries = h('ul', { class: 'sidebar-items' })
    const drawEntries = (focus) => {
      const on = draft.items ?? ITEMS
      const all = [...on, ...ITEMS.filter((item) => !on.includes(item))]
      const change = (items, label) => { set('items', items); drawEntries(label) }
      const step = (item, by) => { const next = on.filter((other) => other !== item); next.splice(on.indexOf(item) + by, 0, item); return next }
      entries.replaceChildren(...all.map((item) => h('li', {},
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: on.includes(item), disabled: ['settings', 'documents'].includes(item), onchange: (event) => change(event.target.checked ? [...on, item] : on.filter((other) => other !== item)) }), ENTRIES[item]),
        iconButton('up', t`Move up: ${ENTRIES[item]}`, () => change(step(item, -1), t`Move up: ${ENTRIES[item]}`), { disabled: on.indexOf(item) < 1 }),
        iconButton('down', t`Move down: ${ENTRIES[item]}`, () => change(step(item, 1), t`Move down: ${ENTRIES[item]}`), { disabled: !on.includes(item) || item === on.at(-1) }))))
      if (focus) entries.querySelector(`[aria-label="${CSS.escape(focus)}"]`)?.focus()
    }

    const part = (title, text, ...inside) => h('section', { class: 'setting' }, h('h2', {}, title), text && h('p', {}, text), inside)
    const fill = () => {
      following = []
      body.replaceChildren(
        part(t('Colors'), t('Light mode on the left, dark mode on the right. With a background of its own, the rest changes to what can be read on it.'), SIDEBAR_COLORS.map(color)),
        part(t('Style'), t('In pixels. Empty follows the workspace.'),
          h('div', { class: 'pair' }, Object.keys(SIDEBAR_SIZES).map(size), select(t('Font'), 'font', NAMES.font), select(t('Current entry'), 'active', NAMES.active, draft.active ?? ACTIVE[0]),
            select(t('Folders start'), 'folders', { open: t('Open'), closed: t('Closed') }, draft.folders ?? 'open')),
          h('div', { class: 'checks' }, toggle(t('Icons'), 'icons'), toggle(t('Lines beside folders'), 'lines'))),
        part(t('Entries'), t('Settings and documents always stay, so nobody gets stuck.'), entries,
          field(t('Title of the documents'), h('input', { value: draft.title ?? '', maxlength: 60, placeholder: t('Documents'), autocomplete: 'off', oninput: (event) => set('title', event.target.value) })),
          field(t('Own links'), h('textarea', { rows: 3, value: (draft.links ?? []).map(({ text, url }) => `${text} ${url}`).join('\n'), placeholder: 'Roadmap https://example.com/roadmap', oninput: (event) => set('links', parseLinks(event.target.value)) }), t('One per line: the text, a space, the address'))))
      drawEntries()
    }
    fill()
    // The page is not in the document yet, and the sidebar next to it may be drawn again with it.
    setTimeout(follow)

    const save = attempt(async () => {
      await whileStill(() => saveWorkspace((now) => {
        if (JSON.stringify(normalizeSidebar(now.sidebar)) !== saved) throw new Error(t`Someone else saved "${t('Sidebar')}" first`)
        return { sidebar: Object.keys(draft).length ? draft : undefined }
      }, 'Change the sidebar'))
      if (state.editor !== editor) return // someone went on to another page meanwhile
      state.editor = null
      state.sidebarDraft = null
      refreshTheme()
      await render()
      toast(t('Sidebar saved for everyone'))
    })
    const editor = { dirty: () => Boolean(state.sidebarDraft), save }

    return {
      editor,
      ...settingsPage('sidebar',
        h('h1', {}, t('Sidebar')),
        h('p', {}, t('You see changes in the sidebar at once. They apply to everyone when you save. The published site takes over colors, sizes, icons and folders, but not entries, title or links.')),
        body,
        h('div', { class: 'inline end' }, button(t('Use the defaults'), () => { draft = {}; fill(); apply() }))),
      actions: [button(t('Save'), save, { class: 'primary' })],
    }
  }
}
