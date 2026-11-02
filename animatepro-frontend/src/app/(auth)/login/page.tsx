'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { AuthCard } from '@/components/AuthCard';
import { Field, Spinner, errMsg } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

function LoginForm() {
  const router = useRouter(); const sp = useSearchParams(); const signIn = useAuth((s) => s.signIn);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [mfaCode, setMfa] = useState('');
  const [needMfa, setNeedMfa] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await api.auth.login({ email, password, mfaCode: needMfa ? mfaCode : undefined });
      await signIn(r.accessToken, r.refreshToken, undefined, r.user);
      router.replace(sp.get('next') || '/dashboard');
    } catch (err) {
      if (err instanceof ApiError && (err.details as any)?.mfaRequired) { setNeedMfa(true); setError('Enter the 6-digit code from your authenticator app.'); }
      else { setError(errMsg(err)); toast.error(errMsg(err)); }
    } finally { setBusy(false); }
  }
  return (
    <AuthCard title="Welcome back" sub="Sign in to pick up where you left off." footer={<><Link href="/forgot-password" className="text-brand-300 hover:underline">Forgot password?</Link><span className="mx-2">·</span>New here? <Link href="/signup" className="text-brand-300 hover:underline">Create an account</Link></>}>
      {sp.get('expired') && <p className="mb-4 rounded-md bg-key-500/10 px-3 py-2 text-sm text-key-400">Your session expired. Sign in again to continue.</p>}
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className="field" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {needMfa && <Field label="Authenticator code"><input className="field tracking-[0.4em]" inputMode="numeric" maxLength={6} required autoFocus value={mfaCode} onChange={(e) => setMfa(e.target.value.replace(/\D/g, ''))} /></Field>}
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}Sign in</button>
      </form>
    </AuthCard>
  );
}
export default function Page() { return <Suspense><LoginForm /></Suspense>; }
