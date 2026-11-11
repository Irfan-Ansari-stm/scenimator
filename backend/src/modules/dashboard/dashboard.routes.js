const router = require('express').Router();
const { requireAuth } = require('../../middleware/auth');
const { serviceQuery } = require('../../db/context');

const ALL_SECTIONS = [
  {
    key: 'dashboard',
    label: 'Dashboard & Cockpit',
    icon: 'LayoutDashboard',
    pages: [
      { id: 'overview', label: 'Overview & Metrics', href: '/dashboard' },
      { id: 'admin_hq', label: 'Super Admin HQ', href: '/admin?tab=dashboard' },
      { id: 'workspace', label: 'My Workspace', href: '/organization' },
      { id: 'activity_feed', label: 'Live Activity Feed', href: '/admin?tab=audit' }
    ]
  },
  {
    key: 'editor',
    label: 'Animation Studio & Editor',
    icon: 'Film',
    pages: [
      { id: 'studio_canvas', label: 'Studio Canvas', href: '/dashboard?studio=canvas' },
      { id: 'timeline', label: 'Timeline & Keyframes', href: '/dashboard?studio=timeline' },
      { id: 'rigging', label: 'Character Rigging Lab', href: '/dashboard?studio=rigging' },
      { id: 'scenes', label: 'Scene & Camera Manager', href: '/dashboard?studio=scenes' },
      { id: 'audio', label: 'Audio & Voice Tracks', href: '/dashboard?studio=audio' },
      { id: 'exports', label: 'Export & Render Queue', href: '/dashboard?studio=exports' }
    ]
  },
  {
    key: 'ai_animate',
    label: 'AI Animate & Creative Suite',
    icon: 'Sparkles',
    pages: [
      { id: 'prompt_to_anim', label: 'Prompt-to-Animation', href: '/ai/prompt-to-animation' },
      { id: 'ai_presets', label: 'AI Motion Presets', href: '/ai/motion-presets' },
      { id: 'ai_jobs', label: 'AI Generation Queue', href: '/ai/generation-queue' },
      { id: 'ai_models', label: 'AI Models & Guardrails', href: '/ai/models-guardrails' },
      { id: 'ai_credits', label: 'AI Credit Metering', href: '/ai/credit-metering' }
    ]
  },
  {
    key: 'projects',
    label: 'Project Management',
    icon: 'FolderKanban',
    pages: [
      { id: 'all_projects', label: 'All Projects', href: '/projects' },
      { id: 'shared_projects', label: 'Shared with Me', href: '/projects?filter=shared' },
      { id: 'templates', label: 'Template Gallery', href: '/projects?tab=templates' },
      { id: 'versions', label: 'Version History', href: '/projects?tab=versions' },
      { id: 'archive', label: 'Archived Projects', href: '/projects?filter=archived' },
      { id: 'trash', label: 'Trash & Recovery', href: '/projects?tab=trash' }
    ]
  },
  {
    key: 'assets',
    label: 'Content & Asset Management',
    icon: 'ImageIcon',
    pages: [
      { id: 'library', label: 'Asset Library', href: '/assets' },
      { id: 'characters', label: 'Characters & Rigged Avatars', href: '/assets/characters' },
      { id: 'backgrounds', label: 'Backgrounds & Scenery', href: '/assets/backgrounds' },
      { id: 'props', label: 'Props & Objects', href: '/assets/props' },
      { id: 'audio_clips', label: 'Sound FX & Audio Clips', href: '/assets/audio' },
      { id: 'uploads', label: 'Media Uploads', href: '/assets/uploads' },
      { id: 'stock_providers', label: 'Stock Providers (Pexels / Lottie)', href: '/assets/stock-providers' }
    ]
  },
  {
    key: 'presets',
    label: 'Presets & Design System',
    icon: 'Palette',
    pages: [
      { id: 'typography', label: 'Typography & Text Presets', href: '/presets/typography' },
      { id: 'vector_shapes', label: 'Vector Shapes Library', href: '/presets/vector-shapes' },
      { id: 'graphic_elements', label: 'Graphic Elements & Stickers', href: '/presets/graphic-elements' },
      { id: 'visual_effects', label: 'Visual Effects & Shaders', href: '/presets/visual-effects' },
      { id: 'motion_easing', label: 'Motion Easing & Transitions', href: '/presets/motion-easing' }
    ]
  },
  {
    key: 'render_export',
    label: 'Render & Export Engine',
    icon: 'Video',
    pages: [
      { id: 'active_renders', label: 'Active Render Jobs', href: '/render/active-jobs' },
      { id: 'render_nodes', label: 'Render Farm & Workers', href: '/render/workers' },
      { id: 'codecs', label: 'Export Codecs & Presets', href: '/render/export-presets' },
      { id: 'cdn_storage', label: 'Storage & CDN Delivery', href: '/render/storage-delivery' }
    ]
  },
  {
    key: 'organizations',
    label: 'Organization Management',
    icon: 'Building2',
    pages: [
      { id: 'all_orgs', label: 'Organizations & Workspaces', href: '/organization' },
      { id: 'members', label: 'Workspace Members', href: '/organization?tab=members' },
      { id: 'teams', label: 'Departments & Teams', href: '/organization?tab=teams' },
      { id: 'sso', label: 'SSO & SAML Authentication', href: '/organization?tab=sso' },
      { id: 'scim', label: 'SCIM User Provisioning', href: '/organization?tab=scim' },
      { id: 'isolation', label: 'Multi-Tenant Isolation', href: '/organization?tab=isolation' }
    ]
  },
  {
    key: 'users',
    label: 'User Management',
    icon: 'Users',
    pages: [
      { id: 'all_users', label: 'All Users Directory', href: '/users' },
      { id: 'sessions', label: 'Active User Sessions', href: '/users?tab=sessions' },
      { id: 'invite', label: 'Invitations & Onboarding', href: '/users?tab=invitations' },
      { id: 'suspended', label: 'Suspended Accounts', href: '/users?tab=suspended' },
      { id: 'credential_reset', label: 'Password & Security Resets', href: '/users?tab=security-resets' }
    ]
  },
  {
    key: 'roles',
    label: 'Role & Permission Management',
    icon: 'ShieldCheck',
    pages: [
      { id: 'roles_catalog', label: 'Roles Catalog', href: '/rbac' },
      { id: 'permissions', label: 'Permissions Registry', href: '/rbac?tab=permissions' },
      { id: 'matrix', label: 'RBAC Permission Matrix', href: '/rbac?tab=matrix' },
      { id: 'dashboard_access', label: 'Dashboard Access Control', href: '/rbac?tab=dashboard-access' }
    ]
  },
  {
    key: 'billing',
    label: 'Subscription & Billing',
    icon: 'CreditCard',
    pages: [
      { id: 'plans', label: 'Plans & Pricing Tiers', href: '/billing' },
      { id: 'invoices', label: 'Invoices & Receipts', href: '/billing?tab=invoices' },
      { id: 'usage', label: 'Usage & Quota Metering', href: '/billing?tab=usage' },
      { id: 'gateways', label: 'Payment Gateways & Stripe', href: '/billing?tab=gateways' },
      { id: 'licensing', label: 'Enterprise Licensing', href: '/billing?tab=licensing' }
    ]
  },
  {
    key: 'developer',
    label: 'API & Developer Platform',
    icon: 'Terminal',
    pages: [
      { id: 'api_keys', label: 'API Keys & Credentials', href: '/developer?tab=api-keys' },
      { id: 'webhooks', label: 'Webhooks & Dispatcher', href: '/developer?tab=webhooks' },
      { id: 'api_docs', label: 'OpenAPI Documentation', href: '/developer?tab=docs' },
      { id: 'rate_limits', label: 'Rate Limits & Quotas', href: '/developer?tab=rate-limits' }
    ]
  },
  {
    key: 'security',
    label: 'Security & Compliance',
    icon: 'Shield',
    pages: [
      { id: 'audit_trail', label: 'Security Audit Trail', href: '/security?tab=audit-trail' },
      { id: 'active_sessions', label: 'Active Sessions & MFA', href: '/security?tab=sessions' },
      { id: 'security_policies', label: 'Security Policies & Rules', href: '/security?tab=policies' },
      { id: 'data_residency', label: 'Data Residency & GDPR', href: '/security?tab=data-residency' }
    ]
  },
  {
    key: 'moderation',
    label: 'Content Moderation & Safety',
    icon: 'ShieldAlert',
    pages: [
      { id: 'mod_queue', label: 'Moderation Queue', href: '/moderation/queue' },
      { id: 'flagged_assets', label: 'Flagged Assets & Templates', href: '/moderation/flagged-assets' },
      { id: 'prompt_safety', label: 'Prompt Safety Violations', href: '/moderation/prompt-safety' },
      { id: 'dmca', label: 'DMCA & Takedown Notices', href: '/moderation/dmca' }
    ]
  },
  {
    key: 'analytics',
    label: 'Analytics & Reports',
    icon: 'BarChart3',
    pages: [
      { id: 'overview_metrics', label: 'Platform Overview & KPIs', href: '/analytics/overview' },
      { id: 'studio_stats', label: 'Studio & Render Metrics', href: '/analytics/studio-render' },
      { id: 'ai_analytics', label: 'AI Utilization Trends', href: '/analytics/ai-utilization' },
      { id: 'user_growth', label: 'User Growth & Retention', href: '/analytics/user-growth' },
      { id: 'health_reports', label: 'System Health Reports', href: '/analytics/system-health' }
    ]
  },
  {
    key: 'notifications',
    label: 'Notifications & Alerts',
    icon: 'Bell',
    pages: [
      { id: 'center', label: 'Notification Center', href: '/notifications/center' },
      { id: 'preferences', label: 'Alert Preferences', href: '/notifications/preferences' },
      { id: 'announcements', label: 'System Announcements', href: '/notifications/announcements' },
      { id: 'delivery_logs', label: 'Email & Webhook Logs', href: '/notifications/logs' }
    ]
  },
  {
    key: 'system',
    label: 'System Administration',
    icon: 'Sliders',
    pages: [
      { id: 'settings', label: 'System Settings', href: '/system/settings' },
      { id: 'flags', label: 'Feature Flags & Toggles', href: '/system/feature-flags' },
      { id: 'health', label: 'System Health & Nodes', href: '/system/health' },
      { id: 'database', label: 'Database Pools & Partitions', href: '/system/database' },
      { id: 'maintenance', label: 'Maintenance & Backups', href: '/system/maintenance' }
    ]
  },
  {
    key: 'account',
    label: 'My Account & Profile',
    icon: 'User',
    pages: [
      { id: 'profile', label: 'Profile Information', href: '/account/profile' },
      { id: 'security_pwd', label: 'Password & Security (2FA)', href: '/account/security' },
      { id: 'notif_settings', label: 'Notification Preferences', href: '/account/notifications' },
      { id: 'personal_tokens', label: 'Personal API Tokens', href: '/account/api-tokens' }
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

