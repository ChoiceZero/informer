// Settings, Agents: who is connected, what each agent may do and what it did. People see their own agents, admins all.
import { plural, t } from './language.js'
import { ACCESS, DAYS } from './roles.js'
import { button, dialog, field, h, icon, iconButton, time, toast, whileStill } from './ui.js'

const RULES_FILE = '.informer/agents.md'
const ACCESS_NAMES = { read: t('Read only'), comment: t('Read and comment'), suggest: t('Suggest changes') }
const BRANCH_NAMES = { own: t('Only branches it started'), all: t('Every branch its owner may change') }
const DAY_NAMES = { 7: t('7 days'), 30: t('30 days'), 90: t('90 days'), 365: t('A year'), 0: t('Without end') }
const STATES = { paused: t('Paused'), expired: t('Time ran out'), ended: t('Has to connect again') }
const DONE = {
  connect: () => t('Connect'), team_rules: () => t('Read the instructions'), list_docs: () => t('List the documents'), list_branches: () => t('List the branches'),
  read_doc: (e) => t`Read ${e.path}`, search_docs: (e) => t`Search for “${e.query}”`, doc_history: (e) => t`Read the history of ${e.path}`,
  diff_branch: (e) => t`Read the changes on ${e.branch}`, list_comments: (e) => t`Read the comments on ${e.branch}`, add_comment: (e) => t`Comment on ${e.branch}`,
  write_doc: (e) => t`Write ${e.path}`, edit_doc: (e) => t`Edit ${e.path}`, delete_doc: (e) => t`Delete ${e.path}`,
}

const options = (name, names, value, keys = Object.keys(names)) => h('select', { name }, keys.map((key) => h('option', { value: key, selected: String(key) === String(value) }, names[key])))
const daysField = (value = 90) => field(t('May connect for'), options('days', DAY_NAMES, value, DAYS))
const split = (text) => text.split('\n').filter((line) => line.trim())

