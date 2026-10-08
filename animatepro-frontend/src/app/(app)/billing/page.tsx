'use client';
import { Check } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Meter, PageHeader, PageLoader, Spinner, statusTone, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn, fmtDate, limitLabel, money } from '@/lib/utils';
import type { Plan } from '@/lib/types';

function planFeatures(p: Plan) {
  return [`${limitLabel(p.ai_generation_limit)} AI generations / month`, `${limitLabel(p.export_minutes_limit)} export minutes / month`, `${p.storage_limit_mb == null ? 'Unlimited' : p.storage_limit_mb >= 1024 ? `${p.storage_limit_mb / 1024} GB` : `${p.storage_limit_mb} MB`} storage`, p.seat_limit == null ? 'Unlimited seats' : `${p.seat_limit} seat${p.seat_limit > 1 ? 's' : ''}`];
}

export default function BillingPage() {
  const { orgId, role } = useAuth(); const qc = useQueryClient(); const isOwner = role() === 'owner';
  const plans = useQuery({ queryKey: ['plans'], queryFn: api.billing.plans });
  const sub = useQuery({ queryKey: ['sub', orgId], queryFn: () => api.billing.subscription(orgId!), enabled: !!orgId });
  const usage = useQuery({ queryKey: ['usage', orgId], queryFn: () => api.billing.usage(orgId!), enabled: !!orgId });
  const invoices = useQuery({ queryKey: ['invoices', orgId], queryFn: () => api.billing.invoices(orgId!), enabled: !!orgId });
  const change = useMutation({ mutationFn: (k: string) => api.billing.changePlan(orgId!, k), onSuccess: () => { toast.success('Plan updated'); ['sub', 'usage', 'invoices'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); }, onError: (e) => toast.error(errMsg(e)) });
  if (plans.isLoading || sub.isLoading) return <PageLoader />;
  return (
    <>
      <PageHeader title="Plan & billing" sub={sub.data ? `Current plan: ${sub.data.plan_name} · renews ${fmtDate(sub.data.current_period_end)}` : undefined} />
      {!isOwner && <p className="mb-5 rounded-md bg-ink-800 px-4 py-2.5 text-sm text-mist-300">Only workspace owners can change the plan.</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {plans.data?.map((p) => {
          const current = sub.data?.plan_key === p.key;
          return (
            <div key={p.id} className={cn('panel flex flex-col p-5', current && 'border-brand-400')}>
              <div className="flex items-center justify-between"><h3 className="font-display text-xl font-semibold">{p.display_name}</h3>{current && <Badge tone="brand">Current</Badge>}</div>
              <p className="mt-2 font-display text-3xl font-bold">{money(p.monthly_price_cents, p.currency)}{!!p.monthly_price_cents && <span className="text-sm font-normal text-mist-500"> /mo</span>}</p>
              <ul className="my-4 flex-1 space-y-2 text-sm">{planFeatures(p).map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" />{f}</li>)}</ul>
              {p.key === 'enterprise' ? <a className="btn-ghost" href="mailto:sales@animatepro.example">Contact sales</a> : <button className={current ? 'btn-ghost' : 'btn-primary'} disabled={current || !isOwner || change.isPending} onClick={() => confirm(`Switch to ${p.display_name}?`) && change.mutate(p.key)}>{change.isPending && change.variables === p.key && <Spinner />}{current ? 'Your plan' : 'Switch to ' + p.display_name}</button>}
            </div>
          );
        })}
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="panel space-y-4 p-5"><h2 className="font-display text-lg font-semibold">Usage this cycle</h2>
          {usage.data ? <><Meter label="AI generations" used={usage.data.ai_generations_used} limit={usage.data.ai_generation_limit} /><Meter label="Export minutes" used={usage.data.export_minutes_used} limit={usage.data.export_minutes_limit} /><Meter label="Storage" used={usage.data.storage_mb_used} limit={usage.data.storage_limit_mb} unit=" MB" /><p className="text-xs text-mist-700">{fmtDate(usage.data.current_period_start)} – {fmtDate(usage.data.current_period_end)}</p></> : <PageLoader />}
        </section>
        <section className="panel p-5"><h2 className="mb-3 font-display text-lg font-semibold">Invoices</h2>
          {!invoices.data?.length ? <p className="text-sm text-mist-500">No invoices yet. Paid plan changes will appear here.</p> : <table className="w-full text-left text-sm"><thead className="text-xs text-mist-500"><tr><th className="py-1">Issued</th><th>Amount</th><th>Status</th></tr></thead><tbody>{invoices.data.map((i) => <tr key={i.id} className="border-t border-ink-800"><td className="py-2">{fmtDate(i.issued_at)}</td><td>{money(i.amount_due_cents, i.currency)}</td><td><Badge tone={statusTone(i.status)}>{i.status}</Badge></td></tr>)}</tbody></table>}
        </section>
      </div>
    </>
  );
}
