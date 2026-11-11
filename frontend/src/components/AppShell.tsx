'use client';

import { useEffect, useState, useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { 
  Bell, Building2, CreditCard, FolderKanban, Image as ImageIcon, 
  LayoutDashboard, LogOut, Menu, Settings, ShieldCheck, 
  Plus, X, ChevronDown, ChevronRight, Users, Film, Lock, 
  BarChart3, Sliders, User as UserIcon, Check,
  ExternalLink, Sparkles, Palette, Video, Terminal, ShieldAlert, Cpu, Layers
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';
import { HeaderProfile } from './HeaderProfile';
import { ThemeToggle } from './ThemeToggle';
import { Modal, PageLoader, Field, Spinner, errMsg } from './ui';
import { useAuth } from '@/lib/auth';
import { api, session } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { DashboardSection, DashboardPage } from '@/lib/types';

// Icon lookup dictionary
const ICON_MAP: Record<string, any> = {
  LayoutDashboard,
  Building2,
  Users,
  ShieldCheck,
  FolderKanban,
  ImageIcon,
  Film,
  CreditCard,
  Lock,
  BarChart3,
  Bell,
  Sliders,
  User: UserIcon,
  Sparkles,
  Palette,
  Video,
  Terminal,
  ShieldAlert,
  Cpu,
  Layers,
};

// Standard default sections as reliable fallback
const DEFAULT_FALLBACK_SECTIONS: DashboardSection[] = [
  {
    key: 'dashboard',
    label: 'Dashboard & Cockpit',
    icon: 'LayoutDashboard',
    isEnabled: true,
    pages: [
      { id: 'overview', label: 'Overview & Metrics', href: '/dashboard' },
      { id: 'admin_hq', label: 'Super Admin HQ', href: '/admin?tab=dashboard' },
      { id: 'workspace', label: 'My Workspace', href: '/organization' },
      { id: 'activity_feed', label: 'Live Activity Feed', href: '/admin?tab=audit' },
    ],
  },
  {
    key: 'editor',
    label: 'Animation Studio & Editor',
    icon: 'Film',
    isEnabled: true,
    pages: [
      { id: 'studio_canvas', label: 'Studio Canvas', href: '/studio/canvas' },
      { id: 'timeline', label: 'Timeline & Keyframes', href: '/studio/timeline' },
      { id: 'rigging', label: 'Character Rigging Lab', href: '/studio/character-rigging' },
      { id: 'scenes', label: 'Scene & Camera Manager', href: '/studio/scene-camera' },
      { id: 'audio', label: 'Audio & Voice Tracks', href: '/studio/audio' },
      { id: 'exports', label: 'Export & Render Queue', href: '/studio/render-queue' },
    ],
  },
  {
    key: 'ai_animate',
    label: 'AI Animate & Creative Suite',
    icon: 'Sparkles',
    isEnabled: true,
    pages: [
      { id: 'prompt_to_anim', label: 'Prompt-to-Animation', href: '/ai/prompt-to-animation' },
      { id: 'ai_presets', label: 'AI Motion Presets', href: '/ai/motion-presets' },
      { id: 'ai_jobs', label: 'AI Generation Queue', href: '/ai/generation-queue' },
      { id: 'ai_models', label: 'AI Models & Guardrails', href: '/ai/models-guardrails' },
      { id: 'ai_credits', label: 'AI Credit Metering', href: '/ai/credit-metering' },
    ],
  },
  {
    key: 'projects',
    label: 'Project Management',
    icon: 'FolderKanban',
    isEnabled: true,
    pages: [
      { id: 'all_projects', label: 'All Projects', href: '/projects' },
      { id: 'shared_projects', label: 'Shared with Me', href: '/projects?filter=shared' },
      { id: 'templates', label: 'Template Gallery', href: '/projects?tab=templates' },
      { id: 'versions', label: 'Version History', href: '/projects?tab=versions' },
      { id: 'archive', label: 'Archived Projects', href: '/projects?filter=archived' },
      { id: 'trash', label: 'Trash & Recovery', href: '/projects?tab=trash' },
    ],
  },
  {
    key: 'assets',
    label: 'Content & Asset Management',
    icon: 'ImageIcon',
    isEnabled: true,
    pages: [
      { id: 'library', label: 'Asset Library', href: '/assets' },
      { id: 'characters', label: 'Characters & Rigged Avatars', href: '/assets/characters' },
      { id: 'backgrounds', label: 'Backgrounds & Scenery', href: '/assets/backgrounds' },
      { id: 'props', label: 'Props & Objects', href: '/assets/props' },
      { id: 'audio_clips', label: 'Sound FX & Audio Clips', href: '/assets/audio' },
      { id: 'uploads', label: 'Media Uploads', href: '/assets/uploads' },
      { id: 'stock_providers', label: 'Stock Providers (Pexels / Lottie)', href: '/assets/stock-providers' },
    ],
  },
  {
    key: 'presets',
    label: 'Presets & Design System',
    icon: 'Palette',
    isEnabled: true,
    pages: [
      { id: 'typography', label: 'Typography & Text Presets', href: '/presets/typography' },
      { id: 'vector_shapes', label: 'Vector Shapes Library', href: '/presets/vector-shapes' },
      { id: 'graphic_elements', label: 'Graphic Elements & Stickers', href: '/presets/graphic-elements' },
      { id: 'visual_effects', label: 'Visual Effects & Shaders', href: '/presets/visual-effects' },
      { id: 'motion_easing', label: 'Motion Easing & Transitions', href: '/presets/motion-easing' },
    ],
  },
  {
    key: 'render_export',
    label: 'Render & Export Engine',
    icon: 'Video',
    isEnabled: true,
    pages: [
      { id: 'active_renders', label: 'Active Render Jobs', href: '/render/active-jobs' },
      { id: 'render_nodes', label: 'Render Farm & Workers', href: '/render/workers' },
      { id: 'codecs', label: 'Export Codecs & Presets', href: '/render/export-presets' },
      { id: 'cdn_storage', label: 'Storage & CDN Delivery', href: '/render/storage-delivery' },
    ],
  },
  {
    key: 'organizations',
    label: 'Organization Management',
    icon: 'Building2',
    isEnabled: true,
    pages: [
      { id: 'all_orgs', label: 'Organizations & Workspaces', href: '/organization' },
      { id: 'members', label: 'Workspace Members', href: '/organization?tab=members' },
      { id: 'teams', label: 'Departments & Teams', href: '/organization?tab=teams' },
      { id: 'sso', label: 'SSO & SAML Authentication', href: '/organization?tab=sso' },
      { id: 'scim', label: 'SCIM User Provisioning', href: '/organization?tab=scim' },
      { id: 'isolation', label: 'Multi-Tenant Isolation', href: '/organization?tab=isolation' },
    ],
  },
  {
    key: 'users',
    label: 'User Management',
    icon: 'Users',
    isEnabled: true,
    pages: [
      { id: 'all_users', label: 'All Users Directory', href: '/users' },
      { id: 'sessions', label: 'Active User Sessions', href: '/users?tab=sessions' },
      { id: 'invite', label: 'Invitations & Onboarding', href: '/users?tab=invitations' },
      { id: 'suspended', label: 'Suspended Accounts', href: '/users?tab=suspended' },
      { id: 'credential_reset', label: 'Password & Security Resets', href: '/users?tab=security-resets' },
    ],
  },
  {
    key: 'roles',
    label: 'Role & Permission Management',
    icon: 'ShieldCheck',
    isEnabled: true,
    pages: [
      { id: 'roles_catalog', label: 'Roles Catalog', href: '/rbac' },
      { id: 'permissions', label: 'Permissions Registry', href: '/rbac?tab=permissions' },
      { id: 'matrix', label: 'RBAC Permission Matrix', href: '/rbac?tab=matrix' },
      { id: 'dashboard_access', label: 'Dashboard Access Control', href: '/rbac?tab=dashboard-access' },
    ],
  },
  {
    key: 'billing',
    label: 'Subscription & Billing',
    icon: 'CreditCard',
    isEnabled: true,
    pages: [
      { id: 'plans', label: 'Plans & Pricing Tiers', href: '/billing' },
      { id: 'invoices', label: 'Invoices & Receipts', href: '/billing?tab=invoices' },
      { id: 'usage', label: 'Usage & Quota Metering', href: '/billing?tab=usage' },
      { id: 'gateways', label: 'Payment Gateways & Stripe', href: '/billing?tab=gateways' },
      { id: 'licensing', label: 'Enterprise Licensing', href: '/billing?tab=licensing' },
    ],
  },
  {
    key: 'developer',
    label: 'API & Developer Platform',
    icon: 'Terminal',
    isEnabled: true,
    pages: [
      { id: 'api_keys', label: 'API Keys & Credentials', href: '/developer?tab=api-keys' },
      { id: 'webhooks', label: 'Webhooks & Dispatcher', href: '/developer?tab=webhooks' },
      { id: 'api_docs', label: 'OpenAPI Documentation', href: '/developer?tab=docs' },
      { id: 'rate_limits', label: 'Rate Limits & Quotas', href: '/developer?tab=rate-limits' },
    ],
  },
  {
    key: 'security',
    label: 'Security & Compliance',
    icon: 'Shield',
    isEnabled: true,
    pages: [
      { id: 'audit_trail', label: 'Security Audit Trail', href: '/security?tab=audit-trail' },
      { id: 'active_sessions', label: 'Active Sessions & MFA', href: '/security?tab=sessions' },
      { id: 'security_policies', label: 'Security Policies & Rules', href: '/security?tab=policies' },
      { id: 'data_residency', label: 'Data Residency & GDPR', href: '/security?tab=data-residency' },
    ],
  },
  {
    key: 'moderation',
    label: 'Content Moderation & Safety',
    icon: 'ShieldAlert',
    isEnabled: true,
    pages: [
      { id: 'mod_queue', label: 'Moderation Queue', href: '/moderation/queue' },
      { id: 'flagged_assets', label: 'Flagged Assets & Templates', href: '/moderation/flagged-assets' },
      { id: 'prompt_safety', label: 'Prompt Safety Violations', href: '/moderation/prompt-safety' },
      { id: 'dmca', label: 'DMCA & Takedown Notices', href: '/moderation/dmca' },
    ],
  },
  {
    key: 'analytics',
    label: 'Analytics & Reports',
    icon: 'BarChart3',
    isEnabled: true,
    pages: [
      { id: 'overview_metrics', label: 'Platform Overview & KPIs', href: '/analytics/overview' },
      { id: 'studio_stats', label: 'Studio & Render Metrics', href: '/analytics/studio-render' },
      { id: 'ai_analytics', label: 'AI Utilization Trends', href: '/analytics/ai-utilization' },
      { id: 'user_growth', label: 'User Growth & Retention', href: '/analytics/user-growth' },
      { id: 'health_reports', label: 'System Health Reports', href: '/analytics/system-health' },
    ],
  },
  {
    key: 'notifications',
    label: 'Notifications & Alerts',
    icon: 'Bell',
    isEnabled: true,
    pages: [
      { id: 'center', label: 'Notification Center', href: '/notifications/center' },
      { id: 'preferences', label: 'Alert Preferences', href: '/notifications/preferences' },
      { id: 'announcements', label: 'System Announcements', href: '/notifications/announcements' },
      { id: 'delivery_logs', label: 'Email & Webhook Logs', href: '/notifications/logs' },
    ],
  },
  {
    key: 'system',
    label: 'System Administration',
    icon: 'Sliders',
    isEnabled: true,
    pages: [
      { id: 'settings', label: 'System Settings', href: '/system/settings' },
      { id: 'flags', label: 'Feature Flags & Toggles', href: '/system/feature-flags' },
      { id: 'health', label: 'System Health & Nodes', href: '/system/health' },
      { id: 'database', label: 'Database Pools & Partitions', href: '/system/database' },
      { id: 'maintenance', label: 'Maintenance & Backups', href: '/system/maintenance' },
    ],
  },
  {
    key: 'account',
    label: 'My Account & Profile',
    icon: 'User',
    isEnabled: true,
    pages: [
      { id: 'profile', label: 'Profile Information', href: '/account/profile' },
      { id: 'security_pwd', label: 'Password & Security (2FA)', href: '/account/security' },
      { id: 'notif_settings', label: 'Notification Preferences', href: '/account/notifications' },
      { id: 'personal_tokens', label: 'Personal API Tokens', href: '/account/api-tokens' },
    ],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, ready, orgs, orgId, setOrg, signOut, reloadOrgs } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const searchParams = useSearchParams();

  const [menu, setMenu] = useState(false);
  const [newOrg, setNewOrg] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  // Single-expanded accordion: stores exactly ONE open section key or null
  const [openSection, setOpenSection] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem('ap_sidebar_open_section') || null;
    } catch {}
    return null;
  });

  // Query dynamic role-based dashboard navigation configuration from backend
  const { data: configData } = useQuery({
    queryKey: ['dashboard', 'config'],
    queryFn: () => api.dashboard.config(),
    staleTime: 60_000,
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [ready, user, router, path]);

  useEffect(() => setMenu(false), [path]);

  // Single-accordion toggle: opening one collapses all others
  const toggleSection = (key: string) => {
    setOpenSection((prev) => {
      const next = prev === key ? null : key;
      try {
        if (next) {
          localStorage.setItem('ap_sidebar_open_section', next);
        } else {
          localStorage.removeItem('ap_sidebar_open_section');
        }
      } catch {}
      return next;
    });
  };

  // Sections to display
  const activeSections: DashboardSection[] = useMemo(() => {
    const source = configData?.sections || DEFAULT_FALLBACK_SECTIONS;
    const isSuper = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin'));

    if (isSuper) return source;

    // Filter by allowed role configuration
    return source.filter((sec) => sec.isEnabled);
  }, [configData, user]);

  // Auto-expand ONLY the section containing current route, closing all others
  useEffect(() => {
    let currentKey: string | null = null;
    for (const sec of activeSections) {
      const isCurrent = sec.pages.some((p) => {
        const [baseHref] = p.href.split('?');
        return isPageActive(p.href) || path === baseHref || path.startsWith(baseHref + '/');
      });
      if (isCurrent) {
        currentKey = sec.key;
        break;
      }
    }

    if (currentKey) {
      setOpenSection(currentKey);
      try {
        localStorage.setItem('ap_sidebar_open_section', currentKey);
      } catch {}
    }
  }, [path, activeSections]);

  const isPageActive = (href: string) => {
    const [baseHref, query] = href.split('?');

    // Strict exact route matching for System Administration subroutes
    if (href.startsWith('/system/')) {
      if (href === '/system/settings' && (path === '/system/settings' || (path === '/admin' && searchParams?.get('tab') === 'settings'))) return true;
      if (href === '/system/feature-flags' && (path === '/system/feature-flags' || (path === '/admin' && searchParams?.get('tab') === 'flags'))) return true;
      if (href === '/system/health' && (path === '/system/health' || (path === '/admin' && searchParams?.get('tab') === 'health'))) return true;
      if (href === '/system/database' && path === '/system/database') return true;
      if (href === '/system/maintenance' && path === '/system/maintenance') return true;
      return path === baseHref;
    }

    // Strict exact route matching for My Account & Profile subroutes
    if (href.startsWith('/account/')) {
      if (href === '/account/profile' && (path === '/account/profile' || path === '/account' || (path === '/settings' && (!searchParams?.get('tab') || searchParams?.get('tab') === 'profile')))) return true;
      if (href === '/account/security' && (path === '/account/security' || (path === '/settings' && searchParams?.get('tab') === 'security'))) return true;
      if (href === '/account/notifications' && (path === '/account/notifications' || (path === '/settings' && searchParams?.get('tab') === 'notifications'))) return true;
      if (href === '/account/api-tokens' && (path === '/account/api-tokens' || (path === '/organization' && searchParams?.get('tab') === 'keys'))) return true;
      return path === baseHref;
    }

    // Strict exact route matching for Notifications & Alerts subroutes
    if (href.startsWith('/notifications/')) {
      if (href === '/notifications/center') {
        return path === '/notifications/center' || path === '/notifications';
      }
      return path === baseHref;
    }

    // Strict exact route matching for Analytics & Reports subroutes
    if (href.startsWith('/analytics/')) {
      return path === baseHref;
    }

    // Compatibility check for /assets subroutes
    if (href === '/assets/characters' && path === '/assets' && searchParams?.get('category') === 'characters') return true;
    if (href === '/assets/backgrounds' && path === '/assets' && searchParams?.get('category') === 'backgrounds') return true;
    if (href === '/assets/props' && path === '/assets' && searchParams?.get('category') === 'props') return true;
    if (href === '/assets/audio' && path === '/assets' && searchParams?.get('category') === 'audio') return true;
    if (href === '/assets/uploads' && path === '/assets' && searchParams?.get('tab') === 'mine') return true;

    // Compatibility check for /organization subroutes
    if (href === '/organization?tab=members' && path === '/organization/members') return true;
    if (href === '/organization?tab=teams' && path === '/organization/teams') return true;
    if (href === '/organization?tab=sso' && path === '/organization/sso') return true;
    if (href === '/organization?tab=scim' && path === '/organization/scim') return true;
    if (href === '/organization?tab=isolation' && (path === '/organization/tenant-isolation' || path === '/organization/isolation')) return true;

    // Compatibility check for /projects subroutes
    if (href === '/projects?filter=shared' && path === '/projects/shared') return true;
    if (href === '/projects?tab=templates' && path === '/projects/templates') return true;
    if (href === '/projects?tab=versions' && path === '/projects/versions') return true;
    if (href === '/projects?filter=archived' && path === '/projects/archived') return true;
    if (href === '/projects?tab=trash' && path === '/projects/trash') return true;

    // Compatibility check for /users subroutes
    if (href === '/users?tab=sessions' && path === '/users/sessions') return true;
    if (href === '/users?tab=invitations' && path === '/users/invitations') return true;
    if (href === '/users?tab=suspended' && path === '/users/suspended') return true;
    if (href === '/users?tab=security-resets' && path === '/users/security-resets') return true;

    // Compatibility check for /rbac subroutes
    if ((href === '/rbac?tab=permissions' || href === '/admin?tab=permissions') && (path === '/rbac/permissions' || (path === '/rbac' && searchParams?.get('tab') === 'permissions'))) return true;
    if ((href === '/rbac?tab=matrix' || href === '/admin?tab=matrix') && (path === '/rbac/matrix' || (path === '/rbac' && searchParams?.get('tab') === 'matrix'))) return true;
    if ((href === '/rbac?tab=dashboard-access' || href === '/admin?tab=dashboard-access') && (path === '/rbac/dashboard-access' || (path === '/rbac' && searchParams?.get('tab') === 'dashboard-access'))) return true;
    if ((href === '/rbac' || href === '/admin?tab=roles') && (path === '/rbac/roles' || (path === '/rbac' && (!searchParams?.get('tab') || searchParams?.get('tab') === 'roles')))) return true;

    // Compatibility check for /billing subroutes and query tabs
    if ((href === '/billing?tab=invoices' || href === '/billing/invoices') && (path === '/billing/invoices' || (path === '/billing' && searchParams?.get('tab') === 'invoices'))) return true;
    if ((href === '/billing?tab=usage' || href === '/billing/usage') && (path === '/billing/usage' || (path === '/billing' && searchParams?.get('tab') === 'usage'))) return true;
    if ((href === '/billing?tab=gateways' || href === '/billing/payment-gateways' || href === '/admin?tab=settings') && (path === '/billing/payment-gateways' || (path === '/billing' && searchParams?.get('tab') === 'gateways'))) return true;
    if ((href === '/billing?tab=licensing' || href === '/billing/enterprise-licensing') && (path === '/billing/enterprise-licensing' || (path === '/billing' && searchParams?.get('tab') === 'licensing'))) return true;
    if ((href === '/billing' || href === '/billing/plans' || href === '/billing?tab=plans') && (path === '/billing/plans' || (path === '/billing' && (!searchParams?.get('tab') || searchParams?.get('tab') === 'plans')))) return true;

    // Compatibility check for /developer subroutes and query tabs
    if ((href === '/developer?tab=webhooks' || href === '/developer/webhooks' || href === '/organization?tab=webhooks') && (path === '/developer/webhooks' || (path === '/developer' && searchParams?.get('tab') === 'webhooks'))) return true;
    if ((href === '/developer?tab=docs' || href === '/developer/docs' || href === '/docs') && (path === '/developer/docs' || (path === '/developer' && searchParams?.get('tab') === 'docs'))) return true;
    if ((href === '/developer?tab=rate-limits' || href === '/developer/rate-limits') && (path === '/developer/rate-limits' || (path === '/developer' && searchParams?.get('tab') === 'rate-limits'))) return true;
    if ((href === '/developer?tab=api-keys' || href === '/developer/api-keys' || href === '/developer' || href === '/organization?tab=keys') && (path === '/developer/api-keys' || (path === '/developer' && (!searchParams?.get('tab') || searchParams?.get('tab') === 'api-keys' || searchParams?.get('tab') === 'keys')))) return true;

    // Compatibility check for /security subroutes and query tabs
    if ((href === '/security?tab=audit-trail' || href === '/security/audit-trail' || href === '/admin?tab=audit') && (path === '/security/audit-trail' || (path === '/security' && (!searchParams?.get('tab') || searchParams?.get('tab') === 'audit-trail')))) return true;
    if ((href === '/security?tab=sessions' || href === '/security/sessions') && (path === '/security/sessions' || (path === '/security' && searchParams?.get('tab') === 'sessions'))) return true;
    if ((href === '/security?tab=policies' || href === '/security/policies') && (path === '/security/policies' || (path === '/security' && searchParams?.get('tab') === 'policies'))) return true;
    if ((href === '/security?tab=data-residency' || href === '/security/data-residency') && (path === '/security/data-residency' || (path === '/security' && searchParams?.get('tab') === 'data-residency'))) return true;

    // Compatibility check for /moderation subroutes and legacy /admin query tabs
    if ((href === '/moderation/queue' || href === '/admin?tab=moderation') && (path === '/moderation/queue' || (path === '/admin' && searchParams?.get('tab') === 'moderation' && (!searchParams?.get('filter') || searchParams?.get('filter') === 'queue')))) return true;
    if ((href === '/moderation/flagged-assets' || href === '/admin?tab=moderation&filter=assets') && (path === '/moderation/flagged-assets' || (path === '/admin' && searchParams?.get('tab') === 'moderation' && searchParams?.get('filter') === 'assets'))) return true;
    if ((href === '/moderation/prompt-safety' || href === '/admin?tab=moderation&filter=prompts') && (path === '/moderation/prompt-safety' || (path === '/admin' && searchParams?.get('tab') === 'moderation' && searchParams?.get('filter') === 'prompts'))) return true;
    if ((href === '/moderation/dmca' || href === '/admin?tab=moderation&filter=dmca') && (path === '/moderation/dmca' || (path === '/admin' && searchParams?.get('tab') === 'moderation' && searchParams?.get('filter') === 'dmca'))) return true;

    // Compatibility and active checks for Animation Studio & Editor subroutes
    if (href === '/studio/canvas' && (path === '/studio/canvas' || path === '/editor/canvas' || (path === '/dashboard' && searchParams?.get('studio') === 'canvas'))) return true;
    if (href === '/studio/timeline' && (path === '/studio/timeline' || path === '/editor/timeline' || (path === '/dashboard' && searchParams?.get('studio') === 'timeline'))) return true;
    if (href === '/studio/character-rigging' && (path === '/studio/character-rigging' || path === '/studio/rigging' || path === '/editor/rigging' || (path === '/dashboard' && searchParams?.get('studio') === 'rigging'))) return true;
    if (href === '/studio/scene-camera' && (path === '/studio/scene-camera' || path === '/studio/scenes' || path === '/editor/scenes' || (path === '/dashboard' && searchParams?.get('studio') === 'scenes'))) return true;
    if (href === '/studio/audio' && (path === '/studio/audio' || path === '/editor/audio' || (path === '/dashboard' && searchParams?.get('studio') === 'audio'))) return true;
    if (href === '/studio/render-queue' && (path === '/studio/render-queue' || path === '/studio/exports' || path === '/editor/exports' || (path === '/dashboard' && searchParams?.get('studio') === 'exports'))) return true;

    // Fallback checks for legacy /dashboard?studio=...
    if (href === '/dashboard?studio=canvas' && (path === '/studio/canvas' || path === '/editor/canvas' || (path === '/dashboard' && searchParams?.get('studio') === 'canvas'))) return true;
    if (href === '/dashboard?studio=timeline' && (path === '/studio/timeline' || path === '/editor/timeline' || (path === '/dashboard' && searchParams?.get('studio') === 'timeline'))) return true;
    if (href === '/dashboard?studio=rigging' && (path === '/studio/character-rigging' || path === '/studio/rigging' || path === '/editor/rigging' || (path === '/dashboard' && searchParams?.get('studio') === 'rigging'))) return true;
    if (href === '/dashboard?studio=scenes' && (path === '/studio/scene-camera' || path === '/studio/scenes' || path === '/editor/scenes' || (path === '/dashboard' && searchParams?.get('studio') === 'scenes'))) return true;
    if (href === '/dashboard?studio=audio' && (path === '/studio/audio' || path === '/editor/audio' || (path === '/dashboard' && searchParams?.get('studio') === 'audio'))) return true;
    if (href === '/dashboard?studio=exports' && (path === '/studio/render-queue' || path === '/studio/exports' || path === '/editor/exports' || (path === '/dashboard' && searchParams?.get('studio') === 'exports'))) return true;

    if (path !== baseHref) return false;

    if (query) {
      const targetParams = new URLSearchParams(query);
      for (const [key, value] of targetParams.entries()) {
        if (searchParams?.get(key) !== value) return false;
      }
      return true;
    }

    // For links with NO query parameters (e.g. /projects or /dashboard):
    // Only active when there are NO filtering/tab/studio/category query params present
    const activeFilter = searchParams?.get('filter');
    const activeTab = searchParams?.get('tab');
    const activeStudio = searchParams?.get('studio');
    const activeCategory = searchParams?.get('category');

    if (activeFilter || activeTab || activeStudio || activeCategory) {
      return false;
    }

    return true;
  };

  if (!ready || !user) {
    return (
      <div className="min-h-screen">
        <PageLoader />
      </div>
    );
  }

  const currentOrg = orgs.find((o) => o.id === orgId);

  async function createOrg(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const o = await api.orgs.create({ name });
      await reloadOrgs();
      setOrg(o.id);
      setNewOrg(false);
      setName('');
      toast.success('Workspace created');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-ink-950 text-mist-100 select-none overflow-hidden">
      {/* Branding */}
      <div className="flex shrink-0 items-center justify-between px-4 py-3.5 border-b border-ink-800">
        <Logo href="/dashboard" />
        {user.isSuperAdmin && (
          <span className="flex items-center gap-1 rounded bg-gradient-to-r from-amber-500/20 to-orange-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-500 dark:text-amber-300 border border-amber-500/30">
            <Sparkles className="h-3 w-3" />
            Super Admin
          </span>
        )}
      </div>

      {/* Modular Hierarchical Navigation List */}
      <nav className="mt-2 flex-1 min-h-0 space-y-1 overflow-y-auto px-3 scrollbar-thin scrollbar-thumb-ink-700 pb-3" aria-label="Enterprise Navigation">
        {activeSections.map((section) => {
          const Icon = ICON_MAP[section.icon] || LayoutDashboard;
          const isExpanded = openSection === section.key;
          const hasActiveChild = section.pages.some((p) => isPageActive(p.href));

          return (
            <div key={section.key} className="rounded-lg border border-ink-900/60 bg-ink-900/30 overflow-hidden">
              {/* Section Header with Up/Down Accordion Toggle */}
              <button
                type="button"
                onClick={() => toggleSection(section.key)}
                className={cn(
                  'flex w-full items-center justify-between px-2.5 py-2 text-xs font-semibold tracking-wide transition rounded-md',
                  hasActiveChild
                    ? 'text-mist-100 bg-ink-850/80 font-bold'
                    : 'text-mist-300 hover:bg-ink-850/50 hover:text-mist-100'
                )}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Icon className={cn('h-4 w-4 shrink-0', hasActiveChild ? 'text-brand-400' : 'text-mist-400')} />
                  <span className="truncate">{section.label}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 pl-1">
                  <span className="rounded bg-ink-800 px-1.5 py-0.2 text-[10px] font-normal text-mist-400">
                    {section.pages.length}
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 text-mist-400 transition-transform duration-200" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-mist-500 transition-transform duration-200" />
                  )}
                </div>
              </button>

              {/* Expandable Child Pages */}
              {isExpanded && (
                <div className="mt-0.5 space-y-0.5 pb-1 pl-6 pr-1 pt-0.5 border-l border-ink-800/80 ml-4.5 my-1">
                  {section.pages.map((page) => {
                    const active = isPageActive(page.href);
                    return (
                      <Link
                        key={page.id}
                        href={page.href}
                        className={cn(
                          'flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition',
                          active
                            ? 'bg-brand-500/20 text-brand-300 font-semibold shadow-inner'
                            : 'text-mist-400 hover:bg-ink-800/60 hover:text-mist-200'
                        )}
                      >
                        <span className="truncate">{page.label}</span>
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-brand-400 shrink-0 ml-1" />}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* User Information & Quick Sign Out */}
      <div className="shrink-0 border-t border-ink-800 p-3 bg-ink-950 z-10 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        <div className="mb-2 truncate px-1 text-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="font-semibold text-mist-100 truncate text-xs">{user.displayName}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-500/20 text-brand-300 font-mono shrink-0">
              {user.isSuperAdmin ? 'Super Admin' : user.roles?.[0] || 'User'}
            </span>
          </div>
          <span className="text-[11px] text-mist-500 truncate block mt-0.5">{user.email}</span>
        </div>
        <button
          onClick={async () => {
            await signOut();
            router.replace('/login');
          }}
          className="btn-ghost w-full justify-center gap-2 py-1.5 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition rounded-md"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr] bg-ink-900 text-mist-100">
      {/* Desktop Sticky Sidebar */}
      <aside className="sticky top-0 hidden h-screen border-r border-ink-800 bg-ink-950 lg:flex lg:flex-col overflow-hidden">
        {sidebar}
      </aside>

      {/* Mobile Drawer */}
      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-ink-950 shadow-2xl">
            {sidebar}
            <button
              className="absolute right-3 top-3.5 p-1 rounded-md bg-ink-800 text-mist-400 hover:text-mist-100"
              onClick={() => setMenu(false)}
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="min-w-0 flex flex-col min-h-screen">
        {/* Global Dashboard Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-ink-800 bg-ink-950/90 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 text-mist-400 hover:bg-ink-800 hover:text-mist-100 lg:hidden"
              onClick={() => setMenu(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-mist-400">
              <span className="font-medium text-mist-100">{currentOrg?.name ?? 'AnimatePro Workspace'}</span>
              {path === '/' || path === '' ? (
                <>
                  <span className="text-ink-700">/</span>
                  <span className="font-medium text-mist-200">Dashboard</span>
                </>
              ) : (
                path.split('/').filter(Boolean).map((part, idx, arr) => (
                  <span key={part + idx} className="flex items-center gap-2">
                    <span className="text-ink-700">/</span>
                    <span className={cn('capitalize', idx === arr.length - 1 ? 'font-medium text-brand-300' : 'text-mist-400')}>
                      {part.replace(/-/g, ' ')}
                    </span>
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user.isSuperAdmin && (
              <Link
                href="/admin?tab=dashboard-access"
                className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-brand-500/30 bg-brand-500/10 px-2.5 py-1 text-xs font-semibold text-brand-300 hover:bg-brand-500/20 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Configure RBAC
              </Link>
            )}
            <ThemeToggle />
            <NotificationBell />
            <HeaderProfile />
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8">
          {children}
        </main>
      </div>

      {/* Create Workspace Modal */}
      <Modal open={newOrg} onClose={() => setNewOrg(false)} title="New workspace">
        <form onSubmit={createOrg} className="space-y-4">
          <Field label="Workspace name">
            <input
              className="field"
              required
              maxLength={120}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme Creative Studio"
            />
          </Field>
          <button className="btn-primary w-full" disabled={busy}>
            {busy && <Spinner />}
            Create workspace
          </button>
        </form>
      </Modal>
    </div>
  );
}
