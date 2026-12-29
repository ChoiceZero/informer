# Security

## Report a problem

Please do not open a public issue. Use [Report a vulnerability](https://github.com/ChoiceZero/informer/security/advisories/new) in the Security tab of this repository. Only the maintainers can read it.

Say which version you use, what an attacker can do, and the steps to repeat it. The version is under About Informer.

## Supported versions

Only the newest release gets fixes.

## What Informer protects, and what it does not

- Everyone with the shared password can read, change and delete everything. The names people type at sign-in are not verified.
- An agent token can read everything and write to every branch except `main`.
- Informer does not do HTTPS itself. Put a proxy in front that does.
- Documents may contain any Markdown and HTML. A document that runs a script, in the app or on the published site, is a vulnerability.
- So is reading a draft, a branch or a comment without signing in, and an agent that changes `main`.
