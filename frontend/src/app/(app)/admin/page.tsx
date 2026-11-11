'use client';
import { useState, useEffect } from 'react';
import { 
  Users, Shield, Key, FileText, Settings, Flag, AlertTriangle, 
  Plus, Edit2, Trash2, Check, X, Search, Lock, UserCheck, UserX, 
  RefreshCw, Eye, Activity, Cpu, Database, HardDrive, Server, 
  SlidersHorizontal, CheckSquare, Square, Save, RotateCcw, LayoutDashboard,
  Layers, ChevronDown, ChevronRight, Sparkles, LayoutTemplate, Star,
  Image as ImageIcon, Globe, Type, Shapes
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Empty, Field, PageHeader, PageLoader, Tabs, Modal, Spinner, statusTone, errMsg } from '@/components/ui';
import { api, ApiError, session } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, cn } from '@/lib/utils';
import type { User, RbacRole, RbacPermission, SystemSetting, DashboardSection, TemplateAdminItem, AssetProviderItem, TextPresetItem, ShapePresetItem, ElementPresetItem } from '@/lib/types';
import { RolesCatalog } from '@/components/rbac/RolesCatalog';
import { PermissionsRegistry } from '@/components/rbac/PermissionsRegistry';
import { RbacPermissionMatrix } from '@/components/rbac/RbacPermissionMatrix';
import { DashboardAccessControl } from '@/components/rbac/DashboardAccessControl';

type Tab = 'dashboard' | 'dashboard-access' | 'health' | 'users' | 'roles' | 'permissions' | 'matrix' | 'templates' | 'assets' | 'text-presets' | 'shapes' | 'elements' | 'audit' | 'settings' | 'flags' | 'moderation';

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [token, setToken] = useState(session.adminToken || '');
  const [, force] = useState(0);
  const { user, hasPermission } = useAuth();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('tab');
      if (q && ['dashboard', 'dashboard-access', 'health', 'users', 'roles', 'permissions', 'matrix', 'templates', 'assets', 'text-presets', 'shapes', 'elements', 'audit', 'settings', 'flags', 'moderation'].includes(q)) {
        setTab(q as Tab);
      }
    }
  }, []);

  const probe = useQuery({
    queryKey: ['admin', 'stats', force],
    queryFn: () => api.admin.dashboardStats().catch(() => api.admin.dashboard()),
    retry: false,
  });

  const denied = probe.error instanceof ApiError && (probe.error.status === 403 || probe.error.status === 401);

  const tabs = [
    { id: 'dashboard', label: 'Overview' },
    { id: 'dashboard-access', label: 'Dashboard Access' },
    { id: 'health', label: 'System Health' },
    { id: 'users', label: 'Users' },
    { id: 'roles', label: 'Roles' },
    { id: 'permissions', label: 'Permissions' },
    { id: 'matrix', label: 'Permission Matrix' },
    { id: 'templates', label: 'Templates' },
    { id: 'assets', label: 'Assets & Providers' },
    { id: 'text-presets', label: 'Text Presets' },
    { id: 'shapes', label: 'Shapes & Vectors' },
    { id: 'elements', label: 'Elements Library' },
    { id: 'audit', label: 'Audit Logs' },
    { id: 'settings', label: 'Settings' },
    { id: 'flags', label: 'Feature Flags' },
    { id: 'moderation', label: 'Moderation' },
  ];

  return (
    <>
      <PageHeader 
        title="Role-Based Access Control & Administration" 
        sub="Manage system users, roles, permissions, audit security trails, and platform settings." 
      />

      {denied ? (
        <div className="panel max-w-lg space-y-3 p-5">
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Lock className="h-5 w-5 text-amber-400" />
            Administrative access required
          </h2>
          <p className="text-sm text-mist-500">
            Your account ({user?.email}) does not have administrative privileges. Log in with a Super Admin account or provide an administrative token.
          </p>
          <Field label="Admin token">
            <input 
              className="field" 
              type="password" 
              value={token} 
              onChange={(e) => setToken(e.target.value)} 
              placeholder="e2e-admin-token"
            />
          </Field>
          <button 
            className="btn-primary" 
            onClick={() => { session.setAdminToken(token || null); force((n) => n + 1); }}
          >
            Authenticate with token
          </button>
        </div>
      ) : probe.isLoading ? (
        <PageLoader />
      ) : (
        <>
          <div className="mb-6">
            <Tabs tabs={tabs} value={tab} onChange={(t) => setTab(t as Tab)} />
          </div>

          {tab === 'dashboard' && <Overview stats={probe.data} />}
          {tab === 'dashboard-access' && <DashboardAccessControl />}
          {tab === 'health' && <SystemHealthViewer />}
          {tab === 'users' && <UserManagement />}
          {tab === 'roles' && <RolesCatalog />}
          {tab === 'permissions' && <PermissionsRegistry />}
          {tab === 'matrix' && <RbacPermissionMatrix />}
          {tab === 'templates' && <TemplateAdminManager />}
          {tab === 'assets' && <AssetAdminManager />}
          {tab === 'text-presets' && <TextPresetAdminManager />}
          {tab === 'shapes' && <ShapeAdminManager />}
          {tab === 'elements' && <ElementAdminManager />}
          {tab === 'audit' && <AuditLogViewer />}
          {tab === 'settings' && <SettingsManager />}
          {tab === 'flags' && <Flags />}
          {tab === 'moderation' && <Moderation />}
        </>
      )}
    </>
  );
}

