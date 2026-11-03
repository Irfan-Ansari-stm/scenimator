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
    create: (b: { name: string; dataResidency?: 'us' | 'eu' | 'uk' }) => request<T.Org>('/organizations', { method: 'POST', body: b }),
    get: (id: string) => request<T.Org>(`/organizations/${id}`),
    update: (id: string, b: { name?: string; brandColor?: string; logoUrl?: string; dataResidency?: string }) => request<T.Org>(`/organizations/${id}`, { method: 'PATCH', body: b }),
    remove: (id: string) => request<void>(`/organizations/${id}`, { method: 'DELETE' }),
    members: (id: string) => request<T.Member[]>(`/organizations/${id}/members`),
    invite: (id: string, b: { email: string; role?: T.Role }) => request<any>(`/organizations/${id}/members`, { method: 'POST', body: b }),
    setRole: (id: string, memberId: string, role: T.Role) => request<any>(`/organizations/${id}/members/${memberId}`, { method: 'PATCH', body: { role } }),
    removeMember: (id: string, memberId: string) => request<void>(`/organizations/${id}/members/${memberId}`, { method: 'DELETE' }),
    sso: (id: string) => request<T.Sso[]>(`/organizations/${id}/sso`),
    createSso: (id: string, b: { provider: string; domain: string; metadata?: Record<string, unknown>; isEnforced?: boolean }) => request<T.Sso>(`/organizations/${id}/sso`, { method: 'POST', body: b }),
    updateSso: (id: string, ssoId: string, b: Record<string, unknown>) => request<T.Sso>(`/organizations/${id}/sso/${ssoId}`, { method: 'PATCH', body: b }),
    deleteSso: (id: string, ssoId: string) => request<void>(`/organizations/${id}/sso/${ssoId}`, { method: 'DELETE' }),
    scim: (id: string) => request<T.ScimToken[]>(`/organizations/${id}/scim-tokens`),
    createScim: (id: string) => request<T.ScimToken>(`/organizations/${id}/scim-tokens`, { method: 'POST' }),
    revokeScim: (id: string, tid: string) => request<void>(`/organizations/${id}/scim-tokens/${tid}`, { method: 'DELETE' }),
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
    search: (q?: Q) => request<T.AssetSearchResult>('/assets/search', { ...O, query: q }),
    categories: () => request<{ category: string; count: number }[]>('/assets/categories'),
    providers: () => request<T.AssetProviderItem[]>('/assets/providers'),
    featured: (limit = 12) => request<T.CreativeAsset[]>('/assets/featured', { ...O, query: { limit } }),
    import: (b: Partial<T.CreativeAsset>) => request<{ success: boolean; asset: T.Asset; message: string }>('/assets/import', j('POST', b)),
    list: (q: Q) => request<T.Asset[]>('/assets', { ...O, query: q }),
    mine: (q?: Q) => request<T.Asset[]>('/assets/my-uploads', { ...O, query: q }),
    get: (id: string) => request<T.CreativeAsset>(`/assets/${id}`, O),
    use: (id: string) => request<any>(`/assets/${id}/use`, j('POST')),
    preview: (id: string) => request<any>(`/assets/${id}/preview`, O),
    upload: (file: File, b: { category: string; name: string; tags?: string }) => { const f = new FormData(); f.append('category', b.category); f.append('name', b.name); if (b.tags) f.append('tags', b.tags); f.append('file', file); return request<T.Asset>('/assets/upload', { method: 'POST', form: f, ...O }); },
    update: (id: string, b: { name?: string; tags?: string[]; description?: string; isFeatured?: boolean }) => request<T.Asset>(`/assets/${id}`, j('PATCH', b)),
    remove: (id: string) => request<void>(`/assets/${id}`, j('DELETE')),
    adminAll: (q?: Q) => request<{ data: any[]; total: number; limit: number; offset: number }>('/assets/admin/all', { admin: true, query: q }),
    adminUpdate: (id: string, b: Record<string, any>) => request<any>(`/assets/admin/${id}`, { method: 'PATCH', body: b, admin: true }),
    adminProviders: () => request<T.AssetProviderItem[]>('/assets/admin/providers', { admin: true }),
    adminUpdateProvider: (key: string, b: { isEnabled?: boolean; apiKey?: string; name?: string; description?: string }) => request<T.AssetProviderItem>(`/assets/admin/providers/${key}`, { method: 'PATCH', body: b, admin: true }),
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
  scenes: {
    list: (pid: string) => request<T.Scene[]>(`/projects/${pid}/scenes`, O),
    create: (pid: string, b: { name?: string; position?: number; durationMs?: number }) => request<T.Scene>(`/projects/${pid}/scenes`, j('POST', b)),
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
    generate: (pid: string, b: { prompt: string; objectId?: string; animationType?: string; motionStyle?: string; motionIntensity?: number; durationMs?: number; preserveProportions?: boolean; loopRequested?: boolean }) => request<T.AiRequest>(`/projects/${pid}/ai-animate`, j('POST', b)),
    list: (pid: string, q?: Q) => request<T.AiRequest[]>(`/projects/${pid}/ai-animate`, { ...O, query: q }),
    get: (id: string) => request<T.AiRequest>(`/ai-animate/${id}`, O),
  },
  exports: {
    create: (pid: string, b: { format: string; resolutionWidth?: number; resolutionHeight?: number; quality?: string; idempotencyKey?: string }) => request<T.ExportJob>(`/projects/${pid}/export`, j('POST', b)),
    list: (pid: string, q?: Q) => request<T.ExportJob[]>(`/projects/${pid}/export`, { ...O, query: q }),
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
};
