// Role-based access control. Roles inherit nothing implicitly: each lists its permissions.
export const PERMISSIONS = {
  'admin.access': 'Open the administration dashboard',
  'users.view': 'View all users',
  'users.manage': 'Change roles, suspend and restore users',
  'moderation.manage': 'Review reports, hide posts and comments',
  'gifts.manage': 'Create, edit, publish and disable gifts',
  'categories.manage': 'Manage gift categories',
  'lab.access': 'Use the Gift Laboratory',
  'coins.manage': 'Grant/deduct simulated coins and manage promo codes',
  'transactions.view': 'View all coin and gift transactions',
  'stats.view': 'View gift statistics',
  'logs.view': 'View activity logs',
};

export const ROLES = {
  member: [],
  designer: ['lab.access', 'gifts.manage', 'stats.view'],
  moderator: ['admin.access', 'users.view', 'moderation.manage', 'logs.view', 'stats.view'],
  admin: Object.keys(PERMISSIONS),
};

export const permissionsFor = (role) => ROLES[role] ?? [];
export const can = (user, perm) => !!user && permissionsFor(user.role).includes(perm);
