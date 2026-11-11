import type * as T from './types';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');

export class ApiError extends Error {
  status: number; details?: unknown;
  constructor(status: number, message: string, details?: unknown) { super(message); this.status = status; this.details = details; }
}

// ---------------------------------------------------------------- session ---
const K = {
  access: 'ap_access',
  refresh: 'ap_refresh',
  org: 'ap_org',
  admin: 'ap_admin_token',
  user: 'ap_user',
};

const ls = () => (typeof window === 'undefined' ? null : window.localStorage);

export const session = {
  get access() { return ls()?.getItem(K.access) || null; },
  get refresh() { return ls()?.getItem(K.refresh) || null; },
  get orgId() { return ls()?.getItem(K.org) || null; },
  get adminToken() { return typeof window === 'undefined' ? null : window.sessionStorage.getItem(K.admin); },
  get user(): T.User | null {
    try {
      const u = ls()?.getItem(K.user);
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  },
  setTokens(a: string, r?: string) {
    ls()?.setItem(K.access, a);
    if (r) ls()?.setItem(K.refresh, r);
  },
  setOrg(id: string | null) {
    if (id) ls()?.setItem(K.org, id);
    else ls()?.removeItem(K.org);
  },
  setUser(u: T.User | null) {
    if (u) ls()?.setItem(K.user, JSON.stringify(u));
    else ls()?.removeItem(K.user);
  },
  setAdminToken(t: string | null) {
    if (typeof window === 'undefined') return;
    if (t) window.sessionStorage.setItem(K.admin, t);
    else window.sessionStorage.removeItem(K.admin);
  },
  clear() {
    [K.access, K.refresh, K.org, K.user].forEach((k) => ls()?.removeItem(k));
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(K.admin);
    }
  },
};

let refreshingPromise: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  const rt = session.refresh;
  if (!rt) return false;
  if (refreshingPromise) return refreshingPromise;

  refreshingPromise = (async () => {
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 400) {
          session.clear();
        }
        return false;
      }
      const data = await res.json();
      if (data.accessToken) {
        session.setTokens(data.accessToken, data.refreshToken);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      refreshingPromise = null;
    }
  })();

  return refreshingPromise;
}

interface Opts {
  method?: string;
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
  org?: boolean | string;
  admin?: boolean;
  noAuth?: boolean;
}

export async function request<R = any>(path: string, o: Opts = {}, retry = true): Promise<R> {
  const url = new URL(`${API_URL}${path}`);
  Object.entries(o.query || {}).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && url.searchParams.set(k, String(v)));
  const headers: Record<string, string> = {};
  if (!o.form && o.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!o.noAuth && session.access) headers.Authorization = `Bearer ${session.access}`;
  if (o.org) { const id = typeof o.org === 'string' ? o.org : session.orgId; if (id) headers['X-Org-Id'] = id; }
  if (o.admin && session.adminToken) headers['X-Admin-Token'] = session.adminToken;
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: o.method || 'GET',
      headers,
      body: o.form ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined),
    });
  } catch {
    throw new ApiError(0, `Can't reach the AnimatePro API at ${API_URL}. Check NEXT_PUBLIC_API_URL and CORS_ORIGIN.`);
  }

  // Attempt refresh on 401
  if (res.status === 401 && retry && !o.noAuth && session.refresh) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return request<R>(path, o, false);
    }
  }

  // Critical auth failure on core user endpoint
  if (res.status === 401 && !o.noAuth && typeof window !== 'undefined' && path.startsWith('/auth/me')) {
    if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/signup')) {
      session.clear();
      window.location.href = '/login?expired=1';
    }
  }

  if (res.status === 204) return undefined as R;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.message || `Request failed (${res.status})`, data?.error?.details);
  return data as R;
}

const O = { org: true } as const;
const j = (method: string, body?: unknown, extra: Partial<Opts> = {}): Opts => ({ method, body, ...O, ...extra });
type Q = Opts['query'];

