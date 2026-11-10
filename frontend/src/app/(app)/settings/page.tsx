'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Field, PageHeader, PageLoader, Spinner, Tabs, errMsg } from '@/components/ui';
import { api, session } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { NOTIF_DESC, NOTIF_LABEL } from '@/lib/notif';
import { useTheme } from '@/lib/theme';
import { Sun, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';

function SettingsContent() {
  const sp = useSearchParams();
  const tabParam = sp?.get('tab');
  const [tab, setTab] = useState<'profile' | 'appearance' | 'security' | 'notifications'>(
    tabParam === 'appearance' || tabParam === 'security' || tabParam === 'notifications' ? tabParam : 'profile'
  );

  useEffect(() => {
    if (tabParam === 'profile' || tabParam === 'appearance' || tabParam === 'security' || tabParam === 'notifications') {
      setTab(tabParam);
    }
  }, [tabParam]);

  return (
    <>
      <PageHeader title="Account & Profile Settings" />
      <Tabs
        tabs={[
          { id: 'profile', label: 'Profile' },
          { id: 'appearance', label: 'Appearance' },
          { id: 'security', label: 'Security' },
          { id: 'notifications', label: 'Notifications' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'profile' && <Profile />}
      {tab === 'appearance' && <Appearance />}
      {tab === 'security' && <Security />}
      {tab === 'notifications' && <Prefs />}
    </>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SettingsContent />
    </Suspense>
  );
}

function Profile() {
  const { user, setUser, signOut } = useAuth(); const router = useRouter();
  const [name, setName] = useState(user?.displayName || ''); const [avatar, setAvatar] = useState(user?.avatarUrl || '');
  const save = useMutation({ mutationFn: () => api.users.update({ displayName: name, avatarUrl: avatar || null }), onSuccess: (u) => { setUser({ ...user!, ...u }); toast.success('Profile saved'); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: api.users.remove, onSuccess: async () => { await signOut(); router.replace('/'); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="max-w-lg space-y-6">
      <div className="panel space-y-4 p-5">
        <Field label="Email"><input className="field opacity-60" disabled value={user?.email} /></Field>
        <p>{user?.emailVerified ? <Badge tone="ok">Email verified</Badge> : <Badge tone="key">Email not verified</Badge>}</p>
        <Field label="Display name"><input className="field" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Avatar URL"><input className="field" type="url" placeholder="https://…" value={avatar} onChange={(e) => setAvatar(e.target.value)} /></Field>
        <button className="btn-primary" disabled={save.isPending || !name} onClick={() => save.mutate()}>{save.isPending && <Spinner />}Save changes</button>
      </div>
      <div className="panel border-bad/30 p-5">
        <h3 className="font-display font-semibold text-bad">Delete account</h3>
        <p className="mt-1 text-sm text-mist-500">Your account is deactivated and you'll be signed out immediately.</p>
        <button className="btn-danger mt-3" onClick={() => confirm('Delete your account? This signs you out and deactivates it.') && del.mutate()}>Delete my account</button>
      </div>
    </div>
  );
}

function Security() {
  const [enroll, setEnroll] = useState<{ secret: string; otpauthUrl: string } | null>(null); const [code, setCode] = useState(''); const [codes, setCodes] = useState<string[] | null>(null);
  const start = useMutation({ mutationFn: api.auth.mfaStart, onSuccess: setEnroll, onError: (e) => toast.error(errMsg(e)) });
  const verify = useMutation({ mutationFn: () => api.auth.mfaVerify(code), onSuccess: (r) => { setCodes(r.recoveryCodes); setEnroll(null); setCode(''); toast.success('Two-factor authentication is on'); }, onError: (e) => toast.error(errMsg(e)) });
  const disable = useMutation({ mutationFn: api.auth.mfaDisable, onSuccess: () => { setCodes(null); toast.success('Two-factor authentication turned off'); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="panel max-w-lg space-y-4 p-5">
      <h3 className="font-display text-lg font-semibold">Two-factor authentication</h3>
      <p className="text-sm text-mist-500">Use an authenticator app (1Password, Authy, Google Authenticator) to add a 6-digit code to sign-in.</p>
      {!enroll && !codes && <div className="flex gap-2"><button className="btn-primary" onClick={() => start.mutate()} disabled={start.isPending}>{start.isPending && <Spinner />}Set up authenticator</button><button className="btn-ghost" onClick={() => confirm('Turn off two-factor authentication?') && disable.mutate()}>Turn off</button></div>}
      {enroll && (
        <div className="space-y-3">
          <p className="text-sm">Add this key in your authenticator app, then enter the code it shows.</p>
          <code className="block break-all rounded-md bg-ink-800 p-3 text-sm">{enroll.secret}</code>
          <a className="text-sm text-brand-300 underline" href={enroll.otpauthUrl}>Open in authenticator app</a>
          <Field label="6-digit code"><input className="field tracking-[0.4em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></Field>
          <button className="btn-primary" disabled={code.length !== 6 || verify.isPending} onClick={() => verify.mutate()}>Verify & enable</button>
        </div>
      )}
      {codes && (
        <div className="space-y-2"><p className="text-sm font-medium text-key-400">Save these recovery codes now. They are shown only once.</p><pre className="rounded-md bg-ink-800 p-3 text-sm">{codes.join('\n')}</pre><button className="btn-ghost" onClick={() => { navigator.clipboard.writeText(codes.join('\n')); toast.success('Copied'); }}>Copy codes</button></div>
      )}
    </div>
  );
}

function Prefs() {
  const qc = useQueryClient(); const { data, isLoading } = useQuery({ queryKey: ['notif-prefs'], queryFn: api.notifications.prefs });
  const set = useMutation({ mutationFn: (v: { t: string; on: boolean }) => api.notifications.setPref(v.t, v.on), onSuccess: () => qc.invalidateQueries({ queryKey: ['notif-prefs'] }), onError: (e) => toast.error(errMsg(e)) });
  if (isLoading) return <PageLoader />;
  return (
    <ul className="panel max-w-xl divide-y divide-ink-700">
      {data?.map((p) => (
        <li key={p.notificationType} className="flex items-center justify-between gap-4 px-4 py-3">
          <div><p className="text-sm font-medium">{NOTIF_LABEL[p.notificationType] || p.notificationType}</p><p className="text-xs text-mist-500">{NOTIF_DESC[p.notificationType]}</p></div>
          <input type="checkbox" className="h-5 w-5 accent-brand-500" checked={p.isEnabled} onChange={(e) => set.mutate({ t: p.notificationType, on: e.target.checked })} aria-label={NOTIF_LABEL[p.notificationType]} />
        </li>
      ))}
    </ul>
  );
}

function Appearance() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="panel max-w-lg space-y-5 p-5">
      <div>
        <h3 className="font-display text-lg font-semibold text-mist-100">Theme Preference</h3>
        <p className="mt-1 text-sm text-mist-500">
          Choose how AnimatePro looks to you. Light Mode is the default theme for all new sessions.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Light Mode Selection */}
        <button
          type="button"
          onClick={() => setTheme('light')}
          className={cn(
            'flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-all',
            theme === 'light'
              ? 'border-brand-500 bg-brand-500/10 ring-2 ring-brand-500/30'
              : 'border-ink-600 bg-ink-800 hover:border-ink-500'
          )}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
            <Sun className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-mist-100">Light Mode</span>
              {theme === 'light' && <Badge tone="brand">Active</Badge>}
            </div>
            <p className="mt-1 text-xs text-mist-500">Clean, bright interface with crisp contrast.</p>
          </div>
        </button>

        {/* Dark Mode Selection */}
        <button
          type="button"
          onClick={() => setTheme('dark')}
          className={cn(
            'flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-all',
            theme === 'dark'
              ? 'border-brand-500 bg-brand-500/10 ring-2 ring-brand-500/30'
              : 'border-ink-600 bg-ink-800 hover:border-ink-500'
          )}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-500/15 text-brand-400">
            <Moon className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-mist-100">Dark Mode</span>
              {theme === 'dark' && <Badge tone="brand">Active</Badge>}
            </div>
            <p className="mt-1 text-xs text-mist-500">Sleek dark theme optimized for low-light animation sessions.</p>
          </div>
        </button>
      </div>
    </div>
  );
}
