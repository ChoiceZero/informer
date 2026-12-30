---
description: Give each person a role, invite them with a link and choose how they sign in.
sidebar_position: 2
---
# Add people

Sign in with `INFORMER_PASSWORD`, open **Settings**, **Security** and add each person with a role. Send them the link it shows. It works once, for a week, and lets them choose a password or connect an account.

## Roles

| Role | Can |
| --- | --- |
| Viewer | Read every document, review and version |
| Contributor | Suggest changes, which go to a review, comment, and connect their own agents |
| Editor | Commit to `main`, merge, and change every branch |
| Admin | Change settings, collaborators and everybody's agents, import, and delete everything |

## Accounts people already have

Open a provider under **Other accounts** on the same page. It shows the callback address to register there and a link to the place where you do it. Most providers accept only `https` addresses.

| Provider | Needs |
| --- | --- |
| GitHub, Google, GitLab, Discord | Client ID and secret |
| Microsoft | Client ID, secret and the ID of your directory |
| Okta, Keycloak, Authentik, Auth0 and others | Client ID, secret and the address of the server, under **Another OpenID Connect server** |

People connect their account by opening their invitation link, so an unknown account never gets in. On GitHub you can also enter a person's GitHub name instead of sending a link.

## A shared password

A password per role is the quick way for a larger group. Names typed with it are not verified, and neither are those typed with `INFORMER_PASSWORD`.
