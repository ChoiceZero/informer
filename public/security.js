// Settings, Security: who may do what, and how people sign in. Only admins open it, and the server checks every change.
import { t } from './language.js'
import { PROVIDERS } from './providers.js'
import { ROLES } from './roles.js'
import { button, dialog, field, h, icon, iconButton, toast } from './ui.js'

export const ROLE_NAMES = { viewer: t('Viewer'), contributor: t('Contributor'), editor: t('Editor'), admin: t('Admin') }
const ABOUT = {
  viewer: t('Reads every document, review and version'),
  contributor: t('Suggests changes, which go to Reviews. Also comments, and connects agents.'),
  editor: t('Commits to main, merges reviews and changes every branch'),
  admin: t('Does all of that, and manages settings, collaborators and agents'),
}

export function createSecurity({ state, get, api, attempt, render: draw, settingsPage }) {
  // Whoever went on to an editor meanwhile keeps what they typed there. This page has no editor of its own.
  const render = async () => { if (!state.editor?.dirty()) await draw() }
  const roles = (props, chosen) => h('select', props, ROLES.map((role) => h('option', { value: role, selected: role === chosen }, ROLE_NAMES[role])))
  const save = (patch) => attempt(async () => {
    await api('POST', '/api/methods', patch)
    await render()
    toast(t('Settings saved'))
  })
  const copy = (text) => attempt(async () => { await navigator.clipboard.writeText(text); toast(t('Copied')) })

  return async function security() {
    if (!state.password) return settingsPage('security', h('h1', {}, t('Security')), h('p', {}, t('This server has no password, so it only answers this machine, and whoever opens it is an admin. Set INFORMER_PASSWORD on the server to add collaborators.')))
    const { people, methods: { accounts, providers, shared } } = await get('/api/people')
    // Shown once: the server only keeps a fingerprint of the link.
    const showLink = async ({ name, token }) => {
      await render()
      const address = `${location.origin}/#/join/${token}`
      document.querySelector('.new-link').replaceChildren(h('div', { class: 'snippet' },
        h('div', { class: 'snippet-head' }, h('span', { class: 'grow' }, t`Send this link to ${name}`), iconButton('copy', t('Copy'), copy(address))), h('pre', {}, address)),
      h('p', { class: 'dim' }, t('It lets them choose how to sign in. It works once, for one week, and is not shown again.')))
    }

    const nameOf = (id) => (id === 'oidc' && providers.oidc.name) || PROVIDERS[id].name
    const canInvite = accounts || Object.values(providers).some((p) => p.on)
    // The ways that work now. A name on GitHub counts before its first use too.
    const status = (p) => {
      const ways = [p.password && accounts && t('Password'), ...Object.keys(PROVIDERS).filter((id) => providers[id].on && (p.links.includes(id) || (id === 'github' && p.github))).map(nameOf)].filter(Boolean)
      if (ways.length) return ways.join(', ')
      if (p.invited) return t('Invited')
      return p.password || p.links.length || p.github ? t('Cannot sign in, because that way is off') : t('The link ran out')
    }
    const row = (p) => h('li', { class: 'row person' }, h('strong', {}, p.name), h('span', { class: 'dim grow' }, status(p)),
      roles({ 'aria-label': t`Role of ${p.name}`, onchange: attempt(async (event) => {
        try { await api('POST', '/api/people/role', { id: p.id, role: event.target.value }) } finally { await render() }
        toast(t('Role saved'))
      }) }, p.role),
      canInvite && button(t('New link'), attempt(async () => showLink(await api('POST', '/api/people/invite', { id: p.id }))), { class: 'quiet', title: t('For a forgotten password or another account. What works now keeps working until they use the link.') }),
      button(t('Remove'), () => dialog({
        title: t`Remove ${p.name}?`, action: t('Remove'), danger: true, body: h('p', {}, t('They are signed out now and cannot sign in again. Their agents stop too. Their changes, branches and comments stay.')),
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
    const sharedRole = (role) => field(ROLE_NAMES[role], h('input', { name: role, type: 'password', minlength: 12, autocomplete: 'new-password', placeholder: shared[role] ? t('Set. Type to replace it.') : t('Not set') }))

    const provider = (id) => {
      const now = providers[id]
      const callback = `${location.origin}/auth/${id}/callback`
      const input = (name, props) => h('input', { name, autocomplete: 'off', value: now[name] ?? '', ...props })
      const send = async (event) => {
        event.preventDefault()
        const { on, ...data } = Object.fromEntries(new FormData(event.target))
        await save({ providers: { [id]: { ...data, on: Boolean(on), was: now.clientId ?? '' } } })()
      }
      return h('details', {}, h('summary', { class: 'row' }, icon('chevron'), h('strong', { class: 'grow' }, id === 'oidc' ? now.name || t('Another OpenID Connect server') : nameOf(id)), now.on && h('span', { class: 'tag' }, t('On'))),
        h('form', { class: 'provider', onsubmit: send },
          h('p', {}, PROVIDERS[id].page ? [t('Create an app there with this callback address, then enter what you get.'), ' ', h('a', { href: PROVIDERS[id].page, target: '_blank', rel: 'noopener' }, t`Open ${nameOf(id)}`)] : t('For Okta, Keycloak, Authentik, Auth0 and others. Create a client there with this callback address, then enter what you get.')),
          id === 'gitlab' && h('p', {}, t('Choose the scope openid.')),
          h('div', { class: 'snippet' }, h('div', { class: 'snippet-head' }, h('code', { class: 'grow' }, callback), iconButton('copy', t('Copy'), copy(callback)))),
          id === 'oidc' && [field(t('Name on the button'), input('name', { maxlength: 60, placeholder: 'OpenID Connect' })), field(t('Address of the server'), input('issuer', { type: 'url', placeholder: 'https://login.example.com' }), t('Also called issuer'))],
          id === 'microsoft' && field(t('Directory (tenant) ID'), input('tenant'), t('Only accounts of this directory can sign in.')),
          field(t('Client ID'), input('clientId')),
          field(t('Client secret'), h('input', { name: 'clientSecret', type: 'password', autocomplete: 'new-password', placeholder: now.ready ? t('Set. Type to replace it.') : t('Not set') })),
          h('div', { class: 'inline' }, check(t`Let collaborators sign in with ${nameOf(id)}`, { name: 'on', checked: now.on }), h('button', { class: 'btn' }, t('Save')))))
    }

    return settingsPage('security',
      h('h1', {}, t('Security')),
      h('p', {}, t('Who may change the documents, and how they sign in')),
      h('section', { class: 'setting' }, h('h2', {}, t('Collaborators')),
        people.length ? h('ul', { class: 'rows boxed' }, people.map(row)) : h('p', {}, t('Nobody yet. Until you add someone, only the server password opens this workspace.')),
        h('form', { class: 'inline new-person', onsubmit: add },
          h('input', { name: 'name', required: true, maxlength: 60, placeholder: t('Name'), 'aria-label': t('Name'), autocomplete: 'off' }),
          providers.github.on && h('input', { name: 'github', maxlength: 40, placeholder: t('GitHub name, optional'), 'aria-label': t('GitHub name'), autocomplete: 'off' }),
          roles({ name: 'role', 'aria-label': t('Role') }, 'contributor'), h('button', { class: 'btn primary' }, t('Add collaborator'))),
        h('div', { class: 'new-link', 'aria-live': 'polite' })),
      h('section', { class: 'setting' }, h('h2', {}, t('Roles')), h('p', {}, t('A new role counts from the next click, without signing in again.')),
        h('ul', { class: 'rows boxed' }, ROLES.map((role) => h('li', { class: 'row role' }, h('strong', {}, ROLE_NAMES[role]), h('span', { class: 'grow' }, ABOUT[role]))))),
      h('section', { class: 'setting' }, h('h2', {}, t('Server password')), h('p', {}, t('INFORMER_PASSWORD always signs in as an admin, so you cannot lock yourself out. Share it only with admins.'))),
      h('section', { class: 'setting' }, h('h2', {}, t('Personal passwords')), h('p', {}, t('Collaborators choose their own password with the link you send them.')),
        h('div', { class: 'inline' }, check(t('Let collaborators sign in with a personal password'), { checked: accounts, onchange: (event) => save({ accounts: event.target.checked })() }))),
      h('section', { class: 'setting' }, h('h2', {}, t('Other accounts')), h('p', {}, t('People sign in with an account they already have. Register Informer with the provider once, and new collaborators connect their account through the link you send them.')),
        h('ul', { class: 'rows boxed licenses' }, Object.keys(PROVIDERS).map((id) => h('li', {}, provider(id))))),
      h('section', { class: 'setting' }, h('h2', {}, t('Shared passwords')), h('p', {}, t('One password per role, for people who are not on the list. Nobody checks the name they type, so they can sign changes with any free name and change branches started under it.')),
        h('form', { onsubmit: (event) => { event.preventDefault(); const { on, ...data } = Object.fromEntries(new FormData(event.target)); save({ shared: { ...data, on: Boolean(on) } })() } },
          ['viewer', 'contributor', 'editor'].map(sharedRole),
          h('div', { class: 'inline' }, check(t('Let people sign in with a shared password'), { name: 'on', checked: shared.on }),
            ['viewer', 'contributor', 'editor'].filter((role) => shared[role]).map((role) => button(t`Remove for ${ROLE_NAMES[role]}`, save({ shared: { on: shared.on, [role]: null } }), { class: 'quiet danger' })),
            h('button', { class: 'btn' }, t('Save'))))))
  }
}
