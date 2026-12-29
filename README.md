<img src="assets/icon.svg" width="64" height="64" alt="">

# Informer

Self-hosted documentation where AI agents propose changes and people merge them. Documents are Markdown files in a git repository.

![A document with its outline and version history](docs/screenshots/02-document.png)

## What it does

- **Agents.** A built-in MCP server lets Claude Code, Cursor and other clients search, read and edit. Agents write to branches only. A person reviews the difference and merges.
- **Version control.** Branches, reviews, conflict handling, restore, and a version tree of the whole workspace or one document.
- **Published site.** Turn it on in Settings, Site. `main` becomes a public site at `/docs` with search, frozen versions, redirects for moved pages, `sitemap.xml` and `llms.txt`. Drafts stay private.
- **Content blocks.** Callouts, tabs, steps, cards, expandable sections, titled and highlighted code, Mermaid diagrams and math. The syntax follows GitHub, Docusaurus, VitePress and GitBook.
- **Reviews.** Comments that agents can read and answer, and a list of the links a change would break.
- **Layout.** Drag panels to the left, right or bottom, resize them, hide them. Save a layout for everyone.
- **Styling.** One CSS file changes everything, including the logo. It is versioned with the documents, so a new theme can go through review too.
- **Design system.** Tokens in [`public/tokens.css`](public/tokens.css), shown live under the user menu, Design system.

![The version tree: people are round, agents are square](docs/screenshots/03-version-tree.png)

![The same workspace with its own theme, logo and layout](docs/screenshots/09-custom-theme-and-layout.png)

![A published page](docs/screenshots/11-published-site.png)

## Run it

Needs Node 22 or newer and git 2.41 or newer.

```sh
npm install
npm start
```

Open http://127.0.0.1:4600. Without a password it only answers on this machine.

## Deploy it

```sh
echo "INFORMER_PASSWORD=$(openssl rand -base64 24)" > .env
docker compose up -d --build
```

The container listens on `127.0.0.1:4600`. Put a proxy that handles HTTPS in front, for example Caddy:

```
docs.example.com {
  reverse_proxy 127.0.0.1:4600
}
```

| Variable | Default | Use |
| --- | --- | --- |
| `INFORMER_PASSWORD` | none | Shared sign-in password, 12 characters or more. Required when `HOST` is not local. |
| `INFORMER_DATA` | `./data` | Where documents and tokens are stored |
| `HOST` | `127.0.0.1` | Address to listen on |
| `PORT` | `4600` | Port to listen on |

Publishing makes every document on `main` readable without signing in, except those marked `draft: true`. The setting is `"public": true` in `.informer/workspace.json`, so check that file when you review a branch.

Everyone signs in with the same password and types their own name, so names on versions are not verified. Run one process per data folder.

## Connect an agent

Create a token under Settings, Agents, then:

```sh
claude mcp add --transport http informer https://docs.example.com/mcp \
  --header "Authorization: Bearer inf_..."
```

## Coming from GitBook or Docusaurus

Commit your Markdown files to a clone of `data/docs.git` and push. These carry over: callouts, GitBook tabs, steppers and code titles, Docusaurus and VitePress code titles and line marks, and `title`, `description`, `sidebar_position` and `draft`. These do not: MDX components, imports, GitBook cards tables and `SUMMARY.md` order.

## Back up, or mirror to GitHub

`data/docs.git` is an ordinary bare repository. Clone it, push it, or push into it; open pages pick up the change.

```sh
git --git-dir data/docs.git push --mirror git@github.com:you/docs.git
```

`--mirror` overwrites the target, so use an empty repository. `data/auth.json` holds the session key and hashed agent tokens. Keep it private. `data/comments.json` holds review comments, which are deleted with their branch.

## Code

| Path | Contents |
| --- | --- |
| `server/git.js` | All reads, writes and merges, through git plumbing |
| `server/mcp.js` | The tools agents get |
| `server/site.js` | The published site |
| `server/content.js` | Safe HTML for the site, and the link check |
| `server/comments.js` | Review comments |
| `server/auth.js` | Sessions and agent tokens |
| `server/index.js` | HTTP routes |
| `public/markdown.js` | Content blocks and metadata, shared by the app and the site |
| `public/` | The web client, no build step |
| `seed/` | The first documents of a new workspace |

Run the tests with `npm test`. The plan for a hosted version is in [docs/saas-plan.md](docs/saas-plan.md).
