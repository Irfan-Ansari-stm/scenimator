'use client';
import { create } from 'zustand';
import { api, session } from './api';
import type { Org, User } from './types';

interface AuthState {
  user: User | null;
  orgs: Org[];
  orgId: string | null;
  ready: boolean;
  bootstrap: () => Promise<void>;
  signIn: (access: string, refresh: string, preferredOrg?: string, initialUser?: User) => Promise<void>;
  signOut: () => Promise<void>;
  setOrg: (id: string) => void;
  reloadOrgs: () => Promise<void>;
  setUser: (u: User) => void;
  role: () => string | null;
  hasPermission: (permission: string) => boolean;
  hasRole: (role: string) => boolean;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  orgs: [],
  orgId: null,
  ready: false,
  async bootstrap() {
    // If no credentials exist whatsoever, immediately resolve as unauthenticated
    if (!session.access && !session.refresh) {
      session.setUser(null);
      return set({ ready: true, user: null, orgs: [], orgId: null });
    }

    // Hydrate cached user from localStorage immediately to eliminate unneeded redirects or flicker
    const cachedUser = session.user;
    const cachedOrg = session.orgId;
    if (cachedUser && !get().user) {
      set({ user: cachedUser, orgId: cachedOrg });
    }

    try {
      const [user, orgs] = await Promise.all([
        api.auth.me(),
        api.orgs.list().catch(() => [] as Org[]),
      ]);
      session.setUser(user);
      let orgId = session.orgId;
      if (!orgs.find((o) => o.id === orgId)) orgId = orgs[0]?.id ?? null;
      session.setOrg(orgId);
      set({ user, orgs, orgId, ready: true });
    } catch {
      // If refresh or auth failed and session was wiped
      if (!session.access && !session.refresh) {
        set({ user: null, orgs: [], orgId: null, ready: true });
      } else if (cachedUser) {
        // Fallback to cached profile if temporary network issue
        set({ user: cachedUser, ready: true });
      } else {
        set({ user: null, ready: true });
      }
    }
  },
  async signIn(access, refresh, preferredOrg, initialUser) {
    session.setTokens(access, refresh);
    if (preferredOrg) session.setOrg(preferredOrg);
    if (initialUser) {
      session.setUser(initialUser);
      set({ user: initialUser });
    }
    await get().bootstrap();
  },
  async signOut() {
    const rt = session.refresh;
    try {
      if (rt) await api.auth.logout(rt);
    } catch {
      /* ignore */
    }
    session.clear();
    set({ user: null, orgs: [], orgId: null, ready: true });
  },
  setOrg(id) {
    session.setOrg(id);
    set({ orgId: id });
  },
  async reloadOrgs() {
    try {
      const orgs = await api.orgs.list();
      set({ orgs });
      if (!orgs.find((o) => o.id === get().orgId)) get().setOrg(orgs[0]?.id ?? '');
    } catch {
      /* ignore */
    }
  },
  setUser(u) {
    session.setUser(u);
    set({ user: u });
  },
  role() {
    const { orgs, orgId, user } = get();
    if (user?.isSuperAdmin) return 'owner';
    return orgs.find((o) => o.id === orgId)?.role ?? null;
  },
  hasPermission(permission: string) {
    const { user } = get();
    if (!user) return false;
    if (user.isSuperAdmin) return true;
    if (user.permissions?.includes('*')) return true;
    return Boolean(user.permissions?.includes(permission));
  },
  hasRole(role: string) {
    const { user } = get();
    if (!user) return false;
    if (user.isSuperAdmin) return true;
    return Boolean(user.roles?.includes(role));
  },
}));

export const canEdit = (role: string | null) => role === 'editor' || role === 'admin' || role === 'owner';
export const isAdminRole = (role: string | null) => role === 'admin' || role === 'owner';
