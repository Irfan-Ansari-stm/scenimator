const router = require('express').Router();
const { requireAuth } = require('../../middleware/auth');
const { serviceQuery } = require('../../db/context');

const ALL_SECTIONS = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    icon: 'LayoutDashboard',
    pages: [
      { id: 'overview', label: 'Overview', href: '/dashboard' },
      { id: 'workspace', label: 'My Workspace', href: '/organization' }
    ]
  },
  {
    key: 'organizations',
    label: 'Organization Management',
    icon: 'Building2',
    pages: [
      { id: 'all', label: 'Organizations & Workspaces', href: '/organization' },
      { id: 'members', label: 'Team Members', href: '/organization?tab=members' },
      { id: 'teams', label: 'Departments & Teams', href: '/organization?tab=teams' }
    ]
  },
  {
    key: 'users',
    label: 'User Management',
    icon: 'Users',
    pages: [
      { id: 'all', label: 'All Users Directory', href: '/admin?tab=users' },
      { id: 'invite', label: 'Invite Users', href: '/organization?tab=members' },
      { id: 'activity', label: 'User Activity', href: '/admin?tab=audit' }
    ]
  },
  {
    key: 'roles',
    label: 'Role & Permission Management',
    icon: 'ShieldCheck',
    pages: [
      { id: 'roles', label: 'Roles Catalog', href: '/admin?tab=roles' },
      { id: 'permissions', label: 'Permissions Registry', href: '/admin?tab=permissions' },
      { id: 'matrix', label: 'Permission Matrix', href: '/admin?tab=matrix' },
      { id: 'dashboard_access', label: 'Dashboard Access Control', href: '/admin?tab=dashboard-access' }
    ]
  },
  {
    key: 'projects',
    label: 'Project Management',
    icon: 'FolderKanban',
    pages: [
      { id: 'all', label: 'All Projects', href: '/projects' },
      { id: 'templates', label: 'Template Gallery', href: '/templates' },
      { id: 'archive', label: 'Archived Projects', href: '/projects?tab=archived' }
    ]
  },
  {
    key: 'assets',
    label: 'Content & Asset Management',
    icon: 'ImageIcon',
    pages: [
      { id: 'library', label: 'Asset Library', href: '/assets' },
      { id: 'uploads', label: 'Media Uploads', href: '/assets?tab=uploads' },
      { id: 'categories', label: 'Asset Categories', href: '/assets?tab=categories' }
    ]
  },
  {
    key: 'editor',
    label: 'Editor Management',
    icon: 'Film',
    pages: [
      { id: 'studio', label: 'Animation Studio', href: '/editor' },
      { id: 'exports', label: 'Export Management', href: '/projects?tab=exports' },
      { id: 'settings', label: 'Project Settings', href: '/projects?tab=settings' }
    ]
  },
  {
    key: 'billing',
    label: 'Subscription & Billing',
    icon: 'CreditCard',
    pages: [
      { id: 'plans', label: 'Plans & Pricing', href: '/billing' },
      { id: 'invoices', label: 'Invoices & Receipts', href: '/billing?tab=invoices' },
      { id: 'usage', label: 'Usage & Quotas', href: '/billing?tab=usage' }
    ]
  },
  {
    key: 'security',
    label: 'Security & Compliance',
    icon: 'Lock',
    pages: [
      { id: 'audit', label: 'Audit Logs', href: '/admin?tab=audit' },
      { id: 'sessions', label: 'Active Sessions', href: '/admin?tab=security' },
      { id: 'policies', label: 'Security Policies', href: '/admin?tab=settings' }
    ]
  },
  {
    key: 'analytics',
    label: 'Analytics & Reports',
    icon: 'BarChart3',
    pages: [
      { id: 'overview', label: 'Usage Analytics', href: '/admin?tab=dashboard' },
      { id: 'activity', label: 'Activity Logs', href: '/admin?tab=audit' },
      { id: 'reports', label: 'System Reports', href: '/admin?tab=dashboard' }
    ]
  },
  {
    key: 'notifications',
    label: 'Notifications',
    icon: 'Bell',
    pages: [
      { id: 'center', label: 'Notification Center', href: '/notifications' },
      { id: 'preferences', label: 'Preferences', href: '/settings?tab=notifications' }
    ]
  },
  {
    key: 'system',
    label: 'System Administration',
    icon: 'Sliders',
    pages: [
      { id: 'settings', label: 'System Settings', href: '/admin?tab=settings' },
      { id: 'flags', label: 'Feature Flags', href: '/admin?tab=flags' },
      { id: 'moderation', label: 'Moderation Flags', href: '/admin?tab=moderation' },
      { id: 'health', label: 'System Health', href: '/admin?tab=health' }
    ]
  },
  {
    key: 'account',
    label: 'My Account',
    icon: 'User',
    pages: [
      { id: 'profile', label: 'Profile Information', href: '/settings' },
      { id: 'settings', label: 'Security & Password', href: '/settings?tab=security' }
    ]
  }
];