// =============================================================================
// 1. DASHBOARD OVERVIEW
// =============================================================================
function Overview({ stats }: { stats: any }) {
  const { data: activity } = useQuery({ queryKey: ['admin', 'activity'], queryFn: api.admin.dashboardActivity });
  const { data: security } = useQuery({ queryKey: ['admin', 'security'], queryFn: api.admin.dashboardSecurity });
  const { data: metrics } = useQuery({ queryKey: ['admin', 'overview-metrics'], queryFn: api.admin.overviewMetrics });

  const mainStats = [
    { label: 'Total Users', value: stats.totalUsers ?? 0, icon: Users, color: 'text-indigo-400' },
    { label: 'Active Users', value: stats.activeUsers ?? stats.totalUsers ?? 0, icon: UserCheck, color: 'text-emerald-400' },
    { label: 'Total Roles', value: stats.totalRoles ?? 4, icon: Shield, color: 'text-purple-400' },
    { label: 'Permissions', value: stats.totalPermissions ?? 25, icon: Key, color: 'text-amber-400' },
  ];

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes === 0) return '0 MB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1024) return (mb / 1024).toFixed(2) + ' GB';
    return mb.toFixed(1) + ' MB';
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {mainStats.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="panel p-5 relative overflow-hidden">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-mist-500">{item.label}</p>
                <Icon className={`h-5 w-5 ${item.color}`} />
              </div>
              <p className="mt-2 font-display text-3xl font-bold">{Number(item.value).toLocaleString()}</p>
            </div>
          );
        })}
      </div>

      {metrics && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="panel p-4 space-y-1">
            <span className="text-xs text-mist-500 uppercase font-semibold">Workspaces</span>
            <p className="text-2xl font-bold text-white">{metrics.organizations.total}</p>
            <span className="text-[11px] text-mist-400">{metrics.organizations.active_workspaces} active member groups</span>
          </div>
          <div className="panel p-4 space-y-1">
            <span className="text-xs text-mist-500 uppercase font-semibold">Total Projects</span>
            <p className="text-2xl font-bold text-white">{metrics.projects.total}</p>
            <span className="text-[11px] text-mist-400">{metrics.projects.total_scenes} scenes · {metrics.projects.total_objects} objects</span>
          </div>
          <div className="panel p-4 space-y-1">
            <span className="text-xs text-mist-500 uppercase font-semibold">Media Storage</span>
            <p className="text-2xl font-bold text-white">{formatBytes(metrics.assets.total_bytes)}</p>
            <span className="text-[11px] text-mist-400">{metrics.assets.total} graphics & audio files</span>
          </div>
          <div className="panel p-4 space-y-1">
            <span className="text-xs text-mist-500 uppercase font-semibold">Renders & Exports</span>
            <p className="text-2xl font-bold text-white">{metrics.exports.total}</p>
            <span className="text-[11px] text-emerald-400">{metrics.exports.succeeded} successful jobs</span>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Security Overview */}
        <section className="panel p-5 space-y-4">
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Shield className="h-5 w-5 text-brand-400" />
            Security Posture
          </h2>
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-ink-800 pb-2">
              <span className="text-sm text-mist-400">Active Sessions</span>
              <span className="font-semibold">{security?.activeSessions ?? '—'}</span>
            </div>
            <div className="flex items-center justify-between border-b border-ink-800 pb-2">
              <span className="text-sm text-mist-400">Failed Auth Attempts (24h)</span>
              <span className={`font-semibold ${security?.failedAuthAttempts24h > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {security?.failedAuthAttempts24h ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-ink-800 pb-2">
              <span className="text-sm text-mist-400">MFA Enrolled Accounts</span>
              <span className="font-semibold">{security?.mfaEnrolledUsers ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-mist-400">Password Events (7d)</span>
              <span className="font-semibold">{security?.recentPasswordEvents ?? 0}</span>
            </div>
          </div>
        </section>

        {/* Recent Admin Activity */}
        <section className="panel p-5 lg:col-span-2 space-y-4">
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Activity className="h-5 w-5 text-indigo-400" />
            Recent Administrative Activity
          </h2>
          {!activity?.length ? (
            <p className="text-sm text-mist-500">No administrative events recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {activity.slice(0, 6).map((log: any) => (
                <div key={log.id} className="flex items-center justify-between border-b border-ink-800 pb-2 last:border-0 text-sm">
                  <div>
                    <span className="font-medium text-brand-300">{log.action}</span>
                    <span className="text-xs text-mist-500 ml-2">by {log.actor_email || 'System'}</span>
                  </div>
                  <span className="text-xs text-mist-500 whitespace-nowrap">{fmtDateTime(log.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

// =============================================================================
// 2. USER MANAGEMENT
// =============================================================================
function UserManagement() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [permsOpen, setPermsOpen] = useState(false);

  // Create user form state
  const [newUser, setNewUser] = useState({ email: '', displayName: '', password: '', roleId: '' });
  // Role assignment state
  const [userRolesSelected, setUserRolesSelected] = useState<string[]>([]);

  const limit = 15;
  const { data: usersData, isLoading } = useQuery({
    queryKey: ['admin', 'users', search, status, page],
    queryFn: () => api.users.list({
      search: search || undefined,
      status: status !== 'all' ? status : undefined,
      limit,
      offset: (page - 1) * limit,
    }),
  });

  const { data: allRoles } = useQuery({ queryKey: ['admin', 'roles', 'all'], queryFn: api.roles.list });
  const { data: userEffectivePerms } = useQuery({
    queryKey: ['admin', 'user-perms', selectedUser?.id],
    queryFn: () => (selectedUser ? api.users.getPermissions(selectedUser.id) : Promise.resolve([])),
    enabled: !!selectedUser && permsOpen,
  });

  const inv = () => qc.invalidateQueries({ queryKey: ['admin', 'users'] });

  const createMutation = useMutation({
    mutationFn: () => api.users.create({
      email: newUser.email,
      displayName: newUser.displayName,
      password: newUser.password,
      roleIds: newUser.roleId ? [newUser.roleId] : undefined,
    }),
    onSuccess: () => {
      toast.success('User provisioned successfully');
      setCreateOpen(false);
      setNewUser({ email: '', displayName: '', password: '', roleId: '' });
      inv();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const statusMutation = useMutation({
    mutationFn: (v: { id: string; isActive: boolean }) => api.users.updateStatus(v.id, v.isActive),
    onSuccess: () => { toast.success('User status updated'); inv(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const assignRolesMutation = useMutation({
    mutationFn: async () => {
      if (selectedUser) await api.users.setRoles(selectedUser.id, userRolesSelected);
    },
    onSuccess: () => {
      toast.success('Roles assigned successfully');
      setRolesOpen(false);
      inv();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.users.remove(id),
    onSuccess: () => { toast.success('User deleted'); inv(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const users = usersData?.users || [];
  const total = usersData?.total || 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input 
              className="field pl-9 w-64" 
              placeholder="Search by name or email..." 
              value={search} 
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} 
            />
          </div>
          <select 
            className="field w-36" 
            value={status} 
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        {hasPermission('users.create') && (
          <button className="btn-primary flex items-center gap-2" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create User
          </button>
        )}
      </div>

      {isLoading ? (
        <PageLoader />
      ) : !users.length ? (
        <Empty title="No users found" body="Try adjusting your search or filter." />
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink-700 text-xs text-mist-500 bg-ink-900/40">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Assigned Roles</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u: any) => (
                <tr key={u.id} className="border-b border-ink-800 last:border-0 hover:bg-ink-800/20">
                  <td className="px-4 py-3">
                    <p className="font-medium text-white">{u.displayName}</p>
                    <p className="text-xs text-mist-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.roles?.length ? (
                        u.roles.map((r: any) => (
                          <Badge key={r.id || r.slug} tone={r.slug === 'super_admin' ? 'brand' : 'neutral'}>
                            {r.name || r.slug}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-mist-600">No roles</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={u.isActive ? 'ok' : 'bad'}>
                      {u.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-mist-500 whitespace-nowrap">
                    {fmtDateTime(u.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        title="View effective permissions"
                        className="p-1.5 hover:text-white text-mist-400"
                        onClick={() => { setSelectedUser(u); setPermsOpen(true); }}
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      {hasPermission('users.roles') && (
                        <button
                          title="Manage roles"
                          className="p-1.5 hover:text-brand-300 text-mist-400"
                          onClick={() => {
                            setSelectedUser(u);
                            setUserRolesSelected(u.roles?.map((r: any) => r.id) || []);
                            setRolesOpen(true);
                          }}
                        >
                          <Shield className="h-4 w-4" />
                        </button>
                      )}

                      {hasPermission('users.status') && (
                        <button
                          title={u.isActive ? 'Deactivate user' : 'Activate user'}
                          className={`p-1.5 ${u.isActive ? 'hover:text-amber-400 text-mist-400' : 'text-emerald-400'}`}
                          onClick={() => statusMutation.mutate({ id: u.id, isActive: !u.isActive })}
                        >
                          {u.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                        </button>
                      )}

                      {hasPermission('users.delete') && (
                        <button
                          title="Delete user"
                          className="p-1.5 hover:text-bad text-mist-500"
                          onClick={() => confirm(`Delete user ${u.email}? This action is irreversible.`) && deleteMutation.mutate(u.id)}
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Pagination */}
      {total > limit && (
        <div className="flex justify-between items-center text-sm text-mist-500">
          <span>Showing {((page - 1) * limit) + 1} - {Math.min(page * limit, total)} of {total}</span>
          <div className="flex gap-2">
            <button className="btn-ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="btn-ghost" disabled={page * limit >= total} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New User">
        <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }} className="space-y-4">
          <Field label="Full Name">
            <input 
              className="field" 
              required 
              value={newUser.displayName} 
              onChange={(e) => setNewUser({ ...newUser, displayName: e.target.value })} 
              placeholder="Ada Lovelace"
            />
          </Field>
          <Field label="Email Address">
            <input 
              className="field" 
              type="email" 
              required 
              value={newUser.email} 
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} 
              placeholder="ada@studio.com"
            />
          </Field>
          <Field label="Initial Password (min 8 characters)">
            <input 
              className="field" 
              type="password" 
              required 
              minLength={8}
              value={newUser.password} 
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} 
            />
          </Field>
          <Field label="Initial Role">
            <select 
              className="field" 
              value={newUser.roleId} 
              onChange={(e) => setNewUser({ ...newUser, roleId: e.target.value })}
            >
              <option value="">Default (User)</option>
              {allRoles?.map((r) => (
                <option key={r.id} value={r.id}>{r.name} ({r.slug})</option>
              ))}
            </select>
          </Field>
          <button className="btn-primary w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Provisioning...' : 'Provision User'}
          </button>
        </form>
      </Modal>

      {/* Assign Roles Modal */}
      <Modal open={rolesOpen} onClose={() => setRolesOpen(false)} title={`Manage Roles: ${selectedUser?.displayName}`}>
        <div className="space-y-4">
          <p className="text-sm text-mist-400">Select one or more roles to assign to this user:</p>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {allRoles?.map((r) => {
              const checked = userRolesSelected.includes(r.id);
              return (
                <label key={r.id} className="flex items-start gap-3 p-2.5 rounded border border-ink-700 bg-ink-900/50 hover:bg-ink-800 cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="mt-1 accent-brand-500" 
                    checked={checked} 
                    onChange={(e) => {
                      if (e.target.checked) setUserRolesSelected([...userRolesSelected, r.id]);
                      else setUserRolesSelected(userRolesSelected.filter((id) => id !== r.id));
                    }}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{r.name}</span>
                      {r.is_system && <Badge tone="brand">System</Badge>}
                    </div>
                    <p className="text-xs text-mist-500">{r.description || 'No description'}</p>
                  </div>
                </label>
              );
            })}
          </div>
          <button 
            className="btn-primary w-full" 
            disabled={assignRolesMutation.isPending} 
            onClick={() => assignRolesMutation.mutate()}
          >
            Save Role Assignments
          </button>
        </div>
      </Modal>

      {/* View User Permissions Modal */}
      <Modal open={permsOpen} onClose={() => setPermsOpen(false)} title={`Effective Permissions: ${selectedUser?.displayName}`}>
        <div className="space-y-4">
          <p className="text-xs text-mist-400">Combined permissions resolved from all assigned roles:</p>
          {!userEffectivePerms?.length ? (
            <p className="text-sm text-mist-500">No permissions assigned.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-72 overflow-y-auto p-2 bg-ink-900 rounded border border-ink-800">
              {userEffectivePerms.map((p: any) => (
                <Badge key={p.id || p.slug} tone="neutral">
                  {p.slug || p.name}
                </Badge>
              ))}
            </div>
          )}
          <button className="btn-ghost w-full" onClick={() => setPermsOpen(false)}>Close</button>
        </div>
      </Modal>
    </div>
  );
}

// =============================================================================
// 3. ROLE MANAGEMENT
// =============================================================================
function RoleManagement() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [permsOpen, setPermsOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState<RbacRole | null>(null);

  const [newRole, setNewRole] = useState({ name: '', slug: '', description: '' });
  const [assignedPermIds, setAssignedPermIds] = useState<string[]>([]);

  const { data: roles, isLoading } = useQuery({ queryKey: ['admin', 'roles'], queryFn: api.roles.list });
  const { data: permsData } = useQuery({ queryKey: ['admin', 'permissions'], queryFn: () => api.permissions.list() });

  const inv = () => qc.invalidateQueries({ queryKey: ['admin', 'roles'] });

  const createMutation = useMutation({
    mutationFn: () => api.roles.create(newRole),
    onSuccess: () => {
      toast.success('Role created successfully');
      setCreateOpen(false);
      setNewRole({ name: '', slug: '', description: '' });
      inv();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const savePermsMutation = useMutation({
    mutationFn: async () => {
      if (selectedRole) await api.roles.setPermissions(selectedRole.id, assignedPermIds);
    },
    onSuccess: () => {
      toast.success('Role permissions updated');
      setPermsOpen(false);
      inv();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.roles.remove(id),
    onSuccess: () => { toast.success('Role deleted'); inv(); },
    onError: (e) => toast.error(errMsg(e)),
  });

  const grouped = permsData?.grouped || {};

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-mist-400">Configure system roles and permission matrices:</p>
        {hasPermission('roles.create') && (
          <button className="btn-primary flex items-center gap-2" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Role
          </button>
        )}
      </div>

      {isLoading ? (
        <PageLoader />
      ) : !roles?.length ? (
        <Empty title="No roles found" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((r) => (
            <div key={r.id} className="panel p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-semibold text-base">{r.name}</h3>
                    {r.is_system && <Badge tone="brand">System Role</Badge>}
                  </div>
                  <code className="text-xs text-mist-500">{r.slug}</code>
                </div>
                <Badge tone={r.is_active ? 'ok' : 'bad'}>{r.is_active ? 'Active' : 'Disabled'}</Badge>
              </div>

              <p className="text-sm text-mist-400 min-h-[40px]">{r.description || 'No description provided.'}</p>

              <div className="flex items-center justify-between pt-2 border-t border-ink-800 text-xs text-mist-500">
                <span>{r.user_count ?? 0} assigned user(s)</span>
                <span>{r.permission_count ?? 0} permission(s)</span>
              </div>

              <div className="flex gap-2 pt-2">
                {hasPermission('roles.permissions') && (
                  <button 
                    className="btn-ghost flex-1 text-xs py-1.5"
                    onClick={async () => {
                      setSelectedRole(r);
                      const current = await api.roles.getPermissions(r.id);
                      setAssignedPermIds(current.map((p) => p.id));
                      setPermsOpen(true);
                    }}
                  >
                    <Key className="h-3.5 w-3.5 mr-1" />
                    Configure Permissions
                  </button>
                )}

                {hasPermission('roles.delete') && !r.is_system && (
                  <button 
                    className="btn-danger !py-1.5 !px-2.5"
                    onClick={() => confirm(`Delete role "${r.name}"?`) && deleteMutation.mutate(r.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Role Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Role">
        <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate(); }} className="space-y-4">
          <Field label="Role Name">
            <input 
              className="field" 
              required 
              value={newRole.name} 
              onChange={(e) => setNewRole({ 
                ...newRole, 
                name: e.target.value,
                slug: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '_')
              })} 
              placeholder="Content Moderator"
            />
          </Field>
          <Field label="Slug (unique identifier)">
            <input 
              className="field" 
              required 
              value={newRole.slug} 
              onChange={(e) => setNewRole({ ...newRole, slug: e.target.value })} 
              placeholder="content_moderator"
            />
          </Field>
          <Field label="Description">
            <textarea 
              className="field" 
              rows={3} 
              value={newRole.description} 
              onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} 
              placeholder="Describe access rights for this role..."
            />
          </Field>
          <button className="btn-primary w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating...' : 'Create Role'}
          </button>
        </form>
      </Modal>

      {/* Permissions Matrix Modal */}
      <Modal open={permsOpen} onClose={() => setPermsOpen(false)} title={`Configure Permissions: ${selectedRole?.name}`}>
        <div className="space-y-4">
          <p className="text-xs text-mist-400">Select permissions to grant to this role:</p>
          <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
            {Object.entries(grouped).map(([resource, perms]) => (
              <div key={resource} className="rounded border border-ink-800 p-3 bg-ink-950/40 space-y-2">
                <div className="flex items-center justify-between border-b border-ink-800 pb-1">
                  <span className="font-semibold text-xs uppercase tracking-wider text-mist-400">{resource}</span>
                  <button 
                    type="button"
                    className="text-xs text-brand-300 hover:underline"
                    onClick={() => {
                      const ids = perms.map((p) => p.id);
                      const allSelected = ids.every((id) => assignedPermIds.includes(id));
                      if (allSelected) {
                        setAssignedPermIds(assignedPermIds.filter((id) => !ids.includes(id)));
                      } else {
                        setAssignedPermIds(Array.from(new Set([...assignedPermIds, ...ids])));
                      }
                    }}
                  >
                    Toggle resource
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {perms.map((p) => {
                    const checked = assignedPermIds.includes(p.id);
                    return (
                      <label key={p.id} className="flex items-start gap-2 text-xs cursor-pointer select-none">
                        <input 
                          type="checkbox" 
                          className="mt-0.5 accent-brand-500" 
                          checked={checked} 
                          onChange={(e) => {
                            if (e.target.checked) setAssignedPermIds([...assignedPermIds, p.id]);
                            else setAssignedPermIds(assignedPermIds.filter((id) => id !== p.id));
                          }}
                        />
                        <div>
                          <p className="font-medium text-white">{p.name}</p>
                          <code className="text-[10px] text-mist-500">{p.slug}</code>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <button 
            className="btn-primary w-full" 
            disabled={savePermsMutation.isPending} 
            onClick={() => savePermsMutation.mutate()}
          >
            Save Permissions ({assignedPermIds.length} selected)
          </button>
        </div>
      </Modal>
    </div>
  );
}

// =============================================================================
// 4. PERMISSION MANAGEMENT
// =============================================================================
function PermissionManagement() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'permissions'], queryFn: () => api.permissions.list() });
  const [filterResource, setFilterResource] = useState('all');

  const permissions = data?.permissions || [];
  const resources = Array.from(new Set(permissions.map((p) => p.resource)));

  const filtered = filterResource === 'all' 
    ? permissions 
    : permissions.filter((p) => p.resource === filterResource);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs text-mist-500">Filter resource:</span>
          <select 
            className="field w-40 text-xs py-1" 
            value={filterResource} 
            onChange={(e) => setFilterResource(e.target.value)}
          >
            <option value="all">All ({permissions.length})</option>
            {resources.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
        <span className="text-xs text-mist-500">{filtered.length} permission(s) defined</span>
      </div>

      {isLoading ? (
        <PageLoader />
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink-700 text-xs text-mist-500 bg-ink-900/40">
              <tr>
                <th className="px-4 py-3">Permission</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Description</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="border-b border-ink-800 last:border-0 hover:bg-ink-800/20">
                  <td className="px-4 py-3 font-medium text-white">{p.name}</td>
                  <td className="px-4 py-3"><code className="text-xs text-brand-300">{p.slug}</code></td>
                  <td className="px-4 py-3"><Badge>{p.resource}</Badge></td>
                  <td className="px-4 py-3 text-xs text-mist-400 capitalize">{p.action}</td>
                  <td className="px-4 py-3 text-xs text-mist-400">{p.description || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 5. AUDIT LOGS
// =============================================================================
function AuditLogViewer() {
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedMeta, setSelectedMeta] = useState<any>(null);

  const limit = 25;
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'audit-logs', action, search, page],
    queryFn: () => api.auditLogs.list({
      action: action || undefined,
      search: search || undefined,
      limit,
      offset: (page - 1) * limit,
    }),
  });

  const logs = data?.logs || [];
  const total = data?.total || 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <input 
          className="field w-64" 
          placeholder="Filter by action (e.g. user.created)" 
          value={action} 
          onChange={(e) => { setAction(e.target.value); setPage(1); }} 
        />
        <input 
          className="field w-72" 
          placeholder="Search metadata or actor email..." 
          value={search} 
          onChange={(e) => { setSearch(e.target.value); setPage(1); }} 
        />
      </div>

      {isLoading ? (
        <PageLoader />
      ) : !logs.length ? (
        <Empty title="No audit entries" body="Security and administrative events will appear here." />
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-ink-700 text-xs text-mist-500 bg-ink-900/40">
              <tr>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Target</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l: any) => (
                <tr key={l.id} className="border-b border-ink-800 align-top last:border-0 hover:bg-ink-800/20 text-xs">
                  <td className="whitespace-nowrap px-4 py-2.5 text-mist-400">{fmtDateTime(l.created_at)}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-white">{l.actor_email || 'System'}</span>
                    {l.ip_address && <span className="block text-[10px] text-mist-600">{l.ip_address}</span>}
                  </td>
                  <td className="px-4 py-2.5">
                    <code className="text-brand-300 font-medium">{l.action}</code>
                  </td>
                  <td className="px-4 py-2.5 text-mist-400">
                    {l.target_type && <Badge>{l.target_type}</Badge>}
                  </td>
                  <td className="px-4 py-2.5">
                    {l.metadata && Object.keys(l.metadata).length > 0 ? (
                      <button 
                        className="text-xs text-brand-400 hover:underline flex items-center gap-1"
                        onClick={() => setSelectedMeta(l.metadata)}
                      >
                        <Eye className="h-3 w-3" /> Inspect JSON
                      </button>
                    ) : (
                      <span className="text-mist-600">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total > limit && (
        <div className="flex justify-between items-center text-sm text-mist-500">
          <span>Showing {((page - 1) * limit) + 1} - {Math.min(page * limit, total)} of {total}</span>
          <div className="flex gap-2">
            <button className="btn-ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="btn-ghost" disabled={page * limit >= total} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}

      {/* JSON Inspector Modal */}
      <Modal open={!!selectedMeta} onClose={() => setSelectedMeta(null)} title="Audit Event Metadata">
        <pre className="p-3 bg-ink-950 rounded border border-ink-800 text-xs text-mist-300 overflow-x-auto max-h-96">
          {JSON.stringify(selectedMeta, null, 2)}
        </pre>
      </Modal>
    </div>
  );
}

// =============================================================================
// 6. SETTINGS MANAGER
// =============================================================================
function SettingsManager() {
  const qc = useQueryClient();
  const { hasPermission } = useAuth();
  const { data: settings, isLoading } = useQuery({ queryKey: ['admin', 'settings'], queryFn: api.admin.settings });
  const [formVals, setFormVals] = useState<Record<string, any>>({});

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = Object.entries(formVals).map(([key, value]) => ({ key, value }));
      return api.admin.updateSettings(payload);
    },
    onSuccess: () => {
      toast.success('System settings saved');
      qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (isLoading) return <PageLoader />;

  return (
    <div className="panel p-6 max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">Platform & Security Settings</h2>
        <p className="text-xs text-mist-400">Configure global authentication, timeout, and security parameters.</p>
      </div>

      <div className="space-y-4">
        {settings?.map((s) => {
          const val = formVals[s.key] !== undefined ? formVals[s.key] : s.value;
          return (
            <div key={s.id} className="border-b border-ink-800 pb-4 last:border-0 space-y-1">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-medium text-sm text-white">{s.key}</span>
                  <p className="text-xs text-mist-500">{s.description || 'Config parameter'}</p>
                </div>
                {typeof s.value === 'boolean' ? (
                  <input 
                    type="checkbox" 
                    className="accent-brand-500 h-4 w-4 cursor-pointer"
                    checked={val} 
                    onChange={(e) => setFormVals({ ...formVals, [s.key]: e.target.checked })}
                    disabled={!hasPermission('settings.update')}
                  />
                ) : typeof s.value === 'number' ? (
                  <input 
                    type="number" 
                    className="field-sm w-24 text-right"
                    value={val} 
                    onChange={(e) => setFormVals({ ...formVals, [s.key]: Number(e.target.value) })}
                    disabled={!hasPermission('settings.update')}
                  />
                ) : (
                  <input 
                    type="text" 
                    className="field-sm w-48"
                    value={String(val)} 
                    onChange={(e) => setFormVals({ ...formVals, [s.key]: e.target.value })}
                    disabled={!hasPermission('settings.update')}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {hasPermission('settings.update') && (
        <button 
          className="btn-primary" 
          disabled={saveMutation.isPending || Object.keys(formVals).length === 0}
          onClick={() => saveMutation.mutate()}
        >
          {saveMutation.isPending ? 'Saving...' : 'Save Configuration Changes'}
        </button>
      )}
    </div>
  );
}

// =============================================================================
// 7. FEATURE FLAGS & MODERATION (PRESERVED)
// =============================================================================
function Flags() {
  const qc = useQueryClient();
  const [f, setF] = useState({ key: '', description: '', environment: 'production', isEnabled: false, rolloutPercentage: 0 });
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'flags'], queryFn: api.admin.flags });
  const inv = () => qc.invalidateQueries({ queryKey: ['admin', 'flags'] });
  const save = useMutation({ mutationFn: () => api.admin.saveFlag(f), onSuccess: () => { toast.success('Flag saved'); setF({ ...f, key: '', description: '' }); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const upd = useMutation({ mutationFn: (v: { id: string; isEnabled?: boolean; rolloutPercentage?: number }) => api.admin.updateFlag(v.id, v), onSuccess: inv, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: (id: string) => api.admin.deleteFlag(id), onSuccess: () => { toast.success('Flag deleted'); inv(); }, onError: (e) => toast.error(errMsg(e)) });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section>
        {isLoading ? <PageLoader /> : !data?.length ? <Empty title="No feature flags" /> : (
          <div className="panel overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink-700 text-xs text-mist-500">
                <tr><th className="px-4 py-2">Key</th><th>Env</th><th>On</th><th>Rollout</th><th /></tr>
              </thead>
              <tbody>
                {data.map((fl) => (
                  <tr key={fl.id} className="border-b border-ink-800 last:border-0">
                    <td className="px-4 py-2.5"><p className="font-medium">{fl.key}</p><p className="text-xs text-mist-500">{fl.description}</p></td>
                    <td><Badge>{fl.environment}</Badge></td>
                    <td><input type="checkbox" className="accent-brand-500" checked={fl.is_enabled} onChange={(e) => upd.mutate({ id: fl.id, isEnabled: e.target.checked })} aria-label={`Enable ${fl.key}`} /></td>
                    <td><input type="number" min={0} max={100} className="field-sm w-16" defaultValue={fl.rollout_percentage} onBlur={(e) => +e.target.value !== fl.rollout_percentage && upd.mutate({ id: fl.id, rolloutPercentage: Math.min(100, Math.max(0, +e.target.value)) })} />%</td>
                    <td className="pr-3 text-right"><button className="p-1.5 text-bad" aria-label="Delete flag" onClick={() => confirm(`Delete ${fl.key}?`) && del.mutate(fl.id)}><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <aside className="panel h-fit space-y-3 p-4">
        <h3 className="font-display font-semibold">Create or update flag</h3>
        <Field label="Key"><input className="field" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></Field>
        <Field label="Description"><input className="field" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Environment"><select className="field" value={f.environment} onChange={(e) => setF({ ...f, environment: e.target.value })}>{['development', 'staging', 'production'].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label={`Rollout ${f.rolloutPercentage}%`}><input type="range" className="w-full" min={0} max={100} value={f.rolloutPercentage} onChange={(e) => setF({ ...f, rolloutPercentage: +e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-500" checked={f.isEnabled} onChange={(e) => setF({ ...f, isEnabled: e.target.checked })} />Enabled</label>
        <button className="btn-primary w-full" disabled={!f.key || save.isPending} onClick={() => save.mutate()}>Save flag</button>
      </aside>
    </div>
  );
}

function Moderation() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [f, setF] = useState({ targetType: 'asset' as 'asset' | 'template', targetId: '', reason: '' });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'mod', status], queryFn: () => api.admin.moderation(status) });
  const inv = () => qc.invalidateQueries({ queryKey: ['admin', 'mod'] });
  const review = useMutation({ mutationFn: (v: { id: string; status: 'approved' | 'rejected' }) => api.admin.review(v.id, { status: v.status, reviewNotes: notes[v.id] }), onSuccess: () => { toast.success('Decision saved'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const flag = useMutation({ mutationFn: () => api.admin.flagContent(f), onSuccess: () => { toast.success('Flag created'); setF({ ...f, targetId: '', reason: '' }); inv(); }, onError: (e) => toast.error(errMsg(e)) });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section>
        <div className="mb-3 flex gap-1">{['pending', 'approved', 'rejected'].map((s) => <button key={s} onClick={() => setStatus(s)} className={`rounded-full border px-3 py-1 text-sm capitalize ${status === s ? 'border-brand-400 bg-brand-500/15' : 'border-ink-600'}`}>{s}</button>)}</div>
        {isLoading ? <PageLoader /> : !data?.length ? <Empty title={`No ${status} flags`} /> : (
          <ul className="space-y-3">
            {data.map((m) => (
              <li key={m.id} className="panel space-y-2 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm"><Badge>{m.target_type}</Badge> <code className="ml-1 text-xs text-mist-500">{m.target_id}</code></p>
                  <Badge tone={statusTone(m.status)}>{m.status}</Badge>
                </div>
                <p className="text-sm">{m.reason}</p>
                {m.status === 'pending' ? (
                  <div className="flex gap-2">
                    <input className="field-sm flex-1" placeholder="Review notes (optional)" value={notes[m.id] || ''} onChange={(e) => setNotes({ ...notes, [m.id]: e.target.value })} />
                    <button className="btn-primary !py-1" onClick={() => review.mutate({ id: m.id, status: 'approved' })}>Approve</button>
                    <button className="btn-danger !py-1" onClick={() => review.mutate({ id: m.id, status: 'rejected' })}>Reject</button>
                  </div>
                ) : m.review_notes && (
                  <p className="text-xs text-mist-500">Notes: {m.review_notes}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <aside className="panel h-fit space-y-3 p-4">
        <h3 className="font-display font-semibold">Flag content</h3>
        <Field label="Type"><select className="field" value={f.targetType} onChange={(e) => setF({ ...f, targetType: e.target.value as any })}><option value="asset">Asset</option><option value="template">Template</option></select></Field>
        <Field label="Target ID"><input className="field" placeholder="UUID" value={f.targetId} onChange={(e) => setF({ ...f, targetId: e.target.value })} /></Field>
        <Field label="Reason"><textarea className="field" rows={3} maxLength={500} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!f.targetId || !f.reason || flag.isPending} onClick={() => flag.mutate()}>Create flag</button>
      </aside>
    </div>
  );
}

// =============================================================================
// 9. DYNAMIC DASHBOARD ACCESS & SECTION RBAC
// =============================================================================
function DashboardAccessManager() {
  const qc = useQueryClient();
  const { data: roles = [], isLoading: rolesLoading } = useQuery({
    queryKey: ['admin', 'roles-list'],
    queryFn: () => api.roles.list(),
  });

  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [sections, setSections] = useState<DashboardSection[]>([]);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [hasChanges, setHasChanges] = useState(false);

  // Default to first role (e.g. editor or admin) once loaded
  useEffect(() => {
    if (!selectedRoleId && roles.length > 0) {
      const defaultRole = roles.find((r) => r.slug === 'editor') || roles[0];
      setSelectedRoleId(defaultRole.id);
    }
  }, [roles, selectedRoleId]);

  const { data: accessData, isLoading: accessLoading } = useQuery({
    queryKey: ['admin', 'dashboard-access', selectedRoleId],
    queryFn: () => api.admin.getDashboardAccess(selectedRoleId),
    enabled: Boolean(selectedRoleId),
  });

  useEffect(() => {
    if (accessData?.sections) {
      setSections(JSON.parse(JSON.stringify(accessData.sections)));
      setHasChanges(false);
    }
  }, [accessData]);

  const updateMutation = useMutation({
    mutationFn: () =>
      api.admin.updateDashboardAccess(
        selectedRoleId,
        sections.map((s) => ({
          key: s.key,
          isEnabled: s.isEnabled,
          allowedPages: s.allowedPages || s.pages.map((p) => p.id),
        }))
      ),
    onSuccess: (res) => {
      toast.success(res.message || 'Dashboard configuration saved successfully');
      setHasChanges(false);
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard-access', selectedRoleId] });
      qc.invalidateQueries({ queryKey: ['dashboard', 'config'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const toggleSectionMaster = (secKey: string) => {
    setSections((prev) =>
      prev.map((s) => (s.key === secKey ? { ...s, isEnabled: !s.isEnabled } : s))
    );
    setHasChanges(true);
  };

  const toggleChildPage = (secKey: string, pageId: string) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.key !== secKey) return s;
        const currentAllowed = s.allowedPages || s.pages.map((p) => p.id);
        const has = currentAllowed.includes(pageId);
        const next = has ? currentAllowed.filter((id) => id !== pageId) : [...currentAllowed, pageId];
        return {
          ...s,
          allowedPages: next,
          isEnabled: next.length > 0 ? s.isEnabled : false,
        };
      })
    );
    setHasChanges(true);
  };

  const enableAll = () => {
    setSections((prev) =>
      prev.map((s) => ({
        ...s,
        isEnabled: true,
        allowedPages: s.pages.map((p) => p.id),
      }))
    );
    setHasChanges(true);
  };

  const disableOptional = () => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.key === 'dashboard' || s.key === 'account') return s;
        return { ...s, isEnabled: false };
      })
    );
    setHasChanges(true);
  };

  const currentRole = roles.find((r) => r.id === selectedRoleId);

  return (
    <div className="space-y-6">
      <div className="panel p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold flex items-center gap-2">
              <SlidersHorizontal className="h-5 w-5 text-brand-400" />
              Dynamic Dashboard Section Access
            </h2>
            <p className="text-sm text-mist-500">
              Configure which expandable navigation sections, child pages, and tools each role can access.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-xs font-semibold uppercase tracking-wider text-mist-400">Target Role:</label>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="field !w-auto min-w-[200px]"
              disabled={rolesLoading}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} {r.is_system ? '(System)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {currentRole?.slug === 'super_admin' && (
          <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300 flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              <strong>Super Admin Protection:</strong> Super Admin retains administrative authority across all sections. Critical system administration toggles cannot be revoked.
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button onClick={enableAll} className="btn-secondary !py-1 !text-xs">
            Enable All Sections
          </button>
          <button onClick={disableOptional} className="btn-secondary !py-1 !text-xs">
            Disable Optional
          </button>
          <button
            onClick={() => setPreviewOpen(!previewOpen)}
            className="btn-secondary !py-1 !text-xs flex items-center gap-1"
          >
            <Eye className="h-3.5 w-3.5" />
            {previewOpen ? 'Hide Preview' : 'Show Sidebar Preview'}
          </button>
        </div>

        <button
          onClick={() => updateMutation.mutate()}
          disabled={!hasChanges || updateMutation.isPending}
          className="btn-primary flex items-center gap-2"
        >
          {updateMutation.isPending ? <Spinner /> : <Save className="h-4 w-4" />}
          Save Access Matrix
        </button>
      </div>

      <div className={cn('grid gap-6', previewOpen ? 'lg:grid-cols-[1fr_320px]' : 'grid-cols-1')}>
        {/* Sections & Child Pages Configuration */}
        <div className="space-y-3">
          {accessLoading ? (
            <PageLoader />
          ) : (
            sections.map((section) => {
              const allowedPages = section.allowedPages || section.pages.map((p) => p.id);
              return (
                <div
                  key={section.key}
                  className={cn(
                    'panel p-4 transition border',
                    section.isEnabled
                      ? 'border-ink-700 bg-ink-900/80'
                      : 'border-ink-800/60 bg-ink-950/40 opacity-75'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleSectionMaster(section.key)}
                        className={cn(
                          'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none',
                          section.isEnabled ? 'bg-brand-500' : 'bg-ink-700'
                        )}
                      >
                        <span
                          className={cn(
                            'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                            section.isEnabled ? 'translate-x-4' : 'translate-x-0'
                          )}
                        />
                      </button>
                      <div>
                        <h3 className="font-semibold text-sm text-white flex items-center gap-2">
                          {section.label}
                          <span className="text-[10px] text-mist-500 uppercase tracking-wider font-mono">
                            ({section.key})
                          </span>
                        </h3>
                        <p className="text-xs text-mist-400">
                          {section.isEnabled
                            ? `${allowedPages.length} of ${section.pages.length} pages enabled`
                            : 'Section completely hidden for this role'}
                        </p>
                      </div>
                    </div>

                    <Badge tone={section.isEnabled ? 'ok' : 'neutral'}>
                      {section.isEnabled ? 'Accessible' : 'Disabled'}
                    </Badge>
                  </div>

                  {/* Child pages checkboxes */}
                  {section.isEnabled && (
                    <div className="mt-3 pt-3 border-t border-ink-800 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {section.pages.map((page) => {
                        const isChecked = allowedPages.includes(page.id);
                        return (
                          <label
                            key={page.id}
                            className={cn(
                              'flex items-center gap-2 rounded p-1.5 text-xs cursor-pointer transition select-none',
                              isChecked ? 'bg-brand-500/10 text-white' : 'text-mist-500 hover:text-mist-300'
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleChildPage(section.key, page.id)}
                              className="rounded border-ink-600 bg-ink-800 text-brand-500 focus:ring-brand-500 h-3.5 w-3.5"
                            />
                            <span className="truncate">{page.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Live Role Sidebar Preview Panel */}
        {previewOpen && (
          <aside className="panel p-4 space-y-3 h-fit sticky top-20 bg-ink-950 border border-ink-800">
            <div className="flex items-center justify-between border-b border-ink-800 pb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-mist-400 flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-brand-400" />
                Live Role Preview
              </span>
              <span className="text-[10px] font-mono text-brand-300 bg-brand-500/20 px-2 py-0.5 rounded">
                {currentRole?.name}
              </span>
            </div>

            <p className="text-[11px] text-mist-500">
              Users with role <strong>{currentRole?.name}</strong> will see these expandable sections:
            </p>

            <div className="space-y-1 max-h-[500px] overflow-y-auto pr-1">
              {sections
                .filter((s) => s.isEnabled)
                .map((sec) => (
                  <div key={sec.key} className="rounded border border-ink-850 bg-ink-900/60 p-2 text-xs">
                    <div className="flex items-center justify-between text-white font-medium">
                      <span>{sec.label}</span>
                      <span className="text-[10px] text-mist-500">
                        {(sec.allowedPages || sec.pages.map((p) => p.id)).length} pages
                      </span>
                    </div>
                    <ul className="mt-1 space-y-0.5 pl-2 border-l border-ink-800 text-[11px] text-mist-400">
                      {sec.pages
                        .filter((p) => (sec.allowedPages || []).includes(p.id))
                        .map((p) => (
                          <li key={p.id} className="truncate">
                            • {p.label}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}

              {sections.filter((s) => s.isEnabled).length === 0 && (
                <div className="p-4 text-center text-xs text-mist-500">
                  No sections enabled for this role.
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// 10. SYSTEM HEALTH & DIAGNOSTICS
// =============================================================================
function SystemHealthViewer() {
  const { data: health, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin', 'health'],
    queryFn: () => api.admin.systemHealth(),
  });

  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor((seconds % (3600 * 24)) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${d > 0 ? d + 'd ' : ''}${h}h ${m}m`;
  };

  const formatMB = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1) + ' MB';

  return (
    <div className="space-y-6">
      <div className="panel p-5 flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Server className="h-5 w-5 text-emerald-400" />
            System Health & Infrastructure Diagnostics
          </h2>
          <p className="text-sm text-mist-500">
            Real-time status of PostgreSQL connection pool, Node runtime, disk storage, and rendering pipelines.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="btn-secondary flex items-center gap-2 text-xs"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
          Run Health Probe
        </button>
      </div>

      {isLoading || !health ? (
        <PageLoader />
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* PostgreSQL Diagnostics */}
          <div className="panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm flex items-center gap-2 text-white">
                <Database className="h-4 w-4 text-indigo-400" />
                PostgreSQL Database
              </h3>
              <Badge tone="ok">Connected</Badge>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Active Pool Clients:</span>
                <span className="font-bold text-white">{health.database.activeConnections}</span>
              </div>
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Database Size:</span>
                <span className="font-bold text-white">{formatMB(health.database.sizeBytes)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mist-400">Engine Version:</span>
                <span className="font-mono text-[10px] text-mist-300 truncate max-w-[150px]">
                  {health.database.version.split(' ')[0]} {health.database.version.split(' ')[1]}
                </span>
              </div>
            </div>
          </div>

          {/* Node.js Runtime */}
          <div className="panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm flex items-center gap-2 text-white">
                <Cpu className="h-4 w-4 text-purple-400" />
                Backend Runtime
              </h3>
              <Badge tone="ok">Operational</Badge>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Node Version:</span>
                <span className="font-bold text-white">{health.nodeVersion}</span>
              </div>
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Server Uptime:</span>
                <span className="font-bold text-emerald-400">{formatUptime(health.uptimeSeconds)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mist-400">Heap Memory (Used/Total):</span>
                <span className="font-bold text-white">
                  {formatMB(health.memory.heapUsedBytes)} / {formatMB(health.memory.heapTotalBytes)}
                </span>
              </div>
            </div>
          </div>

          {/* Storage & Assets */}
          <div className="panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm flex items-center gap-2 text-white">
                <HardDrive className="h-4 w-4 text-amber-400" />
                Media Storage
              </h3>
              <Badge tone="neutral">Local Disk</Badge>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Total Uploaded Assets:</span>
                <span className="font-bold text-white">{health.storage.totalAssets}</span>
              </div>
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Disk Consumption:</span>
                <span className="font-bold text-white">{formatMB(health.storage.totalBytes)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mist-400">Storage Target:</span>
                <span className="font-mono text-mist-300">uploads/</span>
              </div>
            </div>
          </div>

          {/* Background Export Pipeline */}
          <div className="panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm flex items-center gap-2 text-white">
                <Activity className="h-4 w-4 text-cyan-400" />
                Video Export Pipeline
              </h3>
              <Badge tone={health.backgroundJobs.pending > 0 ? 'bad' : 'ok'}>
                {health.backgroundJobs.pending > 0 ? 'Busy' : 'Idle'}
              </Badge>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Active / Queued Jobs:</span>
                <span className="font-bold text-cyan-400">{health.backgroundJobs.pending}</span>
              </div>
              <div className="flex justify-between border-b border-ink-800 pb-1.5">
                <span className="text-mist-400">Succeeded Exports:</span>
                <span className="font-bold text-emerald-400">{health.backgroundJobs.succeeded}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mist-400">Failed Exports:</span>
                <span className="font-bold text-rose-400">{health.backgroundJobs.failed}</span>
              </div>
            </div>
          </div>

          {/* Moderation Queue */}
          <div className="panel p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm flex items-center gap-2 text-white">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Content Moderation
              </h3>
              <Badge tone={health.moderation.pendingReviews > 0 ? 'bad' : 'ok'}>
                {health.moderation.pendingReviews} Pending
              </Badge>
            </div>
            <p className="text-xs text-mist-400">
              Community and user-flagged assets awaiting administrative review and approval.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 11. DYNAMIC PERMISSION MATRIX
// =============================================================================
function PermissionMatrixViewer() {
  const qc = useQueryClient();
  const { data: roles = [] } = useQuery({ queryKey: ['admin', 'roles-matrix'], queryFn: () => api.roles.list() });
  const { data: permData } = useQuery({ queryKey: ['admin', 'permissions-matrix'], queryFn: () => api.permissions.list() });
  const permissions = permData?.permissions || [];

  const [selectedRoleId, setSelectedRoleId] = useState<string>('');

  useEffect(() => {
    if (!selectedRoleId && roles.length > 0) {
      setSelectedRoleId(roles[0].id);
    }
  }, [roles, selectedRoleId]);

  const { data: rolePermissions = [], isLoading: rolePermsLoading } = useQuery({
    queryKey: ['admin', 'role-perms', selectedRoleId],
    queryFn: () => (selectedRoleId ? api.roles.getPermissions(selectedRoleId) : Promise.resolve([])),
    enabled: Boolean(selectedRoleId),
  });

  const updatePermsMutation = useMutation({
    mutationFn: (newIds: string[]) => api.roles.setPermissions(selectedRoleId, newIds),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'role-perms', selectedRoleId] });
      toast.success('Permission matrix updated');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const currentRole = roles.find((r) => r.id === selectedRoleId);
  const activePermIds = new Set(rolePermissions.map((p) => p.id));

  // Distinct resources
  const resources = Array.from(new Set(permissions.map((p) => p.resource))).sort();
  const actions = ['read', 'create', 'update', 'delete', 'manage'];

  const togglePermission = (perm: RbacPermission) => {
    const has = activePermIds.has(perm.id);
    const next = has
      ? Array.from(activePermIds).filter((id) => id !== perm.id)
      : [...Array.from(activePermIds), perm.id];
    updatePermsMutation.mutate(next);
  };

  return (
    <div className="space-y-6">
      <div className="panel p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Key className="h-5 w-5 text-amber-400" />
            Resource vs Action Permission Matrix
          </h2>
          <p className="text-sm text-mist-500">
            Fine-grained enterprise capability grants across all platform domains.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold uppercase tracking-wider text-mist-400">Role:</label>
          <select
            value={selectedRoleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
            className="field !w-auto min-w-[200px]"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="panel overflow-x-auto p-4">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-ink-800 text-mist-400 uppercase tracking-wider">
              <th className="py-3 px-4 font-semibold">Resource Domain</th>
              {actions.map((act) => (
                <th key={act} className="py-3 px-4 text-center font-semibold capitalize">
                  {act}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-800/60">
            {resources.map((res) => (
              <tr key={res} className="hover:bg-ink-850/40 transition">
                <td className="py-3 px-4 font-medium text-white capitalize">{res}</td>
                {actions.map((act) => {
                  const perm = permissions.find((p) => p.resource === res && p.action === act);
                  if (!perm) {
                    return (
                      <td key={act} className="py-3 px-4 text-center text-ink-700">
                        —
                      </td>
                    );
                  }
                  const has = activePermIds.has(perm.id);
                  return (
                    <td key={act} className="py-3 px-4 text-center">
                      <button
                        onClick={() => togglePermission(perm)}
                        title={`${has ? 'Revoke' : 'Grant'} ${perm.slug}`}
                        disabled={currentRole?.slug === 'super_admin'}
                        className={cn(
                          'inline-flex items-center justify-center h-6 w-6 rounded border transition',
                          has
                            ? 'bg-brand-500/20 border-brand-400 text-brand-300'
                            : 'border-ink-700 hover:border-ink-500 text-mist-600'
                        )}
                      >
                        {has ? <Check className="h-3.5 w-3.5" /> : null}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =============================================================================
// 12. TEMPLATES MANAGEMENT
// =============================================================================
function TemplateAdminManager() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const { data: templates = [], isLoading, refetch } = useQuery<TemplateAdminItem[]>({
    queryKey: ['admin', 'templates'],
    queryFn: () => api.templates.adminAll(),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, isPublic, isFeatured, category, description }: { id: string; isPublic?: boolean; isFeatured?: boolean; category?: string; description?: string }) =>
      api.templates.adminUpdate(id, { isPublic, isFeatured, category, description }),
    onSuccess: () => {
      toast.success('Template updated');
      qc.invalidateQueries({ queryKey: ['admin', 'templates'] });
      qc.invalidateQueries({ queryKey: ['templates'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.templates.adminDelete(id),
    onSuccess: () => {
      toast.success('Template deleted');
      qc.invalidateQueries({ queryKey: ['admin', 'templates'] });
      qc.invalidateQueries({ queryKey: ['templates'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const filtered = templates.filter((t) => {
    const matchesSearch =
      !search ||
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.category.toLowerCase().includes(search.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(search.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || t.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const uniqueCategories = Array.from(new Set(templates.map((t) => t.category))).filter(Boolean);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <LayoutTemplate className="h-5 w-5 text-brand-400" />
            Template Management
          </h2>
          <p className="text-xs text-mist-500">
            Publish, feature, organize categories, and monitor usage of global animation templates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="btn-ghost flex items-center gap-1.5 text-xs"
            title="Refresh templates"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
          <input
            className="field pl-9 text-xs"
            placeholder="Search templates by title, description or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="field w-full sm:w-48 text-xs"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">All Categories ({templates.length})</option>
          {uniqueCategories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      {isLoading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-ink-700 p-8 text-center text-sm text-mist-500">
          No templates match your criteria.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-700 bg-ink-900">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-ink-700 bg-ink-800/60 text-mist-400 font-medium">
                <th className="py-3 px-4">Template</th>
                <th className="py-3 px-3">Category</th>
                <th className="py-3 px-3">Specs</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Featured</th>
                <th className="py-3 px-3 text-center">Clones / Uses</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800 text-mist-200">
              {filtered.map((t) => {
                const isVertical = t.canvas_height > t.canvas_width;
                const isSquare = t.canvas_width === t.canvas_height;
                const aspectLabel = isVertical ? '9:16' : isSquare ? '1:1' : '16:9';
                const durationSec = Math.round(t.duration_ms / 1000);

                return (
                  <tr key={t.id} className="hover:bg-ink-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white">{t.name}</div>
                      {t.description && (
                        <div className="text-[11px] text-mist-500 line-clamp-1 max-w-sm mt-0.5">
                          {t.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className="rounded bg-ink-800 px-2 py-0.5 text-[11px] font-medium text-mist-300 border border-ink-700">
                        {t.category}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-mist-400">
                      {aspectLabel} • {durationSec}s • {t.frame_rate}fps
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() =>
                          updateMutation.mutate({
                            id: t.id,
                            isPublic: !t.is_public,
                          })
                        }
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition',
                          t.is_public
                            ? 'bg-ok/15 text-ok hover:bg-ok/25'
                            : 'bg-ink-700 text-mist-400 hover:bg-ink-600'
                        )}
                        title="Click to toggle publish status"
                      >
                        {t.is_public ? 'Published' : 'Draft / Hidden'}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() =>
                          updateMutation.mutate({
                            id: t.id,
                            isFeatured: !t.is_featured,
                          })
                        }
                        className={cn(
                          'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold transition',
                          t.is_featured
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'text-mist-500 hover:text-white'
                        )}
                        title="Click to toggle featured status"
                      >
                        <Star
                          className={cn(
                            'h-3 w-3',
                            t.is_featured ? 'fill-amber-300 text-amber-300' : 'text-mist-600'
                          )}
                        />
                        {t.is_featured ? 'Featured' : 'Standard'}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-white text-xs">
                      {t.usage_count ?? 0}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => {
                          if (confirm(`Are you sure you want to delete template "${t.name}"?`)) {
                            deleteMutation.mutate(t.id);
                          }
                        }}
                        className="rounded p-1 text-mist-500 hover:bg-bad/15 hover:text-bad transition"
                        title="Delete template"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// 13. ASSET LIBRARY & PROVIDERS MANAGEMENT
// =============================================================================
function AssetAdminManager() {
  const qc = useQueryClient();
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [assetSearch, setAssetSearch] = useState('');
  const [assetCategoryFilter, setAssetCategoryFilter] = useState('all');
  const [editingAsset, setEditingAsset] = useState<any | null>(null);

  const { data: providers = [], isLoading: loadingProviders, refetch: refetchProviders } = useQuery<AssetProviderItem[]>({
    queryKey: ['admin', 'asset-providers'],
    queryFn: () => api.assets.adminProviders(),
  });

  const { data: categories = [], isLoading: loadingCats } = useQuery<{ category: string; count: number }[]>({
    queryKey: ['assets', 'categories'],
    queryFn: () => api.assets.categories(),
  });

  const { data: adminAssetsRes, isLoading: loadingAssets, refetch: refetchAssets } = useQuery<{ data: any[]; total: number }>({
    queryKey: ['admin', 'assets-all', assetSearch, assetCategoryFilter],
    queryFn: () =>
      api.assets.adminAll({
        search: assetSearch || undefined,
        category: assetCategoryFilter !== 'all' ? assetCategoryFilter : undefined,
        limit: 100,
      }),
  });

  const assetsList = adminAssetsRes?.data || [];

  const updateMutation = useMutation({
    mutationFn: ({ key, isEnabled, apiKey }: { key: string; isEnabled?: boolean; apiKey?: string }) =>
      api.assets.adminUpdateProvider(key, { isEnabled, apiKey }),
    onSuccess: (_, vars) => {
      toast.success(`Provider "${vars.key}" updated`);
      qc.invalidateQueries({ queryKey: ['admin', 'asset-providers'] });
      qc.invalidateQueries({ queryKey: ['assets', 'providers'] });
      setEditingKey(null);
      setApiKeyInput('');
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const updateAssetMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, any> }) =>
      api.assets.adminUpdate(id, patch),
    onSuccess: () => {
      toast.success('Asset updated successfully');
      qc.invalidateQueries({ queryKey: ['admin', 'assets-all'] });
      qc.invalidateQueries({ queryKey: ['assets'] });
      setEditingAsset(null);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="space-y-6">
      {/* Header & Stats Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-brand-400" />
            2D Animation Asset Library & Providers
          </h2>
          <p className="text-xs text-mist-500">
            Manage characters, vehicles, props, environments, backgrounds, toggle API integrations, and curate library catalogs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              refetchProviders();
              refetchAssets();
            }}
            className="btn-ghost flex items-center gap-1.5 text-xs"
            title="Refresh assets"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Category Distribution Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {categories.slice(0, 10).map((c) => (
          <div key={c.category} className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
            <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
              {c.category}
            </span>
            <span className="font-display text-lg font-bold text-white mt-1 block">
              {c.count} <span className="text-[11px] font-normal text-mist-400">items</span>
            </span>
          </div>
        ))}
      </div>

      {/* Asset Catalog Browser */}
      <div className="rounded-xl border border-ink-700 bg-ink-900 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <h3 className="font-display text-sm font-semibold text-white">
            Library Asset Inventory ({adminAssetsRes?.total || assetsList.length})
          </h3>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              placeholder="Search assets..."
              value={assetSearch}
              onChange={(e) => setAssetSearch(e.target.value)}
              className="field-sm text-xs bg-ink-800 border-ink-700 w-full sm:w-48"
            />
            <select
              value={assetCategoryFilter}
              onChange={(e) => setAssetCategoryFilter(e.target.value)}
              className="field-sm text-xs bg-ink-800 border-ink-700 font-medium"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.category} value={c.category}>
                  {c.category} ({c.count})
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingAssets ? (
          <PageLoader />
        ) : (
          <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-ink-800 border-b border-ink-700 text-mist-400 font-medium z-10">
                <tr>
                  <th className="py-2.5 px-3">Asset</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Format</th>
                  <th className="py-2.5 px-3">Features</th>
                  <th className="py-2.5 px-3 text-center">Uses</th>
                  <th className="py-2.5 px-3 text-center">Featured</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800 text-mist-200">
                {assetsList.map((a: any) => {
                  const thumb = a.thumbnail_url || a.preview_url;
                  return (
                    <tr key={a.id} className="hover:bg-ink-800/40 transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded bg-ink-950 border border-ink-800 flex items-center justify-center overflow-hidden shrink-0">
                            {thumb ? (
                              <img src={thumb} alt={a.name} className="h-full w-full object-contain" />
                            ) : (
                              <ImageIcon className="h-4 w-4 text-mist-600" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-white block truncate max-w-[180px]">{a.name}</span>
                            <span className="text-[10px] text-mist-500 font-mono">{a.provider || 'studio'}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="rounded bg-ink-800 px-1.5 py-0.5 text-[10px] font-mono text-mist-300">
                          {a.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10px] uppercase text-mist-400">
                        {a.file_format || 'svg'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1">
                          {a.is_rigged && (
                            <span className="rounded bg-emerald-950/80 border border-emerald-500/40 px-1 text-[9px] text-emerald-300">
                              Rigged
                            </span>
                          )}
                          {a.is_animation_ready && (
                            <span className="rounded bg-cyan-950/80 border border-cyan-500/40 px-1 text-[9px] text-cyan-300">
                              Motion
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-mist-400">
                        {a.usage_count || 0}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() =>
                            updateAssetMutation.mutate({
                              id: a.id,
                              patch: { is_featured: !a.is_featured },
                            })
                          }
                          className={cn(
                            'rounded px-2 py-0.5 text-[10px] font-semibold transition',
                            a.is_featured
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-ink-800 text-mist-500 hover:text-white'
                          )}
                        >
                          {a.is_featured ? '★ Featured' : '☆ Standard'}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => setEditingAsset(a)}
                          className="rounded px-2 py-1 text-xs border border-ink-700 hover:border-brand-400 text-mist-300 hover:text-white transition"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Connected Providers Table */}
      <div>
        <h3 className="font-display text-sm font-semibold text-white mb-3">
          Connected Creative Asset Providers ({providers.length})
        </h3>

        {loadingProviders ? (
          <PageLoader />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-ink-700 bg-ink-900">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-ink-700 bg-ink-800/60 text-mist-400 font-medium">
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-3">Supported Types</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-3 text-center">API Key</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800 text-mist-200">
                {providers.map((p) => (
                  <tr key={p.key} className="hover:bg-ink-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        {p.name}
                        {p.website_url && (
                          <a
                            href={p.website_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-mist-500 hover:text-brand-400"
                            title="Visit website"
                          >
                            <Globe className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      {p.description && (
                        <div className="text-[11px] text-mist-500 max-w-sm mt-0.5">
                          {p.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {(p.supported_types || []).map((t) => (
                          <span
                            key={t}
                            className="rounded bg-ink-800 px-1.5 py-0.2 text-[10px] text-mist-300 font-mono border border-ink-700"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        onClick={() =>
                          updateMutation.mutate({
                            key: p.key,
                            isEnabled: !p.is_enabled,
                          })
                        }
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition',
                          p.is_enabled
                            ? 'bg-ok/15 text-ok hover:bg-ok/25'
                            : 'bg-bad/15 text-bad hover:bg-bad/25'
                        )}
                        title="Click to toggle provider status"
                      >
                        {p.is_enabled ? 'Active / Enabled' : 'Disabled'}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {p.key === 'studio' || p.key === 'audio' || p.key === 'lottie' ? (
                        <span className="text-[10px] font-mono text-mist-400">Native / Free</span>
                      ) : p.has_api_key ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ok">
                          <Check className="h-3 w-3" /> Configured
                        </span>
                      ) : (
                        <span className="text-[10px] text-mist-500">Fallback Catalog</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {p.key !== 'studio' && (
                        <button
                          onClick={() => {
                            setEditingKey(p.key);
                            setApiKeyInput('');
                          }}
                          className="rounded px-2 py-1 text-xs border border-ink-700 hover:border-brand-400 text-mist-300 hover:text-white transition"
                        >
                          Configure API
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Asset Modal */}
      {editingAsset && (
        <Modal
          open={true}
          onClose={() => setEditingAsset(null)}
          title={`Edit Asset Metadata: ${editingAsset.name}`}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-ghost text-xs" onClick={() => setEditingAsset(null)}>
                Cancel
              </button>
              <button
                className="btn-primary text-xs"
                disabled={updateAssetMutation.isPending}
                onClick={() =>
                  updateAssetMutation.mutate({
                    id: editingAsset.id,
                    patch: {
                      name: editingAsset.name,
                      category: editingAsset.category,
                      subcategory: editingAsset.subcategory,
                      license: editingAsset.license,
                      is_featured: editingAsset.is_featured,
                      is_animation_ready: editingAsset.is_animation_ready,
                    },
                  })
                }
              >
                {updateAssetMutation.isPending && <Spinner className="h-3 w-3" />} Save Changes
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <Field label="Asset Name">
              <input
                className="field text-xs"
                value={editingAsset.name}
                onChange={(e) => setEditingAsset({ ...editingAsset, name: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Category">
                <input
                  className="field text-xs"
                  value={editingAsset.category}
                  onChange={(e) => setEditingAsset({ ...editingAsset, category: e.target.value })}
                />
              </Field>
              <Field label="Subcategory">
                <input
                  className="field text-xs"
                  value={editingAsset.subcategory || ''}
                  onChange={(e) => setEditingAsset({ ...editingAsset, subcategory: e.target.value })}
                />
              </Field>
            </div>
            <Field label="License">
              <input
                className="field text-xs"
                value={editingAsset.license || ''}
                onChange={(e) => setEditingAsset({ ...editingAsset, license: e.target.value })}
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* Configure Provider Key Modal */}
      {editingKey && (
        <Modal
          open={true}
          onClose={() => setEditingKey(null)}
          title={`Configure API Credentials: ${providers.find((p) => p.key === editingKey)?.name}`}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-ghost text-xs" onClick={() => setEditingKey(null)}>
                Cancel
              </button>
              <button
                className="btn-primary text-xs"
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    key: editingKey,
                    apiKey: apiKeyInput.trim() || undefined,
                  })
                }
              >
                {updateMutation.isPending && <Spinner className="h-3 w-3" />} Save Credentials
              </button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <p className="text-mist-400">
              Provide a private API key for <strong>{editingKey.toUpperCase()}</strong>. Keys are stored encrypted in PostgreSQL and never exposed to the frontend.
            </p>
            <Field label="API Key / Token" hint="Leave empty to use the system environment variable default.">
              <input
                type="password"
                className="field text-xs font-mono"
                placeholder="Paste API Key / Access Token..."
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// =============================================================================
// 15. TEXT PRESETS ADMIN MANAGER
// =============================================================================
function TextPresetAdminManager() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editingPreset, setEditingPreset] = useState<TextPresetItem | null>(null);

  const { data: presets = [], isLoading, refetch } = useQuery<TextPresetItem[]>({
    queryKey: ['admin', 'text-presets'],
    queryFn: () => api.textPresets.adminAll(),
  });

  const { data: categories = [] } = useQuery<{ category: string; count: number }[]>({
    queryKey: ['text-presets', 'categories'],
    queryFn: () => api.textPresets.categories(),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<TextPresetItem> }) =>
      api.textPresets.adminUpdate(id, patch),
    onSuccess: () => {
      toast.success('Text preset updated successfully');
      qc.invalidateQueries({ queryKey: ['admin', 'text-presets'] });
      qc.invalidateQueries({ queryKey: ['text-presets'] });
      setEditingPreset(null);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.textPresets.delete(id),
    onSuccess: () => {
      toast.success('Text preset deleted');
      qc.invalidateQueries({ queryKey: ['admin', 'text-presets'] });
      qc.invalidateQueries({ queryKey: ['text-presets'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const filtered = presets.filter((p) => {
    const matchesSearch =
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase()) ||
      p.font_family.toLowerCase().includes(search.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(search.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const totalUses = presets.reduce((sum, p) => sum + (p.usage_count || 0), 0);
  const featuredCount = presets.filter((p) => p.is_featured).length;
  const publicCount = presets.filter((p) => p.is_public).length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Type className="h-5 w-5 text-brand-400" />
            Typography & Text Preset Management
          </h2>
          <p className="text-xs text-mist-500">
            Manage global typography styles, font weights, motion animations, and editor presets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="btn-ghost flex items-center gap-1.5 text-xs"
            title="Refresh presets"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Total Presets
          </span>
          <span className="font-display text-2xl font-bold text-white mt-1 block">
            {presets.length}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Featured
          </span>
          <span className="font-display text-2xl font-bold text-amber-400 mt-1 block">
            {featuredCount}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Public Presets
          </span>
          <span className="font-display text-2xl font-bold text-emerald-400 mt-1 block">
            {publicCount}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Total Invocations
          </span>
          <span className="font-display text-2xl font-bold text-brand-400 mt-1 block">
            {totalUses}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
          <input
            className="field pl-9 text-xs"
            placeholder="Search presets by name, category, or font family..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="field w-full sm:w-48 text-xs capitalize"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">All Categories ({presets.length})</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {c.category} ({c.count})
            </option>
          ))}
        </select>
      </div>

      {/* Presets Table */}
      {isLoading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <Empty
          title="No text presets found"
          body="Try clearing your search query or category filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-700 bg-ink-900">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-ink-700 bg-ink-850 text-mist-400">
                <th className="px-4 py-3 font-medium">Typography Preview</th>
                <th className="px-4 py-3 font-medium">Name & Category</th>
                <th className="px-4 py-3 font-medium">Font & Weight</th>
                <th className="px-4 py-3 font-medium">Motion Preset</th>
                <th className="px-4 py-3 font-medium text-center">Uses</th>
                <th className="px-4 py-3 font-medium text-center">Public</th>
                <th className="px-4 py-3 font-medium text-center">Featured</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {filtered.map((preset) => (
                <tr key={preset.id} className="hover:bg-ink-800/40 transition">
                  <td className="px-4 py-3 max-w-[200px]">
                    <div className="rounded-lg bg-ink-950 px-3 py-2 text-center overflow-hidden">
                      <span
                        style={{
                          fontFamily: preset.font_family,
                          fontWeight: preset.font_weight,
                          color: preset.text_color,
                          letterSpacing: preset.letter_spacing ? `${preset.letter_spacing / 2}px` : undefined,
                        }}
                        className="truncate block text-sm"
                      >
                        {preset.text_content}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-white block">{preset.name}</span>
                    <span className="text-[11px] text-mist-400 capitalize">{preset.category}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-mist-200 block">{preset.font_family.split(',')[0]}</span>
                    <span className="text-[11px] text-mist-500">{preset.font_size}px · w{preset.font_weight}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium capitalize',
                      preset.animation_preset && preset.animation_preset !== 'none'
                        ? 'bg-brand-500/20 text-brand-300'
                        : 'bg-ink-800 text-mist-500'
                    )}>
                      {preset.animation_preset?.replace('_', ' ') || 'None'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-mist-300">
                    {preset.usage_count}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() =>
                        updateMutation.mutate({
                          id: preset.id,
                          patch: { is_public: !preset.is_public },
                        })
                      }
                      className={cn(
                        'rounded p-1 transition',
                        preset.is_public
                          ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                          : 'bg-ink-800 text-mist-600 hover:bg-ink-700'
                      )}
                      title={preset.is_public ? 'Make Private' : 'Make Public'}
                    >
                      {preset.is_public ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() =>
                        updateMutation.mutate({
                          id: preset.id,
                          patch: { is_featured: !preset.is_featured },
                        })
                      }
                      className={cn(
                        'rounded p-1 transition',
                        preset.is_featured
                          ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                          : 'bg-ink-800 text-mist-600 hover:bg-ink-700'
                      )}
                      title={preset.is_featured ? 'Remove Featured' : 'Mark Featured'}
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditingPreset(preset)}
                        className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-white"
                        title="Edit preset"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete preset "${preset.name}"?`)) {
                            deleteMutation.mutate(preset.id);
                          }
                        }}
                        className="rounded p-1.5 text-rose-400 hover:bg-rose-500/20"
                        title="Delete preset"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Preset Modal */}
      {editingPreset && (
        <Modal
          open={true}
          onClose={() => setEditingPreset(null)}
          title={`Edit Preset: ${editingPreset.name}`}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-ghost text-xs" onClick={() => setEditingPreset(null)}>
                Cancel
              </button>
              <button
                className="btn-primary text-xs"
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: editingPreset.id,
                    patch: {
                      name: editingPreset.name,
                      description: editingPreset.description,
                      text_content: editingPreset.text_content,
                      category: editingPreset.category,
                      font_family: editingPreset.font_family,
                      font_size: editingPreset.font_size,
                      font_weight: editingPreset.font_weight,
                      text_color: editingPreset.text_color,
                      animation_preset: editingPreset.animation_preset,
                      is_public: editingPreset.is_public,
                      is_featured: editingPreset.is_featured,
                    },
                  })
                }
              >
                {updateMutation.isPending && <Spinner className="h-3 w-3" />} Save Changes
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <Field label="Preset Name">
              <input
                className="field text-xs"
                value={editingPreset.name}
                onChange={(e) => setEditingPreset({ ...editingPreset, name: e.target.value })}
              />
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Category">
                <select
                  className="field text-xs capitalize"
                  value={editingPreset.category}
                  onChange={(e) => setEditingPreset({ ...editingPreset, category: e.target.value })}
                >
                  <option value="basic">basic</option>
                  <option value="social">social</option>
                  <option value="motion">motion</option>
                  <option value="marketing">marketing</option>
                  <option value="professional">professional</option>
                  <option value="creative">creative</option>
                </select>
              </Field>
              <Field label="Motion Animation">
                <select
                  className="field text-xs capitalize"
                  value={editingPreset.animation_preset || 'none'}
                  onChange={(e) => setEditingPreset({ ...editingPreset, animation_preset: e.target.value })}
                >
                  <option value="none">None</option>
                  <option value="bounce">Bounce</option>
                  <option value="scale_in">Scale In</option>
                  <option value="slide_in">Slide In</option>
                  <option value="neon_glow">Neon Glow</option>
                  <option value="typewriter">Typewriter</option>
                  <option value="glitch">Glitch</option>
                </select>
              </Field>
            </div>

            <Field label="Sample Text Content">
              <input
                className="field text-xs"
                value={editingPreset.text_content}
                onChange={(e) => setEditingPreset({ ...editingPreset, text_content: e.target.value })}
              />
            </Field>

            <div className="grid grid-cols-3 gap-2">
              <Field label="Font Size (px)">
                <input
                  type="number"
                  className="field text-xs"
                  value={editingPreset.font_size}
                  onChange={(e) => setEditingPreset({ ...editingPreset, font_size: Number(e.target.value) })}
                />
              </Field>
              <Field label="Font Weight">
                <select
                  className="field text-xs"
                  value={editingPreset.font_weight}
                  onChange={(e) => setEditingPreset({ ...editingPreset, font_weight: Number(e.target.value) })}
                >
                  <option value={400}>400 (Regular)</option>
                  <option value={600}>600 (Semi-Bold)</option>
                  <option value={700}>700 (Bold)</option>
                  <option value={800}>800 (Extra-Bold)</option>
                  <option value={900}>900 (Black)</option>
                </select>
              </Field>
              <Field label="Text Color">
                <div className="flex gap-2 items-center">
                  <input
                    type="color"
                    className="h-8 w-10 cursor-pointer rounded border border-ink-700 bg-transparent"
                    value={editingPreset.text_color}
                    onChange={(e) => setEditingPreset({ ...editingPreset, text_color: e.target.value })}
                  />
                  <input
                    type="text"
                    className="field text-xs flex-1 uppercase"
                    value={editingPreset.text_color}
                    onChange={(e) => setEditingPreset({ ...editingPreset, text_color: e.target.value })}
                  />
                </div>
              </Field>
            </div>

            <Field label="Description">
              <textarea
                className="field text-xs"
                rows={2}
                value={editingPreset.description || ''}
                onChange={(e) => setEditingPreset({ ...editingPreset, description: e.target.value })}
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// =============================================================================
// 16. SHAPES & VECTOR PRESET ADMIN MANAGER
// =============================================================================
function ShapeAdminManager() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editingShape, setEditingShape] = useState<ShapePresetItem | null>(null);

  const { data: shapes = [], isLoading, refetch } = useQuery<ShapePresetItem[]>({
    queryKey: ['admin', 'shapes'],
    queryFn: () => api.shapes.adminAll(),
  });

  const { data: categories = [] } = useQuery<{ category: string; count: number }[]>({
    queryKey: ['shapes', 'categories'],
    queryFn: () => api.shapes.categories(),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ShapePresetItem> }) =>
      api.shapes.adminUpdate(id, patch),
    onSuccess: () => {
      toast.success('Shape preset updated successfully');
      qc.invalidateQueries({ queryKey: ['admin', 'shapes'] });
      qc.invalidateQueries({ queryKey: ['shapes'] });
      setEditingShape(null);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.shapes.delete(id),
    onSuccess: () => {
      toast.success('Shape preset deleted');
      qc.invalidateQueries({ queryKey: ['admin', 'shapes'] });
      qc.invalidateQueries({ queryKey: ['shapes'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const filtered = shapes.filter((s) => {
    const matchesSearch =
      !search ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.category.toLowerCase().includes(search.toLowerCase()) ||
      s.shape_type.toLowerCase().includes(search.toLowerCase()) ||
      (s.description && s.description.toLowerCase().includes(search.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || s.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const totalUses = shapes.reduce((sum, s) => sum + (s.usage_count || 0), 0);
  const featuredCount = shapes.filter((s) => s.is_featured).length;
  const publicCount = shapes.filter((s) => s.is_public).length;

  const renderMiniSvg = (s: ShapePresetItem) => {
    const fill = s.fill_color || '#6E56FF';
    const stroke = s.stroke_color || 'none';
    const sw = s.stroke_width || 0;

    if (s.path_data || s.shape_type === 'path') {
      return (
        <svg viewBox={s.view_box || '0 0 100 100'} className="h-8 w-8 mx-auto">
          <path
            d={s.path_data || ''}
            fill={fill === 'transparent' ? 'none' : fill}
            stroke={stroke}
            strokeWidth={sw || (fill === 'transparent' ? 4 : 0)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    if (s.shape_type === 'ellipse') {
      return (
        <svg viewBox="0 0 100 100" className="h-8 w-8 mx-auto">
          <ellipse cx="50" cy="50" rx="42" ry="42" fill={fill} stroke={stroke} strokeWidth={sw} />
        </svg>
      );
    }
    if (s.shape_type === 'triangle') {
      return (
        <svg viewBox="0 0 100 100" className="h-8 w-8 mx-auto">
          <polygon points="50,10 90,90 10,90" fill={fill} stroke={stroke} strokeWidth={sw} />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 100 100" className="h-8 w-8 mx-auto">
        <rect x="10" y="10" width="80" height="80" rx={s.shape_type === 'rounded' ? 20 : 0} fill={fill} stroke={stroke} strokeWidth={sw} />
      </svg>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Shapes className="h-5 w-5 text-brand-400" />
            Shape & Vector Preset Management
          </h2>
          <p className="text-xs text-mist-500">
            Publish, feature, organize categories, and configure SVG vector geometries for the editor.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="btn-ghost flex items-center gap-1.5 text-xs"
            title="Refresh shapes"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Total Shapes
          </span>
          <span className="font-display text-2xl font-bold text-white mt-1 block">
            {shapes.length}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Featured
          </span>
          <span className="font-display text-2xl font-bold text-amber-400 mt-1 block">
            {featuredCount}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Public Vectors
          </span>
          <span className="font-display text-2xl font-bold text-emerald-400 mt-1 block">
            {publicCount}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Total Invocations
          </span>
          <span className="font-display text-2xl font-bold text-brand-400 mt-1 block">
            {totalUses}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
          <input
            className="field pl-9 text-xs"
            placeholder="Search shapes by name, category, or type..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="field w-full sm:w-48 text-xs capitalize"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">All Categories ({shapes.length})</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {c.category} ({c.count})
            </option>
          ))}
        </select>
      </div>

      {/* Shapes Table */}
      {isLoading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <Empty
          title="No shape presets found"
          body="Try clearing your search query or category filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-700 bg-ink-900">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-ink-700 bg-ink-850 text-mist-400">
                <th className="px-4 py-3 font-medium text-center">Vector</th>
                <th className="px-4 py-3 font-medium">Name & Category</th>
                <th className="px-4 py-3 font-medium">Type & Dimensions</th>
                <th className="px-4 py-3 font-medium">Motion Preset</th>
                <th className="px-4 py-3 font-medium text-center">Uses</th>
                <th className="px-4 py-3 font-medium text-center">Public</th>
                <th className="px-4 py-3 font-medium text-center">Featured</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {filtered.map((shape) => (
                <tr key={shape.id} className="hover:bg-ink-800/40 transition">
                  <td className="px-4 py-3 w-16 text-center">
                    <div className="h-10 w-10 mx-auto flex items-center justify-center rounded-lg bg-ink-950 p-1">
                      {renderMiniSvg(shape)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-white block">{shape.name}</span>
                    <span className="text-[11px] text-mist-400 capitalize">{shape.category}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-mist-200 capitalize block">{shape.shape_type}</span>
                    <span className="text-[11px] text-mist-500">
                      {shape.default_width} × {shape.default_height}px
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium capitalize',
                        shape.animation_preset && shape.animation_preset !== 'none'
                          ? 'bg-brand-500/20 text-brand-300'
                          : 'bg-ink-800 text-mist-500'
                      )}
                    >
                      {shape.animation_preset?.replace('_', ' ') || 'None'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-mist-300">
                    {shape.usage_count}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() =>
                        updateMutation.mutate({
                          id: shape.id,
                          patch: { is_public: !shape.is_public },
                        })
                      }
                      className={cn(
                        'rounded p-1 transition',
                        shape.is_public
                          ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                          : 'bg-ink-800 text-mist-600 hover:bg-ink-700'
                      )}
                      title={shape.is_public ? 'Make Private' : 'Make Public'}
                    >
                      {shape.is_public ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() =>
                        updateMutation.mutate({
                          id: shape.id,
                          patch: { is_featured: !shape.is_featured },
                        })
                      }
                      className={cn(
                        'rounded p-1 transition',
                        shape.is_featured
                          ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                          : 'bg-ink-800 text-mist-600 hover:bg-ink-700'
                      )}
                      title={shape.is_featured ? 'Remove Featured' : 'Mark Featured'}
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditingShape(shape)}
                        className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-white"
                        title="Edit shape preset"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete shape preset "${shape.name}"?`)) {
                            deleteMutation.mutate(shape.id);
                          }
                        }}
                        className="rounded p-1.5 text-rose-400 hover:bg-rose-500/20"
                        title="Delete shape preset"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Shape Preset Modal */}
      {editingShape && (
        <Modal
          open={true}
          onClose={() => setEditingShape(null)}
          title={`Edit Shape: ${editingShape.name}`}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-ghost text-xs" onClick={() => setEditingShape(null)}>
                Cancel
              </button>
              <button
                className="btn-primary text-xs"
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: editingShape.id,
                    patch: {
                      name: editingShape.name,
                      description: editingShape.description,
                      category: editingShape.category,
                      shape_type: editingShape.shape_type,
                      path_data: editingShape.path_data,
                      default_width: editingShape.default_width,
                      default_height: editingShape.default_height,
                      fill_color: editingShape.fill_color,
                      stroke_color: editingShape.stroke_color,
                      stroke_width: editingShape.stroke_width,
                      stroke_style: editingShape.stroke_style,
                      border_radius: editingShape.border_radius,
                      animation_preset: editingShape.animation_preset,
                      is_public: editingShape.is_public,
                      is_featured: editingShape.is_featured,
                    },
                  })
                }
              >
                {updateMutation.isPending && <Spinner className="h-3 w-3" />} Save Changes
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <Field label="Shape Name">
              <input
                className="field text-xs"
                value={editingShape.name}
                onChange={(e) => setEditingShape({ ...editingShape, name: e.target.value })}
              />
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Category">
                <select
                  className="field text-xs capitalize"
                  value={editingShape.category}
                  onChange={(e) => setEditingShape({ ...editingShape, category: e.target.value })}
                >
                  <option value="basic">basic</option>
                  <option value="lines">lines</option>
                  <option value="decorative">decorative</option>
                  <option value="geometric">geometric</option>
                  <option value="business">business</option>
                  <option value="motion">motion</option>
                </select>
              </Field>
              <Field label="Motion Animation">
                <select
                  className="field text-xs capitalize"
                  value={editingShape.animation_preset || 'none'}
                  onChange={(e) => setEditingShape({ ...editingShape, animation_preset: e.target.value })}
                >
                  <option value="none">None</option>
                  <option value="pulse">Pulse</option>
                  <option value="rotate">Rotate</option>
                  <option value="bounce">Bounce</option>
                  <option value="scale_in">Scale In</option>
                  <option value="slide_in">Slide In</option>
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Shape Type / Geometry">
                <select
                  className="field text-xs capitalize"
                  value={editingShape.shape_type}
                  onChange={(e) => setEditingShape({ ...editingShape, shape_type: e.target.value })}
                >
                  <option value="rect">Rectangle</option>
                  <option value="rounded">Rounded Rectangle</option>
                  <option value="ellipse">Circle / Ellipse</option>
                  <option value="triangle">Triangle</option>
                  <option value="star">Star</option>
                  <option value="line">Line</option>
                  <option value="arrow">Arrow</option>
                  <option value="path">SVG Path</option>
                </select>
              </Field>
              <Field label="Stroke Style">
                <select
                  className="field text-xs capitalize"
                  value={editingShape.stroke_style || 'solid'}
                  onChange={(e) => setEditingShape({ ...editingShape, stroke_style: e.target.value })}
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
              </Field>
            </div>

            {editingShape.shape_type === 'path' && (
              <Field label="SVG Path Data (d attribute)">
                <textarea
                  className="field text-xs font-mono"
                  rows={3}
                  value={editingShape.path_data || ''}
                  onChange={(e) => setEditingShape({ ...editingShape, path_data: e.target.value })}
                />
              </Field>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Field label="Default Width (px)">
                <input
                  type="number"
                  className="field text-xs"
                  value={editingShape.default_width}
                  onChange={(e) => setEditingShape({ ...editingShape, default_width: Number(e.target.value) })}
                />
              </Field>
              <Field label="Default Height (px)">
                <input
                  type="number"
                  className="field text-xs"
                  value={editingShape.default_height}
                  onChange={(e) => setEditingShape({ ...editingShape, default_height: Number(e.target.value) })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Fill Color">
                <div className="flex gap-2 items-center">
                  <input
                    type="color"
                    className="h-8 w-10 cursor-pointer rounded border border-ink-700 bg-transparent"
                    value={editingShape.fill_color === 'transparent' ? '#000000' : (editingShape.fill_color || '#6E56FF')}
                    onChange={(e) => setEditingShape({ ...editingShape, fill_color: e.target.value })}
                  />
                  <input
                    type="text"
                    className="field text-xs flex-1"
                    value={editingShape.fill_color}
                    onChange={(e) => setEditingShape({ ...editingShape, fill_color: e.target.value })}
                  />
                </div>
              </Field>
              <Field label="Stroke Color">
                <div className="flex gap-2 items-center">
                  <input
                    type="color"
                    className="h-8 w-10 cursor-pointer rounded border border-ink-700 bg-transparent"
                    value={editingShape.stroke_color || '#FFFFFF'}
                    onChange={(e) => setEditingShape({ ...editingShape, stroke_color: e.target.value })}
                  />
                  <input
                    type="text"
                    className="field text-xs flex-1"
                    value={editingShape.stroke_color || ''}
                    onChange={(e) => setEditingShape({ ...editingShape, stroke_color: e.target.value })}
                  />
                </div>
              </Field>
            </div>

            <Field label="Description">
              <textarea
                className="field text-xs"
                rows={2}
                value={editingShape.description || ''}
                onChange={(e) => setEditingShape({ ...editingShape, description: e.target.value })}
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// =============================================================================
// 17. ELEMENTS & MOTION GRAPHICS ADMIN MANAGER
// =============================================================================
function ElementAdminManager() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editingElement, setEditingElement] = useState<ElementPresetItem | null>(null);

  const { data: elements = [], isLoading, refetch } = useQuery<ElementPresetItem[]>({
    queryKey: ['admin', 'elements'],
    queryFn: () => api.elements.adminAll(),
  });

  const { data: categories = [] } = useQuery<{ category: string; count: number }[]>({
    queryKey: ['elements', 'categories'],
    queryFn: () => api.elements.categories(),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ElementPresetItem> }) =>
      api.elements.adminUpdate(id, patch),
    onSuccess: () => {
      toast.success('Element preset updated successfully');
      qc.invalidateQueries({ queryKey: ['admin', 'elements'] });
      qc.invalidateQueries({ queryKey: ['elements'] });
      setEditingElement(null);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.elements.delete(id),
    onSuccess: () => {
      toast.success('Element preset deleted');
      qc.invalidateQueries({ queryKey: ['admin', 'elements'] });
      qc.invalidateQueries({ queryKey: ['elements'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const filtered = elements.filter((el) => {
    const matchesSearch =
      !search ||
      el.name.toLowerCase().includes(search.toLowerCase()) ||
      el.category.toLowerCase().includes(search.toLowerCase()) ||
      el.element_type.toLowerCase().includes(search.toLowerCase()) ||
      (el.tags && el.tags.some((t) => t.toLowerCase().includes(search.toLowerCase()))) ||
      (el.description && el.description.toLowerCase().includes(search.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || el.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const totalUses = elements.reduce((sum, el) => sum + (el.usage_count || 0), 0);
  const featuredCount = elements.filter((el) => el.is_featured).length;
  const publicCount = elements.filter((el) => el.is_public).length;

  const renderMiniSvg = (el: ElementPresetItem) => {
    const fill = el.fill_color || '#6E56FF';
    const stroke = el.stroke_color || 'none';
    const sw = el.stroke_width || 0;

    return (
      <svg viewBox={el.view_box || '0 0 100 100'} className="h-8 w-8 mx-auto">
        <path
          d={el.path_data || ''}
          fill={fill === 'transparent' ? 'none' : fill}
          stroke={stroke}
          strokeWidth={sw || (fill === 'transparent' ? 3 : 0)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-brand-400" />
            Elements & Motion Graphics Library
          </h2>
          <p className="text-xs text-mist-500">
            Manage reusable UI components, lower thirds, callouts, social media elements, and animated vector assets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="btn-ghost flex items-center gap-1.5 text-xs"
            title="Refresh elements"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Stats Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Total Elements
          </span>
          <span className="font-display text-2xl font-bold text-white mt-1 block">
            {elements.length}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Featured
          </span>
          <span className="font-display text-2xl font-bold text-amber-400 mt-1 block">
            {featuredCount}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Public Elements
          </span>
          <span className="font-display text-2xl font-bold text-emerald-400 mt-1 block">
            {publicCount}
          </span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-3">
          <span className="text-[10px] font-semibold text-mist-500 uppercase tracking-wider block">
            Total Invocations
          </span>
          <span className="font-display text-2xl font-bold text-brand-400 mt-1 block">
            {totalUses}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
          <input
            className="field pl-9 text-xs"
            placeholder="Search elements by name, category, or tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="field w-full sm:w-48 text-xs capitalize"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">All Categories ({elements.length})</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {c.category} ({c.count})
            </option>
          ))}
        </select>
      </div>

      {/* Elements Table */}
      {isLoading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <Empty
          title="No elements found"
          body="Try clearing your search query or category filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-700 bg-ink-900">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-ink-700 bg-ink-850 text-mist-400">
                <th className="px-4 py-3 font-medium text-center">Vector</th>
                <th className="px-4 py-3 font-medium">Name & Category</th>
                <th className="px-4 py-3 font-medium">Type & Dimensions</th>
                <th className="px-4 py-3 font-medium">Motion Preset</th>
                <th className="px-4 py-3 font-medium text-center">Uses</th>
                <th className="px-4 py-3 font-medium text-center">Public</th>
                <th className="px-4 py-3 font-medium text-center">Featured</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800">
              {filtered.map((el) => (
                <tr key={el.id} className="hover:bg-ink-800/40 transition">
                  <td className="px-4 py-3 w-16 text-center">
                    <div className="h-10 w-10 mx-auto flex items-center justify-center rounded-lg bg-ink-950 p-1">
                      {renderMiniSvg(el)}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-white block">{el.name}</span>
                    <span className="text-[11px] text-mist-400 capitalize">{el.category}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-mist-200 capitalize block">{el.element_type.replace('_', ' ')}</span>
                    <span className="text-[11px] text-mist-500">
                      {el.default_width} × {el.default_height}px
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium capitalize',
                        el.animation_preset && el.animation_preset !== 'none'
                          ? 'bg-brand-500/20 text-brand-300'
                          : 'bg-ink-800 text-mist-500'
                      )}
                    >
                      {el.animation_preset?.replace('_', ' ') || 'None'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-mist-300">
                    {el.usage_count}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() =>
                        updateMutation.mutate({
                          id: el.id,
                          patch: { is_public: !el.is_public },
                        })
                      }
                      className={cn(
                        'rounded p-1 transition',
                        el.is_public
                          ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                          : 'bg-ink-800 text-mist-600 hover:bg-ink-700'
                      )}
                      title={el.is_public ? 'Make Private' : 'Make Public'}
                    >
                      {el.is_public ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      onClick={() =>
                        updateMutation.mutate({
                          id: el.id,
                          patch: { is_featured: !el.is_featured },
                        })
                      }
                      className={cn(
                        'rounded p-1 transition',
                        el.is_featured
                          ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                          : 'bg-ink-800 text-mist-600 hover:bg-ink-700'
                      )}
                      title={el.is_featured ? 'Remove Featured' : 'Mark Featured'}
                    >
                      <Star className="h-4 w-4" />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setEditingElement(el)}
                        className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-white"
                        title="Edit element preset"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Delete element preset "${el.name}"?`)) {
                            deleteMutation.mutate(el.id);
                          }
                        }}
                        className="rounded p-1.5 text-rose-400 hover:bg-rose-500/20"
                        title="Delete element preset"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Element Preset Modal */}
      {editingElement && (
        <Modal
          open={true}
          onClose={() => setEditingElement(null)}
          title={`Edit Element: ${editingElement.name}`}
          footer={
            <div className="flex justify-end gap-2">
              <button className="btn-ghost text-xs" onClick={() => setEditingElement(null)}>
                Cancel
              </button>
              <button
                className="btn-primary text-xs"
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: editingElement.id,
                    patch: {
                      name: editingElement.name,
                      description: editingElement.description,
                      category: editingElement.category,
                      element_type: editingElement.element_type,
                      path_data: editingElement.path_data,
                      default_width: editingElement.default_width,
                      default_height: editingElement.default_height,
                      fill_color: editingElement.fill_color,
                      stroke_color: editingElement.stroke_color,
                      stroke_width: editingElement.stroke_width,
                      stroke_style: editingElement.stroke_style,
                      animation_preset: editingElement.animation_preset,
                      is_public: editingElement.is_public,
                      is_featured: editingElement.is_featured,
                    },
                  })
                }
              >
                {updateMutation.isPending && <Spinner className="h-3 w-3" />} Save Changes
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <Field label="Element Name">
              <input
                className="field text-xs"
                value={editingElement.name}
                onChange={(e) => setEditingElement({ ...editingElement, name: e.target.value })}
              />
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Category">
                <select
                  className="field text-xs capitalize"
                  value={editingElement.category}
                  onChange={(e) => setEditingElement({ ...editingElement, category: e.target.value })}
                >
                  <option value="motion">motion</option>
                  <option value="callouts">callouts</option>
                  <option value="ui">ui</option>
                  <option value="social">social</option>
                  <option value="business">business</option>
                  <option value="animation">animation</option>
                </select>
              </Field>
              <Field label="Motion Animation">
                <select
                  className="field text-xs capitalize"
                  value={editingElement.animation_preset || 'none'}
                  onChange={(e) => setEditingElement({ ...editingElement, animation_preset: e.target.value })}
                >
                  <option value="none">None</option>
                  <option value="pulse">Pulse</option>
                  <option value="rotate">Rotate</option>
                  <option value="bounce">Bounce</option>
                  <option value="scale_in">Scale In</option>
                  <option value="slide_in">Slide In</option>
                </select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Element Type">
                <select
                  className="field text-xs capitalize"
                  value={editingElement.element_type}
                  onChange={(e) => setEditingElement({ ...editingElement, element_type: e.target.value })}
                >
                  <option value="vector">Vector</option>
                  <option value="motion_graphic">Motion Graphic</option>
                  <option value="callout">Callout</option>
                  <option value="badge">Badge</option>
                  <option value="card">Card</option>
                  <option value="indicator">Indicator</option>
                  <option value="particle">Particle</option>
                </select>
              </Field>
              <Field label="Stroke Style">
                <select
                  className="field text-xs capitalize"
                  value={editingElement.stroke_style || 'solid'}
                  onChange={(e) => setEditingElement({ ...editingElement, stroke_style: e.target.value })}
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
              </Field>
            </div>

            <Field label="SVG Path Data (d attribute)">
              <textarea
                className="field text-xs font-mono"
                rows={3}
                value={editingElement.path_data || ''}
                onChange={(e) => setEditingElement({ ...editingElement, path_data: e.target.value })}
              />
            </Field>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Default Width (px)">
                <input
                  type="number"
                  className="field text-xs"
                  value={editingElement.default_width}
                  onChange={(e) => setEditingElement({ ...editingElement, default_width: Number(e.target.value) })}
                />
              </Field>
              <Field label="Default Height (px)">
                <input
                  type="number"
                  className="field text-xs"
                  value={editingElement.default_height}
                  onChange={(e) => setEditingElement({ ...editingElement, default_height: Number(e.target.value) })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="Fill Color">
                <div className="flex gap-2 items-center">
                  <input
                    type="color"
                    className="h-8 w-10 cursor-pointer rounded border border-ink-700 bg-transparent"
                    value={editingElement.fill_color === 'transparent' ? '#000000' : (editingElement.fill_color || '#6E56FF')}
                    onChange={(e) => setEditingElement({ ...editingElement, fill_color: e.target.value })}
                  />
                  <input
                    type="text"
                    className="field text-xs flex-1"
                    value={editingElement.fill_color}
                    onChange={(e) => setEditingElement({ ...editingElement, fill_color: e.target.value })}
                  />
                </div>
              </Field>
              <Field label="Stroke Color">
                <div className="flex gap-2 items-center">
                  <input
                    type="color"
                    className="h-8 w-10 cursor-pointer rounded border border-ink-700 bg-transparent"
                    value={editingElement.stroke_color || '#FFFFFF'}
                    onChange={(e) => setEditingElement({ ...editingElement, stroke_color: e.target.value })}
                  />
                  <input
                    type="text"
                    className="field text-xs flex-1"
                    value={editingElement.stroke_color || ''}
                    onChange={(e) => setEditingElement({ ...editingElement, stroke_color: e.target.value })}
                  />
                </div>
              </Field>
            </div>

            <Field label="Description">
              <textarea
                className="field text-xs"
                rows={2}
                value={editingElement.description || ''}
                onChange={(e) => setEditingElement({ ...editingElement, description: e.target.value })}
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
