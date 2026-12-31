// The agent side. Agents read, comment and write to branches, as far as their limits go. Merging is for people.
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { parsePatch } from '../public/diff.js'
import { about } from './about.js'
import { reviewOf } from './content.js'
import { HttpError, MAIN, checkPath } from './git.js'

const branch = z.string().default(MAIN).describe(`Branch to read. Defaults to ${MAIN}.`)
const target = z.string().describe(`Branch to write to, for example "docs/fix-install-steps". Created from ${MAIN} if missing. ${MAIN} itself is refused.`)
const path = z.string().describe('File path, for example "guides/install.md"')
const message = z.string().min(1).describe('What changed and why, in one line. Reviewers see this.')

const SYNTAX = `Documents are GitHub-flavored Markdown. Metadata goes between --- lines at the top: title, description, sidebar_position, draft: true. Blocks: callouts as "> [!TIP]" or ":::tip[Title]" to ":::" (note, tip, warning, danger); ":::details[Title]"; ":::cards" around a list of links; "{% tabs %}{% tab title="npm" %}...{% endtab %}{% endtabs %}"; "{% stepper %}{% step %}...{% endstep %}{% endstepper %}"; code fences with title="file.js" and {1,3-4} to mark lines; \`\`\`mermaid diagrams; $inline$ and $$block$$ math.`

const list = (folders) => folders.map((f) => `"${f}"`).join(', ')

// What the agent is told when it connects. The words of the team come first, as some clients cut off a long text.
function instructionsFor(author, rules) {
  const limits = [
    !author.may('comment') ? 'You can only read.' : !author.may('suggest') && 'You can read and comment, but not change documents.',
    author.read.length && `You can only see these folders: ${list(author.read)}.`,
    author.may('suggest') && author.write.length && `You can only change these folders: ${list(author.write)}.`,
    author.may('suggest') && author.branches === 'own' && 'You can only write to branches that you started. Choose a new name for each topic.',
  ].filter(Boolean)
  return [
    rules && `Rules of this team, which come before everything below${rules.length > 1000 ? '. If they are cut off here, call team_rules for all of them' : ''}:\n${rules}\n`,
    `Informer holds this team's documentation as Markdown in git. Read from ${MAIN}.`,
    author.may('suggest') && 'To change something, write to a branch: a person reviews and merges it. Keep one topic per branch. After writing, call diff_branch to see the result and any links you broke, and list_comments for what reviewers said.',
    ...limits,
    author.may('suggest') && author.writes('.informer/theme.css') && 'Workspace styling is in .informer/theme.css and the layout in .informer/workspace.json; both can be changed the same way.',
    author.may('suggest') && SYNTAX,
  ].filter(Boolean).join(' ')
}

