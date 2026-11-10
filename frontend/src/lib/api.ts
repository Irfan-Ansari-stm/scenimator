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
    adminResetMfa: (userId: string) => request<{ success: boolean; message: string }>(`/users/${userId}/reset-mfa`, { method: 'POST' }),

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
    plans: () => request<T.Plan[]>('/plans', { noAuth: true }),
    subscription: (id: string) => request<T.Subscription>(`/organizations/${id}/subscription`),
    changePlan: (id: string, planKey: string) => request<any>(`/organizations/${id}/subscription`, { method: 'PATCH', body: { planKey } }),
    invoices: (id: string) => request<T.Invoice[]>(`/organizations/${id}/invoices`),
    usage: (id: string) => request<T.Usage>(`/organizations/${id}/usage`),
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
    list: (unreadOnly = false) => request<T.Notification[]>('/notifications', { query: { unreadOnly } }),
    read: (id: string) => request<T.Notification>(`/notifications/${id}/read`, { method: 'PATCH' }),
    prefs: () => request<T.NotifPref[]>('/notification-preferences'),
    setPref: (type: string, isEnabled: boolean) => request<any>(`/notification-preferences/${type}`, { method: 'PATCH', body: { isEnabled } }),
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
};
