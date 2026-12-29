// Accounts people can sign in with, besides a password. Shared by the app and the server.
// `page` is where an admin registers Informer. All but GitHub speak OpenID Connect.
export const PROVIDERS = {
  github: { name: 'GitHub', issuer: 'https://github.com', page: 'https://github.com/settings/developers' },
  google: { name: 'Google', issuer: 'https://accounts.google.com', page: 'https://console.cloud.google.com/apis/credentials' },
  microsoft: { name: 'Microsoft', page: 'https://entra.microsoft.com' }, // the issuer depends on the tenant
  gitlab: { name: 'GitLab', issuer: 'https://gitlab.com', page: 'https://gitlab.com/-/user_settings/applications' },
  discord: { name: 'Discord', issuer: 'https://discord.com', page: 'https://discord.com/developers/applications' },
  oidc: { name: 'OpenID Connect' }, // any other server, with the address and name an admin enters
}
