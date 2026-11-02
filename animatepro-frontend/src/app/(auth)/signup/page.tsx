'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AuthCard } from '@/components/AuthCard';
import { Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function SignupPage() {
  const router = useRouter(); const signIn = useAuth((s) => s.signIn);
  const [f, setF] = useState({ displayName: '', email: '', password: '', organizationName: '' });
  const [busy, setBusy] = useState(false); const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await api.auth.signup({ ...f, organizationName: f.organizationName || undefined });
      if (r.verificationToken) setVerifyToken(r.verificationToken);
      const l = await api.auth.login({ email: f.email, password: f.password });
      await signIn(l.accessToken, l.refreshToken, undefined, l.user);
      toast.success('Account created. Welcome to AnimatePro!');
      router.replace('/dashboard');
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }
  return (
    <AuthCard title="Start animating" sub="Free Starter plan. No card required." footer={<>Already have an account? <Link href="/login" className="text-brand-300 hover:underline">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Your name"><input className="field" required maxLength={120} value={f.displayName} onChange={set('displayName')} autoComplete="name" /></Field>
        <Field label="Email"><input className="field" type="email" required value={f.email} onChange={set('email')} autoComplete="email" /></Field>
        <Field label="Password" hint="At least 8 characters."><input className="field" type="password" required minLength={8} maxLength={128} value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
        <Field label="Workspace name (optional)"><input className="field" maxLength={120} value={f.organizationName} onChange={set('organizationName')} placeholder="Studio or team name" /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}Create account</button>
        {verifyToken && <p className="text-xs text-mist-500">Dev verification token: <Link className="text-brand-300 underline" href={`/verify-email?token=${verifyToken}`}>verify email</Link></p>}
      </form>
    </AuthCard>
  );
}
