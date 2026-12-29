---
sidebar_position: 1
---
# Write and review

Press `E` on any document to edit it, and `Ctrl S` (or `⌘ S`) to save. Each save asks what changed. That line becomes the entry in the version tree.

| Save with | What happens | Who can |
| --- | --- | --- |
| Commit to main | The change is in the documents at once | Editors and admins |
| Send for review | The change waits on a branch until an editor merges it | Contributors, editors and admins |

Your role is next to your name at the bottom left. An admin sets it under **Settings**, **Security**.

## Branches

The branch menu sits next to the document path. Switch to a branch to see the whole workspace as it is there. Create one when a change needs a second pair of eyes.

## Reviews

A branch that is ahead of `main` is listed under **Reviews**. Open it to see each changed line.

| Action | What it does |
| --- | --- |
| Merge into main | Publishes the branch and deletes it. Only editors and admins. |
| Update from main | Brings newer changes from `main` into the branch |
| Delete branch | Drops the changes |

If both sides changed the same lines, update the branch from `main`. The document then shows both versions between markers. Keep the text you want, remove the markers, and save.

Reviewers can leave comments on a branch. Connected agents read them and can push a fix. If a change breaks a link to another document, the review lists it.

## Going back

Open **Version tree**, pick a version and choose **Restore** on a document. Restoring makes a new version, so nothing is lost.
