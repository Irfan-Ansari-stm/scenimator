'use client';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Logo } from '@/components/Logo';
import { PageLoader } from '@/components/ui';
import { api } from '@/lib/api';
import { money, limitLabel } from '@/lib/utils';

export default function Pricing() {
  const { data, isLoading, error } = useQuery({ queryKey: ['plans'], queryFn: api.billing.plans });
  return (
    <main className="mx-auto max-w-6xl px-6 pb-20">
      <header className="flex items-center justify-between py-5"><Logo /><Link href="/signup" className="btn-primary">Start free</Link></header>
      <h1 className="mt-10 font-display text-4xl font-bold tracking-tight">Pricing that grows with your output</h1><p className="mt-2 text-mist-500">Start free. Upgrade when you need more AI generations, export time or seats.</p>
      {isLoading ? <PageLoader /> : error ? <p className="mt-8 text-bad">{(error as Error).message}</p> : (
        <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{data?.map((p) => (
          <div key={p.id} className="panel flex flex-col p-6"><h2 className="font-display text-xl font-semibold">{p.display_name}</h2><p className="mt-2 font-display text-3xl font-bold">{money(p.monthly_price_cents, p.currency)}{!!p.monthly_price_cents && <span className="text-sm font-normal text-mist-500"> /mo</span>}</p>
            <ul className="my-5 flex-1 space-y-2 text-sm">{[`${limitLabel(p.ai_generation_limit)} AI generations / month`, `${limitLabel(p.export_minutes_limit)} export minutes / month`, `${p.storage_limit_mb == null ? 'Unlimited' : p.storage_limit_mb >= 1024 ? p.storage_limit_mb / 1024 + ' GB' : p.storage_limit_mb + ' MB'} storage`, p.seat_limit == null ? 'Unlimited seats' : `${p.seat_limit} seat${p.seat_limit > 1 ? 's' : ''}`].map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" />{f}</li>)}</ul>
            {p.key === 'enterprise' ? <a href="mailto:sales@animatepro.example" className="btn-ghost">Contact sales</a> : <Link href="/signup" className="btn-primary">Get {p.display_name}</Link>}</div>))}</div>)}
    </main>
  );
}
