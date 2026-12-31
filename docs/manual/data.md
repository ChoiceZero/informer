---
title: Back up and move
description: Copy the data folder, mirror the documents to another git server, or bring in documents you have.
sidebar_position: 5
---
# Back up and move

## What is in the data folder

| File | Contents |
| --- | --- |
| `docs.git` | Documents, images, settings and their whole history, as an ordinary bare git repository |
| `auth.json` | The session key, collaborators with hashed passwords, secrets of sign-in providers, and agents with hashed tokens |
| `comments.json` | Review comments |
| `owners.json` | Who started each branch |
| `public.json` | Which branches besides `main` are public |
| `deploy.json` | Where the static site is pushed to, and the access token for it |
| `activity` | What agents did in the last 30 days, one file per day |

A copy of the folder is a full backup. Stop Informer and pushes to `docs.git` while you copy, or use a snapshot of the disk: a copy made during a save can miss part of it.

> [!WARNING]
> Keep `auth.json` and `deploy.json` private. Whoever has the first can sign in as anybody, and the second holds a token that can write to your repository.

## Mirror the documents

```sh
git --git-dir data/docs.git push --mirror git@github.com:you/docs.git
```

`--mirror` overwrites the target, so use an empty repository. You can also clone `docs.git` or push into it. Open pages pick up the change.

**Settings**, **Data** exports `main` to one file without the history, and reads such a file back.

## Come from GitBook or Docusaurus

Commit your Markdown files to a clone of `docs.git` and push.

| Carries over | Does not |
| --- | --- |
| Callouts, GitBook tabs, steppers and code titles | MDX components and imports |
| Docusaurus and VitePress code titles and line marks | GitBook cards tables |
| `title`, `description`, `sidebar_position` and `draft` | The order in `SUMMARY.md` |
