// Small DOM helpers: elements, icons, menus, dialogs, toasts.
import { language, t } from './language.js'

const SVG = 'http://www.w3.org/2000/svg'

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag)
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value)
    else if (key === 'style') for (const [k, v] of Object.entries(value)) el.style.setProperty(k, v)
    else if (key === 'value') el.value = value
    else el.setAttribute(key, value === true ? '' : value)
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false))
  return el
}

export function s(tag, props = {}, ...children) {
  const el = document.createElementNS(SVG, tag)
  for (const [key, value] of Object.entries(props)) el.setAttribute(key, value)
  el.append(...children)
  return el
}

export const ICONS = {
  search: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM10.6 10.6 14 14',
  plus: 'M8 3v10M3 8h10',
  doc: 'M4 2h5l3 3v9H4ZM9 2v3h3M6 8h4M6 10.5h4',
  review: 'M4.5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4.5 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM11.5 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4.5 5.5v5M11.5 10.5V6a2 2 0 0 0-2-2H8M9.5 2.5 8 4l1.5 1.5',
  branch: 'M4.5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4.5 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM11.5 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4.5 5.5v5M11.5 6.5c0 2.5-7 1-7 4',
  settings: 'M2 4.5h6M11 4.5h3M2 11.5h3M8 11.5h6M9.5 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM6.5 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  edit: 'M3 13l.6-2.8L10.8 3l2.2 2.2-7.2 7.2Z',
  more: 'M3.5 8h.01M8 8h.01M12.5 8h.01',
  chevron: 'M6 4l4 4-4 4',
  up: 'M4.5 9.5 8 6l3.5 3.5',
  down: 'M4.5 6.5 8 10l3.5-3.5',
  left: 'M2.5 3h11v10h-11ZM6 3v10',
  right: 'M2.5 3h11v10h-11ZM10 3v10',
  eye: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8ZM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  check: 'M3.5 8.5 6.5 11.5 12.5 5',
  copy: 'M5.5 5.5h7.5v7.5H5.5ZM3 10.5V3h7.5',
  mode: 'M8 2.5a5.5 5.5 0 1 0 0 11ZM8 2.5a5.5 5.5 0 0 1 0 11',
  help: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM6.2 6.3a1.8 1.8 0 1 1 2.6 1.6c-.5.3-.8.6-.8 1.2M8 11.3v.1',
  book: 'M8 4.2C6.8 3.2 5 3 2.5 3v9.5c2.5 0 4.3.2 5.5 1.2 1.2-1 3-1.2 5.5-1.2V3C11 3 9.2 3.2 8 4.2ZM8 4.2v9.5',
  info: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12ZM8 7.5V11M8 5.2v.1',
  chart: 'M2.5 13.5h11M4.5 11V8M8 11V3M11.5 11V6',
  link: 'M6.5 9.5 9.5 6.5M7 4.5l1.3-1.3a3 3 0 0 1 4.3 4.3L11.5 9M9 11.5l-1.3 1.3a3 3 0 0 1-4.3-4.3L4.5 7',
  swatch: 'M8 2.5c2 2.5 4 4.5 4 7a4 4 0 0 1-8 0c0-2.5 2-4.5 4-7Z',
}
export const icon = (name) => s('svg', { viewBox: '0 0 16 16', class: 'icon', 'aria-hidden': 'true' }, s('path', { d: ICONS[name] }))

export const button = (label, onclick, props = {}) => {
  const { icon: name, class: cls = '', ...rest } = props
  return h('button', { type: 'button', class: `btn ${cls}`, onclick, ...rest }, name && icon(name), label)
}
export const iconButton = (name, label, onclick, props = {}) => h('button', { type: 'button', class: 'icon-btn', 'aria-label': label, title: label, onclick, ...props }, icon(name))

// Holds the page still while its form is saved, so nothing typed meanwhile gets lost when it is drawn again.
export async function whileStill(save) {
  const page = document.querySelector('.page')
  page.inert = true
  try { return await save() } finally { page.inert = false }
}

let toastTimer
export function toast(text, kind = 'ok') {
  const el = document.getElementById('toast')
  el.textContent = text
  el.className = `show ${kind}`
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.className = '' }, kind === 'error' ? 7000 : 3000)
}

