// The agent side. Agents read everything and write to any branch except main; merging is for people.
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { reviewOf } from './content.js'
import { HttpError, MAIN } from './git.js'

const branch = z.string().default(MAIN).describe(`Branch to read. Defaults to ${MAIN}.`)
const target = z.string().describe(`Branch to write to, for example "docs/fix-install-steps". Created from ${MAIN} if missing. ${MAIN} itself is refused.`)
const path = z.string().describe('File path, for example "guides/install.md"')
const message = z.string().min(1).describe('What changed and why, in one line. Reviewers see this.')

const SYNTAX = `Documents are GitHub-flavored Markdown. Metadata goes between --- lines at the top: title, description, sidebar_position, draft: true. Blocks: callouts as "> [!TIP]" or ":::tip[Title]" to ":::" (note, tip, warning, danger); ":::details[Title]"; ":::cards" around a list of links; "{% tabs %}{% tab title="npm" %}...{% endtab %}{% endtabs %}"; "{% stepper %}{% step %}...{% endstep %}{% endstepper %}"; code fences with title="file.js" and {1,3-4} to mark lines; \`\`\`mermaid diagrams; $inline$ and $$block$$ math.`

export function mcpFor(repo, comments, author) {
  const build = () => {
    const server = new McpServer({ name: 'informer', version: '0.1.0' }, {
      instructions: `Informer holds this team's documentation as Markdown in git. Read from ${MAIN}. To change something, write to a branch: a person reviews and merges it. Keep one topic per branch. After writing, call diff_branch to see the result and any links you broke, and list_comments for what reviewers said. Workspace styling is in .informer/theme.css and the layout in .informer/workspace.json; both can be changed the same way. ${SYNTAX}`,
    })
    const tool = (name, description, inputSchema, readOnlyHint, run) =>
      server.registerTool(name, { description, inputSchema: z.object(inputSchema), annotations: { readOnlyHint, destructiveHint: false, openWorldHint: false } }, async (args) => {
        try {
          const result = await run(args)
          return { content: [{ type: 'text', text: typeof result === 'string' ? result : JSON.stringify(result, null, 2) }] }
        } catch (error) {
          if (!(error instanceof HttpError)) throw error
          return { isError: true, content: [{ type: 'text', text: error.message }] }
        }
      })
    const save = async (name, changes, text) => {
      if (name === MAIN) throw new HttpError(403, `Agents cannot write to ${MAIN}. Use a branch; a person will review it.`)
      if (!(await repo.branches()).some((b) => b.name === name)) await repo.createBranch(name)
      const { sha, unchanged } = await repo.commit(name, changes, { message: text, author })
      return unchanged ? 'No difference, nothing saved.' : `Saved to ${name} as ${sha.slice(0, 7)}. It is waiting for review.`
    }

    tool('list_docs', 'List every document with its title.', { branch }, true, async (a) =>
      (await repo.tree(a.branch)).map((f) => `${f.path}${f.title ? `: ${f.title}` : ''}${f.description ? ` (${f.description})` : ''}${f.draft ? ' [draft]' : ''}`).join('\n'))
    tool('read_doc', 'Read one file.', { path, branch }, true, async (a) => (await repo.read(a.branch, a.path)).content)
    tool('search_docs', 'Find text in the documents. Case-insensitive, exact phrase.', { query: z.string().min(1), branch }, true, async (a) =>
      (await repo.search(a.branch, a.query)).map((h) => `${h.path}:${h.line}: ${h.text}`).join('\n') || 'No matches.')
    tool('list_branches', `List branches with how far each is ahead of and behind ${MAIN}.`, {}, true, () => repo.branches())
    tool('doc_history', 'List the versions of one file across all branches, newest first.', { path }, true, (a) => repo.log({ path: a.path, limit: 50 }))
    tool('diff_branch', `Show what a branch changes compared to ${MAIN}, any conflicts, and any links it breaks.`, { branch: z.string() }, true, (a) => reviewOf(repo, a.branch))
    tool('list_comments', 'Read what reviewers wrote about a branch, oldest first.', { branch: z.string() }, true, (a) => comments.list(a.branch))
    tool('add_comment', 'Answer reviewers or explain a change on a branch.', { branch: z.string(), text: z.string().min(1) }, false, async (a) => (await comments.add(a.branch, a.text, author), 'Comment added.'))
    tool('write_doc', 'Create a file or replace all of it. Prefer edit_doc for small changes.', { branch: target, path, content: z.string(), message }, false, (a) =>
      save(a.branch, [{ path: a.path, content: a.content }], a.message))
    tool('edit_doc', 'Replace one passage of a file. old_text must occur exactly once.', { branch: target, path, old_text: z.string().min(1), new_text: z.string(), message }, false, async (a) => {
      const exists = (await repo.branches()).some((b) => b.name === a.branch)
      const doc = await repo.read(exists ? a.branch : MAIN, a.path)
      const parts = doc.content.split(a.old_text)
      if (parts.length !== 2) throw new HttpError(400, `old_text occurs ${parts.length - 1} times in ${a.path}. It must occur exactly once.`)
      return save(a.branch, [{ path: a.path, content: parts.join(a.new_text), base: doc.sha }], a.message)
    })
    tool('delete_doc', 'Delete a file on a branch.', { branch: target, path, message }, false, async (a) => {
      const exists = (await repo.branches()).some((b) => b.name === a.branch)
      const { sha } = await repo.read(exists ? a.branch : MAIN, a.path)
      return save(a.branch, [{ path: a.path, content: null, base: sha }], a.message)
    })
    return server
  }
  return createMcpHandler(build)
}
