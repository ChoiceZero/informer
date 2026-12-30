# Plan: Informer as a hosted service

## Recommendation

Sell a hosted Informer to engineering teams that already use coding agents. Start with one container per customer, because the current code can run that way almost unchanged. Build shared infrastructure only after customers pay.

Prices and limits below are starting guesses to test, not findings.

## Who pays, and for what

**Buyer.** An engineering or platform lead with 5 to 200 people, whose agents write code faster than anyone updates the documents.

**Reason to buy.** Agents keep the documentation current, and nothing is published until a person approves it. General wikis have weak review. Documentation in a code repository has review, but people who do not write code rarely edit it.

**Not now.** General company wikis, which need databases and embeds. Public documentation sites are partly covered: publishing, versions, search and `llms.txt` exist. Competing with GitBook or Mintlify there also needs custom domains, API reference pages, analytics and an assistant for readers.

## Plans

| | Self-hosted | Team | Business |
| --- | --- | --- | --- |
| Price to test | Free | $10 per editor a month | $20 per editor a month |
| Readers | Unlimited | Unlimited | Unlimited |
| Agents | Unlimited | Unlimited, fair-use write limit | Higher limit |
| Published site | At your own address | On a subdomain, one custom domain | Several domains, readers must sign in |
| Sign-in | Shared password | Email, Google, GitHub | SAML and SCIM |
| Git | Local repository | Two-way GitHub sync | Also GitLab |
| Control | Everything | Roles, required reviews | Audit log, data region, retention |

Charge for editors only. Charging for readers discourages sharing, and charging for agents discourages the behaviour that makes the product valuable.

## What has to change in the code

| Today | Hosted | Where |
| --- | --- | --- |
| One password, names typed by hand | Accounts, organizations, invitations, roles (reader, editor, admin) | Replaces `server/auth.js` |
| Agent tokens reach every document | Tokens with an owner, folder scope, expiry; OAuth for MCP clients | `server/auth.js`, `server/mcp.js` |
| Anyone can merge or save to `main` | Rules per workspace: required reviewers, protected folders | `Repo.merge`, `Repo.commit` callers |
| One workspace per process | A router that maps a subdomain to its workspace | In front of `createApp({ dataDir })` |
| Write queue in memory | One owner process per workspace | Placement rule, no change to `server/git.js` |
| The published site covers all of `main` or nothing | Audience per site or folder, custom domains with certificates | `server/site.js`, router |
| Comments in one JSON file | A table, with notifications | `server/comments.js` |
| Pages check for changes every 5 seconds | Server-sent events | `poll()` in `public/app.js` |
| `git grep` search | The same, until a workspace is too big for it | `Repo.search` |

Git stays the source of truth. A customer can always leave with a complete repository, which is worth saying on the pricing page.

## Architecture

```
browser, agent
      |
   router          subdomain to workspace, TLS, rate limits
      |
 +----+-----------------+
 |                      |
control plane      workspace processes
accounts, billing  createApp(), one owner per workspace
Postgres           bare git repository on a volume
                        |
                   object storage: backups
```

- **Control plane.** New service with Postgres. Holds people, organizations, tokens and billing. Never holds document text.
- **Workspace processes.** The current server. Stage one runs one container per customer. Stage two runs many workspaces in one process and moves idle ones to object storage.
- **Backups.** A `git bundle` to object storage after changes, plus a daily volume snapshot. Restore one workspace from backup every week, automatically.

## Security before the first outside customer

1. Serve each workspace on its own subdomain of a separate domain, not the marketing domain. Custom CSS and uploaded files are customer-controlled.
2. Decide on external images. They currently load from any HTTPS address, so an agent misled by a document could leak text through an image URL. Block them by default when hosted.
3. Limit sign-in attempts and agent writes per token. Neither has a limit today.
4. Limit repository size and upload size per plan.
5. Record sign-ins, token changes, merges and permission changes.
6. Commission an outside penetration test before Business launches.

## Stages

Each stage ends on evidence, not on a date.

| Stage | Build | Move on when |
| --- | --- | --- |
| 1. Private pilot | One container per customer, set up by hand. Real accounts, backups, subdomains. No billing. | 5 teams use it weekly for a month, and at least 3 merge agent changes every week |
| 2. Paid beta | Sign-up, Stripe, roles, required reviews, GitHub sync, status page | 10 paying teams, and a restore drill passes every week |
| 3. General release | Shared workspace processes, idle workspaces to object storage, event stream | Cost per workspace is under 20% of its revenue |
| 4. Business | SAML, SCIM, audit log, regions, penetration test | A signed customer asks for each item before it is built |

GitHub sync is the riskiest item. Prototype it during stage 1: both sides can change the same branch, and the first version should refuse to guess, opening a review instead.

## What to measure

- **Main measure:** merged agent changes per workspace per week. It shows agents write useful text and people trust the review.
- **Getting started:** share of new workspaces that connect an agent and merge its first change within 7 days.
- **Quality:** share of agent branches merged, and how long they wait. A growing pile of old branches means review is the bottleneck.
- **Cost:** storage, processor time and support hours per workspace. Record these in stage 1, as there is no data yet to forecast from.

## Risks

| Risk | Response |
| --- | --- |
| Agents produce more than people can review | Group related branches, show a rendered comparison, allow automatic merge for chosen folders |
| Teams prefer documents inside their code repository | GitHub sync, so the choice is not exclusive |
| Free self-hosting removes the need to pay | Charge for running it, single sign-on, sync and audit, which are costly to do alone |
| A damaged repository loses customer data | Bundles, snapshots and the weekly restore drill |

## Decisions needed

1. **License.** Permissive helps adoption but lets anyone host a competitor. AGPL or a source-available license protects the service. Suggested: AGPL, with a commercial license available. Get legal advice before the first outside contribution.
2. **First market.** The plan assumes engineering teams with agents.
3. **Region.** Where the first servers and customer data live. If the first customers are in the EU, start there.
