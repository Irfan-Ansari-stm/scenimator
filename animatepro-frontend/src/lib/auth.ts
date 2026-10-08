'use client';
import { create } from 'zustand';
import { api, session } from './api';
import type { Org, User } from './types';

interface AuthState {
  user: User | null; orgs: Org[]; orgId: string | null; ready: boolean;
  bootstrap: () => Promise<void>;
  signIn: (access: string, refresh: string, preferredOrg?: string) => Promise<void>;
  signOut: () => Promise<void>;
  setOrg: (id: string) => void;
  reloadOrgs: () => Promise<void>;
  setUser: (u: User) => void;
  role: () => string | null;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null, orgs: [], orgId: null, ready: false,
  async bootstrap() {
    if (!session.access && !session.refresh) return set({ ready: true, user: null });
    try {
      const [user, orgs] = await Promise.all([api.auth.me(), api.orgs.list()]);
      let orgId = session.orgId;
      if (!orgs.find((o) => o.id === orgId)) orgId = orgs[0]?.id ?? null;
      session.setOrg(orgId);
      set({ user, orgs, orgId, ready: true });
    } catch { set({ user: null, ready: true }); }
  },
  async signIn(access, refresh, preferredOrg) {
    session.setTokens(access, refresh);
    if (preferredOrg) session.setOrg(preferredOrg);
    set({ ready: false });
    await get().bootstrap();
  },
  async signOut() {
    const rt = session.refresh;
    try { if (rt) await api.auth.logout(rt); } catch { /* ignore */ }
    session.clear();
    set({ user: null, orgs: [], orgId: null });
  },
  setOrg(id) { session.setOrg(id); set({ orgId: id }); },
  async reloadOrgs() { const orgs = await api.orgs.list(); set({ orgs }); if (!orgs.find((o) => o.id === get().orgId)) get().setOrg(orgs[0]?.id ?? ''); },
  setUser(u) { set({ user: u }); },
  role() { const { orgs, orgId } = get(); return orgs.find((o) => o.id === orgId)?.role ?? null; },
}));
export const canEdit = (role: string | null) => role === 'editor' || role === 'admin' || role === 'owner';
export const isAdminRole = (role: string | null) => role === 'admin' || role === 'owner';
