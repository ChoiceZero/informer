---
description: Give your documents a public address that people, search engines and agents can read.
sidebar_position: 4
---
# Publish

Open **Settings**, **Site**, turn on **Public** next to `main` and choose **Publish**. Everything on `main` becomes readable at `/docs` without signing in, except drafts. Merging a change updates the site.

> [!WARNING]
> Publishing covers every document on `main`, not one at a time. Mark a document `draft: true` to hold it back.

Visitors who open your server then land on these pages. **Edit this page** at the bottom of the list asks them to sign in, and Informer checks whether they may edit. Before you publish, **Preview** shows the same pages to people who signed in.

## Publish a branch

Each branch has its own **Public** switch, also while `main` is private. Its pages are at `/docs/+<branch>`, with a `/` in the name written as `%2F`. **Preview** shows them to people who signed in before that, and **Show changes** opens the difference from `main`.

> [!WARNING]
> What people and agents save to a public branch shows at once, without a review. A branch holds every document it started with from `main`, so a public branch shows those too.

## What stays private

Drafts, reviews, comments, history and every branch that is not public. While nothing is public, visitors read that the instance has been made private and whom to ask.

## For agents and search engines

| Address | Contents |
| --- | --- |
| `/docs/<page>.md` | One page as Markdown |
| `/llms.txt` | A list of all pages with descriptions |
| `/llms-full.txt` | All pages in one file |
| `/sitemap.xml` | Page addresses for search engines |

## Versions

**Save main as a version** keeps today's documents at an address such as `/docs/@1.0`. Later changes to `main` do not touch it.

## Moving a page

While the site is published, renaming a document in Informer redirects its old address to the new one.
