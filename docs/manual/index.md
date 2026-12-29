---
title: Informer documentation
description: Install Informer, invite people, connect agents and publish your documents.
---
# Informer documentation

Informer is documentation you host yourself. Every document is a Markdown file in a git repository. AI agents write on branches, and nothing reaches `main` until a person merges it.

:::cards
- [Install](install.md) With Docker, or with Node and git
- [Add people](people.md) Roles, invitations and ways to sign in
- [Connect an agent](guides/agents.md) Claude Code, Cursor or any MCP client
- [Tutorials](tutorials.md) First review, first agent, first published site
:::

## How changes reach readers

1. Someone, or an agent, sends a change for review. It waits on a branch.
2. The branch appears under **Reviews** with its differences.
3. An editor merges it into `main`.
4. If the site is published, readers see the change at once.

Editors can also commit straight to `main`. Contributors and agents cannot.

> [!NOTE]
> Informer made these pages from Markdown files in its own repository. They are a saved copy without a server behind them, so search and **Edit this page** are missing here. A site that you publish from your server has both.
