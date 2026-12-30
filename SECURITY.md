# Security

## Report a problem

Please do not open a public issue. Use [Report a vulnerability](https://github.com/ChoiceZero/informer/security/advisories/new) in the Security tab of this repository. Only the maintainers can read it.

Say which version you use, what an attacker can do, and the steps to repeat it. The version is under About Informer.

## Supported versions

Only the newest release gets fixes.

## What Informer protects, and what it does not

- Everyone with `INFORMER_PASSWORD` is an admin, who can read, change and delete everything.
- Roles are checked on the server. A viewer who changes something, a contributor who changes `main` or a branch someone else started, or an editor who changes the settings has found a vulnerability.
- Everyone who signs in, viewers included, can read every branch, draft and version.
- Names typed with `INFORMER_PASSWORD` or a shared password are not verified. A collaborator's name only opens with their own password or connected account.
- An invitation link works for whoever uses it first. Send it privately.
- People who can push to `docs.git` on the server's disk are outside these roles.
- An agent does no more than its limits and its owner allow. One that reads or writes outside its folders, changes a branch it may not, or connects from an address that is not on its list has found a vulnerability.
- Limits by address need `INFORMER_PROXIES` to match the number of proxies in front. Agents without folder limits can read every branch and draft.
- An agent is allowed by whoever is signed in to the browser. The page shows where the request goes back to; the name in it comes from the client and is not verified.
- Informer does not do HTTPS itself. Put a proxy in front that does.
- Documents may contain any Markdown and HTML. A document that runs a script, in the app or on the published site, is a vulnerability.
- So is reading a draft, a branch or a comment without signing in, and an agent that changes `main`.
