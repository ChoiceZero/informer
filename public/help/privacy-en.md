# Privacy

Informer runs on a server that you or your organization chose. The developer of Informer receives nothing from it: there is no analytics, no advertising and no crash reporting. The person who runs the server decides who gets in and answers for the data on it.

## What is on the server

| What | Where | How long |
| --- | --- | --- |
| Documents, images, settings and their history | `docs.git` | Until everything is deleted. Removing a document does not remove its older versions. |
| The name you typed at sign-in, on each change you made | `docs.git` | As long as the history |
| Review comments with the name of their author | `comments.json` | Until the branch is merged or deleted |
| Collaborators: name, role, a scrambled password that cannot be read back, and the GitHub name and number if you use GitHub | `auth.json` | Until an admin removes the person |
| Who started a branch | `owners.json` | Until the branch is merged or deleted |
| Names of agents and a fingerprint of their tokens | `auth.json` | Until the token is removed |

Next to your name, git needs an address. Informer makes one up from the name, ending in `informer.local`. It never asks for your real one.

If the server has no password, it uses the name of the computer account it runs under.

## What is in your browser

- One cookie that keeps you signed in for seven days. It holds your name or your number in the list of collaborators, and the end date, signed so nobody can change it.
- Your layout, language, colors and closed folders. They stay in this browser.

While you sign in with GitHub, a second cookie lasts ten minutes. It makes sure that the answer from GitHub belongs to you.

Someone who reads the published site gets no cookie. Only the choice of light or dark is kept, in their own browser.

## What leaves the server

- **Check for updates** asks GitHub for the list of releases. It is off until you press the button or turn on the daily check. GitHub sees the address of the server.
- **Changelog** gets the same list when someone opens it.
- **Continue with GitHub** opens GitHub in your browser, if an admin turned that on. The server then asks GitHub for your public name and account number. It asks for no permissions and keeps no GitHub token.
- **Report a bug** opens GitHub in your browser with the version, your browser and the kind of the last error filled in. Nothing is sent until you send it, and the report is public.
- An agent that you connect can read every document and branch. What its provider does with the text is up to that provider.
- An image that a document loads from another website tells that website the address of each reader.

If the site is published, everyone who can reach the server can read the documents on `main`.

## See, take or delete the data

**Settings**, **Data** exports the documents and settings, and can delete everything. A copy of `docs.git` has the full history. To remove one name or one text from the history, the person who runs the server has to rewrite it with git.