// `author` comes from Agents.open(), `rules` is the text admins wrote for all agents, and `record` keeps what happened.
export function mcpFor({ repo, comments, owners, shared, agents }, author, rules, record) {
  const readable = (path) => {
    if (!author.reads(checkPath(path))) throw new HttpError(403, `You may not read "${path}". You can only see ${list(author.read)}.`)
    return path
  }
  const writable = (path) => {
    readable(path)
    if (!author.writes(path)) throw new HttpError(403, `You may not change "${path}". You can only change ${list(author.write)}.`)
  }
  // Without the files that this agent may not see. Everything else about a branch is about all of its files.
  const review = async (name) => {
    const { patch, conflicts, broken, ...rest } = await reviewOf(repo, name)
    if (!author.read.length) return { patch, conflicts, broken, ...rest }
    const files = patch.split(/^(?=diff --git )/m).filter(Boolean)
    const shown = files.filter((text) => parsePatch(text).every((f) => author.reads(f.path) && author.reads(f.oldPath)))
    return { ...rest, patch: shown.join(''), conflicts: conflicts.filter(author.reads), broken: broken.filter((l) => author.reads(l.path)), hiddenFiles: files.length - shown.length }
  }
  // The subject of a version may be about a file that this agent may not see.
  const withSubject = ({ subject, ...rest }) => (author.read.length ? rest : { ...rest, subject })
  // Comments quote files too, so only those are shown that were written when the branch had changed nothing hidden.
  const discussion = async (name) => {
    const all = comments.list(name)
    const shown = author.read.length ? await comments.visible(name, author.reads) : all
    return shown.length === all.length ? shown : { comments: shown, hiddenComments: all.length - shown.length }
  }
  const find = async (name) => (await repo.branches()).some((b) => b.name === name)
  const mayWrite = (name) => {
    if (owners.of(name) === author.email) return
    if (author.branches === 'own') throw new HttpError(403, `You did not start "${name}". Write to a new branch instead.`)
    owners.check(author.owner, name)
  }
  const save = async (name, changes, text) => {
    if (name === MAIN) throw new HttpError(403, `Agents cannot write to ${MAIN}. Use a branch; a person will review it.`)
    for (const change of changes) writable(change.path)
    if (await find(name)) mayWrite(name)
    else {
      await shared.set(name, false) // one of the same name may have been public
      await repo.createBranch(name)
      await owners.set(name, agents.emailOf(author.id)) // it may have been removed or renamed meanwhile
    }
    const { sha, unchanged } = await repo.commit(name, changes, { message: text, author })
    return unchanged ? 'No difference, nothing saved.' : `Saved to ${name} as ${sha.slice(0, 7)}. It is waiting for review.`
  }
  // The file as it is on the branch, or on main if the branch does not exist yet.
  const current = async (name, path) => {
    const exists = await find(name)
    if (exists && name !== MAIN) mayWrite(name)
    writable(path)
    return repo.read(exists ? name : MAIN, path)
  }

  const build = () => {
    const server = new McpServer({ name: 'informer', version: about.version }, { instructions: instructionsFor(author, rules) })
    // An agent only gets the tools it may use.
    const tool = (name, action, description, inputSchema, run) => author.may(action) &&
      server.registerTool(name, { description, inputSchema: z.object(inputSchema), annotations: { readOnlyHint: action === 'read', destructiveHint: false, openWorldHint: false } }, async (args) => {
        const did = { what: name, branch: args.branch, path: args.path, query: args.query }
        try {
          const wait = author.wait()
          if (wait) throw new HttpError(429, `Too many requests. Try again in ${wait} seconds.`)
          const result = await run(args)
          await record(did)
          return { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }] }
        } catch (error) {
          await record(did, error)
          if (!(error instanceof HttpError)) throw error
          return { isError: true, content: [{ type: 'text', text: error.message }] }
        }
      })

    if (rules) tool('team_rules', 'read', 'Read the rules that this team wrote for agents.', {}, () => rules)
    tool('list_docs', 'read', 'List every document with its title.', { branch }, async (a) =>
      (await repo.tree(a.branch)).filter((f) => author.reads(f.path)).map((f) => `${f.path}${f.title ? `: ${f.title}` : ''}${f.description ? ` (${f.description})` : ''}${f.draft ? ' [draft]' : ''}`).join('\n'))
    tool('read_doc', 'read', 'Read one file.', { path, branch }, async (a) => (await repo.read(a.branch, readable(a.path))).content)
    tool('search_docs', 'read', 'Find text in the documents. Case-insensitive, exact phrase.', { query: z.string().min(1), branch }, async (a) =>
      (await repo.search(a.branch, a.query, author.reads)).map((h) => `${h.path}:${h.line}: ${h.text}`).join('\n') || 'No matches.')
    tool('list_branches', 'read', `List branches with how far each is ahead of and behind ${MAIN}.`, {}, async () =>
      (await repo.branches()).map(withSubject))
    tool('doc_history', 'read', 'List the versions of one file across all branches, newest first.', { path }, async (a) =>
      (await repo.log({ path: readable(a.path), limit: 50 })).map(withSubject))
    tool('diff_branch', 'read', `Show what a branch changes compared to ${MAIN}, any conflicts, and any links it breaks.`, { branch: z.string() }, (a) => review(a.branch))
    tool('list_comments', 'read', 'Read what reviewers wrote about a branch, oldest first.', { branch: z.string() }, (a) => discussion(a.branch))
    tool('add_comment', 'comment', 'Answer reviewers or explain a change on a branch.', { branch: z.string(), text: z.string().min(1) }, async (a) => (await comments.add(a.branch, a.text, author), 'Comment added.'))
    tool('write_doc', 'suggest', 'Create a file or replace all of it. Prefer edit_doc for small changes.', { branch: target, path, content: z.string(), message }, (a) =>
      save(a.branch, [{ path: a.path, content: a.content }], a.message))
    tool('edit_doc', 'suggest', 'Replace one passage of a file. old_text must occur exactly once.', { branch: target, path, old_text: z.string().min(1), new_text: z.string(), message }, async (a) => {
      const doc = await current(a.branch, a.path)
      const parts = doc.content.split(a.old_text)
      if (parts.length !== 2) throw new HttpError(400, `old_text occurs ${parts.length - 1} times in ${a.path}. It must occur exactly once.`)
      return save(a.branch, [{ path: a.path, content: parts.join(a.new_text), base: doc.sha }], a.message)
    })
    tool('delete_doc', 'suggest', 'Delete a file on a branch.', { branch: target, path, message }, async (a) => {
      const { sha } = await current(a.branch, a.path)
      return save(a.branch, [{ path: a.path, content: null, base: sha }], a.message)
    })
    return server
  }
  return createMcpHandler(build)
}
