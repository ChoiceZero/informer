// Settings, Security: who may do what, and how people sign in. Only admins open it, and the server checks every change.
import { t } from './language.js'
import { ROLES } from './roles.js'
import { button, dialog, field, h, iconButton, toast } from './ui.js'

export const ROLE_NAMES = { viewer: t('Viewer'), contributor: t('Contributor'), editor: t('Editor'), admin: t('Admin') }
const ABOUT = {
  viewer: t('Reads every document, review and version'),
  contributor: t('Suggests changes, which go to Reviews, and comments'),
  editor: t('Commits to main, merges reviews and changes every branch'),
  admin: t('Does all of that, and manages settings, collaborators and agents'),
}

export function createSecurity({ state, get, api, attempt, render, settingsPage }) {
  const roles = (props, chosen) => h('select', props, ROLES.map((role) => h('option', { value: role, selected: role === chosen }, ROLE_NAMES[role])))
  const save = (patch) => attempt(async () => {
    await api('POST', '/api/methods', patch)
    await render()
    toast(t('Settings saved'))
  })
  const copy = (text) => attempt(async () => { await navigator.clipboard.writeText(text); toast(t('Copied')) })

  return async function security() {
    if (!state.password) return settingsPage('security', h('h1', {}, t('Security')), h('p', {}, t('This server has no password, so it only answers this machine, and whoever opens it is an admin. Set INFORMER_PASSWORD on the server to add collaborators.')))
    const { people, methods: { accounts, github, shared } } = await get('/api/people')
    // Shown once: the server only keeps a fingerprint of the link.
    const showLink = async ({ name, token }) => {
      await render()
      const address = `${location.origin}/#/join/${token}`
      document.querySelector('.new-link').replaceChildren(h('div', { class: 'snippet' },
        h('div', { class: 'snippet-head' }, h('span', { class: 'grow' }, t`Send this link to ${name}`), iconButton('copy', t('Copy'), copy(address))), h('pre', {}, address)),
      h('p', { class: 'dim' }, t('It lets them choose a password. It works once, for one week, and is not shown again.')))
    }

    const status = (p) => ({ github: github.on ? `GitHub: ${p.github}` : t('GitHub sign-in is off'), active: accounts ? t('Has a password') : t('Personal passwords are off'), invited: t('Invited'), expired: t('The link ran out') })[p.status]
    const row = (p) => h('li', { class: 'row person' }, h('strong', {}, p.name), h('span', { class: 'dim grow' }, status(p)),
      roles({ 'aria-label': t`Role of ${p.name}`, onchange: attempt(async (event) => {
        try { await api('POST', '/api/people/role', { id: p.id, role: event.target.value }) } finally { await render() }
        toast(t('Role saved'))
      }) }, p.role),
      !p.github && accounts && button(t('New link'), attempt(async () => showLink(await api('POST', '/api/people/invite', { id: p.id }))), { class: 'quiet', title: t('For a forgotten password. The current one keeps working until a new one is chosen.') }),
      button(t('Remove'), () => dialog({
        title: t`Remove ${p.name}?`, action: t('Remove'), danger: true, body: h('p', {}, t('They are signed out now and cannot sign in again. Their changes, branches and comments stay.')),
        submit: async () => { await api('DELETE', `/api/people?id=${p.id}`); await render() },
      }), { class: 'quiet danger' }))

    const add = attempt(async (event) => {
      event.preventDefault()
      const invited = await api('POST', '/api/people', Object.fromEntries(new FormData(event.target)))
      if (invited.token) return showLink(invited)
      await render()
      toast(t`${invited.name} can sign in with GitHub now`)
    })
    const check = (label, props) => h('label', { class: 'check' }, h('input', { type: 'checkbox', ...props }), label)
    const callback = `${location.origin}/auth/github/callback`
    const sharedRole = (role) => field(ROLE_NAMES[role], h('input', { name: role, type: 'password', minlength: 12, autocomplete: 'new-password', placeholder: shared[role] ? t('Set. Type to replace it.') : t('Not set') }))

    return settingsPage('security',
      h('h1', {}, t('Security')),
      h('p', {}, t('Who may change the documents, and how they sign in')),
      h('section', { class: 'setting' }, h('h2', {}, t('Collaborators')),
        people.length ? h('ul', { class: 'rows boxed' }, people.map(row)) : h('p', {}, t('Nobody yet. Until you add someone, only the server password opens this workspace.')),
        h('form', { class: 'inline new-person', onsubmit: add },
          h('input', { name: 'name', required: true, maxlength: 60, placeholder: t('Name'), 'aria-label': t('Name'), autocomplete: 'off' }),
          github.on && h('input', { name: 'github', required: !accounts, maxlength: 40, placeholder: accounts ? t('GitHub name, optional') : t('GitHub name'), 'aria-label': t('GitHub name'), autocomplete: 'off' }),
          roles({ name: 'role', 'aria-label': t('Role') }, 'contributor'), h('button', { class: 'btn primary' }, t('Add collaborator'))),
        h('div', { class: 'new-link', 'aria-live': 'polite' })),
      h('section', { class: 'setting' }, h('h2', {}, t('Roles')), h('p', {}, t('A new role counts from the next click, without signing in again.')),
        h('ul', { class: 'rows boxed' }, ROLES.map((role) => h('li', { class: 'row role' }, h('strong', {}, ROLE_NAMES[role]), h('span', { class: 'grow' }, ABOUT[role]))))),
      h('section', { class: 'setting' }, h('h2', {}, t('Server password')), h('p', {}, t('INFORMER_PASSWORD always signs in as an admin, so you cannot lock yourself out. Share it only with admins.'))),
      h('section', { class: 'setting' }, h('h2', {}, t('Personal passwords')), h('p', {}, t('Collaborators choose their own password with the link you send them.')),
        h('div', { class: 'inline' }, check(t('Let collaborators sign in with a personal password'), { checked: accounts, onchange: (event) => save({ accounts: event.target.checked })() }))),
      h('section', { class: 'setting' }, h('h2', {}, 'GitHub'), h('p', {}, t('Collaborators you added with a GitHub name sign in there. Create an OAuth app on GitHub with this callback address:')),
        h('div', { class: 'snippet' }, h('div', { class: 'snippet-head' }, h('code', { class: 'grow' }, callback), iconButton('copy', t('Copy'), copy(callback)))),
        h('form', { onsubmit: (event) => { event.preventDefault(); const { on, clientId, clientSecret } = event.target; save({ github: { on: on.checked, clientId: clientId.value, clientSecret: clientSecret.value } })() } },
          field(t('Client ID'), h('input', { name: 'clientId', value: github.clientId, autocomplete: 'off' })),
          field(t('Client secret'), h('input', { name: 'clientSecret', type: 'password', autocomplete: 'new-password', placeholder: github.ready ? t('Set. Type to replace it.') : t('Not set') })),
          h('div', { class: 'inline' }, check(t('Let collaborators sign in with GitHub'), { name: 'on', checked: github.on }), h('button', { class: 'btn' }, t('Save'))))),
      h('section', { class: 'setting' }, h('h2', {}, t('Shared passwords')), h('p', {}, t('One password per role, for people who are not on the list. Nobody checks the name they type, so they can sign changes with any free name and change branches started under it.')),
        h('form', { onsubmit: (event) => { event.preventDefault(); const { on, ...data } = Object.fromEntries(new FormData(event.target)); save({ shared: { ...data, on: Boolean(on) } })() } },
          ['viewer', 'contributor', 'editor'].map(sharedRole),
          h('div', { class: 'inline' }, check(t('Let people sign in with a shared password'), { name: 'on', checked: shared.on }),
            ['viewer', 'contributor', 'editor'].filter((role) => shared[role]).map((role) => button(t`Remove for ${ROLE_NAMES[role]}`, save({ shared: { on: shared.on, [role]: null } }), { class: 'quiet danger' })),
            h('button', { class: 'btn' }, t('Save'))))))
  }
}
