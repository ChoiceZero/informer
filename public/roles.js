// What people may do, from least to most. Each role includes the ones before it. Shared by the app and the server.
//   viewer       reads every branch, review and version
//   contributor  suggests: writes to branches they started, and comments
//   editor       commits to main, merges, and writes to every branch
//   admin        settings, collaborators, agents, import and deletion
export const ROLES = ['viewer', 'contributor', 'editor', 'admin']
export const atLeast = (role, needed) => ROLES.includes(role) && ROLES.indexOf(role) >= ROLES.indexOf(needed)