// items: { label, run, icon?, checked?, danger?, disabled? } or null for a divider
export function menu(anchor, items) {
  document.querySelector('.menu')?.remove()
  const close = (refocus) => {
    el.remove()
    removeEventListener('pointerdown', outside, true)
    anchor.setAttribute('aria-expanded', 'false')
    if (refocus) anchor.focus()
  }
  const outside = (event) => {
    if (!el.isConnected || (!el.contains(event.target) && !anchor.contains(event.target))) close()
  }
  const el = h('div', {
    class: 'menu', role: 'menu',
    onkeydown: (event) => {
      const all = [...el.querySelectorAll('button:not(:disabled)')]
      const at = all.indexOf(document.activeElement)
      if (event.key === 'Escape' || event.key === 'Tab') close(true)
      else if (event.key === 'ArrowDown') all[(at + 1) % all.length].focus()
      else if (event.key === 'ArrowUp') all[(at - 1 + all.length) % all.length].focus()
      else return
      event.preventDefault()
      event.stopPropagation()
    },
  }, items.map((item) => item
    ? h('button', { type: 'button', role: 'menuitem', class: item.danger ? 'danger' : '', disabled: item.disabled, onclick: () => { close(true); item.run() } },
        item.checked !== undefined ? h('span', { class: 'tick' }, item.checked && icon('check')) : item.icon && icon(item.icon), h('span', { class: 'grow' }, item.label))
    : h('hr')))
  document.body.append(el)
  const box = anchor.getBoundingClientRect()
  el.style.left = `${Math.max(8, Math.min(box.left, innerWidth - el.offsetWidth - 8))}px`
  el.style.top = `${box.bottom + 4 + el.offsetHeight > innerHeight ? Math.max(8, box.top - el.offsetHeight - 4) : box.bottom + 4}px`
  anchor.setAttribute('aria-expanded', 'true')
  addEventListener('pointerdown', outside, true)
  el.querySelector('button:not(:disabled)')?.focus()
}

// Opens a form dialog. `submit(data)` may throw; the message is shown and the dialog stays open.
export function dialog({ title, body = [], action, danger, submit }) {
  const error = h('p', { class: 'form-error', role: 'alert' })
  const go = h('button', { class: `btn ${danger ? 'danger' : 'primary'}` }, action)
  const el = h('dialog', { 'aria-label': title, onclose: () => el.remove() },
    h('form', {
      onsubmit: async (event) => {
        event.preventDefault()
        go.disabled = true
        error.textContent = ''
        try {
          await submit(Object.fromEntries(new FormData(event.target)))
          el.close()
        } catch (problem) {
          error.textContent = problem.message
        }
        go.disabled = false
      },
    }, h('h2', {}, title), body, error, h('div', { class: 'dialog-actions' }, button(t('Cancel'), () => el.close()), go)))
  document.body.append(el)
  el.showModal()
  return el
}

export const MODES = { system: t('Match system'), light: t('Light'), dark: t('Dark') }

export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', {}, label), control, hint && h('small', {}, hint))

const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'narrow' })
export function time(seconds) {
  const age = seconds - Date.now() / 1000
  const [size, unit] = [[86400, 'day'], [3600, 'hour'], [60, 'minute']].find(([n]) => -age >= n) ?? [60, 'minute']
  const date = new Date(seconds * 1000)
  const text = -age < 60 ? t('now') : -age > 86400 * 14 ? date.toLocaleDateString(language, { month: 'short', day: 'numeric', year: 'numeric' }) : relative.format(Math.round(age / size), unit)
  return h('time', { datetime: date.toISOString(), title: date.toLocaleString(language) }, text)
}

// What a variable is in light or in dark mode, as #rrggbb, for a color field.
export function colorOf(token, mode, place = document.body) {
  const probe = h('span', { style: { 'color-scheme': mode, color: `var(${token})`, background: 'var(--panel)', display: 'none' } })
  place.append(probe)
  const canvas = h('canvas', { width: 1, height: 1 }).getContext('2d')
  // Lines are see-through, so they are painted on what is behind them.
  for (const layer of ['backgroundColor', 'color']) {
    canvas.fillStyle = getComputedStyle(probe)[layer]
    canvas.fillRect(0, 0, 1, 1)
  }
  probe.remove()
  return `#${[...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('')}`
}
