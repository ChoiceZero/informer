<img src="public/icon.svg" width="64" height="64" alt="">

# Informer

[![CI](https://github.com/ChoiceZero/informer/actions/workflows/ci.yml/badge.svg)](https://github.com/ChoiceZero/informer/actions/workflows/ci.yml) [![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)

Self-hosted documentation where AI agents propose changes and people merge them. Documents are Markdown files in a git repository.

[Website](https://choicezero.github.io/informer/) · [Documentation](https://choicezero.github.io/informer/docs/)

![A document with its outline and version history](docs/screenshots/02-document.png)

## What it does

- **Agents.** A built-in MCP server lets Claude Code, Cursor and other clients search, read and edit. Agents write to branches only, within the folders and limits you set. A person reviews the difference and merges.
- **Roles.** Viewers read, contributors suggest changes that go to a review, editors commit to `main` and merge, admins manage the rest. People sign in with their own password, an account from GitHub, Google, Microsoft, GitLab, Discord or any OpenID Connect server, or a shared password, as you choose under Settings, Security.
- **Version control.** Branches, reviews, conflict handling, restore, and a version tree of the whole workspace or one document.
- **Published site.** Turn it on in Settings, Site. `main` becomes a public site at `/docs` with search, frozen versions, redirects for moved pages, `sitemap.xml` and `llms.txt`. Drafts stay private. Signed-in people can preview it before that. Each other branch has a preview of its own and a switch to make it public.
- **Content blocks.** Callouts, tabs, steps, cards, expandable sections, titled and highlighted code, Mermaid diagrams and math. The syntax follows GitHub, Docusaurus, VitePress and GitBook.
- **Reviews.** Comments that agents can read and answer, and a list of the links a change would break.
- **Layout.** Drag panels to the left, right or bottom, resize them, hide them. Save a layout for everyone.
- **Styling.** One CSS file changes everything, including the logo. It is versioned with the documents, so a new theme can go through review too.
- **Sidebar.** Colors, sizes, font, order of entries, links of your own, icons and short names per document, in Settings, Sidebar. [All options](seed/guides/customize.md#sidebar).
- **Static site.** Settings, Site exports what visitors can read as plain files, or pushes them to a git branch for GitHub Pages, Netlify or Cloudflare Pages, and updates it there. Search and editing need the server and are left out. [How to](seed/guides/publish.md#host-it-without-informer).
- **Look of the site.** The published site and its preview have a logo, color scheme, bars, panels, fonts and links of their own. Set them in Settings, Preview, or in `.informer/preview.json` and `.informer/preview.css`. For another structure or a start page of your own, write the HTML in `.informer/preview.html` and `.informer/preview-home.html`. [All options](seed/guides/customize.md#the-published-site).
- **Languages.** The app and the published site speak English, Spanish, French and German.
- **Your data.** Export to one file, import, statistics counted from git, no analytics. [What is stored and what leaves the server](public/help/privacy-en.md).
- **Design system.** Tokens in [`public/tokens.css`](public/tokens.css), shown live under the user menu, Design system.

![The version tree: people are round, agents are square](docs/screenshots/03-version-tree.png)

![The same workspace with its own theme, logo and layout](docs/screenshots/09-custom-theme-and-layout.png)

![A published page](docs/screenshots/11-published-site.png)

![The look of the published site in Settings, Preview, with a live sample](docs/screenshots/17-preview-settings.png)

![Settings, Sidebar: colors, sizes and entries change in the sidebar at once](docs/screenshots/18-sidebar-settings.png)

## Run it

Needs Node 22.12 or newer and git 2.41 or newer.

```sh
npm install
npm start
```

Open http://127.0.0.1:4600. Without a password it only answers on this machine.

Each [release](https://github.com/ChoiceZero/informer/releases) also has a `.tar.gz` with the packages already in it, so `node server/index.js` is enough. Keep your documents outside the unpacked folder, so the next version finds them: set `INFORMER_DATA` to another path.

## Deploy it

```sh
install -m 600 /dev/null .env  # only you can read it
echo "INFORMER_PASSWORD=$(openssl rand -base64 24)" > .env
docker compose up -d --build
```

Or use the published image, for x64 and ARM64, without a copy of this repository:

```sh
docker run -d --name informer --restart unless-stopped \
  -p 127.0.0.1:4600:4600 -v informer-data:/data --env-file .env \
  ghcr.io/choicezero/informer:latest
```

`latest` is the newest release and `nightly` the newest prerelease.

GitHub signs where the image and the archive of a release were built. To check them, with the [GitHub CLI](https://cli.github.com):

```sh
gh attestation verify oci://ghcr.io/choicezero/informer:latest --repo ChoiceZero/informer
gh attestation verify informer-*.tar.gz --repo ChoiceZero/informer
```

The container listens on `127.0.0.1:4600`. Put a proxy that handles HTTPS in front, for example Caddy:

```
docs.example.com {
  reverse_proxy 127.0.0.1:4600
}
```

| Variable | Default | Use |
| --- | --- | --- |
| `INFORMER_PASSWORD` | none | Password of the admins, 12 characters or more. Required when `HOST` is not local. |
| `INFORMER_DATA` | `./data` | Where documents and tokens are stored |
| `HOST` | `127.0.0.1` | Address to listen on |
| `PORT` | `4600` | Port to listen on |
| `INFORMER_PROXIES` | `0` | How many proxies stand in front. Needed to limit agents and wrong passwords by network address, as the proxy hides the real one: set `1` for the setup above. Left at `0`, everybody behind the proxy counts as one visitor, so wrong passwords from one person can lock out all for 15 minutes. |

Publishing makes every document on `main` readable without signing in, except those marked `draft: true`. The setting is `"public": true` in `.informer/workspace.json`, and only an admin can change it.

Run one process per data folder.

## Add people

Sign in with `INFORMER_PASSWORD`, open Settings, Security, and add each person with a role. Send them the link it shows. It works once, for a week, and lets them choose a password or connect an account.

| Role | Can |
| --- | --- |
| Viewer | Read every document, review and version |
| Contributor | Suggest changes, which go to a review, comment, and connect their own agents |
| Editor | Commit to `main`, merge, and change every branch |
| Admin | Change settings, collaborators and everybody's agents, import, and delete everything |

![Collaborators and their roles in Settings, Security](docs/screenshots/14-security.png)

To let people use an account they already have, open the provider under Other accounts on the same page. It shows the callback address to register there and a link to the place where you do it. GitHub, Google, GitLab and Discord need a client ID and secret, Microsoft also the ID of your directory. Okta, Keycloak, Authentik, Auth0 and others work through Another OpenID Connect server, with their address. Most providers accept only `https` addresses.

People connect their account by opening their invitation link, so an unknown account never gets in. On GitHub you can also enter a person's GitHub name instead of sending a link.

A shared password per role is the quick way for a larger group. Names typed with it are not verified, and neither are those typed with `INFORMER_PASSWORD`.

## Connect an agent

```sh
claude mcp add --transport http informer https://docs.example.com/mcp
```

Then type `/mcp` in Claude Code. It opens a page in your browser, where you allow the agent and choose its limits. This works with every client that follows the MCP authorization specification, and needs `https` unless Informer runs on the same computer. For scripts, create a token under Settings, Agents.

![A page that asks whether Claude Code may connect, and what it may do](docs/screenshots/20-connect-an-agent.png)

Contributors and editors connect their own agents, which never do more than they may. Admins see all agents. For each one you can set:

| Limit | Choices |
| --- | --- |
| Access | Read, also comment, or also suggest changes |
| Branches | Only those it started, or every branch its owner may change |
| Folders | Which it may read, and which it may change |
| Time | 7, 30 or 90 days, a year, or without end |
| Requests | How many per minute |
| Addresses | From which IP addresses or networks it may connect |

The same page pauses an agent, shows what it did in the last 30 days, and holds instructions that every agent gets, such as a style guide.

## Coming from GitBook or Docusaurus

Commit your Markdown files to a clone of `data/docs.git` and push. These carry over: callouts, GitBook tabs, steppers and code titles, Docusaurus and VitePress code titles and line marks, and `title`, `description`, `sidebar_position` and `draft`. These do not: MDX components, imports, GitBook cards tables and `SUMMARY.md` order.

## Back up, or mirror to GitHub

`data/docs.git` is an ordinary bare repository. Clone it, push it, or push into it; open pages pick up the change.

```sh
git --git-dir data/docs.git push --mirror git@github.com:you/docs.git
```

`--mirror` overwrites the target, so use an empty repository. `data/auth.json` holds the session key, collaborators with hashed passwords, the client secrets of sign-in providers, and agents with hashed tokens. Keep it private. `data/deploy.json` holds where the static site is pushed to and the access token for it, as you typed it, so keep that private too. `data/activity/` holds what agents did in the last 30 days. `data/comments.json` holds review comments and `data/owners.json` who started each branch, and `data/public.json` which of them are public. All three forget a branch when it is deleted.

## Code

| Path | Contents |
| --- | --- |
| `server/git.js` | All reads, writes and merges, through git plumbing |
| `server/mcp.js` | The tools agents get |
| `server/agents.js` | Agents, their limits and their secrets |
| `server/connect.js` | Allowing an agent in the browser, with OAuth |
| `server/activity.js` | What agents did |
| `server/site.js` | The published site |
| `server/static.js` | The site as files, to download or push to a git branch |
| `server/content.js` | Safe HTML for the site, and the link check |
| `server/comments.js` | Review comments |
| `server/auth.js` | Collaborators, sign-in and sessions |
| `server/attempts.js` | The limit on wrong passwords |
| `server/providers.js` | Sign-in with GitHub and OpenID Connect providers |
| `server/owners.js` | Who started each branch |
| `public/roles.js` | The four roles and the access levels of agents, shared by the app and the server |
| `server/transfer.js` | Export and import |
| `server/statistics.js` | Figures counted from git |
| `server/releases.js` | Informer's releases on GitHub. Besides sign-in and deploying a static site, the only request to another machine. |
| `server/index.js` | HTTP routes |
| `public/markdown.js` | Content blocks and metadata, shared by the app and the site |
| `public/look.js`, `public/look-settings.js` | The look of the site: options and style sheet, shared with the server, and the settings page |
| `public/sidebar-settings.js` | The settings page of the sidebar |
| `public/agent-settings.js` | The settings pages of agents, and the page that asks to allow one |
| `public/languages/`, `public/help/` | Translations, and the help, tutorials and privacy text |
| `public/` | The web client, no build step |
| `site/` | The page of the project. `npm run site` puts it together in `_site/`, with the documentation. |
| `docs/manual/` | Pages of the [documentation](https://choicezero.github.io/informer/docs/). Its other pages are the guides in `seed/` and the English texts in `public/help/`. |
| `seed/` | The first documents of a new workspace |

The plan for a hosted version is in [docs/saas-plan.md](docs/saas-plan.md).

## Contribute

Run the tests with `npm test`. [CONTRIBUTING.md](CONTRIBUTING.md) has the rest, including how to add a language, and there is a [code of conduct](CODE_OF_CONDUCT.md). Report bugs as [issues](https://github.com/ChoiceZero/informer/issues) and security problems [in private](SECURITY.md).

## Support

Informer is free. You can help pay for the work on it through [GitHub Sponsors](https://github.com/sponsors/ChoiceZero) or [Buy Me a Coffee](https://buymeacoffee.com/ChoiceZero).

## License

[AGPL-3.0](LICENSE). If you change Informer and let others use it over a network, offer them your source code. The packages it ships with keep their own licenses, listed in the app under About Informer.
