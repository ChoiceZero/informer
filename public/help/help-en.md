# Help

New here? The [tutorials](#/tutorials) take a few minutes each.

## Shortcuts

| Key | What it does |
| --- | --- |
| `Ctrl K` | Search documents or run a command. On a Mac, use `⌘` for `Ctrl`. |
| `E` | Edit the open document |
| `Ctrl S` | Save while editing |
| `[` and `]` | Show or hide the panels on the left and right |
| `/` | Search on the published site |

## Common tasks

- **Edit** changes the open document. When you save, choose the current branch or **New branch**.
- Paste or drop an image into the editor to upload it.
- **Rename or move** is in the menu with three dots. On a published site, the old address keeps working.
- To bring back an older text, open **Version tree**, pick the version and choose **Restore**.
- Drag a panel by its title to move it. **Settings**, **Layout** has the same choices as lists.
- **Settings**, **Appearance** changes the name, the logo and the colors for everyone.
- **Settings**, **Data** saves everything on main to one file, reads such a file back, or deletes everything.
- **Statistics** in the menu with your name shows changes per week and the documents that nobody touched for longest.
- **Check for updates** in [About Informer](#/about) asks GitHub for a newer version. **Settings**, **Site** can do it every day.

## When something goes wrong

### Someone else saved the document first

Your text is still in the editor. Save again, choose **New branch**, and merge the two versions in the review.

### A branch conflicts with main

Open its review and choose **Update from main**. The document then shows both texts between `<<<<<<<` and `>>>>>>>`. Keep what you want, delete the marks, save, and merge.

### Your session ended

A sign-in lasts seven days. Sign in again in another tab, then go back and save.

### I do not know the password

Everyone shares one password. The person who runs the server sets it as `INFORMER_PASSWORD`. Changing it signs everyone out.

### An agent cannot connect

Its token may have been removed. Create a new one in **Settings**, **Agents**. Agents can write to any branch except `main`, so a refused write to `main` is expected.

### The server cannot be reached

Your open text is not lost. Leave the tab open and save again once the server is back.

## Where your data is

Everything is on the server that runs Informer, in its data folder: documents and their history in `docs.git`, review comments in `comments.json`, agent tokens in `auth.json`. Your layout, language and colors are kept in this browser.

[Privacy](#/privacy) lists what is stored, for how long, and what leaves the server.

## Report a bug

[About Informer](#/about) has a button that opens a bug report with your version filled in.