// -------------------------------------------------------------------- API ---
export const api = {
  health: () => fetch(API_URL.replace(/\/api\/v1$/, '') + '/health').then((r) => r.json()).catch(() => ({ status: 'down' })),

  auth: {
    signup: (b: { email: string; password: string; displayName: string; organizationName?: string }) => request<{ user: T.User; organization?: T.Org; accessToken?: string; refreshToken?: string; verificationToken?: string; [k: string]: any }>('/auth/signup', { method: 'POST', body: b, noAuth: true }),
    login: (b: { email: string; password: string; mfaCode?: string }) => request<{ user: T.User; accessToken: string; refreshToken: string }>('/auth/login', { method: 'POST', body: b, noAuth: true }),
    refresh: (refreshToken: string) => request<{ accessToken: string; refreshToken: string }>('/auth/refresh', { method: 'POST', body: { refreshToken }, noAuth: true }),
    logout: (refreshToken: string) => request<void>('/auth/logout', { method: 'POST', body: { refreshToken }, noAuth: true }),
    forgot: (email: string) => request<{ sent: boolean; resetToken?: string }>('/auth/forgot-password', { method: 'POST', body: { email }, noAuth: true }),
    reset: (token: string, newPassword: string) => request<{ success: boolean }>('/auth/reset-password', { method: 'POST', body: { token, newPassword }, noAuth: true }),
    verifyEmail: (token: string) => request<{ success: boolean }>('/auth/verify-email', { method: 'POST', body: { token }, noAuth: true }),
    me: () => request<T.User>('/auth/me'),
    mfaStart: () => request<{ secret: string; otpauthUrl: string }>('/auth/mfa/enroll/start', { method: 'POST' }),
    mfaVerify: (code: string) => request<{ recoveryCodes: string[] }>('/auth/mfa/enroll/verify', { method: 'POST', body: { code } }),
    mfaDisable: () => request<void>('/auth/mfa/disable', { method: 'POST' }),
  },
  users: {
    stats: () => request<T.UserStats>('/users/stats'),
    directory: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; users: T.UserDirectoryItem[] }>('/users', { query: q }),
    details: (id: string) => request<T.UserDetails>(`/users/${id}`),
    createUser: (b: { email: string; password: string; displayName: string; roleIds?: string[]; orgId?: string; workspaceId?: string; departmentId?: string; teamId?: string; isActive?: boolean }) => request<T.UserDetails>('/users', { method: 'POST', body: b }),
    updateProfile: (id: string, b: { displayName?: string; avatarUrl?: string | null; email?: string }) => request<T.UserDetails>(`/users/${id}`, { method: 'PATCH', body: b }),
    updateStatusFull: (id: string, b: { status: string; reason?: string; adminNotes?: string }) => request<T.UserDetails>(`/users/${id}/status`, { method: 'PATCH', body: b }),
    suspend: (id: string, b: { reason: string; adminNotes?: string; expiresAt?: string | null }) => request<T.UserDetails>(`/users/${id}/suspend`, { method: 'POST', body: b }),
    restore: (id: string, b?: { restorationNotes?: string }) => request<T.UserDetails>(`/users/${id}/restore`, { method: 'POST', body: b }),
    suspensionHistory: (id: string) => request<any[]>(`/users/${id}/suspension-history`),
    assignMembership: (id: string, b: { orgId?: string; workspaceId?: string; teamId?: string; role?: string }) => request<T.UserDetails>(`/users/${id}/assign-membership`, { method: 'POST', body: b }),
    bulkAction: (b: { userIds: string[]; action: string; roleIds?: string[]; reason?: string }) => request<{ modified: number; errors: any[] }>('/users/bulk-action', { method: 'POST', body: b }),
    
    // Sessions
    sessionStats: () => request<T.SessionStats>('/users/sessions/stats'),
    listSessions: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; sessions: T.UserSessionItem[] }>('/users/sessions', { query: q }),
    revokeSession: (id: string) => request<{ success: boolean; message: string }>(`/users/sessions/${id}/revoke`, { method: 'POST' }),
    revokeAllSessions: (userId: string) => request<{ success: boolean; count: number }>(`/users/${userId}/revoke-sessions`, { method: 'POST' }),
    bulkRevokeSessions: (sessionIds: string[]) => request<{ success: boolean; revokedCount: number }>('/users/sessions/bulk-revoke', { method: 'POST', body: { sessionIds } }),

    // Invitations
    invitationStats: () => request<T.InvitationStats>('/users/invitations/stats'),
    listInvitations: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; invitations: T.UserInvitationItem[] }>('/users/invitations', { query: q }),
    createInvitation: (b: { emails: string | string[]; orgId?: string; workspaceId?: string; departmentId?: string; teamId?: string; role?: string; expiresDays?: number; welcomeMessage?: string }) => request<{ success: boolean; count: number; invitations: any[] }>('/users/invitations', { method: 'POST', body: b }),
    resendInvitation: (id: string) => request<{ success: boolean; invitation: any; rawToken: string; inviteUrl: string }>(`/users/invitations/${id}/resend`, { method: 'POST' }),
    revokeInvitation: (id: string) => request<{ success: boolean; message: string }>(`/users/invitations/${id}/revoke`, { method: 'POST' }),

    // Suspended
    suspendedStats: () => request<T.SuspendedStats>('/users/suspended/stats'),
    listSuspended: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; users: T.SuspendedUserItem[] }>('/users/suspended', { query: q }),

    // Security & Resets
    securityStats: () => request<T.SecurityResetStats>('/users/security/stats'),
    listSecurityResets: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; requests: T.PasswordResetRequestItem[] }>('/users/security/resets', { query: q }),
    initiatePasswordReset: (userId: string) => request<{ success: boolean; message: string; resetUrl: string; rawToken: string; expiresAt: string }>(`/users/${userId}/password-reset`, { method: 'POST' }),
    revokeResetToken: (id: string) => request<{ success: boolean; message: string }>(`/users/security/reset-tokens/${id}/revoke`, { method: 'POST' }),
    forcePasswordChange: (userId: string, mustChange: boolean) => request<{ success: boolean; message: string }>(`/users/${userId}/force-password-change`, { method: 'POST', body: { mustChange } }),
    adminResetMfa: (userId: string, reason?: string) => request<{ success: boolean; message: string }>(`/users/${userId}/reset-mfa`, { method: 'POST', body: reason ? { reason } : undefined }),

    // Legacy compatibility methods
    list: (q?: Q) => request<{ total: number; users: T.User[] }>('/users', { query: q }),
    get: (id: string) => request<T.User>(`/users/${id}`),
    create: (b: { email: string; password: string; displayName: string; roleIds?: string[]; isActive?: boolean }) => request<T.User>('/users', { method: 'POST', body: b }),
    update: ((idOrBody: string | { displayName?: string; avatarUrl?: string | null; email?: string }, b?: { displayName?: string; avatarUrl?: string | null; email?: string }) => {
      if (typeof idOrBody === 'string') return request<T.User>(`/users/${idOrBody}`, { method: 'PATCH', body: b });
      return request<T.User>('/users/me', { method: 'PATCH', body: idOrBody });
    }) as {
      (id: string, b: { displayName?: string; avatarUrl?: string | null; email?: string }): Promise<T.User>;
      (b: { displayName?: string; avatarUrl?: string | null; email?: string }): Promise<T.User>;
    },
    remove: ((id?: string) => request<void>(id ? `/users/${id}` : '/users/me', { method: 'DELETE' })) as {
      (id: string): Promise<void>;
      (): Promise<void>;
    },
    updateStatus: (id: string, isActive: boolean) => request<T.User>(`/users/${id}/status`, { method: 'PATCH', body: { isActive } }),
    setRoles: (id: string, roleIds: string[]) => request<T.User>(`/users/${id}/roles`, { method: 'PUT', body: { roleIds } }),
    getRoles: (id: string) => request<T.RbacRole[]>(`/users/${id}/roles`),
    getPermissions: (id: string) => request<T.RbacPermission[]>(`/users/${id}/permissions`),
    updateMe: (b: { displayName?: string; avatarUrl?: string | null }) => request<T.User>('/users/me', { method: 'PATCH', body: b }),
    removeMe: () => request<void>('/users/me', { method: 'DELETE' }),
  },
  roles: {
    list: () => request<T.RbacRole[]>('/roles'),
    get: (id: string) => request<T.RbacRole>(`/roles/${id}`),
    create: (b: { name: string; slug: string; description?: string; permissionIds?: string[] }) => request<T.RbacRole>('/roles', { method: 'POST', body: b }),
    update: (id: string, b: { name?: string; description?: string; isActive?: boolean }) => request<T.RbacRole>(`/roles/${id}`, { method: 'PATCH', body: b }),
    remove: (id: string) => request<void>(`/roles/${id}`, { method: 'DELETE' }),
    getPermissions: (id: string) => request<T.RbacPermission[]>(`/roles/${id}/permissions`),
    setPermissions: (id: string, permissionIds: string[]) => request<T.RbacRole>(`/roles/${id}/permissions`, { method: 'PUT', body: { permissionIds } }),
  },
  permissions: {
    list: (q?: Q) => request<{ permissions: T.RbacPermission[]; grouped: Record<string, T.RbacPermission[]>; total: number }>('/permissions', { query: q }),
    get: (id: string) => request<T.RbacPermission>(`/permissions/${id}`),
    create: (b: { name: string; slug: string; resource: string; action: string; description?: string }) => request<T.RbacPermission>('/permissions', { method: 'POST', body: b }),
    update: (id: string, b: { name?: string; description?: string }) => request<T.RbacPermission>(`/permissions/${id}`, { method: 'PATCH', body: b }),
    remove: (id: string) => request<void>(`/permissions/${id}`, { method: 'DELETE' }),
  },
  rbac: {
    stats: () => request<{ roles: T.RbacRoleStats; permissions: T.RbacPermissionStats }>('/rbac/stats'),
    // Roles
    roleStats: () => request<T.RbacRoleStats>('/rbac/roles/stats'),
    listRoles: (q?: Q) => request<{ roles: T.RbacRoleItem[]; total: number; page: number; limit: number; totalPages: number }>('/rbac/roles', { query: q }),
    getRole: (id: string) => request<T.RbacRoleDetails>(`/rbac/roles/${id}`),
    createRole: (b: { name: string; slug?: string; description?: string; scope?: string; orgId?: string | null; workspaceId?: string | null; permissionIds?: string[]; isActive?: boolean }) =>
      request<T.RbacRoleItem>('/rbac/roles', { method: 'POST', body: b }),
    updateRole: (id: string, b: { name?: string; description?: string; scope?: string; isActive?: boolean; permissionIds?: string[] }) =>
      request<T.RbacRoleItem>(`/rbac/roles/${id}`, { method: 'PATCH', body: b }),
    duplicateRole: (id: string, b: { name: string; slug?: string; description?: string }) =>
      request<T.RbacRoleItem>(`/rbac/roles/${id}/duplicate`, { method: 'POST', body: b }),
    deleteRole: (id: string) => request<{ success: boolean; message: string }>(`/rbac/roles/${id}`, { method: 'DELETE' }),
    assignUsers: (id: string, userIds: string[]) => request<{ success: boolean; assignedCount: number }>(`/rbac/roles/${id}/users`, { method: 'POST', body: { userIds } }),
    removeUser: (id: string, userId: string) => request<{ success: boolean }>(`/rbac/roles/${id}/users/${userId}`, { method: 'DELETE' }),
    getRoleHistory: (id: string) => request<T.RbacRoleHistoryEntry[]>(`/rbac/roles/${id}/history`),

    // Permissions
    permissionStats: () => request<T.RbacPermissionStats>('/rbac/permissions/stats'),
    listPermissions: (q?: Q) => request<{ permissions: T.RbacPermissionItem[]; total: number; page: number; limit: number; totalPages: number; modules: Record<string, T.RbacPermissionItem[]> }>('/rbac/permissions', { query: q }),
    getPermission: (id: string) => request<T.RbacPermissionItem>(`/rbac/permissions/${id}`),
    createPermission: (b: { name: string; slug: string; resource: string; action: string; module?: string; description?: string }) =>
      request<T.RbacPermissionItem>('/rbac/permissions', { method: 'POST', body: b }),
    updatePermission: (id: string, b: { name?: string; description?: string; module?: string; isActive?: boolean }) =>
      request<T.RbacPermissionItem>(`/rbac/permissions/${id}`, { method: 'PATCH', body: b }),
    deletePermission: (id: string) => request<{ success: boolean; message: string }>(`/rbac/permissions/${id}`, { method: 'DELETE' }),

    // Matrix
    getMatrix: (q?: Q) => request<T.RbacMatrixData>('/rbac/matrix', { query: q }),
    updateRolePermissions: (roleId: string, permissionIds: string[]) =>
      request<{ success: boolean; message: string; roleId: string; grantedCount: number }>(`/rbac/matrix/roles/${roleId}`, { method: 'PUT', body: { permissionIds } }),
    bulkUpdateMatrix: (updates: Array<{ roleId: string; permissionIds: string[] }>) =>
      request<{ success: boolean; message: string }>('/rbac/matrix/bulk-update', { method: 'POST', body: { updates } }),

    // Dashboard Access
    getDashboardModules: () => request<Array<{ key: string; label: string; icon: string; pages: Array<{ id: string; label: string; href: string }> }>>('/rbac/dashboard/modules'),
    getRoleDashboardAccess: (roleId: string) => request<T.RbacDashboardAccessData>(`/rbac/dashboard/access/${roleId}`),
    updateRoleDashboardAccess: (roleId: string, sections: Array<{ key: string; isEnabled: boolean; allowedPages: string[] }>) =>
      request<{ success: boolean; message: string }>(`/rbac/dashboard/access/${roleId}`, { method: 'PUT', body: { sections } }),
  },
  auditLogs: {
    list: (q?: Q) => request<{ total: number; logs: any[] }>('/audit-logs', { query: q }),
    get: (id: string) => request<any>(`/audit-logs/${id}`),
  },
  orgs: {
    list: () => request<T.Org[]>('/organizations'),
    stats: (orgId?: string) => request<T.OrgStats>('/organizations/stats', { query: orgId ? { orgId } : undefined }),
    create: (b: { name: string; dataResidency?: 'us' | 'eu' | 'uk'; description?: string }) => request<T.Org>('/organizations', { method: 'POST', body: b }),
    get: (id: string) => request<T.Org>(`/organizations/${id}`),
    update: (id: string, b: { name?: string; brandColor?: string; logoUrl?: string; dataResidency?: string; description?: string; status?: 'active' | 'suspended' | 'archived' }) => request<T.Org>(`/organizations/${id}`, { method: 'PATCH', body: b }),
    remove: (id: string) => request<void>(`/organizations/${id}`, { method: 'DELETE' }),
    
    // Workspaces
    workspaces: (id: string) => request<T.Workspace[]>(`/organizations/${id}/workspaces`),
    createWorkspace: (id: string, b: { name: string; description?: string; brandColor?: string }) => request<T.Workspace>(`/organizations/${id}/workspaces`, { method: 'POST', body: b }),
    updateWorkspace: (id: string, wsId: string, b: { name?: string; description?: string; brandColor?: string; status?: 'active' | 'archived'; ownerId?: string }) => request<T.Workspace>(`/organizations/${id}/workspaces/${wsId}`, { method: 'PATCH', body: b }),
    deleteWorkspace: (id: string, wsId: string) => request<void>(`/organizations/${id}/workspaces/${wsId}`, { method: 'DELETE' }),
    workspaceMembers: (id: string, wsId: string) => request<T.WorkspaceMember[]>(`/organizations/${id}/workspaces/${wsId}/members`),
    transferOwnership: (id: string, wsId: string, newOwnerId: string) => request<{ success: boolean; message: string }>(`/organizations/${id}/workspaces/${wsId}/transfer-ownership`, { method: 'POST', body: { newOwnerId } }),

    // Members & Invitations
    members: (id: string) => request<T.Member[]>(`/organizations/${id}/members`),
    invite: (id: string, b: { email: string; role?: T.Role; workspaceId?: string }) => request<any>(`/organizations/${id}/members`, { method: 'POST', body: b }),
    setRole: (id: string, memberId: string, role: T.Role) => request<any>(`/organizations/${id}/members/${memberId}`, { method: 'PATCH', body: { role } }),
    removeMember: (id: string, memberId: string) => request<void>(`/organizations/${id}/members/${memberId}`, { method: 'DELETE' }),
    invitations: (id: string) => request<T.OrgInvitation[]>(`/organizations/${id}/invitations`),
    revokeInvitation: (id: string, invId: string) => request<void>(`/organizations/${id}/invitations/${invId}`, { method: 'DELETE' }),

    // Departments & Teams
    departments: (id: string) => request<T.Department[]>(`/organizations/${id}/departments`),
    createDepartment: (id: string, b: { name: string; description?: string; managerId?: string }) => request<T.Department>(`/organizations/${id}/departments`, { method: 'POST', body: b }),
    updateDepartment: (id: string, deptId: string, b: { name?: string; description?: string; managerId?: string }) => request<T.Department>(`/organizations/${id}/departments/${deptId}`, { method: 'PATCH', body: b }),
    deleteDepartment: (id: string, deptId: string) => request<void>(`/organizations/${id}/departments/${deptId}`, { method: 'DELETE' }),
    teams: (id: string, departmentId?: string) => request<T.Team[]>(`/organizations/${id}/teams`, { query: departmentId ? { departmentId } : undefined }),
    createTeam: (id: string, b: { name: string; description?: string; departmentId?: string; leaderId?: string }) => request<T.Team>(`/organizations/${id}/teams`, { method: 'POST', body: b }),
    updateTeam: (id: string, teamId: string, b: { name?: string; description?: string; departmentId?: string; leaderId?: string }) => request<T.Team>(`/organizations/${id}/teams/${teamId}`, { method: 'PATCH', body: b }),
    deleteTeam: (id: string, teamId: string) => request<void>(`/organizations/${id}/teams/${teamId}`, { method: 'DELETE' }),
    teamMembers: (id: string, teamId: string) => request<T.TeamMember[]>(`/organizations/${id}/teams/${teamId}/members`),
    addTeamMember: (id: string, teamId: string, b: { memberUserId: string; role?: 'lead' | 'member' }) => request<T.TeamMember>(`/organizations/${id}/teams/${teamId}/members`, { method: 'POST', body: b }),
    removeTeamMember: (id: string, teamId: string, memberUserId: string) => request<void>(`/organizations/${id}/teams/${teamId}/members/${memberUserId}`, { method: 'DELETE' }),

    // SSO
    sso: (id: string) => request<T.SsoConnection[]>(`/organizations/${id}/sso`),
    createSso: (id: string, b: Partial<T.SsoConnection>) => request<T.SsoConnection>(`/organizations/${id}/sso`, { method: 'POST', body: b }),
    updateSso: (id: string, ssoId: string, b: Partial<T.SsoConnection>) => request<T.SsoConnection>(`/organizations/${id}/sso/${ssoId}`, { method: 'PATCH', body: b }),
    deleteSso: (id: string, ssoId: string) => request<void>(`/organizations/${id}/sso/${ssoId}`, { method: 'DELETE' }),
    testSso: (id: string, ssoId: string) => request<{ success: boolean; provider: string; connectionName: string; checks: any[]; timestamp: string }>(`/organizations/${id}/sso/${ssoId}/test`, { method: 'POST' }),
    rotateSsoCert: (id: string, ssoId: string, newCert: string) => request<{ success: boolean; message: string }>(`/organizations/${id}/sso/${ssoId}/rotate-certificate`, { method: 'POST', body: { newCert } }),
    ssoEvents: (id: string) => request<T.SsoLoginEvent[]>(`/organizations/${id}/sso-events`),

    // SCIM
    scim: (id: string) => request<T.ScimToken[]>(`/organizations/${id}/scim-tokens`),
    createScim: (id: string) => request<T.ScimToken>(`/organizations/${id}/scim-tokens`, { method: 'POST' }),
    revokeScim: (id: string, tid: string) => request<void>(`/organizations/${id}/scim-tokens/${tid}`, { method: 'DELETE' }),
    scimConfig: (id: string) => request<T.ScimConfig>(`/organizations/${id}/scim`),
    updateScimConfig: (id: string, b: Partial<T.ScimConfig>) => request<T.ScimConfig>(`/organizations/${id}/scim`, { method: 'PATCH', body: b }),
    scimLogs: (id: string) => request<T.ScimLog[]>(`/organizations/${id}/scim-logs`),

    // Multi-Tenant Isolation
    isolationReport: (id: string) => request<T.TenantIsolationReport>(`/organizations/${id}/security/isolation`),
    getIsolation: (id: string) => request<T.TenantIsolationReport>(`/organizations/${id}/security/isolation`),
    testIsolation: (id: string) => request<{ orgId: string; timestamp: string; overallStatus: string; results: any[] }>(`/organizations/${id}/security/test-isolation`, { method: 'POST' }),

    // API Keys & Webhooks
    apiKeys: (id: string) => request<T.ApiKey[]>(`/organizations/${id}/api-keys`),
    createApiKey: (id: string, b: { name: string; scopes?: string[] }) => request<T.ApiKey>(`/organizations/${id}/api-keys`, { method: 'POST', body: b }),
    revokeApiKey: (id: string, kid: string) => request<void>(`/organizations/${id}/api-keys/${kid}`, { method: 'DELETE' }),
    webhooks: (id: string) => request<T.Webhook[]>(`/organizations/${id}/webhooks`),
    createWebhook: (id: string, b: { url: string; eventTypes?: string[] }) => request<T.Webhook>(`/organizations/${id}/webhooks`, { method: 'POST', body: b }),
    updateWebhook: (id: string, wid: string, b: { url?: string; eventTypes?: string[]; isActive?: boolean }) => request<T.Webhook>(`/organizations/${id}/webhooks/${wid}`, { method: 'PATCH', body: b }),
    deleteWebhook: (id: string, wid: string) => request<void>(`/organizations/${id}/webhooks/${wid}`, { method: 'DELETE' }),
    deliveries: (id: string, wid: string) => request<T.WebhookDelivery[]>(`/organizations/${id}/webhooks/${wid}/deliveries`),
  },
  billing: {
    // Legacy helpers
    plans: () => request<T.Plan[]>('/plans', { noAuth: true }),
    subscription: (id: string) => request<T.Subscription>(`/organizations/${id}/subscription`),
    changePlan: (id: string, planKey: string) => request<any>(`/organizations/${id}/subscription`, { method: 'PATCH', body: { planKey } }),
    invoices: (id: string) => request<T.Invoice[]>(`/organizations/${id}/invoices`),
    usage: (id: string) => request<T.Usage>(`/organizations/${id}/usage`),

    // Plans & Pricing
    getPlanStats: () => request<T.BillingPlanStats>('/billing/plans/stats'),
    listPlans: (q?: Q) => request<T.BillingPlanItem[]>('/billing/plans', { ...O, query: q }),
    getPlan: (id: string) => request<T.BillingPlanItem>(`/billing/plans/${id}`),
    createPlan: (b: Partial<T.BillingPlanItem>) => request<T.BillingPlanItem>('/billing/plans', j('POST', b)),
    updatePlan: (id: string, b: Partial<T.BillingPlanItem>) => request<T.BillingPlanItem>(`/billing/plans/${id}`, j('PATCH', b)),
    duplicatePlan: (id: string, b?: any) => request<T.BillingPlanItem>(`/billing/plans/${id}/duplicate`, j('POST', b || {})),
    deletePlan: (id: string) => request<{ success: boolean; message: string }>(`/billing/plans/${id}`, { method: 'DELETE' }),

    // Subscriptions
    getSubscription: (orgId?: string) => request<T.BillingSubscriptionItem>('/billing/subscription', { ...O, query: orgId ? { orgId } : undefined }),
    subscribe: (b: { planKey: string; billingInterval?: 'month' | 'year'; promoCode?: string; orgId?: string }) => request<any>('/billing/subscribe', j('POST', b)),
    cancelSubscription: (b?: { orgId?: string; immediately?: boolean; reason?: string }) => request<any>('/billing/subscription/cancel', j('POST', b || {})),
    resumeSubscription: (b?: { orgId?: string }) => request<any>('/billing/subscription/resume', j('POST', b || {})),

    // Invoices & Receipts
    getInvoiceStats: (orgId?: string) => request<T.BillingInvoiceStats>('/billing/invoices/stats', { ...O, query: orgId ? { orgId } : undefined }),
    listInvoices: (q?: Q) => request<{ invoices: T.BillingInvoiceItem[]; pagination: any }>('/billing/invoices', { ...O, query: q }),
    getInvoice: (id: string) => request<T.BillingInvoiceItem>(`/billing/invoices/${id}`),
    createInvoice: (b: any) => request<T.BillingInvoiceItem>('/billing/invoices', j('POST', b)),
    refundInvoice: (id: string, b: { amountCents?: number; reason: string }) => request<any>(`/billing/invoices/${id}/refund`, j('POST', b)),

    // Usage & Quota Metering
    getUsageStats: (orgId?: string) => request<T.BillingUsageStats>('/billing/usage/stats', { ...O, query: orgId ? { orgId } : undefined }),
    getUsageHistory: (q?: Q) => request<{ events: T.BillingUsageEvent[]; pagination: any }>('/billing/usage/history', { ...O, query: q }),
    adjustQuota: (b: { orgId?: string; metricType: string; adjustmentDelta: number; reason: string }) => request<any>('/billing/usage/adjust', j('POST', b)),

    // Payment Gateways & Stripe
    getGatewayConfig: () => request<T.BillingGatewayConfig>('/billing/gateways/config'),
    updateGateway: (key: string, b: any) => request<any>(`/billing/gateways/${key}`, j('PATCH', b)),
    testGateway: (key: string) => request<{ success: boolean; message: string; latencyMs: number }>(`/billing/gateways/${key}/test`, j('POST', {})),

    // Enterprise Licensing
    getLicenseStats: () => request<T.BillingLicenseStats>('/billing/licenses/stats'),
    listLicenses: (q?: Q) => request<{ licenses: T.BillingLicenseItem[]; pagination: any }>('/billing/licenses', { ...O, query: q }),
    getLicense: (id: string) => request<T.BillingLicenseItem>(`/billing/licenses/${id}`),
    createLicense: (b: any) => request<T.BillingLicenseItem>('/billing/licenses', j('POST', b)),
    assignLicenseSeat: (licenseId: string, b: { userId: string; seatRole?: string }) => request<any>(`/billing/licenses/${licenseId}/seats`, j('POST', b)),
    revokeLicenseSeat: (licenseId: string, userId: string) => request<any>(`/billing/licenses/${licenseId}/seats/${userId}`, { method: 'DELETE' }),
    renewLicense: (licenseId: string, b: { extensionMonths?: number; addedSeats?: number }) => request<any>(`/billing/licenses/${licenseId}/renew`, j('POST', b)),
    revokeLicense: (licenseId: string, b: { reason: string }) => request<any>(`/billing/licenses/${licenseId}/revoke`, j('POST', b)),
  },
  developer: {
    // API Keys & Credentials
    getKeyStats: () => request<T.ApiKeyStats>('/developer/keys/stats'),
    listKeys: (q?: Q) => request<{ keys: T.ApiKeyItem[]; total: number; page: number; limit: number; totalPages: number }>('/developer/keys', { ...O, query: q }),
    getScopes: () => request<T.ApiKeyScope[]>('/developer/keys/scopes'),
    getKey: (id: string) => request<{ key: T.ApiKeyItem; recentLogs: any[] }>(`/developer/keys/${id}`),
    createKey: (b: { name: string; environment?: 'live' | 'test'; workspaceId?: string | null; scopes: string[]; expiresInDays?: number; rateLimitRpm?: number }) =>
      request<T.ApiKeyCreatedResponse>('/developer/keys', j('POST', b)),
    updateKey: (id: string, b: { name?: string; scopes?: string[]; rateLimitRpm?: number; workspaceId?: string | null }) =>
      request<T.ApiKeyItem>(`/developer/keys/${id}`, j('PATCH', b)),
    rotateKey: (id: string) => request<T.ApiKeyCreatedResponse>(`/developer/keys/${id}/rotate`, j('POST')),
    revokeKey: (id: string, reason?: string) => request<T.ApiKeyItem>(`/developer/keys/${id}/revoke`, j('POST', { reason })),
    deleteKey: (id: string) => request<{ success: boolean; message: string }>(`/developer/keys/${id}`, j('DELETE')),

    // Webhooks & Dispatcher
    getWebhookStats: () => request<T.WebhookStats>('/developer/webhooks/stats'),
    listWebhooks: () => request<T.WebhookItem[]>('/developer/webhooks'),
    getEvents: () => request<T.WebhookEventItem[]>('/developer/webhooks/events'),
    getWebhook: (id: string) => request<{ endpoint: T.WebhookItem; deliveries: T.WebhookDeliveryItem[] }>(`/developer/webhooks/${id}`),
    createWebhook: (b: { url: string; description?: string; workspaceId?: string | null; eventTypes: string[]; retryLimit?: number; timeoutSeconds?: number }) =>
      request<T.WebhookItem>('/developer/webhooks', j('POST', b)),
    updateWebhook: (id: string, b: { url?: string; description?: string; eventTypes?: string[]; isActive?: boolean; retryLimit?: number; timeoutSeconds?: number; workspaceId?: string | null }) =>
      request<T.WebhookItem>(`/developer/webhooks/${id}`, j('PATCH', b)),
    rotateWebhookSecret: (id: string) => request<{ id: string; url: string; signing_secret: string }>(`/developer/webhooks/${id}/rotate-secret`, j('POST')),
    testWebhook: (id: string, eventType?: string) =>
      request<{ delivery: T.WebhookDeliveryItem; signatureHeader: string; latencyMs: number }>(`/developer/webhooks/${id}/test`, j('POST', { eventType })),
    deleteWebhook: (id: string) => request<{ success: boolean; message: string }>(`/developer/webhooks/${id}`, j('DELETE')),
    listDeliveries: (q?: Q) =>
      request<{ deliveries: T.WebhookDeliveryItem[]; total: number; page: number; limit: number; totalPages: number }>('/developer/webhooks/deliveries', { ...O, query: q }),
    retryDelivery: (id: string) => request<T.WebhookDeliveryItem>(`/developer/webhooks/deliveries/${id}/retry`, j('POST')),

    // OpenAPI & Docs
    getOpenApiSpec: () => request<T.OpenApiSpecData>('/developer/openapi.json', { noAuth: true }),
    executeExplorer: (b: { endpoint: string; method?: string; headers?: Record<string, string>; body?: any }) =>
      request<T.ApiExplorerResult>('/developer/explorer/execute', j('POST', b)),

    // Rate Limits & Quotas
    getRateLimitStats: () => request<T.RateLimitStats>('/developer/rate-limits/stats'),
    listPolicies: () => request<T.RateLimitPolicyItem[]>('/developer/rate-limits/policies'),
    updatePolicy: (id: string, b: Partial<T.RateLimitPolicyItem>) =>
      request<T.RateLimitPolicyItem>(`/developer/rate-limits/policies/${id}`, j('PATCH', b)),
    getUsage: (timeRange?: string) => request<T.RateLimitUsageData>('/developer/rate-limits/usage', { ...O, query: { timeRange } }),
  },
  assets: {
    stats: () => request<T.AssetStats>('/assets/stats'),
    search: (q?: Q) => request<T.AssetSearchResult>('/assets/search', { ...O, query: q }),
    characters: (q?: Q) => request<T.AssetSearchResult>('/assets/characters', { ...O, query: q }),
    backgrounds: (q?: Q) => request<T.AssetSearchResult>('/assets/backgrounds', { ...O, query: q }),
    props: (q?: Q) => request<T.AssetSearchResult>('/assets/props', { ...O, query: q }),
    audio: (q?: Q) => request<T.AssetSearchResult>('/assets/audio', { ...O, query: q }),
    categories: () => request<{ category: string; count: number }[]>('/assets/categories'),
    providers: () => request<T.AssetProviderItem[]>('/assets/providers'),
    featured: (limit = 12) => request<T.CreativeAsset[]>('/assets/featured', { ...O, query: { limit } }),
    import: (b: Partial<T.CreativeAsset>) => request<{ success: boolean; asset: T.Asset; message: string }>('/assets/import', j('POST', b)),
    list: (q?: Q) => request<T.Asset[]>('/assets', { ...O, query: q }),
    mine: (q?: Q) => request<T.Asset[]>('/assets/my-uploads', { ...O, query: q }),
    favorites: () => request<T.CreativeAsset[]>('/assets/favorites'),
    toggleFavorite: (id: string) => request<{ isFavorited: boolean }>(`/assets/${id}/favorite`, j('POST')),
    folders: () => request<T.AssetFolder[]>('/assets/folders'),
    createFolder: (b: { name: string; color?: string; parentId?: string }) => request<T.AssetFolder>('/assets/folders', j('POST', b)),
    deleteFolder: (folderId: string) => request<{ success: boolean }>(`/assets/folders/${folderId}`, j('DELETE')),
    get: (id: string) => request<T.CreativeAsset>(`/assets/${id}`, O),
    use: (id: string) => request<any>(`/assets/${id}/use`, j('POST')),
    duplicate: (id: string) => request<T.CreativeAsset>(`/assets/${id}/duplicate`, j('POST')),
    preview: (id: string) => request<any>(`/assets/${id}/preview`, O),
    upload: (file: File, b: { category: string; name: string; tags?: string; folderId?: string }) => {
      const f = new FormData();
      f.append('category', b.category);
      f.append('name', b.name);
      if (b.tags) f.append('tags', b.tags);
      if (b.folderId) f.append('folderId', b.folderId);
      f.append('file', file);
      return request<T.Asset>('/assets/upload', { method: 'POST', form: f, ...O });
    },
    update: (id: string, b: { name?: string; tags?: string[]; description?: string; isFeatured?: boolean; folderId?: string; category?: string; subcategory?: string }) => request<T.Asset>(`/assets/${id}`, j('PATCH', b)),
    remove: (id: string) => request<void>(`/assets/${id}`, j('DELETE')),
    bulkActions: (b: { action: string; assetIds: string[]; data?: any }) => request<any>('/assets/bulk-actions', j('POST', b)),
    updateRig: (id: string, b: any) => request<any>(`/assets/${id}/rig`, j('PUT', b)),
    applyToScene: (id: string, b: { projectId: string; sceneId: string; mode?: string; opacity?: number }) => request<{ success: boolean; scene: any; asset: any }>(`/assets/${id}/apply-to-scene`, j('POST', b)),
    insertToCanvas: (id: string, b: { projectId: string; sceneId: string; positionX?: number; positionY?: number; scaleX?: number; scaleY?: number; rotation?: number }) => request<{ success: boolean; object: any; asset: any }>(`/assets/${id}/insert-to-canvas`, j('POST', b)),
    addToTimeline: (id: string, b: { projectId: string; sceneId: string; startTimeMs?: number; durationMs?: number; volume?: number }) => request<{ success: boolean; audioTrack: any; asset: any }>(`/assets/${id}/add-to-timeline`, j('POST', b)),
    adminAll: (q?: Q) => request<{ data: any[]; total: number; limit: number; offset: number }>('/assets/admin/all', { admin: true, query: q }),
    adminUpdate: (id: string, b: Record<string, any>) => request<any>(`/assets/admin/${id}`, { method: 'PATCH', body: b, admin: true }),
    adminProviders: () => request<T.AssetProviderItem[]>('/assets/admin/providers', { admin: true }),
    adminUpdateProvider: (key: string, b: { isEnabled?: boolean; apiKey?: string; name?: string; description?: string }) => request<T.AssetProviderItem>(`/assets/admin/providers/${key}`, { method: 'PATCH', body: b, admin: true }),
  },
  uploads: {
    list: (q?: Q) => request<{ items: T.MediaUploadItem[]; total: number; limit: number; offset: number }>('/uploads', { ...O, query: q }),
    uploadFiles: (files: File[], b?: { category?: string; folderId?: string }) => {
      const f = new FormData();
      files.forEach((file) => f.append('files', file));
      if (b?.category) f.append('category', b.category);
      if (b?.folderId) f.append('folderId', b.folderId);
      return request<{ success: boolean; count: number; items: Array<{ upload: T.MediaUploadItem; asset: T.Asset }> }>('/uploads', { method: 'POST', form: f, ...O });
    },
    get: (id: string) => request<T.MediaUploadItem>(`/uploads/${id}`, O),
    cancel: (id: string) => request<any>(`/uploads/${id}/cancel`, j('POST')),
    retry: (id: string) => request<any>(`/uploads/${id}/retry`, j('POST')),
  },
  stock: {
    providers: () => request<T.AssetProviderItem[]>('/stock/providers'),
    testProvider: (key: string) => request<T.StockProviderTestResult>(`/stock/providers/${key}/test`, j('POST')),
    searchPexels: (q?: Q) => request<T.AssetSearchResult>('/stock/pexels/search', { ...O, query: q }),
    searchLottie: (q?: Q) => request<T.AssetSearchResult>('/stock/lottie/search', { ...O, query: q }),
    import: (b: any) => request<{ success: boolean; asset: T.Asset; message: string }>('/stock/import', j('POST', b)),
  },
  projects: {
    list: (q?: Q) => request<T.Project[]>('/projects', { ...O, query: q }),
    templates: (q?: Q) => request<T.Template[]>('/projects/templates', { ...O, query: q }),
    create: (b: { name?: string; canvasWidth?: number; canvasHeight?: number; frameRate?: number; durationMs?: number; backgroundColor?: string }) => request<T.Project>('/projects', j('POST', b)),
    get: (id: string) => request<T.Project>(`/projects/${id}`, O),
    update: (id: string, b: Partial<{ name: string; canvasWidth: number; canvasHeight: number; frameRate: number; durationMs: number; backgroundColor: string; thumbnailUrl: string; isArchived: boolean }>) => request<T.Project>(`/projects/${id}`, j('PATCH', b)),
    remove: (id: string) => request<void>(`/projects/${id}`, j('DELETE')),
    duplicate: (id: string, name?: string) => request<T.Project>(`/projects/${id}/duplicate`, j('POST', { name })),
    versions: (id: string) => request<T.Version[]>(`/projects/${id}/versions`, O),
    listAllVersions: () => request<Array<{ id: string; project_id: string; project_name: string; label: string; creator_name: string; created_at: string }>>('/projects/versions', O),
    restoreVersion: (id: string) => request<{ success: boolean; message: string }>(`/projects/versions/${id}/restore`, j('POST')),
    restore: (id: string) => request<{ success: boolean }>(`/projects/${id}/restore`, j('POST')),
    createVersion: (id: string, label?: string) => request<T.Version>(`/projects/${id}/versions`, j('POST', { label })),
    publishTemplate: (id: string, b: { category: string; description?: string; isPublic?: boolean }) => request<any>(`/projects/${id}/publish-template`, j('POST', b)),
  },
  templates: {
    list: (q?: Q) => request<T.TemplateItem[]>('/templates', { ...O, query: q }),
    categories: () => request<{ category: string; count: number }[]>('/templates/categories'),
    featured: () => request<T.TemplateItem[]>('/templates/featured'),
    preview: (id: string) => request<T.TemplatePreviewData>(`/templates/${id}/preview`),
    get: (id: string) => request<T.TemplateItem>(`/templates/${id}`),
    use: (id: string, projectName?: string) => request<{ success: boolean; projectId: string; project: T.Project }>(`/templates/${id}/use`, j('POST', { projectName })),
    adminAll: () => request<T.TemplateAdminItem[]>('/templates/admin/all', { admin: true }),
    adminUpdate: (id: string, b: { category?: string; description?: string; isPublic?: boolean; isFeatured?: boolean }) => request<any>(`/templates/admin/${id}`, { method: 'PATCH', body: b, admin: true }),
    adminDelete: (id: string) => request<void>(`/templates/admin/${id}`, { method: 'DELETE', admin: true }),
  },
  textPresets: {
    list: (q?: Q) => request<T.TextPresetListResponse>('/text-presets', { ...O, query: q }),
    categories: () => request<T.TextPresetCategoryItem[]>('/text-presets/categories'),
    featured: () => request<T.TextPresetItem[]>('/text-presets/featured'),
    get: (id: string) => request<T.TextPresetItem>(`/text-presets/${id}`),
    use: (id: string) => request<T.TextPresetUseResult>(`/text-presets/${id}/use`, j('POST')),
    create: (b: Partial<T.TextPresetItem>) => request<T.TextPresetItem>('/text-presets', j('POST', b)),
    update: (id: string, b: Partial<T.TextPresetItem>) => request<T.TextPresetItem>(`/text-presets/${id}`, j('PUT', b)),
    delete: (id: string) => request<void>(`/text-presets/${id}`, j('DELETE')),
    adminAll: () => request<T.TextPresetItem[]>('/text-presets/admin/all', { admin: true }),
    adminUpdate: (id: string, b: Partial<T.TextPresetItem>) => request<T.TextPresetItem>(`/text-presets/admin/${id}`, { method: 'PATCH', body: b, admin: true }),
  },
  shapes: {
    list: (q?: Q) => request<T.ShapePresetListResponse>('/shapes', { ...O, query: q }),
    categories: () => request<T.ShapePresetCategoryItem[]>('/shapes/categories'),
    featured: () => request<T.ShapePresetItem[]>('/shapes/featured'),
    get: (id: string) => request<T.ShapePresetItem>(`/shapes/${id}`),
    preview: (id: string) => request<T.ShapePresetItem>(`/shapes/${id}/preview`),
    use: (id: string) => request<T.ShapePresetUseResult>(`/shapes/${id}/use`, j('POST')),
    create: (b: Partial<T.ShapePresetItem>) => request<T.ShapePresetItem>('/shapes', j('POST', b)),
    update: (id: string, b: Partial<T.ShapePresetItem>) => request<T.ShapePresetItem>(`/shapes/${id}`, j('PUT', b)),
    delete: (id: string) => request<void>(`/shapes/${id}`, j('DELETE')),
    adminAll: () => request<T.ShapePresetItem[]>('/shapes/admin/all', { admin: true }),
    adminUpdate: (id: string, b: Partial<T.ShapePresetItem>) => request<T.ShapePresetItem>(`/shapes/admin/${id}`, { method: 'PATCH', body: b, admin: true }),
  },
  elements: {
    list: (q?: Q) => request<T.ElementPresetListResponse>('/elements', { ...O, query: q }),
    categories: () => request<T.ElementPresetCategoryItem[]>('/elements/categories'),
    featured: () => request<T.ElementPresetItem[]>('/elements/featured'),
    get: (id: string) => request<T.ElementPresetItem>(`/elements/${id}`),
    preview: (id: string) => request<T.ElementPresetItem>(`/elements/${id}/preview`),
    use: (id: string) => request<T.ElementPresetUseResult>(`/elements/${id}/use`, j('POST')),
    create: (b: Partial<T.ElementPresetItem>) => request<T.ElementPresetItem>('/elements', j('POST', b)),
    update: (id: string, b: Partial<T.ElementPresetItem>) => request<T.ElementPresetItem>(`/elements/${id}`, j('PUT', b)),
    delete: (id: string) => request<void>(`/elements/${id}`, j('DELETE')),
    adminAll: () => request<T.ElementPresetItem[]>('/elements/admin/all', { admin: true }),
    adminUpdate: (id: string, b: Partial<T.ElementPresetItem>) => request<T.ElementPresetItem>(`/elements/admin/${id}`, { method: 'PATCH', body: b, admin: true }),
  },
  presets: {
    summary: () => request<T.PresetSummary>('/presets/summary'),
    userFavorites: () => request<Array<{ preset_id: string; preset_type: string }>>('/presets/user/favorites'),
    favorite: (id: string) => request<{ favorited: boolean; presetId: string }>(`/presets/${id}/favorite`, j('POST')),
    duplicate: (id: string) => request<T.DesignPresetItem>(`/presets/${id}/duplicate`, j('POST')),
    apply: (id: string, b: { projectId?: string; sceneId?: string; objectId?: string; keyframeIds?: string[]; trackId?: string }) =>
      request<any>(`/presets/${id}/apply`, j('POST', b)),
    create: (b: Partial<T.DesignPresetItem>) => request<T.DesignPresetItem>('/presets', j('POST', b)),
    update: (id: string, b: Partial<T.DesignPresetItem>) => request<T.DesignPresetItem>(`/presets/${id}`, j('PUT', b)),
    delete: (id: string) => request<void>(`/presets/${id}`, j('DELETE')),

    typography: {
      list: (q?: Q) => request<T.DesignPresetListResponse>('/presets/typography', { ...O, query: q }),
      categories: () => request<T.PresetCategoryItem[]>('/presets/typography/categories'),
      get: (id: string) => request<T.DesignPresetItem>(`/presets/typography/${id}`),
    },
    vectorShapes: {
      list: (q?: Q) => request<T.DesignPresetListResponse>('/presets/vector-shapes', { ...O, query: q }),
      categories: () => request<T.PresetCategoryItem[]>('/presets/vector-shapes/categories'),
      get: (id: string) => request<T.DesignPresetItem>(`/presets/vector-shapes/${id}`),
    },
    graphicElements: {
      list: (q?: Q) => request<T.DesignPresetListResponse>('/presets/graphic-elements', { ...O, query: q }),
      categories: () => request<T.PresetCategoryItem[]>('/presets/graphic-elements/categories'),
      get: (id: string) => request<T.DesignPresetItem>(`/presets/graphic-elements/${id}`),
    },
    visualEffects: {
      list: (q?: Q) => request<T.DesignPresetListResponse>('/presets/visual-effects', { ...O, query: q }),
      categories: () => request<T.PresetCategoryItem[]>('/presets/visual-effects/categories'),
      get: (id: string) => request<T.DesignPresetItem>(`/presets/visual-effects/${id}`),
      validateShader: (b: { vertexShader?: string; fragmentShader: string; uniforms?: Record<string, any> }) =>
        request<{ valid: boolean; errors: string[] }>('/presets/shaders/validate', j('POST', b)),
    },
    motion: {
      list: (q?: Q) => request<T.DesignPresetListResponse>('/presets/motion-easing', { ...O, query: q }),
      categories: () => request<T.PresetCategoryItem[]>('/presets/motion-easing/categories'),
      get: (id: string) => request<T.DesignPresetItem>(`/presets/motion-easing/${id}`),
      transitions: () => request<T.DesignPresetItem[]>('/presets/transitions'),
    },
    fonts: {
      list: (q?: { category?: string; search?: string }) => request<T.FontAssetItem[]>('/presets/fonts', { ...O, query: q }),
      toggle: (id: string) => request<T.FontAssetItem>(`/presets/fonts/${id}/toggle`, { method: 'PATCH' }),
      delete: (id: string) => request<void>(`/presets/fonts/${id}`, j('DELETE')),
      upload: (formData: FormData) =>
        fetch(`${API_URL}/presets/fonts`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access || ''}`,
            ...(session.orgId ? { 'x-org-id': session.orgId } : {}),
          },
          body: formData,
        }).then(async (r) => {
          if (!r.ok) {
            const err = await r.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to upload font');
          }
          return r.json();
        }),
    },
  },
  scenes: {
    list: (pid: string) => request<T.Scene[]>(`/projects/${pid}/scenes`, O),
    create: (pid: string, b: { name?: string; position?: number; durationMs?: number; transitionType?: string; transitionDurationMs?: number; backgroundColor?: string }) => request<T.Scene>(`/projects/${pid}/scenes`, j('POST', b)),
    update: (id: string, b: { name?: string; position?: number; durationMs?: number; transitionType?: string; transitionDurationMs?: number; backgroundColor?: string }) => request<T.Scene>(`/scenes/${id}`, j('PATCH', b)),
    duplicate: (id: string) => request<T.Scene>(`/scenes/${id}/duplicate`, j('POST')),
    remove: (id: string) => request<void>(`/scenes/${id}`, j('DELETE')),
  },
  objects: {
    list: (sceneId: string) => request<T.Obj[]>(`/scenes/${sceneId}/objects`, O),
    create: (sceneId: string, b: Record<string, unknown>) => request<T.Obj>(`/scenes/${sceneId}/objects`, j('POST', b)),
    get: (id: string) => request<T.Obj>(`/objects/${id}`, O),
    children: (id: string) => request<T.Obj[]>(`/objects/${id}/children`, O),
    update: (id: string, b: Record<string, unknown>) => request<T.Obj>(`/objects/${id}`, j('PATCH', b)),
    remove: (id: string) => request<void>(`/objects/${id}`, j('DELETE')),
  },
  anim: {
    tracks: (oid: string) => request<T.Track[]>(`/objects/${oid}/tracks`, O),
    createTrack: (oid: string, b: { property: string; loopMode?: string; playbackSpeed?: number }) => request<T.Track>(`/objects/${oid}/tracks`, j('POST', b)),
    updateTrack: (id: string, b: { loopMode?: string; playbackSpeed?: number }) => request<T.Track>(`/tracks/${id}`, j('PATCH', b)),
    removeTrack: (id: string) => request<void>(`/tracks/${id}`, j('DELETE')),
    keyframes: (tid: string) => request<T.Keyframe[]>(`/tracks/${tid}/keyframes`, O),
    createKeyframe: (tid: string, b: { timeMs: number; valueNumeric?: number; valueExtra?: Record<string, unknown>; easing?: string; customEasingCurve?: number[] }) => request<T.Keyframe>(`/tracks/${tid}/keyframes`, j('POST', b)),
    updateKeyframe: (id: string, b: { timeMs?: number; valueNumeric?: number; valueExtra?: Record<string, unknown>; easing?: string; customEasingCurve?: number[] }) => request<T.Keyframe>(`/keyframes/${id}`, j('PATCH', b)),
    removeKeyframe: (id: string) => request<void>(`/keyframes/${id}`, j('DELETE')),
  },
  effects: {
    presets: (q?: { type?: string; category?: string; search?: string }) =>
      request<T.EffectPreset[]>('/effects/presets', { ...O, query: q }),
    filters: () => request<T.EffectPreset[]>('/effects/filters', O),
    colorGrading: () => request<T.EffectPreset[]>('/effects/color-grading', O),
    visual: () => request<T.EffectPreset[]>('/effects/visual', O),
    forObject: (oid: string) => request<T.Effect[]>(`/objects/${oid}/effects`, O),
    forScene: (sid: string) => request<T.Effect[]>(`/scenes/${sid}/effects`, O),
    forProject: (pid: string) => request<T.Effect[]>(`/projects/${pid}/effects`, O),
    createForObject: (oid: string, b: { effectType: string; isEnabled?: boolean; params?: Record<string, unknown> }) =>
      request<T.Effect>(`/objects/${oid}/effects`, j('POST', b)),
    createForScene: (sid: string, b: { effectType: string; isEnabled?: boolean; params?: Record<string, unknown> }) =>
      request<T.Effect>(`/scenes/${sid}/effects`, j('POST', b)),
    createForProject: (pid: string, b: { objectId?: string; sceneId?: string; effectType: string; isEnabled?: boolean; params?: Record<string, unknown> }) =>
      request<T.Effect>(`/projects/${pid}/effects`, j('POST', b)),
    get: (id: string) => request<T.Effect>(`/effects/${id}`, O),
    update: (id: string, b: { isEnabled?: boolean; params?: Record<string, unknown> }) =>
      request<T.Effect>(`/effects/${id}`, j('PATCH', b)),
    remove: (id: string) => request<void>(`/effects/${id}`, j('DELETE')),
  },
  ai: {
    generate: (pidOrBody: string | { projectId: string; prompt: string; negativePrompt?: string; objectId?: string; animationType?: string; motionStyle?: string; motionIntensity?: number; durationMs?: number; preserveProportions?: boolean; loopRequested?: boolean; modelKey?: string; creditCost?: number }, b?: any) => {
      if (typeof pidOrBody === 'string') {
        return request<T.AiRequest>(`/projects/${pidOrBody}/ai-animate`, j('POST', b));
      }
      return request<T.AiRequest>('/ai/generate', j('POST', pidOrBody));
    },
    list: (pid: string, q?: Q) => request<T.AiRequest[]>(`/projects/${pid}/ai-animate`, { ...O, query: q }),
    get: (id: string) => request<T.AiRequest>(`/ai-animate/${id}`, O),
    listQueue: (q?: { status?: string; projectId?: string; search?: string; limit?: number; offset?: number }) =>
      request<T.AiQueueResponse>('/ai/generations', { ...O, query: q as Record<string, string | number | boolean | undefined> }),
    getJob: (id: string) => request<T.AiJobItem>(`/ai/generations/${id}`, O),
    retryJob: (id: string) => request<T.AiRequest>(`/ai/generations/${id}/retry`, j('POST')),
    cancelJob: (id: string) => request<T.AiRequest>(`/ai/generations/${id}/cancel`, j('POST')),
    listPresets: (q?: { category?: string; search?: string; limit?: number; offset?: number }) =>
      request<T.AiPreset[]>('/ai/presets', { ...O, query: q as Record<string, string | number | boolean | undefined> }),
    createPreset: (b: { name: string; category?: string; description?: string; animationType?: string; property: string; easing?: string; durationMs?: number; intensity?: number; keyframesPayload?: Array<{ timeMs: number; value: number }> }) =>
      request<T.AiPreset>('/ai/presets', j('POST', b)),
    deletePreset: (id: string) => request<{ success: boolean }>(`/ai/presets/${id}`, j('DELETE')),
    applyPreset: (presetId: string, b: { projectId: string; objectId: string; loopMode?: string }) =>
      request<{ success: boolean; trackId: string; presetName: string; keyframesApplied: number }>(`/ai/presets/${presetId}/apply`, j('POST', b)),
    listProviders: () => request<T.AiProvider[]>('/ai/providers', O),
    updateProvider: (key: string, b: Partial<T.AiProvider>) => request<T.AiProvider>(`/ai/providers/${key}`, j('PATCH', b)),
    testProvider: (key: string) => request<{ status: string; latencyMs: number; checkedAt: string; provider: string; message: string }>(`/ai/providers/${key}/test`, j('POST')),
    listModels: () => request<T.AiModel[]>('/ai/models', O),
    updateModel: (key: string, b: Partial<T.AiModel>) => request<T.AiModel>(`/ai/models/${key}`, j('PATCH', b)),
    getGuardrails: () => request<T.AiGuardrails>('/ai/guardrails', O),
    updateGuardrails: (b: Partial<T.AiGuardrails>) => request<T.AiGuardrails>('/ai/guardrails', j('PATCH', b)),
    getCredits: () => request<T.AiCreditSummary>('/ai/credits', O),
    listCreditTransactions: (q?: { limit?: number; offset?: number }) =>
      request<T.AiCreditTransaction[]>('/ai/credits/transactions', { ...O, query: q as Record<string, string | number | boolean | undefined> }),
    allocateCredits: (b: { amount: number; description?: string; transactionType?: string }) =>
      request<T.AiCreditTransaction>('/ai/credits/allocate', j('POST', b)),
  },
  exports: {
    create: (pid: string, b: { format: string; resolutionWidth?: number; resolutionHeight?: number; quality?: string; idempotencyKey?: string }) => request<T.ExportJob>(`/projects/${pid}/export`, j('POST', b)),
    list: (pid: string, q?: Q) => request<T.ExportJob[]>(`/projects/${pid}/export`, { ...O, query: q }),
    listAll: (q?: Q) => request<T.ExportJob[]>('/export/jobs', { ...O, query: q }),
    get: (id: string) => request<T.ExportJob>(`/export/${id}`, O),
  },
  comments: {
    list: (pid: string, includeResolved = false) => request<T.Comment[]>(`/projects/${pid}/comments`, { ...O, query: { includeResolved } }),
    create: (pid: string, b: { body: string; objectId?: string; timeMs?: number }) => request<T.Comment>(`/projects/${pid}/comments`, j('POST', b)),
    resolve: (id: string) => request<T.Comment>(`/comments/${id}/resolve`, j('PATCH')),
    remove: (id: string) => request<void>(`/comments/${id}`, j('DELETE')),
  },
  notifications: {
    list: (unreadOnly = false) => request<T.Notification[]>('/notifications', { query: { unreadOnly, simple: true } }),
    query: (params?: Record<string, any>) =>
      request<{ notifications: T.Notification[]; total: number; limit: number; offset: number }>('/notifications', { query: params }),
    stats: () => request<T.NotificationStats>('/notifications/stats'),
    unreadCount: () => request<{ unreadCount: number }>('/notifications/unread-count'),
    get: (id: string) => request<T.Notification>(`/notifications/${id}`),
    read: (id: string) => request<T.Notification>(`/notifications/${id}/read`, { method: 'PATCH' }),
    unread: (id: string) => request<T.Notification>(`/notifications/${id}/unread`, { method: 'PATCH' }),
    readAll: () => request<{ updatedCount: number }>('/notifications/read-all', { method: 'PATCH' }),
    remove: (id: string) => request<{ success: boolean; id: string }>(`/notifications/${id}`, { method: 'DELETE' }),
    bulkDelete: (ids: string[]) => request<{ deletedCount: number }>('/notifications/bulk-delete', { method: 'POST', body: { ids } }),
    testEvent: (body: any) => request<{ success: boolean; event: any }>('/notifications/test-event', { method: 'POST', body }),
    prefs: () => request<T.NotifPref[]>('/notification-preferences'),
    setPref: (type: string, isEnabled: boolean) => request<any>(`/notification-preferences/${type}`, { method: 'PATCH', body: { isEnabled } }),
    getPreferences: () => request<T.NotificationPreferencesResponse>('/notifications/preferences'),
    updatePreferences: (data: any) => request<T.NotificationPreferencesResponse>('/notifications/preferences', { method: 'PUT', body: data }),
    resetPreferences: () => request<T.NotificationPreferencesResponse>('/notifications/preferences/reset', { method: 'POST' }),
  },
  announcements: {
    list: (query?: any) => request<{ announcements: T.SystemAnnouncement[]; total: number; limit: number; offset: number }>('/announcements', { query }),
    stats: () => request<T.AnnouncementStats>('/announcements/stats'),
    get: (id: string) => request<T.SystemAnnouncement>(`/announcements/${id}`),
    create: (data: any) => request<T.SystemAnnouncement>('/announcements', { method: 'POST', body: data }),
    update: (id: string, data: any) => request<T.SystemAnnouncement>(`/announcements/${id}`, { method: 'PUT', body: data }),
    publish: (id: string) => request<T.SystemAnnouncement>(`/announcements/${id}/publish`, { method: 'POST' }),
    schedule: (id: string, scheduledAt: string) => request<T.SystemAnnouncement>(`/announcements/${id}/schedule`, { method: 'POST', body: { scheduledAt } }),
    archive: (id: string) => request<T.SystemAnnouncement>(`/announcements/${id}/archive`, { method: 'POST' }),
    delete: (id: string) => request<{ success: boolean; id: string }>(`/announcements/${id}`, { method: 'DELETE' }),
    read: (id: string) => request<{ success: boolean; id: string; readAt: string }>(`/announcements/${id}/read`, { method: 'PATCH' }),
  },
  deliveryLogs: {
    emailLogs: (query?: any) => request<{ logs: T.EmailDeliveryLog[]; total: number; limit: number; offset: number }>('/notifications/email-logs', { query }),
    emailStats: () => request<T.EmailDeliveryStats>('/notifications/email-logs/stats'),
    emailDetail: (id: string) => request<T.EmailDeliveryLog>(`/notifications/email-logs/${id}`),
    retryEmail: (id: string) => request<T.EmailDeliveryLog>(`/notifications/email-logs/${id}/retry`, { method: 'POST' }),
    webhookLogs: (query?: any) => request<{ logs: T.WebhookDeliveryLog[]; total: number; limit: number; offset: number }>('/notifications/webhook-logs', { query }),
    webhookStats: (query?: any) => request<T.WebhookDeliveryStats>('/notifications/webhook-logs/stats', { query }),
    webhookDetail: (id: string) => request<T.WebhookDeliveryLog>(`/notifications/webhook-logs/${id}`),
    retryWebhook: (id: string) => request<T.WebhookDeliveryLog>(`/notifications/webhook-logs/${id}/retry`, { method: 'POST' }),
  },
  dashboard: {
    config: () => request<T.DashboardConfigResponse>('/dashboard/config'),
  },
  admin: {
    dashboard: () => request<any>('/admin/dashboard', { admin: true }),
    dashboardStats: () => request<any>('/admin/dashboard/stats', { admin: true }),
    dashboardActivity: () => request<any[]>('/admin/dashboard/activity', { admin: true }),
    dashboardUsers: () => request<any[]>('/admin/dashboard/users', { admin: true }),
    dashboardRoles: () => request<any[]>('/admin/dashboard/roles', { admin: true }),
    dashboardSecurity: () => request<any>('/admin/dashboard/security', { admin: true }),
    settings: () => request<T.SystemSetting[]>('/admin/settings', { admin: true }),
    updateSettings: (settings: { key: string; value: any }[]) => request<T.SystemSetting[]>('/admin/settings', { method: 'PATCH', body: { settings }, admin: true }),
    moderation: (status = 'pending') => request<T.Moderation[]>('/admin/moderation', { admin: true, query: { status } }),
    flagContent: (b: { targetType: 'asset' | 'template'; targetId: string; reason: string; orgId?: string }) => request<T.Moderation>('/admin/moderation', { method: 'POST', body: b, admin: true }),
    review: (id: string, b: { status: 'approved' | 'rejected'; reviewNotes?: string }) => request<T.Moderation>(`/admin/moderation/${id}`, { method: 'PATCH', body: b, admin: true }),
    flags: () => request<T.Flag[]>('/admin/feature-flags', { admin: true }),
    saveFlag: (b: { key: string; description?: string; environment: string; isEnabled?: boolean; rolloutPercentage?: number }) => request<T.Flag>('/admin/feature-flags', { method: 'POST', body: b, admin: true }),
    updateFlag: (id: string, b: { isEnabled?: boolean; rolloutPercentage?: number; orgAllowList?: string[] }) => request<T.Flag>(`/admin/feature-flags/${id}`, { method: 'PATCH', body: b, admin: true }),
    deleteFlag: (id: string) => request<void>(`/admin/feature-flags/${id}`, { method: 'DELETE', admin: true }),
    audit: (q?: Q) => request<T.AuditLog[]>('/admin/audit-logs', { admin: true, query: q }),
    getDashboardAccess: (roleId: string) => request<{ role: T.RbacRole; sections: T.DashboardSection[] }>(`/admin/dashboard-access/${roleId}`, { admin: true }),
    updateDashboardAccess: (roleId: string, sections: { key: string; isEnabled: boolean; allowedPages: string[] }[]) => request<{ success: boolean; message: string }>(`/admin/dashboard-access/${roleId}`, { method: 'PUT', body: { sections }, admin: true }),
    systemHealth: () => request<T.SystemHealthData>('/admin/system/health', { admin: true }),
    overviewMetrics: () => request<T.OverviewMetricsData>('/admin/overview-metrics', { admin: true }),
  },
  system: {
    // 1. Settings
    settings: () => request<T.SystemSettingsResponse>('/admin/system/settings', { admin: true }),
    updateSettings: (settings: { key: string; value: any; category?: string; description?: string }[]) =>
      request<T.SystemSettingsResponse>('/admin/system/settings', { method: 'PUT', body: { settings }, admin: true }),
    resetSettings: () => request<T.SystemSettingsResponse>('/admin/system/settings/reset', { method: 'POST', admin: true }),

    // 2. Feature Flags
    flags: (q?: Q) => request<T.FeatureFlagsResponse>('/admin/feature-flags', { admin: true, query: q }),
    createFlag: (b: Partial<T.FeatureFlagItem>) => request<T.FeatureFlagItem>('/admin/feature-flags', { method: 'POST', body: b, admin: true }),
    updateFlag: (id: string, b: Partial<T.FeatureFlagItem>) =>
      request<T.FeatureFlagItem>(`/admin/feature-flags/${id}`, { method: 'PUT', body: b, admin: true }),
    deleteFlag: (id: string) => request<{ success: boolean; message: string }>(`/admin/feature-flags/${id}`, { method: 'DELETE', admin: true }),
    rollbackFlag: (id: string) => request<T.FeatureFlagItem>(`/admin/feature-flags/${id}/rollback`, { method: 'POST', admin: true }),
    evaluateFlag: (b: { key: string; orgId?: string; environment?: string }) =>
      request<{ key: string; isEnabled: boolean; reason: string }>('/admin/feature-flags/evaluate', { method: 'POST', body: b, admin: true }),

    // 3. System Health & Nodes
    health: () => request<T.SystemHealthTelemetry>('/admin/system/health', { admin: true }),
    nodes: () => request<T.SystemNodeItem[]>('/admin/system/nodes', { admin: true }),
    nodeDetails: (id: string) => request<T.SystemNodeItem>(`/admin/system/nodes/${id}`, { admin: true }),
    metrics: () => request<any[]>('/admin/system/metrics', { admin: true }),
    incidents: (status?: string) => request<T.SystemIncidentItem[]>('/admin/system/incidents', { admin: true, query: status ? { status } : undefined }),

    // 4. Database Pools & Partitions
    databaseOverview: () => request<T.DatabaseOverviewData>('/admin/database/overview', { admin: true }),
    databasePools: () => request<T.DatabasePoolItem[]>('/admin/database/pools', { admin: true }),
    databasePerformance: () => request<T.DatabasePerformanceData>('/admin/database/metrics', { admin: true }),
    databasePartitions: () => request<T.DatabasePartitionsData>('/admin/database/partitions', { admin: true }),
    createPartition: (targetDate: string) =>
      request<T.DatabasePartitionsData>('/admin/database/partitions', { method: 'POST', body: { targetDate }, admin: true }),

    // 5. Maintenance
    maintenance: () => request<T.MaintenanceResponse>('/admin/maintenance', { admin: true }),
    createMaintenance: (b: Partial<T.MaintenanceWindowItem>) =>
      request<T.MaintenanceWindowItem>('/admin/maintenance', { method: 'POST', body: b, admin: true }),
    startMaintenance: (id: string) => request<T.MaintenanceWindowItem>(`/admin/maintenance/${id}/start`, { method: 'POST', admin: true }),
    endMaintenance: (id: string) => request<T.MaintenanceWindowItem>(`/admin/maintenance/${id}/end`, { method: 'POST', admin: true }),
    cancelMaintenance: (id: string) => request<T.MaintenanceWindowItem>(`/admin/maintenance/${id}/cancel`, { method: 'POST', admin: true }),

    // 6. Backups
    backups: () => request<T.BackupsResponse>('/admin/backups', { admin: true }),
    backupMetrics: () => request<T.BackupMetricsData>('/admin/backups/metrics', { admin: true }),
    createBackup: (b?: { name?: string; backupType?: string; retentionDays?: number }) =>
      request<T.BackupJobItem>('/admin/backups', { method: 'POST', body: b || {}, admin: true }),
    getBackup: (id: string) => request<T.BackupJobItem>(`/admin/backups/${id}`, { admin: true }),
    verifyBackup: (id: string) => request<{ verified: boolean; backup: T.BackupJobItem; details: any }>(`/admin/backups/${id}/verify`, { method: 'POST', admin: true }),
    restoreBackup: (id: string, b?: { targetEnvironment?: string }) =>
      request<{ success: boolean; message: string; restoreRecord: any }>(`/admin/backups/${id}/restore`, { method: 'POST', body: b || {}, admin: true }),
    cancelBackup: (id: string) => request<T.BackupJobItem>(`/admin/backups/${id}/cancel`, { method: 'POST', admin: true }),
    downloadUrl: (id: string) => `${API_URL}/admin/backups/${id}/download`,
  },
  render: {
    summary: () => request<T.RenderSummary>('/render/summary', O),
    jobs: {
      list: (q?: Q) => request<{ jobs: T.RenderJobItem[]; total: number; limit: number; offset: number }>('/render/jobs', { ...O, query: q }),
      get: (id: string) => request<T.RenderJobItem>(`/render/jobs/${id}`, O),
      create: (b: {
        projectId: string;
        presetId?: string;
        format?: string;
        resolutionWidth?: number;
        resolutionHeight?: number;
        fps?: number;
        quality?: string;
        videoCodec?: string;
        audioCodec?: string;
        sceneIds?: string[];
        priority?: number;
        idempotencyKey?: string;
      }) => request<T.RenderJobItem>('/render/jobs', j('POST', b)),
      cancel: (id: string) => request<{ success: boolean; message: string }>(`/render/jobs/${id}/cancel`, j('POST')),
      retry: (id: string) => request<T.RenderJobItem>(`/render/jobs/${id}/retry`, j('POST')),
      delete: (id: string) => request<{ success: boolean; message: string }>(`/render/jobs/${id}`, j('DELETE')),
      downloadUrl: (id: string) => `${API_URL}/render/jobs/${id}/download`,
    },
    workers: {
      list: () => request<T.RenderWorkerItem[]>('/render/workers', O),
      get: (id: string) => request<T.RenderWorkerItem>(`/render/workers/${id}`, O),
      register: (b: Partial<T.RenderWorkerItem>) => request<T.RenderWorkerItem>('/render/workers/register', j('POST', b)),
      update: (id: string, b: Partial<T.RenderWorkerItem>) => request<T.RenderWorkerItem>(`/render/workers/${id}`, j('PUT', b)),
      delete: (id: string) => request<{ success: boolean }>(`/render/workers/${id}`, j('DELETE')),
    },
    codecs: {
      get: () => request<T.CodecCapabilityInfo>('/render/codecs', O),
    },
    presets: {
      list: (q?: Q) => request<T.ExportPresetItem[]>('/render/export-presets', { ...O, query: q }),
      get: (id: string) => request<T.ExportPresetItem>(`/render/export-presets/${id}`, O),
      create: (b: Partial<T.ExportPresetItem>) => request<T.ExportPresetItem>('/render/export-presets', j('POST', b)),
      update: (id: string, b: Partial<T.ExportPresetItem>) => request<T.ExportPresetItem>(`/render/export-presets/${id}`, j('PUT', b)),
      duplicate: (id: string) => request<T.ExportPresetItem>(`/render/export-presets/${id}/duplicate`, j('POST')),
      delete: (id: string) => request<{ success: boolean }>(`/render/export-presets/${id}`, j('DELETE')),
    },
    storage: {
      usage: () => request<{ usage: any; providers: T.StorageProviderItem[]; cdnEndpoint: string; cacheStatus: string; hitRatioPct: number }>('/render/storage/usage', O),
      objects: (q?: Q) => request<{ objects: T.StorageObjectItem[]; total: number; limit: number; offset: number }>('/render/storage/objects', { ...O, query: q }),
      deleteObject: (id: string) => request<{ success: boolean }>(`/render/storage/objects/${id}`, j('DELETE')),
      providers: () => request<T.StorageProviderItem[]>('/render/storage/providers', O),
      createProvider: (b: Partial<T.StorageProviderItem>) => request<T.StorageProviderItem>('/render/storage/providers', j('POST', b)),
      updateProvider: (id: string, b: Partial<T.StorageProviderItem>) => request<T.StorageProviderItem>(`/render/storage/providers/${id}`, j('PUT', b)),
    },
    cdn: {
      config: () => request<{ cdnDomain: string; cacheControl: string; signedUrlExpirySeconds: number; invalidationActive: boolean; lastInvalidatedAt: string }>('/render/cdn/config', O),
      invalidate: (b: { paths: string[] }) => request<{ success: boolean; invalidationId: string; paths: string[]; status: string; submittedAt: string }>('/render/cdn/invalidate', j('POST', b)),
    },
  },
  security: {
    // 1. Audit Trail
    auditSummary: (orgId?: string) => request<T.SecurityAuditSummary>('/security/audit-logs/summary', { query: orgId ? { orgId } : undefined }),
    listAuditLogs: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; logs: T.SecurityAuditLogItem[] }>('/security/audit-logs', { query: q }),
    getAuditLog: (id: string) => request<T.SecurityAuditLogItem>(`/security/audit-logs/${id}`),

    // 2. Active Sessions & MFA
    sessionStats: (orgId?: string) => request<T.SecuritySessionStats>('/security/sessions/stats', { query: orgId ? { orgId } : undefined }),
    listSessions: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; sessions: T.SecuritySessionItem[] }>('/security/sessions', { query: q }),
    revokeSession: (id: string) => request<{ success: boolean; message: string }>(`/security/sessions/${id}/revoke`, { method: 'POST' }),
    revokeAllSessions: (userId?: string) => request<{ success: boolean; message: string }>('/security/sessions/revoke-all', { method: 'POST', body: { userId } }),
    revokeOtherSessions: (currentSessionId?: string) => request<{ success: boolean; message: string }>('/security/sessions/revoke-other', { method: 'POST', body: { currentSessionId } }),
    terminateSuspiciousSessions: () => request<{ success: boolean; message: string }>('/security/sessions/terminate-suspicious', { method: 'POST' }),
    enrollMfaStart: () => request<{ secret: string; otpauthUrl: string }>('/security/mfa/enroll', { method: 'POST' }),
    enrollMfaVerify: (code: string) => request<{ success: boolean; message: string; recoveryCodes: string[] }>('/security/mfa/verify', { method: 'POST', body: { code } }),
    disableMfa: (userId?: string) => request<{ success: boolean; message: string }>('/security/mfa/disable', { method: 'POST', body: { userId } }),
    regenerateRecoveryCodes: () => request<{ success: boolean; recoveryCodes: string[]; message: string }>('/security/mfa/recovery-codes/regenerate', { method: 'POST' }),
    adminResetMfa: (targetUserId: string, reason: string) => request<{ success: boolean; message: string }>('/security/mfa/admin-reset', { method: 'POST', body: { targetUserId, reason } }),

    // 3. Security Policies & Rules
    policyStats: (orgId?: string) => request<T.SecurityPolicyStats>('/security/policies/stats', { query: orgId ? { orgId } : undefined }),
    listPolicies: (q?: Q) => request<{ policies: T.SecurityPolicyItem[] }>('/security/policies', { query: q }),
    getPolicy: (id: string) => request<T.SecurityPolicyItem>(`/security/policies/${id}`),
    createPolicy: (b: Partial<T.SecurityPolicyItem>) => request<T.SecurityPolicyItem>('/security/policies', { method: 'POST', body: b }),
    updatePolicy: (id: string, b: Partial<T.SecurityPolicyItem>) => request<T.SecurityPolicyItem>(`/security/policies/${id}`, { method: 'PUT', body: b }),
    togglePolicy: (id: string, isEnabled: boolean) => request<T.SecurityPolicyItem>(`/security/policies/${id}/${isEnabled ? 'enable' : 'disable'}`, { method: 'POST' }),
    deletePolicy: (id: string) => request<{ success: boolean; message: string }>(`/security/policies/${id}`, { method: 'DELETE' }),
    listViolations: (q?: Q) => request<{ violations: T.SecurityPolicyViolationItem[] }>('/security/policies/violations', { query: q }),

    // 4. Data Residency & GDPR
    getDataResidency: (orgId?: string) => request<T.DataResidencyInfo>('/security/data-residency', { query: orgId ? { orgId } : undefined }),
    updateDataResidency: (b: { region: string; notes?: string }) => request<T.DataResidencyInfo>('/security/data-residency', { method: 'PUT', body: b }),
    listPrivacyRequests: (q?: Q) => request<{ total: number; page: number; limit: number; totalPages: number; requests: T.PrivacyRequestItem[] }>('/security/privacy-requests', { query: q }),
    createPrivacyRequest: (b: { requestType: string; userId?: string }) => request<T.PrivacyRequestItem>('/security/privacy-requests', { method: 'POST', body: b }),
    approvePrivacyRequest: (id: string) => request<T.PrivacyRequestItem>(`/security/privacy-requests/${id}/approve`, { method: 'POST' }),
    rejectPrivacyRequest: (id: string, rejectionReason: string) => request<T.PrivacyRequestItem>(`/security/privacy-requests/${id}/reject`, { method: 'POST', body: { rejectionReason } }),
    processPrivacyRequest: (id: string) => request<T.PrivacyRequestItem>(`/security/privacy-requests/${id}/process`, { method: 'POST' }),
    listConsent: (orgId?: string) => request<{ consents: T.ConsentRecordItem[] }>('/security/consent', { query: orgId ? { orgId } : undefined }),
    recordConsent: (b: { purpose: string; granted: boolean }) => request<T.ConsentRecordItem>('/security/consent', { method: 'POST', body: b }),
    listRetentionPolicies: (orgId?: string) => request<{ retentionPolicies: T.DataRetentionPolicyItem[] }>('/security/data-retention', { query: orgId ? { orgId } : undefined }),
    updateRetentionPolicy: (id: string, b: Partial<T.DataRetentionPolicyItem>) => request<T.DataRetentionPolicyItem>(`/security/data-retention/${id}`, { method: 'PUT', body: b }),
  },
  moderation: {
    // 1. Overview & Queue
    stats: () => request<T.ModerationStats>('/moderation/stats'),
    cases: (q?: Q) => request<{ items: T.ModerationCase[]; total: number; limit: number; offset: number }>('/moderation/cases', { query: q }),
    getCase: (id: string) => request<T.ModerationCaseDetails>(`/moderation/cases/${id}`),
    createCase: (b: { targetType: string; targetId: string; contentTitle: string; contentType: string; violationCategory: string; riskSeverity?: string; thumbnailUrl?: string; detectionSource?: string; previewData?: any }) => request<T.ModerationCase>('/moderation/cases', { method: 'POST', body: b }),
    assignCase: (id: string, moderatorId: string) => request<T.ModerationCase>(`/moderation/cases/${id}/assign`, { method: 'POST', body: { moderatorId } }),
    approveCase: (id: string, reason: string) => request<T.ModerationCase>(`/moderation/cases/${id}/approve`, { method: 'POST', body: { reason } }),
    rejectCase: (id: string, reason: string) => request<T.ModerationCase>(`/moderation/cases/${id}/reject`, { method: 'POST', body: { reason } }),
    escalateCase: (id: string, reason: string) => request<T.ModerationCase>(`/moderation/cases/${id}/escalate`, { method: 'POST', body: { reason } }),
    quarantineCase: (id: string, reason: string) => request<T.ModerationCase>(`/moderation/cases/${id}/quarantine`, { method: 'POST', body: { reason } }),
    restoreCase: (id: string, reason: string) => request<T.ModerationCase>(`/moderation/cases/${id}/restore`, { method: 'POST', body: { reason } }),
    addNote: (id: string, note: string) => request<{ id: string; note: string }>(`/moderation/cases/${id}/notes`, { method: 'POST', body: { note } }),
    submitAppeal: (id: string, b: { appealReason: string; evidenceUrls?: string[] }) => request<any>(`/moderation/cases/${id}/appeal`, { method: 'POST', body: b }),

    // 2. Flagged Assets & Templates
    flaggedStats: () => request<T.FlaggedAssetsStats>('/moderation/flagged-assets/stats'),
    listFlaggedAssets: (q?: Q) => request<{ items: T.FlaggedAssetItem[]; total: number; limit: number; offset: number }>('/moderation/flagged-assets', { query: q }),
    getFlaggedAsset: (id: string) => request<T.FlaggedAssetItem>(`/moderation/flagged-assets/${id}`),
    approveFlaggedAsset: (id: string, reason?: string) => request<T.FlaggedAssetItem>(`/moderation/flagged-assets/${id}/approve`, { method: 'POST', body: { reason } }),
    quarantineFlaggedAsset: (id: string, reason: string) => request<T.FlaggedAssetItem>(`/moderation/flagged-assets/${id}/quarantine`, { method: 'POST', body: { reason } }),
    removeFlaggedAsset: (id: string, reason: string) => request<T.FlaggedAssetItem>(`/moderation/flagged-assets/${id}/remove`, { method: 'POST', body: { reason } }),
    restoreFlaggedAsset: (id: string, reason?: string) => request<T.FlaggedAssetItem>(`/moderation/flagged-assets/${id}/restore`, { method: 'POST', body: { reason } }),

    // 3. Prompt Safety Violations
    promptStats: () => request<T.PromptSafetyStats>('/moderation/prompt-violations/stats'),
    listPromptViolations: (q?: Q) => request<{ items: T.PromptViolationItem[]; total: number; limit: number; offset: number }>('/moderation/prompt-violations', { query: q }),
    reviewPromptViolation: (id: string, b: { action: 'approve' | 'reject' | 'false_positive' | 'escalate'; notes?: string }) => request<T.PromptViolationItem>(`/moderation/prompt-violations/${id}/review`, { method: 'POST', body: b }),
    markFalsePositive: (id: string, notes?: string) => request<T.PromptViolationItem>(`/moderation/prompt-violations/${id}/false-positive`, { method: 'POST', body: { notes } }),
    escalatePromptViolation: (id: string, notes?: string) => request<T.PromptViolationItem>(`/moderation/prompt-violations/${id}/escalate`, { method: 'POST', body: { notes } }),
    scanPrompt: (prompt: string, jobId?: string) => request<{ safe: boolean; isBlocked: boolean; policy?: string; category?: string; severity?: string; violationCode?: string }>('/moderation/prompt-violations/scan', { method: 'POST', body: { prompt, jobId } }),
    listPolicies: () => request<T.SafetyPolicyItem[]>('/moderation/safety-policies'),
    updatePolicy: (id: string, b: Partial<T.SafetyPolicyItem> & { changeNotes?: string }) => request<T.SafetyPolicyItem>(`/moderation/safety-policies/${id}`, { method: 'PUT', body: b }),

    // 4. DMCA & Takedowns
    dmcaStats: () => request<T.DmcaStats>('/moderation/dmca/stats'),
    listDmcaNotices: (q?: Q) => request<{ items: T.DmcaNoticeItem[]; total: number; limit: number; offset: number }>('/moderation/dmca/notices', { query: q }),
    getDmcaNotice: (id: string) => request<T.DmcaNoticeDetails>(`/moderation/dmca/notices/${id}`),
    createDmcaNotice: (b: any) => request<T.DmcaNoticeItem>('/moderation/dmca/notices', { method: 'POST', body: b }),
    validateDmcaNotice: (id: string, notes?: string) => request<T.DmcaNoticeItem>(`/moderation/dmca/notices/${id}/validate`, { method: 'POST', body: { notes } }),
    rejectDmcaNotice: (id: string, reason: string) => request<T.DmcaNoticeItem>(`/moderation/dmca/notices/${id}/reject`, { method: 'POST', body: { reason } }),
    takedownDmcaNotice: (id: string, reason: string) => request<T.DmcaNoticeItem>(`/moderation/dmca/notices/${id}/takedown`, { method: 'POST', body: { reason } }),
    restoreDmcaNotice: (id: string, reason?: string) => request<T.DmcaNoticeItem>(`/moderation/dmca/notices/${id}/restore`, { method: 'POST', body: { reason } }),
    submitCounterNotice: (id: string, b: any) => request<any>(`/moderation/dmca/notices/${id}/counter-notice`, { method: 'POST', body: b }),
    addEvidence: (id: string, b: { fileName: string; fileUrl: string; evidenceType?: string }) => request<any>(`/moderation/dmca/notices/${id}/evidence`, { method: 'POST', body: b }),
  },

  // ------------------------------------------------------------- analytics ---
  analytics: {
    // 1. Overview & KPIs
    getOverview: (q?: { orgId?: string; range?: string; startDate?: string; endDate?: string }) =>
      request<T.PlatformOverviewData>('/analytics/overview', { query: q }),
    getPlatformKpis: (q?: { orgId?: string; range?: string }) =>
      request<{ kpis: T.AnalyticsKpi[]; lastUpdated: string }>('/analytics/platform-kpis', { query: q }),
    getActivityTrends: (q?: { orgId?: string; range?: string; startDate?: string; endDate?: string }) =>
      request<T.PlatformOverviewData['trends']>('/analytics/activity-trends', { query: q }),

    // 2. Studio & Render Metrics
    getStudioRenderMetrics: (q?: { orgId?: string; range?: string; startDate?: string; endDate?: string }) =>
      request<T.StudioRenderMetricsData>('/analytics/studio/overview', { query: q }),
    listRenderJobs: (q?: { orgId?: string; search?: string; status?: string; format?: string; page?: number; limit?: number }) =>
      request<T.RenderJobsResponse>('/analytics/render/jobs', { query: q }),
    getRenderJobDetails: (id: string) =>
      request<T.RenderJobListItem>(`/analytics/render/jobs/${id}`),

    // 3. AI Utilization Trends
    getAiUtilization: (q?: { orgId?: string; range?: string; startDate?: string; endDate?: string }) =>
      request<T.AiUtilizationData>('/analytics/ai/overview', { query: q }),
    listAiGenerations: (q?: { orgId?: string; search?: string; model?: string; status?: string; page?: number; limit?: number }) =>
      request<T.AiGenerationsResponse>('/analytics/ai/generations', { query: q }),
    getAiGenerationDetails: (id: string) =>
      request<T.AiGenerationListItem>(`/analytics/ai/generations/${id}`),

    // 4. User Growth & Retention
    getUserGrowth: (q?: { orgId?: string; range?: string; startDate?: string; endDate?: string }) =>
      request<T.UserGrowthData>('/analytics/users/overview', { query: q }),
    listUserAnalytics: (q?: { search?: string; status?: string; page?: number; limit?: number }) =>
      request<T.UserAnalyticsResponse>('/analytics/users/engagement', { query: q }),

    // 5. System Health Reports & Incidents
    getSystemHealth: () =>
      request<T.SystemHealthData>('/analytics/system/overview'),
    listIncidents: (q?: { status?: string; severity?: string; page?: number; limit?: number }) =>
      request<T.SystemIncidentsResponse>('/analytics/system/incidents', { query: q }),
    updateIncidentStatus: (id: string, b: { status: string; resolutionDetails?: string }) =>
      request<{ success: boolean; incident: T.SystemIncident }>(`/analytics/system/incidents/${id}/status`, { method: 'PATCH', body: b }),

    // 6. Filters, Freshness & Export
    getFilters: () =>
      request<T.AnalyticsFilterData>('/analytics/filters'),
    getDataFreshness: () =>
      request<{ dataFreshnessTimestamp: string; telemetryLagSeconds: number; cachePolicy: string }>('/analytics/data-freshness'),
    getExportUrl: (params: { page: string; format?: string; range?: string; orgId?: string }) => {
      const url = new URL(`${API_URL}/analytics/export`);
      Object.entries(params).forEach(([k, v]) => v && url.searchParams.set(k, String(v)));
      if (session.access) url.searchParams.set('token', session.access);
      return url.toString();
    },
    exportReport: (q: { page: string; format?: string; range?: string; orgId?: string }) =>
      request<any>('/analytics/export', { query: q })
  },
  account: {
    // 1. Profile
    getProfile: () => request<T.UserProfileData>('/account/profile'),
    updateProfile: (b: Partial<T.UserProfileData>) => request<T.UserProfileData>('/account/profile', { method: 'PUT', body: b }),
    uploadAvatar: (formData: FormData) => {
      const token = session.access;
      return fetch(`${API_URL}/account/profile/avatar`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      }).then(async (r) => {
        if (!r.ok) {
          const err = await r.json().catch(() => ({}));
          throw new Error(err.error?.message || err.message || 'Avatar upload failed');
        }
        return r.json() as Promise<{ avatarUrl: string }>;
      });
    },
    removeAvatar: () => request<{ success: boolean }>('/account/profile/avatar', { method: 'DELETE' }),
    requestEmailChange: (b: { newEmail: string; currentPassword: string }) =>
      request<{ success: boolean; message: string; previewToken?: string }>('/account/email/change', { method: 'POST', body: b }),
    verifyEmailChange: (b: { token: string; newEmail: string }) =>
      request<{ success: boolean; email: string }>('/account/email/verify', { method: 'POST', body: b }),
    requestPhoneChange: (b: { phoneNumber: string }) =>
      request<{ success: boolean; phoneNumber: string }>('/account/phone/change', { method: 'POST', body: b }),
    deactivateAccount: (b: { password: string }) =>
      request<{ success: boolean; message: string }>('/account/deactivate', { method: 'POST', body: b }),
    deleteAccount: (b: { password: string }) =>
      request<{ success: boolean; message: string }>('/account/delete', { method: 'DELETE', body: b }),

    // 2. Password & Security (2FA)
    changePassword: (b: { currentPassword: string; newPassword: string }) =>
      request<{ success: boolean; message: string }>('/account/security/password', { method: 'POST', body: b }),
    get2faStatus: () => request<T.Security2faStatus>('/account/security/2fa'),
    setup2fa: () => request<T.Setup2faResponse>('/account/security/2fa/setup', { method: 'POST' }),
    verify2fa: (b: { code: string }) =>
      request<{ success: boolean; recoveryCodes: string[] }>('/account/security/2fa/verify', { method: 'POST', body: b }),
    disable2fa: (b: { passwordOrCode: string }) =>
      request<{ success: boolean; message: string }>('/account/security/2fa/disable', { method: 'POST', body: b }),
    regenerateRecoveryCodes: (b?: { password?: string }) =>
      request<{ recoveryCodes: string[] }>('/account/security/2fa/recovery-codes', { method: 'POST', body: b || {} }),
    getSessions: () => request<T.UserSessionItem[]>('/account/security/sessions'),
    revokeSession: (id: string) => request<{ success: boolean }>(`/account/security/sessions/${id}`, { method: 'DELETE' }),
    revokeOtherSessions: (b?: { currentSessionId?: string }) =>
      request<{ success: boolean; revokedCount: number }>('/account/security/sessions/revoke-others', { method: 'POST', body: b || {} }),
    revokeAllSessions: () => request<{ success: boolean; revokedCount: number }>('/account/security/sessions/revoke-all', { method: 'POST' }),
    getLoginHistory: (q?: { limit?: number }) => request<T.UserLoginHistoryItem[]>('/account/security/login-history', { query: q }),
    getSecurityDashboard: () => request<T.SecurityDashboardData>('/account/security/dashboard'),

    // 3. Notification Preferences
    getNotificationPreferences: () => request<T.NotificationPreferencesResponse>('/account/notifications/preferences'),
    updateNotificationPreferences: (b: { global?: any; categories?: any[] }) =>
      request<T.NotificationPreferencesResponse>('/account/notifications/preferences', { method: 'PUT', body: b }),
    resetNotificationPreferences: () =>
      request<T.NotificationPreferencesResponse>('/account/notifications/preferences/reset', { method: 'POST' }),
    sendTestNotification: (b?: { channel?: string; categoryKey?: string }) =>
      request<{ success: boolean; deliveredAt: string; notification: any }>('/account/notifications/test', { method: 'POST', body: b || {} }),

    // 4. Personal API Tokens
    getApiTokenScopes: () => request<T.PersonalApiTokenScope[]>('/account/api-tokens/scopes'),
    getApiTokenAnalytics: () => request<T.PersonalApiTokenAnalytics>('/account/api-tokens/analytics'),
    listApiTokens: () => request<T.PersonalApiTokenItem[]>('/account/api-tokens'),
    createApiToken: (b: { name: string; scopes: string[]; expirationDays?: number }) =>
      request<T.PersonalApiTokenCreateResult>('/account/api-tokens', { method: 'POST', body: b }),
    getApiToken: (id: string) => request<T.PersonalApiTokenItem>(`/account/api-tokens/${id}`),
    revokeApiToken: (id: string) => request<{ success: boolean; message: string }>(`/account/api-tokens/${id}`, { method: 'DELETE' }),
    regenerateApiToken: (id: string, b?: { expirationDays?: number }) =>
      request<T.PersonalApiTokenCreateResult>(`/account/api-tokens/${id}/regenerate`, { method: 'POST', body: b || {} }),
    getApiTokenUsage: (id: string) => request<T.PersonalApiTokenUsageItem[]>(`/account/api-tokens/${id}/usage`),
  },
  studio: {
    // Projects
    getProject: (projectId: string) => request<any>(`/studio/projects/${projectId}`, O),
    updateProject: (projectId: string, b: any) => request<any>(`/studio/projects/${projectId}`, j('PUT', b)),
    createProject: (b: any) => request<any>('/studio/projects', j('POST', b)),
    duplicateProject: (projectId: string, b?: any) => request<any>(`/studio/projects/${projectId}/duplicate`, j('POST', b || {})),

    // Canvas
    getCanvas: (projectId: string) => request<any>(`/studio/projects/${projectId}/canvas`, O),
    updateCanvas: (projectId: string, b: any) => request<any>(`/studio/projects/${projectId}/canvas`, j('PUT', b)),

    // Timeline
    getTimeline: (projectId: string) => request<any>(`/studio/projects/${projectId}/timeline`, O),
    updateTimeline: (projectId: string, b: any) => request<any>(`/studio/projects/${projectId}/timeline`, j('PUT', b)),
    upsertKeyframes: (projectId: string, keyframes: any[]) => request<any[]>(`/studio/projects/${projectId}/keyframes`, j('POST', { keyframes })),

    // Character Rigging
    listRigs: (projectId: string) => request<T.CharacterRig[]>(`/studio/projects/${projectId}/rigs`, O),
    createRig: (projectId: string, b: any) => request<T.CharacterRig>(`/studio/projects/${projectId}/rigs`, j('POST', b)),
    updateRig: (rigId: string, b: any) => request<T.CharacterRig>(`/studio/rigs/${rigId}`, j('PUT', b)),
    deleteRig: (rigId: string) => request<{ success: boolean }>(`/studio/rigs/${rigId}`, { method: 'DELETE', ...O }),

    // Scenes
    listScenes: (projectId: string) => request<T.Scene[]>(`/studio/projects/${projectId}/scenes`, O),
    createScene: (projectId: string, b: any) => request<T.Scene>(`/studio/projects/${projectId}/scenes`, j('POST', b)),
    updateScene: (sceneId: string, b: any) => request<T.Scene>(`/studio/scenes/${sceneId}`, j('PUT', b)),
    deleteScene: (sceneId: string) => request<{ success: boolean }>(`/studio/scenes/${sceneId}`, { method: 'DELETE', ...O }),

    // Audio
    listAudio: (projectId: string) => request<T.AudioTrack[]>(`/studio/projects/${projectId}/audio`, O),
    createAudio: (projectId: string, b: any) => request<T.AudioTrack>(`/studio/projects/${projectId}/audio`, j('POST', b)),
    updateAudio: (audioId: string, b: any) => request<T.AudioTrack>(`/studio/audio/${audioId}`, j('PUT', b)),
    deleteAudio: (audioId: string) => request<{ success: boolean }>(`/studio/audio/${audioId}`, { method: 'DELETE', ...O }),

    // Render
    listRenders: (projectId: string) => request<T.ExportJob[]>(`/studio/projects/${projectId}/renders`, O),
    submitRender: (projectId: string, b: any) => request<T.ExportJob>(`/studio/projects/${projectId}/renders`, j('POST', b)),
    getRender: (jobId: string) => request<any>(`/studio/renders/${jobId}`, O),
    cancelRender: (jobId: string) => request<{ success: boolean }>(`/studio/renders/${jobId}/cancel`, j('POST')),
    retryRender: (jobId: string) => request<{ success: boolean }>(`/studio/renders/${jobId}/retry`, j('POST')),
    downloadRenderUrl: (jobId: string) => `${API_URL}/studio/renders/${jobId}/download`,
  },
};
