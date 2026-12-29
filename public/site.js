// Extras for the published site. Every page is readable without this file.
import { copy, enhance } from './enhance.js'

const article = document.querySelector('article.doc')
if (article) enhance(article, (id) => `#${encodeURIComponent(id)}`)

document.querySelector('.nav-toggle')?.addEventListener('click', () => document.body.classList.toggle('nav-open'))

document.querySelector('.mode-toggle')?.addEventListener('click', () => {
  const root = document.documentElement
  const dark = root.dataset.mode === 'dark' || (root.dataset.mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  root.dataset.mode = dark ? 'light' : 'dark'
  localStorage.setItem('informer.mode', root.dataset.mode)
  if (document.querySelector('[data-block="diagram"]')) location.reload() // drawings are made for one mode
})

document.querySelector('.copy-page')?.addEventListener('click', (event) => {
  event.preventDefault()
  copy(event.currentTarget, async () => (await fetch(event.target.href)).text())
})

addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.target.closest('input, textarea')) return
  const field = [...document.querySelectorAll('.site-search input')].find((input) => input.offsetParent)
  if (!field) return
  event.preventDefault()
  field.focus()
})
