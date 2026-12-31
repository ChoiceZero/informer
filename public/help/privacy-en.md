# Privacy

Informer runs on a server that you or your organization chose. The developer of Informer receives nothing from it: there is no analytics, no advertising and no crash reporting. The person who runs the server decides who gets in and answers for the data on it.

## What is on the server

| What | Where | How long |
| --- | --- | --- |
| Documents, images, settings and their history | `docs.git` | Until everything is deleted. Removing a document does not remove its older versions. |
| The name you typed at sign-in, on each change you made | `docs.git` | As long as the history |
| Review comments with the name of their author | `comments.json` | Until the branch is deleted in the app. Merging there does that too, unless somebody added to the branch meanwhile. |
| Collaborators: name, role, a scrambled password that cannot be read back, and the number of each account they connected | `auth.json` | Until an admin removes the person |
| Who started a branch | `owners.json` | Until the branch is deleted in the app. Merging there does that too, unless somebody added to the branch meanwhile. |
| Agents: name, limits, who connected them, when they were last used, and a fingerprint of their secrets | `auth.json` | Until the agent is disconnected |
| What agents did: time, name of the agent, document, branch, the words it searched for, and why it was refused, with its network address if that was the reason | `activity` | 30 days, and up to 2 more until the file of that day is removed |
| Where the static site is deployed to, with the access token for it | `deploy.json` | Until an admin chooses **Forget**, or everything is deleted |
| The network address and the name typed with a wrong password | Memory only | 15 minutes, or until the server restarts |

Next to your name, git needs an address. Informer makes one up from the name, ending in `informer.local`. It never asks for your real one.

If the server has no password, it uses the name of the computer account it runs under.

## What is in your browser

- One cookie that keeps you signed in for seven days. It holds your name or your number in the list of collaborators, and the end date, signed so nobody can change it.
- Your layout, language, colors and closed folders. They stay in this browser.

While you sign in with an account from somewhere else, such as Google, a second cookie lasts ten minutes. It makes sure that the answer belongs to you.

Someone who reads the published site gets no cookie. Only the choice of light or dark is kept, in their own browser.

## What leaves the server

- **Check for updates** asks GitHub for the list of releases. It is off until you press the button or turn on the daily check. GitHub sees the address of the server.
- **Changelog** gets the same list when someone opens it.
- Signing in with GitHub, Google, Microsoft, GitLab, Discord or another provider opens its page in your browser, if an admin turned that on. The server then asks it which account signed in and keeps only the number of that account. On GitHub it also reads the public name. It does not ask for your address or contacts, and keeps no token.
- **Report a bug** opens GitHub in your browser with the version, your browser and the kind of the last error filled in. Nothing is sent until you send it, and the report is public.
- **Deploy static site** sends everything visitors can read to the git repository that an admin entered, with the access token for it. It happens only when an admin presses the button. What the host of that repository keeps is up to that host.
- An agent that you connect can read every document and branch, unless you limit it to some folders. What its provider does with the text is up to that provider.
- An image that a document loads from another website tells that website the address of each reader.

If `main` is public, everyone who can reach the server can read its documents. The same goes for every other branch that an admin made public.

## See, take or delete the data

**Settings**, **Data** exports the documents and settings, and can delete all documents, their history, branches, comments, agents and their activity. Collaborators and sign-in methods stay: remove those under **Settings**, **Security**. Only admins see both pages. A copy of `docs.git` has the full history. To remove one name or one text from the history, the person who runs the server has to rewrite it with git.