// GET /api/dashboard/config (or /api/v1/dashboard/config)
router.get('/config', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const isSuperAdmin = Boolean(
      req.user.isSuperAdmin || 
      req.user.roles?.includes('super_admin') || 
      req.user.roles?.includes('admin')
    );

    if (isSuperAdmin) {
      return res.status(200).json({
        isSuperAdmin: true,
        roles: req.user.roles || ['super_admin'],
        canManageDashboard: true,
        sections: ALL_SECTIONS.map((s) => ({
          ...s,
          isEnabled: true,
          pages: s.pages,
        })),
        allSections: ALL_SECTIONS,
      });
    }

    // Fetch user's role-specific configs from PostgreSQL
    const { rows: configRows } = await serviceQuery(
      `SELECT c.section_key, c.is_enabled, c.allowed_pages
       FROM app.role_dashboard_config c
       JOIN app.user_roles ur ON ur.role_id = c.role_id
       WHERE ur.user_id = $1`,
      [userId]
    );

    // Group configs by section_key across all assigned roles
    const sectionMap = new Map();
    for (const row of configRows) {
      if (!sectionMap.has(row.section_key)) {
        sectionMap.set(row.section_key, {
          isEnabled: row.is_enabled,
          allowedPages: new Set(Array.isArray(row.allowed_pages) ? row.allowed_pages : []),
        });
      } else {
        const existing = sectionMap.get(row.section_key);
        if (row.is_enabled) existing.isEnabled = true;
        if (Array.isArray(row.allowed_pages)) {
          row.allowed_pages.forEach((p) => existing.allowedPages.add(p));
        }
      }
    }

    // Default fallback if no specific role config is in DB
    const effectiveSections = ALL_SECTIONS.map((sec) => {
      const conf = sectionMap.get(sec.key);
      const isEnabled = conf ? conf.isEnabled : (sec.key === 'dashboard' || sec.key === 'projects' || sec.key === 'account' || sec.key === 'notifications');
      const allowedPageSet = conf ? conf.allowedPages : new Set(sec.pages.map((p) => p.id));

      const visiblePages = sec.pages.filter((p) => allowedPageSet.size === 0 || allowedPageSet.has(p.id) || allowedPageSet.has('*'));

      return {
        key: sec.key,
        label: sec.label,
        icon: sec.icon,
        isEnabled,
        pages: visiblePages,
      };
    }).filter((s) => s.isEnabled && s.pages.length > 0);

    return res.status(200).json({
      isSuperAdmin: false,
      roles: req.user.roles || ['user'],
      canManageDashboard: false,
      sections: effectiveSections,
      allSections: ALL_SECTIONS,
    });
  } catch (err) {
    console.error('Error fetching dashboard config:', err);
    return res.status(500).json({ error: { message: 'Failed to retrieve dashboard configuration' } });
  }
});

module.exports = {
  router,
  ALL_SECTIONS,
};

