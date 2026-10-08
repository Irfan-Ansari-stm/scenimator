'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Building2, CreditCard, FolderKanban, Image as ImageIcon, LayoutDashboard, LayoutTemplate, LogOut, Menu, Settings, ShieldCheck, ChevronsUpDown, Plus, X } from 'lucide-react';
import { Logo } from './Logo';
import { NotificationBell } from './NotificationBell';
import { Modal, PageLoader, Field, Spinner, errMsg } from './ui';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const NAV = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/templates', label: 'Templates', icon: LayoutTemplate },
  { href: '/assets', label: 'Assets', icon: ImageIcon },
  { href: '/notifications', label: 'Notifications', icon: Bell },
  { href: '/organization', label: 'Workspace', icon: Building2 },
  { href: '/billing', label: 'Plan & billing', icon: CreditCard },
  { href: '/settings', label: 'Account', icon: Settings },
  { href: '/admin', label: 'Admin', icon: ShieldCheck },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, ready, orgs, orgId, setOrg, signOut, reloadOrgs } = useAuth();
  const router = useRouter(); const path = usePathname();
  const [menu, setMenu] = useState(false); const [orgOpen, setOrgOpen] = useState(false); const [newOrg, setNewOrg] = useState(false); const [name, setName] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (ready && !user) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [ready, user, router, path]);
  useEffect(() => setMenu(false), [path]);
  if (!ready || !user) return <div className="min-h-screen"><PageLoader /></div>;
  const current = orgs.find((o) => o.id === orgId);

  async function createOrg(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { const o = await api.orgs.create({ name }); await reloadOrgs(); setOrg(o.id); setNewOrg(false); setName(''); toast.success('Workspace created'); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }
  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-4 py-4"><Logo href="/dashboard" /></div>
      <div className="relative px-3">
        <button onClick={() => setOrgOpen(!orgOpen)} className="flex w-full items-center justify-between rounded-lg border border-ink-600 bg-ink-800 px-3 py-2 text-left text-sm">
          <span className="truncate"><span className="block text-xs text-mist-500">Workspace</span>{current?.name ?? 'No workspace'}</span><ChevronsUpDown className="h-4 w-4 text-mist-500" />
        </button>
        {orgOpen && (
          <div className="absolute left-3 right-3 z-30 mt-1 rounded-lg border border-ink-600 bg-ink-900 p-1 shadow-xl">
            {orgs.map((o) => <button key={o.id} onClick={() => { setOrg(o.id); setOrgOpen(false); router.refresh(); window.location.reload(); }} className={cn('flex w-full items-center justify-between rounded px-2 py-1.5 text-sm hover:bg-ink-700', o.id === orgId && 'text-brand-300')}>{o.name}<span className="text-xs text-mist-700">{o.role}</span></button>)}
            <button onClick={() => { setNewOrg(true); setOrgOpen(false); }} className="mt-1 flex w-full items-center gap-2 rounded border-t border-ink-700 px-2 py-1.5 text-sm text-mist-300 hover:bg-ink-700"><Plus className="h-4 w-4" />New workspace</button>
          </div>
        )}
      </div>
      <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = path === href || path.startsWith(href + '/');
          return <Link key={href} href={href} className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium', active ? 'bg-brand-500/15 text-white' : 'text-mist-300 hover:bg-ink-700')}><Icon className={cn('h-4 w-4', active && 'text-brand-300')} />{label}</Link>;
        })}
      </nav>
      <div className="border-t border-ink-700 p-3">
        <div className="mb-2 truncate px-2 text-sm"><span className="block font-semibold">{user.displayName}</span><span className="text-xs text-mist-500">{user.email}</span></div>
        <button onClick={async () => { await signOut(); router.replace('/login'); }} className="btn-ghost w-full"><LogOut className="h-4 w-4" />Sign out</button>
      </div>
    </div>
  );
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      <aside className="sticky top-0 hidden h-screen border-r border-ink-700 bg-ink-900 lg:block">{sidebar}</aside>
      {menu && <div className="fixed inset-0 z-50 lg:hidden"><div className="absolute inset-0 bg-black/60" onClick={() => setMenu(false)} /><aside className="absolute inset-y-0 left-0 w-64 bg-ink-900">{sidebar}<button className="absolute right-2 top-3 p-1" onClick={() => setMenu(false)} aria-label="Close menu"><X className="h-5 w-5" /></button></aside></div>}
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-ink-700 bg-ink-950/90 px-4 backdrop-blur lg:justify-end">
          <button className="rounded p-2 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <NotificationBell />
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">{children}</main>
      </div>
      <Modal open={newOrg} onClose={() => setNewOrg(false)} title="New workspace">
        <form onSubmit={createOrg} className="space-y-4"><Field label="Workspace name"><input className="field" required maxLength={120} autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field><button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}Create workspace</button></form>
      </Modal>
    </div>
  );
}
