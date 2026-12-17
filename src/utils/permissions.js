/**
 * lib/permissions.js – role → permission matrix for the Admin Panel.
 */
const ALL = [
  'dashboard.view', 'users.view', 'users.manage', 'properties.view', 'properties.manage',
  'chats.view', 'chats.moderate', 'notifications.send', 'reports.view',
  'settings.view', 'settings.manage', 'admins.manage', 'logs.view',
];

const ROLE_PERMISSIONS = {
  super_admin: ALL,
  admin: ALL.filter((p) => !['admins.manage', 'settings.manage'].includes(p)),
  moderator: ['dashboard.view', 'users.view', 'properties.view', 'properties.manage', 'chats.view', 'reports.view'],
};

const ROLES = Object.keys(ROLE_PERMISSIONS);
const can = (role, perm) => (ROLE_PERMISSIONS[role] || []).includes(perm);

module.exports = { ROLE_PERMISSIONS, ROLES, can };
