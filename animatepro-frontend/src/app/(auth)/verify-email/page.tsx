'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';

function Verify() {
  const token = useSearchParams().get('token');
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'err'>('idle'); const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!token) return; setState('busy');
    api.auth.verifyEmail(token).then(() => setState('ok')).catch((e) => { setMsg(errMsg(e)); setState('err'); });
  }, [token]);
  return (
    <AuthCard title="Email verification" footer={<Link href="/dashboard" className="text-brand-300 hover:underline">Continue to AnimatePro</Link>}>
      {!token && <p className="text-sm text-mist-500">This link is missing its token. Open the link from your verification email.</p>}
      {state === 'busy' && <p className="flex items-center gap-2 text-sm"><Spinner /> Verifying…</p>}
      {state === 'ok' && <p className="rounded-md bg-ok/10 px-3 py-2 text-sm text-ok">Your email is verified.</p>}
      {state === 'err' && <p role="alert" className="text-sm text-bad">{msg}</p>}
    </AuthCard>
  );
}
export default function Page() { return <Suspense><Verify /></Suspense>; }
