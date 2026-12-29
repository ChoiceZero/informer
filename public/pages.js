// Pages about Informer itself, apart from the documents of the workspace.
import { t } from './language.js'
import { reportUrl } from './report.js'
import { h, iconButton, toast } from './ui.js'

const out = (href, ...content) => h('a', { href, target: '_blank', rel: 'noopener' }, ...content)
const SERVICES = { 'github.com': ['GitHub Sponsors', 'githubsponsors'], 'buymeacoffee.com': ['Buy Me a Coffee', 'buymeacoffee'] }
const support = (url) => {
  const [name, logo] = SERVICES[new URL(url).host]
  return h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, h('span', { class: `service ${logo}` }), name)
}
const page = (title, ...body) => ({ title, body: h('div', { class: 'column' }, body) })

export function createPages({ get, attempt }) {
  let facts
  const about = async () => (facts ??= await get('/api/about'))
  const fact = (name, ...value) => h('li', { class: 'row' }, h('span', { class: 'grow dim' }, name), value)

  return {
    async about() {
      const info = await about()
      return page(t('About Informer'),
        h('img', { class: 'about-icon', src: '/icon.svg', alt: '', width: 48, height: 48 }),
        h('h1', {}, 'Informer'),
        h('p', {}, t('Self-hosted documentation where agents propose changes and people approve them')),
        h('ul', { class: 'rows boxed facts' },
          fact(t('Version'), h('code', {}, info.version), iconButton('copy', t`Copy ${t('Version')}`, attempt(async () => { await navigator.clipboard.writeText(info.version); toast(t('Copied')) }))),
          fact(t('Developer'), out(info.developer.url, info.developer.name)),
          fact(t('Website'), out(info.website, new URL(info.website).host)),
          fact(t('Source code'), out(info.repository, 'GitHub')),
          fact(t('License'), out(`${info.repository}/blob/main/LICENSE`, info.license))),
        h('div', { class: 'inline' }, h('a', { class: 'btn', href: reportUrl(info), target: '_blank', rel: 'noopener' }, t('Report a bug'))),
        h('p', { class: 'dim' }, t('Opens a public GitHub issue with your version and browser filled in. You read it before you send it.')),
        h('section', { class: 'setting' }, h('h2', {}, t('Support Informer')), h('p', {}, t('Informer is free. If it helps you, you can help pay for the work on it.')), h('div', { class: 'inline' }, info.funding.map(support))))
    },
  }
}
