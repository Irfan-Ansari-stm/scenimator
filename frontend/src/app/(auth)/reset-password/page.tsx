'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { AuthCard } from '@/components/AuthCard';
import { Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';

function Form() {
  const sp = useSearchParams(); const router = useRouter();
  const [token, setToken] = useState(sp.get('token') || ''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { await api.auth.reset(token, pw); toast.success('Password updated. Sign in with your new password.'); router.replace('/login'); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }
  return (
    <AuthCard title="Choose a new password" footer={<Link href="/login" className="text-brand-300 hover:underline">Back to sign in</Link>}>
      <form onSubmit={submit} className="space-y-4">
        {!sp.get('token') && <Field label="Reset token"><input className="field" required value={token} onChange={(e) => setToken(e.target.value)} /></Field>}
        <Field label="New password" hint="At least 8 characters."><input className="field" type="password" minLength={8} maxLength={128} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}Update password</button>
      </form>
    </AuthCard>
  );
}
export default function Page() { return <Suspense><Form /></Suspense>; }
