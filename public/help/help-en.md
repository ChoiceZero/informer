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

- **Edit** changes the open document. When you save, editors choose **Commit to main** or **Send for review**. Contributors see **Suggest a change** instead, and what they save always goes to a review.
- **Preview** on the left shows the documents as readers see them. **Edit this page** at the bottom of its list leads back.
- Paste or drop an image into the editor to add it. It is saved together with the text.
- **Rename or move** is in the menu with three dots. On a published site, the old address keeps working.
- To bring back an older text, open **Version tree**, pick the version and choose **Restore**.
- Drag a panel by its title to move it. **Settings**, **Layout** has the same choices as lists.
- **Settings**, **Appearance** changes the name, the logo and the colors for everyone.
- **Settings**, **Sidebar** changes the colors, sizes, entries and links of the sidebar.
- **Settings**, **Preview** changes the published site: logo, color scheme, bars, panels, links and the HTML of the page. A sample shows the result before you save.
- **Settings**, **Security** adds collaborators, sets what each may do, and chooses how people sign in. Only admins see it.
- **Settings**, **Agents** connects AI agents, sets what each may read and change, pauses them, and shows what they did. Contributors and editors see their own agents, admins see all.
- **Settings**, **Data** saves everything on main to one file, reads such a file back, or deletes everything.
- **Statistics** in the menu with your name shows changes per week and the documents that nobody touched for longest.
- **Check for updates** in [About Informer](#/about) asks GitHub for a newer version. **Settings**, **Site** can do it every day.

## When something goes wrong

### Someone else saved the document first

Your text is still in the editor. Save again, choose **Send for review**, and merge the two versions in the review.

### A branch conflicts with main

Open its review and choose **Update from main**. The document then shows both texts between `<<<<<<<` and `>>>>>>>`. Keep what you want, delete the marks, save, and merge.

### Your session ended

A sign-in lasts seven days. Sign in again in another tab, then go back and save.

### I cannot change a document

Your role is next to your name at the bottom left. Viewers read, contributors suggest changes, editors commit to `main` and merge, admins also manage the workspace. An admin can change your role.

### I forgot my password

Ask an admin for a **New link**. It lets you choose another password and works for one week. Admins who have no other way in use `INFORMER_PASSWORD`, which the person who runs the server sets, together with a name that no collaborator has. Changing that one signs out everybody who used it.

### An agent cannot connect

Open it under **Settings**, **Agents**. The page shows whether it is paused, whether its time ran out, and under **Activity** why it was refused. **Resume** starts a paused agent again. When its time ran out, **New token** or connecting again brings it back with its limits. No agent can write to `main`, so a refused write there is expected.

### The server cannot be reached

Your open text is not lost. Leave the tab open and save again once the server is back.

## Where your data is

Everything is on the server that runs Informer, in its data folder: documents and their history in `docs.git`, review comments in `comments.json`, who started which branch in `owners.json`, collaborators and agent tokens in `auth.json`, and what agents did in the last 30 days in the `activity` folder. Your layout, language and colors are kept in this browser.

[Privacy](#/privacy) lists what is stored, for how long, and what leaves the server.

## Report a bug

[About Informer](#/about) has a button that opens a bug report with your version filled in.
