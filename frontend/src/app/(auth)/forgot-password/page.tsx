'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AuthCard } from '@/components/AuthCard';
import { Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';

export default function ForgotPage() {
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState<{ resetToken?: string } | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try { setDone(await api.auth.forgot(email)); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  }
  return (
    <AuthCard title="Reset your password" sub="We'll email you a link to choose a new one." footer={<Link href="/login" className="text-brand-300 hover:underline">Back to sign in</Link>}>
      {done ? (
        <div className="space-y-3 text-sm">
          <p className="rounded-md bg-ok/10 px-3 py-2 text-ok">If an account exists for {email}, a reset link is on its way.</p>
          {done.resetToken && <p className="text-mist-500">Dev mode token returned by the API: <Link className="text-brand-300 underline" href={`/reset-password?token=${done.resetToken}`}>open reset page</Link></p>}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email"><input className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />}Send reset link</button>
        </form>
      )}
    </AuthCard>
  );
}