export function createAgentSettings({ state, get, api, attempt, commit, loadBranches, render, go, link, settingsPage }) {
  const copy = (text) => attempt(async () => { await navigator.clipboard.writeText(text); toast(t('Copied')) })
  const snippet = (label, text) => h('div', { class: 'snippet' }, h('div', { class: 'snippet-head' }, h('span', { class: 'grow' }, label), iconButton('copy', t`Copy ${label}`, copy(text))), h('pre', {}, text))
  const url = `${location.origin}/mcp`
  const reviewsOf = (agent) => state.branches.filter((b) => b.owner === agent.email && b.ahead)
  const page = (id) => `#/settings/agents/${id}`

  const clients = (server) => [snippet('Claude Code', `claude mcp add --transport http informer ${url}${server.headers ? ` --header "Authorization: ${server.headers.Authorization}"` : ''}`),
    snippet(t('Other clients (mcpServers)'), JSON.stringify({ informer: { type: 'http', url, ...server } }, null, 2))]

  // Shown once: the server only keeps a fingerprint of the token.
  const tokenBox = ({ name, token }, ...more) => [h('div', { class: 'notice' }, t`Copy one of these now. The token for ${name} is not shown again.`),
    clients({ headers: { Authorization: `Bearer ${token}` } }), more]

  /* ---------- what they did ---------- */

  function activity(agent) {
    const rows = h('ul', { class: 'rows boxed' })
    const more = button(t('Show older'), attempt(() => load()), { class: 'quiet' })
    let before = '', loading
    const row = (entry) => h('li', { class: 'row deed' }, !agent && h('strong', {}, entry.name),
      h('span', { class: 'grow' }, (DONE[entry.what] ?? (() => entry.what))(entry), entry.branch && entry.branch !== 'main' && entry.path && h('span', { class: 'dim' }, ` ${entry.branch}`),
        entry.refused && h('small', {}, entry.refused)),
      entry.refused && h('span', { class: 'tag' }, t('Refused')), h('span', { class: 'when' }, time(entry.at / 1000)))
    // A second click while the first is under way would add the same rows twice.
    const load = () => loading ??= next().finally(() => { loading = undefined })
    async function next() {
      const found = await get('/api/activity', { ...(agent && { agent: agent.id }), ...(before && { before }) })
      before = found.entries.at(-1)?.at
      rows.append(...found.entries.map(row))
      more.hidden = !found.more
      if (!rows.children.length) rows.replaceWith(h('p', { class: 'dim' }, t('Nothing yet')))
    }
    return { load, body: h('section', { class: 'setting' }, h('h2', {}, t('Activity')), h('p', {}, t('What agents read, wrote and were refused. Kept for 30 days.')), rows, more) }
  }

  /* ---------- limits ---------- */

  // `agent` is null for one that connects for the first time.
  const limitFields = (agent, address, proxied) => [
    field(t('Access'), options('access', ACCESS_NAMES, agent?.access ?? 'suggest', ACCESS)),
    field(t('Branches'), options('branches', BRANCH_NAMES, agent?.branches ?? 'own')),
    field(t('Folders it may read'), h('textarea', { name: 'read', rows: 3, spellcheck: 'false', value: agent?.read.join('\n') ?? '', placeholder: 'guides' }), t('One per line. Empty means all.')),
    field(t('Folders it may change'), h('textarea', { name: 'write', rows: 3, spellcheck: 'false', value: agent?.write.join('\n') ?? '', placeholder: 'guides/api' }), t('One per line. Empty means all that it may read.')),
    field(t('Requests per minute'), h('input', { name: 'perMinute', type: 'number', min: 1, max: 6000, value: agent?.perMinute || '', placeholder: t('No limit') })),
    field(t('Addresses it may connect from'), h('textarea', { name: 'addresses', rows: 3, spellcheck: 'false', value: agent?.addresses.join('\n') ?? '', placeholder: '203.0.113.7\n10.0.0.0/8' }), t`One per line. Empty means all. You are connected from ${address}.`),
    proxied && h('p', { class: 'notice warn' }, t('A proxy stands in front of Informer, so this may be its address and not yours. Set INFORMER_PROXIES on the server before you use this limit.')),
  ]
  const limitsOf = (form) => {
    const { access, branches, read, write, perMinute, addresses } = Object.fromEntries(new FormData(form))
    return { access, branches, read: split(read), write: split(write), perMinute: Number(perMinute), addresses: split(addresses) }
  }

  /* ---------- one agent ---------- */

  async function one(id) {
    const [{ agents, address, proxied }] = await Promise.all([get('/api/agents'), loadBranches()])
    let agent = agents.find((a) => a.id === id)
    if (!agent) throw Object.assign(new Error(t('This agent was disconnected')), { status: 404 })
    const deeds = activity(agent)
    const fresh = h('div', { 'aria-live': 'polite' })
    const fact = (label, ...value) => h('li', { class: 'row' }, h('strong', {}, label), h('span', { class: 'grow' }, value))
    const top = h('div', { class: 'agent-facts' })
    // Drawn on its own, so that what is typed in the form below stays.
    const draw = (now = agent) => {
      agent = now
      const stopped = agent.paused === 'admin' && state.role !== 'admin'
      const reviews = reviewsOf(agent)
      const pause = attempt(async () => {
        await api('POST', '/api/agents/change', { id, paused: agent.state !== 'paused' })
        draw((await get('/api/agents')).agents.find((a) => a.id === id))
      })
      top.replaceChildren(h('div', { class: 'agent-name' }, h('span', { class: 'mark agent' }), h('h1', {}, agent.name), STATES[agent.state] && h('span', { class: 'tag' }, STATES[agent.state])),
        ...[stopped && h('p', {}, t('Stopped by an admin. Only an admin can start it again.')),
          agent.now.access !== agent.access && h('p', { class: 'notice warn' }, t`Its owner may only read now, so it does too, whatever is set below.`)].filter(Boolean),
        h('ul', { class: 'rows boxed' },
          fact(t('Connected by'), agent.owner?.name ?? agent.by ?? t('An admin'), ' ', h('span', { class: 'dim' }, time(agent.created / 1000))),
          fact(t('Connects with'), agent.browser ? t`Approval in the browser, for ${agent.browser}` : t('Token')),
          fact(t('Last used'), agent.used ? time(agent.used / 1000) : t('Never')),
          fact(t('Runs out'), agent.until ? new Date(agent.until).toLocaleDateString(document.documentElement.lang, { dateStyle: 'long' }) : t('Never')),
          fact(t('Open reviews'), reviews.length ? reviews.map((b, i) => [i > 0 && ', ', h('a', { href: link.review(b.name) }, b.name)]) : t('None'))),
        h('div', { class: 'inline' }, ['on', 'paused'].includes(agent.state) && !stopped && button(agent.state === 'paused' ? t('Resume') : t('Pause'), pause),
          button(t('New token'), renew), button(t('Disconnect'), disconnect, { class: 'quiet danger' })), fresh)
    }
    const renew = () => dialog({
      title: t`New token for ${agent.name}`, action: t('Create token'), body: [h('p', {}, t('The way it connects now stops working. Its name, limits and branches stay.')), daysField()],
      submit: async ({ days }) => {
        const made = await api('POST', '/api/agents/token', { id, days: Number(days) })
        fresh.replaceChildren(...tokenBox(made).flat(2)) // first, as it is only sent once
        draw((await get('/api/agents')).agents.find((a) => a.id === id))
      },
    })
    const disconnect = () => dialog({
      title: t`Disconnect ${agent.name}?`, action: t('Disconnect'), danger: true, body: h('p', {}, t('It cannot connect any more. Its versions stay, and its open branches go to its owner.')),
      submit: async () => { await api('DELETE', `/api/agents?id=${id}`); state.editor = null; go('#/settings/agents') },
    })
    const save = attempt(async () => {
      if (!form.reportValidity()) return
      await whileStill(() => api('POST', '/api/agents/change', { id, name: form.elements.name.value, ...limitsOf(form) }))
      if (state.editor !== editor) return // someone went on to another page meanwhile
      state.editor = null
      await render()
      toast(t('Settings saved'))
    })
    const form = h('form', { onsubmit: (event) => { event.preventDefault(); save() } }, field(t('Name'), h('input', { name: 'name', required: true, maxlength: 60, autocomplete: 'off', value: agent.name })), limitFields(agent, address, proxied), h('button', { class: 'btn primary' }, t('Save')))
    draw()
    await deeds.load()
    const saved = JSON.stringify([...new FormData(form)])
    const editor = { dirty: () => JSON.stringify([...new FormData(form)]) !== saved, save }
    return {
      ...settingsPage('agents', h('p', {}, h('a', { href: '#/settings/agents' }, t('All agents'))), top,
        h('section', { class: 'setting' }, h('h2', {}, t('Limits')), h('p', {}, t('They count from its next request. An agent never does more than its owner may do, and never writes to main.')), form), deeds.body),
      editor,
    }
  }

  /* ---------- all of them ---------- */

  async function agentsPage(id) {
    if (id) return one(id)
    const [{ agents, own }] = await Promise.all([get('/api/agents'), loadBranches()])
    const admin = state.role === 'admin'
    const deeds = activity()
    const rules = admin && await get('/api/file', { path: RULES_FILE }).catch((error) => { if (error.status === 404) return { sha: null, content: '' }; throw error })
    await deeds.load()
    const made = h('div', { 'aria-live': 'polite' })
    const list = h('div')
    const drawList = (all) => {
      const about = (a) => [!a.mine && a.owner?.name, ACCESS_NAMES[a.now.access], reviewsOf(a).length > 0 && plural(reviewsOf(a).length, '{n} open review', '{n} open reviews')].filter(Boolean).join(', ')
      list.replaceChildren(all.length ? h('ul', { class: 'rows boxed' }, all.map((a) => h('li', {}, h('a', { class: 'row', href: page(a.id) }, h('span', { class: 'mark agent' }), h('strong', {}, a.name), h('span', { class: 'dim grow' }, about(a)),
        STATES[a.state] && h('span', { class: 'tag' }, STATES[a.state]), h('span', { class: 'when' }, a.used ? time(a.used / 1000) : t('Never used')))))) : h('p', { class: 'dim' }, t('No agents yet')))
    }
    drawList(agents)
    const create = attempt(async (event) => {
      event.preventDefault()
      const { name, days } = Object.fromEntries(new FormData(event.target))
      const added = await api('POST', '/api/agents', { name, days: Number(days) })
      event.target.reset()
      made.replaceChildren(...tokenBox(added, h('p', {}, t('It may read everything and write to branches that it starts.'), ' ', h('a', { href: page(added.id) }, t('Change its limits')))).flat(2))
      drawList((await get('/api/agents')).agents)
    })
    const text = rules && h('textarea', { name: 'rules', rows: 8, maxlength: 20000, 'aria-label': t('Instructions for agents'), value: rules.content, placeholder: t('Write short sentences. Say “sign in”, not “log in”.') })
    const saveRules = attempt(async () => {
      if (text.value === rules.content) return
      await whileStill(() => commit('main', 'Update the instructions for agents', [{ path: RULES_FILE, content: text.value.trim() ? text.value : null, base: rules.sha }]))
      if (state.editor !== editor) return // someone went on to another page meanwhile
      state.editor = null
      await render()
      toast(t('Settings saved'))
    })
    const editor = admin && { dirty: () => text.value !== rules.content, save: saveRules }
    return {
      ...settingsPage('agents',
        h('h1', {}, t('Agents')),
        h('p', {}, t`Any MCP client can connect to ${url}. Agents read documents and write on branches, as far as you let them. A person merges.`),
        h('section', { class: 'setting' }, h('h2', {}, t('Connected')), list),
        h('section', { class: 'setting' }, h('h2', {}, t('Connect an agent')), own
          ? [h('p', {}, isSecureContext ? t('Add this address to the agent. It opens a page here in your browser, where you allow it.') : t('Allowing an agent in the browser needs an address with https. Use a token here.')), isSecureContext && clients({})]
          : h('p', {}, t('Sign in with an account of your own to connect agents. A shared password does not say who you are.'))),
        own && h('section', { class: 'setting' }, h('h2', {}, t('Connect with a token')), h('p', {}, t('For scripts, and for clients that cannot open a browser.')), h('form', { class: 'inline new-agent', onsubmit: create }, h('input', { name: 'name', required: true, maxlength: 60, placeholder: t('Name, for example Claude'), 'aria-label': t('Agent name'), autocomplete: 'off' }),
              h('label', { class: 'check' }, t('May connect for'), options('days', DAY_NAMES, 90, DAYS)), h('button', { class: 'btn primary' }, t('Create token'))), made),
        admin && h('section', { class: 'setting' }, h('h2', {}, t('Instructions for agents')), h('p', {}, t('Every agent gets this text when it connects, for example your style guide.')),
          h('form', { onsubmit: (event) => { event.preventDefault(); saveRules() } }, text, h('button', { class: 'btn' }, t('Save')))),
        deeds.body),
      ...(editor && { editor }),
    }
  }

  /* ---------- an agent asks to connect ---------- */

  async function connect(id) {
    const [{ name, place, kind }, { agents, own, address, proxied }] = await Promise.all([get('/api/connect', { id }), get('/api/agents')])
    const title = t`Connect ${name}?`
    const workspace = state.workspace.name || 'Informer'
    if (!own) return { title, body: h('div', { class: 'column' }, h('h1', {}, title), h('p', {}, t('Sign in with an account of your own to connect agents. A shared password does not say who you are.'))) }
    const mine = agents.filter((a) => a.mine)
    const lost = mine.find((a) => a.browser === name && ['expired', 'ended'].includes(a.state))
    const taken = agents.some((a) => a.name === name)
    const which = h('select', { name: 'again', onchange: () => { fresh.hidden = fresh.disabled = Boolean(which.value) } }, h('option', { value: '' }, t('A new agent')), mine.map((a) => h('option', { value: a.id, selected: a === lost }, a.name)))
    const fresh = h('fieldset', { hidden: Boolean(lost), disabled: Boolean(lost) }, field(t('Name'), h('input', { name: 'name', required: true, maxlength: 60, autocomplete: 'off', value: (taken ? `${name} ${state.user}` : name).slice(0, 60) }), t('Shown on its changes')),
      h('p', { class: 'dim' }, t('It may read everything and write to branches that it starts.')),
      h('details', {}, h('summary', { class: 'inline' }, icon('chevron'), t('Limits')), limitFields(null, address, proxied)))
    const answer = (allow) => attempt(async () => {
      if (allow && !form.reportValidity()) return
      const again = which.value
      const { location: next } = await whileStill(() => api('POST', '/api/connect', { id, allow, days: Number(form.elements.days.value), ...(again ? { again } : { name: form.elements.name.value, ...limitsOf(form) }) }))
      page.replaceChildren(h('h1', {}, allow ? t`${name} is allowed` : t`${name} was not connected`), h('p', {}, t('You can close this page and go back to the agent.')))
      location.assign(next)
    })
    const form = h('form', { onsubmit: (event) => { event.preventDefault(); answer(true)() } }, mine.length > 0 && field(t('Connect as'), which, t('An agent that you choose here keeps its name, limits and branches, and its connection until now ends.')), fresh, daysField(),
      h('div', { class: 'inline' }, h('button', { class: 'btn primary' }, t('Allow')), button(t('Cancel'), answer(false))))
    const who = { computer: t`A program on this computer that calls itself ${name} wants to use ${workspace}.`, app: t`An app that opens addresses with ${place}: and calls itself ${name} wants to use ${workspace}.`, site: t`The website ${place}, which calls itself ${name}, wants to use ${workspace}.` }[kind]
    const page = h('div', { class: 'column' }, h('h1', {}, title), h('p', {}, who),
      h('p', { class: 'notice warn' }, t('Allow it only if you started this yourself just now.')), form)
    return { title, body: page }
  }

  return { settings: agentsPage, connect }
}
