'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  Plus, Sparkles, Shield, Users, Key, Activity, Lock, UserCheck, UserX, 
  CheckCircle2, AlertCircle, Eye, Settings, Server, Database, RefreshCw, 
  FileText, Layers, Video, Search, Building2, ExternalLink, Trash2, 
  ShieldCheck, LayoutDashboard, Film, ArrowRight
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { 
  Badge, Empty, Field, Meter, Modal, PageHeader, PageLoader, Spinner, 
  Tabs, errMsg, statusTone 
} from '@/components/ui';
import { NewProjectModal, ProjectCard } from '@/components/ProjectParts';
import { DashboardStudioWorkspace, StudioSectionKey } from '@/components/dashboard/DashboardStudioWorkspace';
import { api, ApiError, session } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import type { User, RbacRole, RbacPermission, SystemSetting } from '@/lib/types';

function DashboardContent() {
  const { user, orgId, hasPermission } = useAuth();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const studioParam = (searchParams.get('studio') || searchParams.get('section')) as StudioSectionKey | null;
  const [projectModalOpen, setProjectModalOpen] = useState(false);

  // Determine whether the authenticated user has administrative management privileges
  const isPrivileged = Boolean(
    user?.isSuperAdmin ||
    user?.isPlatformAdmin ||
    user?.roles?.some((r) => ['super_admin', 'admin', 'manager'].includes(r)) ||
    user?.permissions?.includes('dashboard.read') ||
    user?.permissions?.includes('*') ||
    session.adminToken
  );

  // Tab switch on the dashboard: 'operations' (manage complete app) vs 'studio' (projects & creative canvas)
  const [activeView, setActiveView] = useState<'operations' | 'studio'>(
    studioParam ? 'studio' : isPrivileged ? 'operations' : 'studio'
  );

  useEffect(() => {
    if (studioParam) {
      setActiveView('studio');
    }
  }, [studioParam]);

  // Studio queries
  const projects = useQuery({ 
    queryKey: ['projects', orgId, 'recent'], 
    queryFn: () => api.projects.list({ isTemplate: false, isArchived: false, limit: 6 }), 
    enabled: !!orgId 
  });
  const usage = useQuery({ 
    queryKey: ['usage', orgId], 
    queryFn: () => api.billing.usage(orgId!), 
    enabled: !!orgId 
  });
  const sub = useQuery({ 
    queryKey: ['sub', orgId], 
    queryFn: () => api.billing.subscription(orgId!), 
    enabled: !!orgId 
  });

  // System Health
  const healthQuery = useQuery({
    queryKey: ['system', 'health'],
    queryFn: () => api.health(),
    refetchInterval: 30000,
  });

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-ink-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome, {user?.displayName}
            </h1>
            {user?.roles?.[0] && (
              <Badge tone={user.isSuperAdmin ? 'brand' : user.roles.includes('admin') ? 'key' : 'neutral'}>
                {user.roles[0].replace('_', ' ').toUpperCase()}
              </Badge>
            )}
            {user?.isPlatformAdmin && <Badge tone="brand">Platform Admin</Badge>}
          </div>
          <p className="mt-1 text-sm text-mist-500">
            {isPrivileged 
              ? 'Complete platform control center: monitor security, manage users, RBAC roles, system settings, and animation workflows.'
              : 'Your creative animation studio: compose scenes, animate keyframes, and track rendering quotas.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPrivileged && (
            <div className="flex rounded-lg border border-ink-700 bg-ink-900 p-1">
              <button
                onClick={() => setActiveView('operations')}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
                  activeView === 'operations' ? 'bg-brand-500/20 text-brand-600 dark:text-brand-300' : 'text-mist-400 hover:text-mist-100'
                )}
              >
                <ShieldCheck className="h-4 w-4" />
                App Management
              </button>
              <button
                onClick={() => setActiveView('studio')}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition',
                  activeView === 'studio' ? 'bg-brand-500/20 text-brand-600 dark:text-brand-300' : 'text-mist-400 hover:text-mist-100'
                )}
              >
                <Film className="h-4 w-4" />
                Animation Studio
              </button>
            </div>
          )}

          <button
            className="btn-primary"
            onClick={() => setProjectModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        </div>
      </div>

      {user && !user.emailVerified && (
        <div className="mb-6 flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-400" />
            <span>Your email is not verified yet. Some collaborative actions may be limited.</span>
          </div>
          <Link href="/verify-email" className="font-semibold underline hover:text-amber-100">
            Verify now
          </Link>
        </div>
      )}

      {/* RENDER THE ACTIVE VIEW */}
      {isPrivileged && activeView === 'operations' ? (
        <ApplicationOperationsHub health={healthQuery.data} />
      ) : (
        <StudioDashboard
          studioSection={studioParam || undefined}
          projects={projects}
          usage={usage}
          sub={sub}
          onNewProject={() => setProjectModalOpen(true)}
        />
      )}

      <NewProjectModal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
      />
    </>
  );
}

