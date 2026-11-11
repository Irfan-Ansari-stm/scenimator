'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  ChevronDown, 
  LayoutDashboard, 
  LogOut, 
  Settings, 
  ShieldCheck, 
  User as UserIcon,
  Sun,
  Moon 
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { session } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useTheme } from '@/lib/theme';

export function HeaderProfile() {
  const { user, orgs, orgId, signOut, setOrg } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside or escape key
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const currentOrg = orgs.find((o) => o.id === orgId);
  const initials = (user.displayName || user.email || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'U';

  const canAccessAdmin = Boolean(
    user.isSuperAdmin ||
    user.isPlatformAdmin ||
    user.roles?.some((r) => ['super_admin', 'admin', 'manager'].includes(r)) ||
    user.permissions?.includes('dashboard.read') ||
    user.permissions?.includes('*') ||
    session.adminToken
  );

  async function handleLogout() {
    setOpen(false);
    try {
      await signOut();
      toast.success('Signed out successfully');
      router.replace('/login');
    } catch {
      router.replace('/login');
    }
  }

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          'flex items-center gap-2 rounded-full border border-ink-700 bg-ink-800/80 p-1.5 pr-2.5 text-sm transition-colors hover:border-ink-600 hover:bg-ink-700/80 focus:outline-none focus:ring-2 focus:ring-brand-500/50',
          open && 'border-brand-500 bg-ink-700/80'
        )}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="User profile menu"
      >
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.displayName || 'Avatar'}
            className="h-7 w-7 rounded-full object-cover border border-ink-600"
            onError={(e) => {
              // Fallback to initials if image link breaks
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        ) : (
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-indigo-700 text-xs font-bold text-white shadow-inner">
            {initials}
          </div>
        )}

        <span className="hidden max-w-[120px] truncate text-xs font-medium text-white sm:inline-block">
          {user.displayName || user.email}
        </span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-mist-400 transition-transform duration-150', open && 'rotate-180 text-white')} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-ink-600 bg-ink-900 p-2 shadow-2xl backdrop-blur-md transition-all animate-in fade-in-50 zoom-in-95"
        >
          {/* Header Card: User Information */}
          <div className="flex items-start gap-3 rounded-lg bg-ink-800/60 p-2.5">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                className="h-10 w-10 shrink-0 rounded-full object-cover border border-ink-600"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-indigo-700 text-sm font-bold text-white shadow">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="truncate font-semibold text-sm text-mist-100" title={user.displayName}>
                  {user.displayName}
                </span>
                {user.isSuperAdmin ? (
                  <span className="rounded bg-brand-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-brand-500 dark:text-brand-300">
                    Super Admin
                  </span>
                ) : user.roles?.[0] ? (
                  <span className="rounded bg-ink-700 px-1.5 py-0.5 text-[10px] font-mono text-mist-300">
                    {user.roles[0]}
                  </span>
                ) : null}
              </div>
              <span className="block truncate text-xs text-mist-400" title={user.email}>
                {user.email}
              </span>
              {orgs.length > 1 ? (
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="text-[10px] uppercase font-semibold text-mist-500">Workspace:</span>
                  <select
                    value={orgId || ''}
                    onChange={(e) => {
                      setOrg(e.target.value);
                      router.refresh();
                      window.location.reload();
                    }}
                    className="rounded bg-ink-700 px-1.5 py-0.5 text-[11px] text-mist-100 border border-ink-600 focus:outline-none cursor-pointer max-w-[130px] truncate"
                  >
                    {orgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : currentOrg ? (
                <span className="mt-1 block truncate text-[11px] text-mist-500">
                  Workspace: <span className="text-mist-300">{currentOrg.name}</span>
                </span>
              ) : null}
            </div>
          </div>

          <div className="my-1.5 h-px bg-ink-700/80" />

          {/* Navigation Links */}
          <div className="space-y-0.5">
            <Link
              href="/dashboard"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-mist-200 transition-colors hover:bg-ink-700/80 hover:text-mist-100"
              role="menuitem"
            >
              <LayoutDashboard className="h-4 w-4 text-mist-400" />
              <span>Dashboard</span>
            </Link>

            <Link
              href="/account/profile"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-mist-200 transition-colors hover:bg-ink-700/80 hover:text-mist-100"
              role="menuitem"
            >
              <UserIcon className="h-4 w-4 text-mist-400" />
              <span>Profile Information</span>
            </Link>

            <Link
              href="/account/security"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-mist-200 transition-colors hover:bg-ink-700/80 hover:text-mist-100"
              role="menuitem"
            >
              <Settings className="h-4 w-4 text-mist-400" />
              <span>Security & 2FA</span>
            </Link>

            {canAccessAdmin && (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-amber-500 dark:text-amber-300 transition-colors hover:bg-amber-500/10"
                role="menuitem"
              >
                <ShieldCheck className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                <span>Admin Portal</span>
              </Link>
            )}

            {/* Quick Theme Switcher */}
            <button
              type="button"
              onClick={() => toggleTheme()}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-mist-200 transition-colors hover:bg-ink-700/80 hover:text-mist-100"
              role="menuitem"
            >
              <div className="flex items-center gap-2.5">
                {theme === 'dark' ? (
                  <Moon className="h-4 w-4 text-brand-300" />
                ) : (
                  <Sun className="h-4 w-4 text-amber-500" />
                )}
                <span>Theme</span>
              </div>
              <span className="text-[10px] text-mist-500 capitalize">{theme} Mode</span>
            </button>
          </div>

          <div className="my-1.5 h-px bg-ink-700/80" />

          {/* Sign Out Action */}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-bad transition-colors hover:bg-bad/10"
            role="menuitem"
          >
            <LogOut className="h-4 w-4 text-bad" />
            <span>Logout</span>
          </button>
        </div>
      )}
    </div>
  );
}

