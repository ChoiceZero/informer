// What people may do, from least to most. Each role includes the ones before it. Shared by the app and the server.
//   viewer       reads every branch, review and version
//   contributor  suggests: writes to branches they or their agents started, and comments
//   editor       commits to main, merges, and writes to every branch
//   admin        settings, collaborators, everybody's agents, import and deletion
export const ROLES = ['viewer', 'contributor', 'editor', 'admin']
export const atLeast = (role, needed) => ROLES.includes(role) && ROLES.indexOf(role) >= ROLES.indexOf(needed)

// What an agent may do, from least to most: read, also comment, also suggest changes on branches.
export const ACCESS = ['read', 'comment', 'suggest']
// How many days an agent may connect before somebody has to renew it. 0 is without end.
export const DAYS = [7, 30, 90, 365, 0]