export default function Dashboard() {
  return (
    <Suspense fallback={<PageLoader />}>
      <DashboardContent />
    </Suspense>
  );
}

// =============================================================================
// APPLICATION OPERATIONS & MANAGEMENT HUB (POST-AUTH COMMAND CENTER)
// =============================================================================
function ApplicationOperationsHub({ health }: { health: any }) {
  const qc = useQueryClient();
  const { hasPermission, user } = useAuth();

  // Load Real-time Stats from PostgreSQL
  const statsQuery = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: api.admin.dashboardStats,
  });

  const securityQuery = useQuery({
    queryKey: ['admin', 'security'],
    queryFn: api.admin.dashboardSecurity,
  });

  const activityQuery = useQuery({
    queryKey: ['admin', 'activity'],
    queryFn: api.admin.dashboardActivity,
  });

  const rolesQuery = useQuery({
    queryKey: ['admin', 'roles', 'catalog'],
    queryFn: api.roles.list,
  });

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: api.admin.settings,
  });

  // State for Management Modals
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createRoleOpen, setCreateRoleOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [permsModalOpen, setPermsModalOpen] = useState(false);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);
  const [userRolesSelected, setUserRolesSelected] = useState<string[]>([]);

  // User list in Hub
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const userLimit = 8;
  const usersQuery = useQuery({
    queryKey: ['admin', 'hub-users', userSearch, userPage],
    queryFn: () => api.users.list({
      search: userSearch || undefined,
      limit: userLimit,
      offset: (userPage - 1) * userLimit,
    }),
  });

  const effectivePermsQuery = useQuery({
    queryKey: ['admin', 'user-perms', selectedUser?.id],
    queryFn: () => (selectedUser ? api.users.getPermissions(selectedUser.id) : Promise.resolve([])),
    enabled: !!selectedUser && permsModalOpen,
  });

  // Mutations
  const statusMutation = useMutation({
    mutationFn: (v: { id: string; isActive: boolean }) => api.users.updateStatus(v.id, v.isActive),
    onSuccess: () => {
      toast.success('User status updated in PostgreSQL');
      qc.invalidateQueries({ queryKey: ['admin', 'hub-users'] });
      qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const assignRolesMutation = useMutation({
    mutationFn: async () => {
      if (selectedUser) await api.users.setRoles(selectedUser.id, userRolesSelected);
    },
    onSuccess: () => {
      toast.success('Roles assigned in PostgreSQL');
      setRolesModalOpen(false);
      qc.invalidateQueries({ queryKey: ['admin', 'hub-users'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => api.users.remove(id),
    onSuccess: () => {
      toast.success('User soft deleted from PostgreSQL');
      qc.invalidateQueries({ queryKey: ['admin', 'hub-users'] });
      qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  // System Settings update mutation
  const updateSettingMutation = useMutation({
    mutationFn: (settings: { key: string; value: any }[]) => api.admin.updateSettings(settings),
    onSuccess: () => {
      toast.success('System setting persisted to PostgreSQL');
      qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const stats = statsQuery.data;
  const security = securityQuery.data;

  return (
    <div className="space-y-6">
      {/* 1. INFRASTRUCTURE & SECURITY POSTURE BANNER */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="panel p-4 flex items-center justify-between border-l-4 border-l-brand-500">
          <div>
            <p className="text-xs font-semibold text-mist-500 uppercase tracking-wider">Database & API</p>
            <div className="mt-1 flex items-center gap-2">
              <span className={cn('h-2.5 w-2.5 rounded-full', health?.database ? 'bg-emerald-400' : 'bg-bad')} />
              <span className="font-semibold text-sm">
                {health?.database ? 'PostgreSQL 15+ Connected' : 'Degraded Connection'}
              </span>
            </div>
            <p className="text-[11px] text-mist-600 mt-0.5">Schema: app (44 tables)</p>
          </div>
          <Database className="h-8 w-8 text-brand-400/40" />
        </div>

        <div className="panel p-4 flex items-center justify-between border-l-4 border-l-emerald-500">
          <div>
            <p className="text-xs font-semibold text-mist-500 uppercase tracking-wider">Active Sessions</p>
            <p className="mt-1 font-display text-2xl font-bold">{security?.activeSessions ?? '—'}</p>
            <p className="text-[11px] text-mist-600">JWT + Argon2 auth state</p>
          </div>
          <Users className="h-8 w-8 text-emerald-400/40" />
        </div>

        <div className="panel p-4 flex items-center justify-between border-l-4 border-l-indigo-500">
          <div>
            <p className="text-xs font-semibold text-mist-500 uppercase tracking-wider">MFA Enrollment</p>
            <p className="mt-1 font-display text-2xl font-bold">{security?.mfaEnrolledUsers ?? 0}</p>
            <p className="text-[11px] text-mist-600">TOTP Authenticator active</p>
          </div>
          <ShieldCheck className="h-8 w-8 text-indigo-400/40" />
        </div>

        <div className="panel p-4 flex items-center justify-between border-l-4 border-l-amber-500">
          <div>
            <p className="text-xs font-semibold text-mist-500 uppercase tracking-wider">Auth Safeguards (24h)</p>
            <p className={cn('mt-1 font-display text-2xl font-bold', (security?.failedAuthAttempts24h ?? 0) > 0 ? 'text-amber-400' : 'text-emerald-400')}>
              {security?.failedAuthAttempts24h ?? 0}
            </p>
            <p className="text-[11px] text-mist-600">Failed attempts tracked</p>
          </div>
          <AlertCircle className="h-8 w-8 text-amber-400/40" />
        </div>
      </div>

      {/* 2. REAL-TIME POSTGRESQL STATS CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="panel p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-mist-400">Total Users</span>
            <Users className="h-5 w-5 text-indigo-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold">{stats?.totalUsers ?? 0}</p>
          <div className="mt-2 flex items-center gap-2 text-xs text-mist-500">
            <span className="text-emerald-400 font-semibold">{stats?.activeUsers ?? 0} active</span>
            <span>·</span>
            <span className="text-mist-400">{stats?.inactiveUsers ?? 0} inactive</span>
          </div>
        </div>

        <div className="panel p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-mist-400">RBAC Roles</span>
            <Shield className="h-5 w-5 text-purple-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold">{stats?.totalRoles ?? 4}</p>
          <p className="mt-2 text-xs text-mist-500">Granular permission profiles</p>
        </div>

        <div className="panel p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-mist-400">Granular Permissions</span>
            <Key className="h-5 w-5 text-amber-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold">{stats?.totalPermissions ?? 25}</p>
          <p className="mt-2 text-xs text-mist-500">Deny-by-default protected</p>
        </div>

        <div className="panel p-5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-mist-400">Workspaces & Projects</span>
            <Layers className="h-5 w-5 text-brand-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold">{stats?.totalProjects ?? 0}</p>
          <p className="mt-2 text-xs text-mist-500">{stats?.totalOrganizations ?? 0} organizations active</p>
        </div>
      </div>

      {/* 3. CORE MANAGEMENT COLUMNS: USER DIRECTORY & ROLES / AUDIT */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* User Management Section */}
        <section className="panel p-5 lg:col-span-2 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-ink-800 pb-3">
            <div>
              <h2 className="font-display text-lg font-semibold flex items-center gap-2">
                <Users className="h-5 w-5 text-brand-400" />
                User Management & Identity
              </h2>
              <p className="text-xs text-mist-500">Real-time user directory, status toggles, and role delegation</p>
            </div>
            <div className="flex items-center gap-2">
              {hasPermission('users.create') && (
                <button
                  className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1.5"
                  onClick={() => setCreateUserOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Provision User
                </button>
              )}
              <Link href="/admin" className="btn-ghost !py-1.5 !px-3 text-xs flex items-center gap-1 text-mist-400 hover:text-mist-100">
                Admin Suite
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
              <input
                className="field pl-9 text-xs"
                placeholder="Search users by name or email..."
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUserPage(1);
                }}
              />
            </div>
          </div>

          {usersQuery.isLoading ? (
            <PageLoader />
          ) : !usersQuery.data?.users?.length ? (
            <Empty title="No users found" body="Try adjusting your search criteria." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-ink-800 text-xs text-mist-500">
                  <tr>
                    <th className="pb-2">User</th>
                    <th className="pb-2">Roles</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/60 text-xs">
                  {usersQuery.data.users.map((u: any) => (
                    <tr key={u.id} className="hover:bg-ink-800/20">
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-mist-100">{u.displayName}</p>
                        <p className="text-[11px] text-mist-500">{u.email}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap gap-1">
                          {u.roles?.length ? (
                            u.roles.map((r: any) => (
                              <Badge key={r.id || r.slug} tone={r.slug === 'super_admin' ? 'brand' : 'neutral'}>
                                {r.name || r.slug}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-[11px] text-mist-600">No roles</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={u.isActive ? 'ok' : 'bad'}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            title="View effective permissions"
                            className="p-1 hover:text-mist-100 text-mist-400 rounded"
                            onClick={() => {
                              setSelectedUser(u);
                              setPermsModalOpen(true);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {hasPermission('users.roles') && (
                            <button
                              title="Assign roles"
                              className="p-1 hover:text-brand-300 text-mist-400 rounded"
                              onClick={() => {
                                setSelectedUser(u);
                                setUserRolesSelected(u.roles?.map((r: any) => r.id) || []);
                                setRolesModalOpen(true);
                              }}
                            >
                              <Shield className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {hasPermission('users.status') && (
                            <button
                              title={u.isActive ? 'Deactivate account' : 'Activate account'}
                              className={cn('p-1 rounded', u.isActive ? 'hover:text-amber-400 text-mist-400' : 'text-emerald-400')}
                              onClick={() => statusMutation.mutate({ id: u.id, isActive: !u.isActive })}
                            >
                              {u.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                            </button>
                          )}

                          {hasPermission('users.delete') && (
                            <button
                              title="Delete account"
                              className="p-1 hover:text-bad text-mist-500 rounded"
                              onClick={() => {
                                if (confirm(`Soft-delete user ${u.email}?`)) {
                                  deleteUserMutation.mutate(u.id);
                                }
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Roles & System Configuration Quick Controls */}
        <div className="space-y-6">
          {/* Roles Catalog */}
          <section className="panel p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-ink-800 pb-2">
              <h2 className="font-display text-sm font-semibold flex items-center gap-2">
                <Shield className="h-4 w-4 text-purple-400" />
                Active Roles Catalog
              </h2>
              {hasPermission('roles.create') && (
                <button
                  className="text-xs text-brand-300 hover:underline flex items-center gap-1"
                  onClick={() => setCreateRoleOpen(true)}
                >
                  <Plus className="h-3 w-3" />
                  New Role
                </button>
              )}
            </div>

            <div className="space-y-2">
              {rolesQuery.data?.slice(0, 5).map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs py-1.5 border-b border-ink-800/40 last:border-0">
                  <div>
                    <span className="font-medium text-mist-100">{r.name}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-mist-500">({r.slug})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-mist-400">{r.user_count ?? 0} users</span>
                    {r.is_system && <Badge tone="neutral">System</Badge>}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Quick System Settings */}
          <section className="panel p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-ink-800 pb-2">
              <h2 className="font-display text-sm font-semibold flex items-center gap-2">
                <Settings className="h-4 w-4 text-amber-400" />
                Security Parameters
              </h2>
              <Link href="/admin" className="text-xs text-mist-400 hover:text-mist-100">
                All settings
              </Link>
            </div>

            <div className="space-y-3 text-xs">
              {settingsQuery.data?.slice(0, 3).map((st) => (
                <div key={st.id} className="flex items-center justify-between gap-2">
                  <div className="truncate">
                    <p className="font-mono text-mist-300 truncate">{st.key}</p>
                    <p className="text-[10px] text-mist-500 truncate">{st.description || 'Config parameter'}</p>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-ink-800 border border-ink-700">
                    {String(st.value)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* 4. LIVE AUDIT LOG STREAM */}
      <section className="panel p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-ink-800 pb-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-brand-400" />
            <h2 className="font-display text-sm font-semibold">Live Audit & Security Event Stream</h2>
          </div>
          <Link href="/admin" className="text-xs text-brand-300 hover:underline">
            Inspect all audit records
          </Link>
        </div>

        {!activityQuery.data?.length ? (
          <p className="text-xs text-mist-500 py-3">No recent events recorded in PostgreSQL audit logs.</p>
        ) : (
          <div className="divide-y divide-ink-800/60 text-xs">
            {activityQuery.data.slice(0, 5).map((log: any) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge tone={log.action.includes('error') || log.action.includes('fail') ? 'bad' : 'ok'}>
                    {log.action}
                  </Badge>
                  <span className="text-mist-400">
                    by <strong className="text-mist-200">{log.actor_email || 'System'}</strong>
                  </span>
                  {log.target_type && (
                    <span className="text-mist-500 text-[11px]">
                      on <code className="text-mist-400">{log.target_type}</code>
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-mist-500">{fmtDateTime(log.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MODAL 1: PROVISION NEW USER */}
      <CreateUserModal
        open={createUserOpen}
        onClose={() => setCreateUserOpen(false)}
        roles={rolesQuery.data || []}
        onCreated={() => {
          qc.invalidateQueries({ queryKey: ['admin', 'hub-users'] });
          qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
        }}
      />

      {/* MODAL 2: CREATE CUSTOM ROLE */}
      <CreateRoleModal
        open={createRoleOpen}
        onClose={() => setCreateRoleOpen(false)}
        onCreated={() => {
          qc.invalidateQueries({ queryKey: ['admin', 'roles'] });
          qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
        }}
      />

      {/* MODAL 3: ASSIGN USER ROLES */}
      <Modal
        open={rolesModalOpen}
        onClose={() => setRolesModalOpen(false)}
        title={`Assign Roles: ${selectedUser?.displayName}`}
        footer={
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => setRolesModalOpen(false)}>
              Cancel
            </button>
            <button
              className="btn-primary"
              disabled={assignRolesMutation.isPending}
              onClick={() => assignRolesMutation.mutate()}
            >
              {assignRolesMutation.isPending && <Spinner />}
              Save Assignments
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-mist-400">
            Select the roles to grant to {selectedUser?.email}. Granted roles immediately update the user's permissions in PostgreSQL.
          </p>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {rolesQuery.data?.map((role) => (
              <label
                key={role.id}
                className="flex items-center justify-between p-2.5 rounded border border-ink-700 bg-ink-800/40 hover:bg-ink-800 cursor-pointer"
              >
                <div>
                  <p className="text-xs font-semibold text-mist-100">{role.name}</p>
                  <p className="text-[11px] text-mist-500">{role.description || role.slug}</p>
                </div>
                <input
                  type="checkbox"
                  className="accent-brand-500 h-4 w-4"
                  checked={userRolesSelected.includes(role.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setUserRolesSelected([...userRolesSelected, role.id]);
                    } else {
                      setUserRolesSelected(userRolesSelected.filter((id) => id !== role.id));
                    }
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      </Modal>

      {/* MODAL 4: VIEW EFFECTIVE PERMISSIONS */}
      <Modal
        open={permsModalOpen}
        onClose={() => setPermsModalOpen(false)}
        title={`Effective Permissions: ${selectedUser?.displayName}`}
      >
        <div className="space-y-4">
          <p className="text-xs text-mist-400">
            Resolved permissions computed across all active roles currently assigned to this account.
          </p>
          {effectivePermsQuery.isLoading ? (
            <PageLoader />
          ) : !effectivePermsQuery.data?.length ? (
            <p className="text-xs text-mist-500">No effective permissions assigned.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 max-h-72 overflow-y-auto p-1">
              {effectivePermsQuery.data.map((p) => (
                <div key={p.id} className="p-2 rounded border border-ink-800 bg-ink-950 text-xs">
                  <div className="flex items-center gap-1.5 font-mono text-brand-300">
                    <Key className="h-3 w-3" />
                    <span>{p.slug}</span>
                  </div>
                  <p className="text-[10px] text-mist-500 mt-0.5">{p.name}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

// =============================================================================
// STUDIO & ANIMATION PROJECTS VIEW
// =============================================================================
function StudioDashboard({
  studioSection,
  projects,
  usage,
  sub,
  onNewProject,
}: {
  studioSection?: StudioSectionKey;
  projects: any;
  usage: any;
  sub: any;
  onNewProject: () => void;
}) {
  return (
    <div className="space-y-8">
      {/* 1. EMBEDDED DASHBOARD ANIMATION STUDIO WORKSPACE */}
      <DashboardStudioWorkspace initialSection={studioSection || 'canvas'} />

      {/* QUICK PRESET LAUNCHERS */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          onClick={() => onNewProject()}
          className="panel p-4 text-left transition hover:border-brand-500/50 hover:bg-ink-800/40 group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-brand-400">16:9 Landscape</span>
            <Film className="h-4 w-4 text-mist-500 group-hover:text-brand-300" />
          </div>
          <p className="mt-1 font-display font-semibold text-mist-100">Full HD Scene</p>
          <p className="text-[11px] text-mist-500">1920 × 1080 · YouTube & Desktop</p>
        </button>

        <button
          onClick={() => onNewProject()}
          className="panel p-4 text-left transition hover:border-brand-500/50 hover:bg-ink-800/40 group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-brand-400">9:16 Portrait</span>
            <Film className="h-4 w-4 text-mist-500 group-hover:text-brand-300" />
          </div>
          <p className="mt-1 font-display font-semibold text-mist-100">Reels & TikTok</p>
          <p className="text-[11px] text-mist-500">1080 × 1920 · Mobile Vertical</p>
        </button>

        <button
          onClick={() => onNewProject()}
          className="panel p-4 text-left transition hover:border-brand-500/50 hover:bg-ink-800/40 group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-brand-400">1:1 Square</span>
            <Film className="h-4 w-4 text-mist-500 group-hover:text-brand-300" />
          </div>
          <p className="mt-1 font-display font-semibold text-mist-100">Social Feed Post</p>
          <p className="text-[11px] text-mist-500">1080 × 1080 · Instagram Feed</p>
        </button>

        <Link
          href="/templates"
          className="panel p-4 text-left transition hover:border-brand-500/50 hover:bg-ink-800/40 group block"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-brand-400">Pre-Built</span>
            <Sparkles className="h-4 w-4 text-key-400 group-hover:text-key-300" />
          </div>
          <p className="mt-1 font-display font-semibold text-mist-100">Starter Templates</p>
          <p className="text-[11px] text-mist-500">Characters, rigs & scenes</p>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Recent Projects */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Recent Projects</h2>
            <Link href="/projects" className="text-sm text-brand-300 hover:underline">
              View all
            </Link>
          </div>
          {projects.isLoading ? (
            <PageLoader />
          ) : (projects.data?.length ?? 0) === 0 ? (
            <div className="panel flex flex-col items-center px-6 py-14 text-center">
              <Sparkles className="mb-3 h-8 w-8 text-key-500" />
              <p className="font-display text-lg font-semibold">Your first animation starts here</p>
              <p className="mt-1 max-w-sm text-sm text-mist-500">
                Open a blank canvas, or browse templates to start from a finished scene.
              </p>
              <div className="mt-4 flex gap-2">
                <button className="btn-primary" onClick={() => onNewProject()}>
                  Blank canvas
                </button>
                <Link href="/templates" className="btn-ghost">
                  Browse templates
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {projects.data!.map((p: any) => (
                <ProjectCard key={p.id} p={p} />
              ))}
            </div>
          )}
        </section>

        {/* Quota & Billing aside */}
        <aside className="panel h-fit space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Cycle Quotas</h2>
            {sub.data && <Badge tone="brand">{sub.data.plan_name}</Badge>}
          </div>
          {usage.data ? (
            <>
              <Meter
                label="AI generations"
                used={usage.data.ai_generations_used}
                limit={usage.data.ai_generation_limit}
              />
              <Meter
                label="Export minutes"
                used={usage.data.export_minutes_used}
                limit={usage.data.export_minutes_limit}
              />
              <Meter
                label="Storage"
                used={usage.data.storage_mb_used}
                limit={usage.data.storage_limit_mb}
                unit=" MB"
              />
              <p className="text-xs text-mist-700">Resets {fmtDate(usage.data.current_period_end)}</p>
              <Link href="/billing" className="btn-ghost w-full">
                Manage plan
              </Link>
            </>
          ) : (
            <PageLoader />
          )}
        </aside>
      </div>
    </div>
  );
}

// =============================================================================
// SUB-MODALS: CREATE USER & CREATE ROLE
// =============================================================================
function CreateUserModal({
  open,
  onClose,
  roles,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  roles: RbacRole[];
  onCreated: () => void;
}) {
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      api.users.create({
        email,
        displayName,
        password,
        roleIds: roleId ? [roleId] : undefined,
      }),
    onSuccess: () => {
      toast.success('User account provisioned');
      setEmail('');
      setDisplayName('');
      setPassword('');
      setRoleId('');
      onCreated();
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Provision User Account"
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={!email || !password || !displayName || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending && <Spinner />}
            Create User
          </button>
        </div>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
        className="space-y-4"
      >
        <Field label="Full Name">
          <input
            className="field"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Jane Doe"
          />
        </Field>
        <Field label="Email Address">
          <input
            className="field"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@studio.com"
          />
        </Field>
        <Field label="Initial Password (min 8 chars)">
          <input
            className="field"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </Field>
        <Field label="Initial RBAC Role">
          <select className="field" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
            <option value="">Standard User (Default)</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.slug})
              </option>
            ))}
          </select>
        </Field>
      </form>
    </Modal>
  );
}

function CreateRoleModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      api.roles.create({
        name,
        slug: slug.toLowerCase().replace(/\s+/g, '_'),
        description,
      }),
    onSuccess: () => {
      toast.success('Custom RBAC role created in PostgreSQL');
      setName('');
      setSlug('');
      setDescription('');
      onCreated();
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Custom RBAC Role"
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-primary"
            disabled={!name || !slug || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            {createMutation.isPending && <Spinner />}
            Create Role
          </button>
        </div>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
        className="space-y-4"
      >
        <Field label="Role Name">
          <input
            className="field"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slug) setSlug(e.target.value.toLowerCase().replace(/\s+/g, '_'));
            }}
            placeholder="Senior Motion Designer"
          />
        </Field>
        <Field label="Role Identifier Slug (lowercase, dashes/underscores)">
          <input
            className="field font-mono text-xs"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="senior_motion_designer"
          />
        </Field>
        <Field label="Description">
          <textarea
            className="field"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Permissions scope and responsibilities..."
          />
        </Field>
      </form>
    </Modal>
  );
}
