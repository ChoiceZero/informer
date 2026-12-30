// Pages about Informer itself, apart from the documents of the workspace.
import { LANGUAGES } from './i18n.js'
import { language, plural, t } from './language.js'
import { reportUrl } from './report.js'
import { axisTop, mostActive, weeksOf } from './statistics.js'
import { MODES, button, field, h, icon, iconButton, time, toast } from './ui.js'

const out = (href, ...content) => h('a', { href, target: '_blank', rel: 'noopener' }, ...content)
const SERVICES = { 'github.com': ['GitHub Sponsors', 'githubsponsors'], 'buymeacoffee.com': ['Buy Me a Coffee', 'buymeacoffee'] }
const support = (url) => {
  const [name, logo] = SERVICES[new URL(url).host]
  return h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, h('span', { class: `service ${logo}` }), name)
}
const page = (title, ...body) => ({ title, body: h('div', { class: 'column' }, body) })

// Columns per week, agents on top of people. Every number is also in the table below it.
function changesChart(changes) {
  const number = new Intl.NumberFormat(language)
  const day = new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric' })
  const locale = new Intl.Locale(navigator.language)
  const weeks = weeksOf(changes, { firstDay: (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1 })
  const top = axisTop(Math.max(...weeks.map((w) => w.people + w.agents)))
  const sum = (key) => weeks.reduce((all, w) => all + w[key], 0)
  const total = [t('Last 12 weeks'), sum('people'), sum('agents')]
  const readout = total.map(() => h('strong'))
  const show = (values) => readout.forEach((el, i) => { el.textContent = i ? number.format(values[i]) : values[i] })
  show(total)
  return h('figure', { class: 'chart' },
    h('figcaption', {}, h('span', { class: 'grow' }, readout[0]), h('span', { class: 'key people' }, t('People'), readout[1]), h('span', { class: 'key agents' }, t('Agents'), readout[2])),
    h('div', { class: 'plot', 'aria-hidden': 'true', onpointerleave: () => show(total) },
      [top, top / 2, 0].map((value) => h('span', { class: 'tick-y', style: { bottom: `${(value / top) * 100}%` } }, number.format(value))),
      weeks.map((w) => h('div', { class: 'week', onpointerenter: () => show([t`Week of ${day.format(w.start)}`, w.people, w.agents]) },
        ['agents', 'people'].map((key) => w[key] > 0 && h('span', { class: key, style: { height: `${(w[key] / top) * 100}%` } })),
        h('small', {}, day.format(w.start))))),
    h('details', {}, h('summary', {}, t('Show as a table')),
      h('table', {},
        h('thead', {}, h('tr', {}, [t('Week of'), t('People'), t('Agents')].map((name) => h('th', { scope: 'col' }, name)))),
        h('tbody', {}, weeks.map((w) => h('tr', {}, h('th', { scope: 'row' }, day.format(w.start)), h('td', {}, number.format(w.people)), h('td', {}, number.format(w.agents))))))))
}

export function createPages({ state, get, attempt, saveWorkspace, setMode, go, renderText, showSection, link, mark }) {
  let facts
  const about = async () => (facts ??= await get('/api/about'))
  const fact = (name, ...value) => h('li', { class: 'row' }, h('span', { class: 'grow dim' }, name), value)

  // A Markdown file in this language, as a page.
  const text = (title, name) => async ({ anchor }) => {
    const response = await fetch(`/help/${name}-${language}.md`)
    if (!response.ok) throw new Error(t('Not found'))
    const article = renderText(await response.text())
    return { title, body: article, ready: () => anchor && showSection(article, anchor) }
  }

  return {
    help: text(t('Help'), 'help'),
    tutorials: text(t('Tutorials'), 'tutorials'),
    privacy: text(t('Privacy'), 'privacy'),

    async statistics() {
      const { documents, words, reviews, changes, stale } = await get('/api/statistics')
      const number = new Intl.NumberFormat(language)
      const total = (value, name) => h('div', {}, h('dt', {}, name), h('dd', {}, number.format(value)))
      const active = mostActive(changes)
      return page(t('Statistics'),
        h('h1', {}, t('Statistics')),
        h('p', {}, t('Counted from the history of main each time you open this page. Informer records nothing else about people.')),
        h('dl', { class: 'totals' }, total(documents, t('Documents')), total(words, t('Words')), total(reviews, t('Open reviews'))),
        h('section', { class: 'setting' }, h('h2', {}, t('Changes per week')),
          changes.length ? changesChart(changes) : h('p', {}, t('Nothing changed on main in the last 90 days'))),
        active.length > 0 && h('section', { class: 'setting' }, h('h2', {}, t('Most active')), h('p', {}, t('Changes on main in the last 90 days')),
          h('ul', { class: 'rows boxed ranking' }, active.slice(0, 8).map((who) => h('li', { class: 'row' }, mark(who), h('strong', { class: 'grow' }, who.author), h('span', { class: 'share', 'aria-hidden': 'true' }, h('span', { style: { width: `${(who.changes / active[0].changes) * 100}%` } })), h('span', { class: 'dim', title: plural(who.changes, '{n} change', '{n} changes') }, number.format(who.changes)))))),
        stale.length > 0 && h('section', { class: 'setting' }, h('h2', {}, t('Documents to refresh')), h('p', {}, t('Unchanged for the longest time')),
          h('ul', { class: 'rows boxed' }, stale.map((doc) => h('li', {}, h('a', { class: 'row', href: link.doc(doc.path, 'main') }, h('strong', {}, doc.title ?? doc.path), h('span', { class: 'dim grow wide-only' }, doc.path), h('span', { class: 'when' }, time(doc.date))))))))
    },

    async changelog() {
      const info = await about()
      const all = out(`${info.repository}/releases`, t('All releases on GitHub'))
      const head = [h('h1', {}, t('Changelog')), h('p', {}, t('What changed in each release of Informer. The notes are in English.'))]
      let releases
      try {
        releases = await get('/api/releases')
      } catch (error) {
        return page(t('Changelog'), head, h('p', { class: 'notice', role: 'alert' }, error.message), h('p', {}, all))
      }
      return page(t('Changelog'), head,
        releases.length ? releases.map((r) => h('section', { class: 'setting release' },
          h('header', { class: 'inline' }, h('h2', {}, r.version), r.version === info.version && h('span', { class: 'tag' }, t('Installed')), r.prerelease && h('span', { class: 'tag' }, t('Prerelease')), h('span', { class: 'when' }, time(r.date))),
          renderText(r.notes))) : h('p', { class: 'notice' }, t('There are no releases yet')),
        h('p', { class: 'setting' }, all))
    },

    async about() {
      const info = await about()
      const result = h('p', { class: 'dim', role: 'status' })
      const check = attempt(async () => {
        result.textContent = t('Checking')
        try {
          state.update = await get('/api/update', { now: 1 })
        } catch (error) {
          result.textContent = ''
          throw error
        }
        result.replaceChildren(...state.update ? [t`Version ${state.update.version} is available`, ' ', out(state.update.url, t('Open the release'))] : [t('You have the latest version')])
      })
      return page(t('About Informer'),
        h('img', { class: 'about-icon', src: '/icon.svg', alt: '', width: 48, height: 48 }),
        h('h1', {}, 'Informer'),
        h('p', {}, t('Self-hosted documentation where agents propose changes and people approve them')),
        h('ul', { class: 'rows boxed facts' },
          fact(t('Version'), h('code', {}, info.version), iconButton('copy', t`Copy ${t('Version')}`, attempt(async () => { await navigator.clipboard.writeText(info.version); toast(t('Copied')) }))),
          fact(t('Developer'), out(info.developer.url, info.developer.name)),
          fact(t('Website'), out(info.website, new URL(info.website).host)),
          fact(t('Source code'), out(info.repository, 'GitHub')),
          fact(t('License'), out(`${info.repository}/blob/main/LICENSE`, info.license)),
          fact(h('a', { href: '#/changelog' }, t('Changelog'))),
          fact(h('a', { href: '#/privacy' }, t('Privacy'))),
          fact(h('a', { href: '#/licenses' }, t('Open source licenses')))),
        h('div', { class: 'inline' }, button(t('Check for updates'), check), h('a', { class: 'btn', href: reportUrl(info), target: '_blank', rel: 'noopener' }, t('Report a bug'))),
        result,
        h('p', { class: 'dim' }, t('Opens a public GitHub issue with your version and browser filled in. You read it before you send it.')),
        h('section', { class: 'setting' }, h('h2', {}, t('Support Informer')), h('p', {}, t('Informer is free. If it helps you, you can help pay for the work on it.')), h('div', { class: 'inline' }, info.funding.map(support))),
        h('p', { class: 'dim made' }, t`Made with ${'❤️'} by ${info.developer.name}`.split('❤️').flatMap((text, i) => [i > 0 && h('span', { role: 'img', 'aria-label': t('love') }, '❤️'), text])))
    },

    // A new workspace opens here until someone finishes or skips it: its workspace.json starts with "setup": true.
    setup() {
      const pick = (name, options, value) => h('select', { name }, Object.entries(options).map(([id, label]) => h('option', { value: id, selected: id === value }, label)))
      const finish = async (patch) => {
        await saveWorkspace({ ...patch, setup: undefined }, 'Set up the workspace')
        go('#/')
      }
      return page(t('Set up Informer'), h('form', {
        class: 'setup',
        onsubmit: attempt(async (event) => {
          event.preventDefault()
          const data = Object.fromEntries(new FormData(event.target))
          setMode(data.mode)
          localStorage.setItem('informer.language', data.language)
          await finish({ name: data.name.trim(), language: data.language })
          if (data.language !== language) location.reload()
        }),
      },
      h('h1', {}, t('Set up Informer')),
      h('p', {}, t('Everything here can be changed later in Settings.')),
      field(t('Workspace name'), h('input', { name: 'name', required: true, maxlength: 60, value: state.workspace.name ?? 'Informer', autocomplete: 'off' }), t('Shown to everyone, for example your team or product')),
      field(t('Language'), pick('language', LANGUAGES, language), t('For you, and for the published site if you turn it on')),
      field(t('Colors'), pick('mode', MODES, document.documentElement.dataset.mode), t('Only in this browser')),
      h('div', { class: 'inline end' }, button(t('Skip'), attempt(() => finish({}))), h('button', { class: 'btn primary' }, t('Start')))))
    },

    async licenses() {
      const list = await get('/api/licenses')
      return page(t('Open source licenses'),
        h('h1', {}, t('Open source licenses')),
        h('p', {}, t('Informer is built with these packages. Their license texts are in English.')),
        h('ul', { class: 'rows boxed licenses' }, list.map((item) => h('li', {}, h('details', {}, h('summary', { class: 'row' }, icon('chevron'), h('strong', { class: 'grow' }, item.name), h('span', { class: 'dim' }, item.license), h('code', { class: 'dim wide-only' }, item.version)), h('pre', {}, item.text))))))
    },
  }
}
