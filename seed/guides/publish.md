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

## Host it without Informer

**Settings**, **Site**, **Static site** turns everything visitors can read into plain files, for example when your Informer should not be on the internet. Turn on **Public** first: what is private here is not in the files. Search and editing are left out, as they need the server.

Enter the address where people will open the site, then choose one:

- **Export static site** downloads a zip. Unpack it so that its files are at that address.
- **Deploy static site** pushes the files to a branch of a git repository over `https`. The button then becomes **Update static site**: press it when the documents changed, as this does not happen by itself.

For GitHub Pages:

1. Create a repository. Its site gets the address `https://<you>.github.io/<repository>`.
2. Under your GitHub settings, create a fine-grained token that has only this repository, with **Contents** set to read and write.
3. In Informer, enter the address of the site, the repository, a branch such as `gh-pages` and the token, and deploy.
4. In the settings of the repository, open **Pages** and choose that branch.

> [!WARNING]
> The site is a copy. Turning off **Public** in Informer does not take it down, and its branch keeps older versions in its history. To take it down, remove it at its host.

## Moving a page

While the site is published, renaming a document in Informer redirects its old address to the new one.
