'use client';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Empty, Field, PageHeader, PageLoader, Tabs, statusTone, errMsg } from '@/components/ui';
import { api, ApiError, session } from '@/lib/api';
import { fmtDateTime } from '@/lib/utils';

type Tab = 'dashboard' | 'moderation' | 'flags' | 'audit';
export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('dashboard'); const [token, setToken] = useState(session.adminToken || ''); const [, force] = useState(0);
  const probe = useQuery({ queryKey: ['admin', 'probe', force], queryFn: api.admin.dashboard, retry: false });
  const denied = probe.error instanceof ApiError && (probe.error.status === 403 || probe.error.status === 401);
  return (
    <>
      <PageHeader title="Platform admin" sub="Cross-tenant tools for platform operators." />
      {denied ? (
        <div className="panel max-w-lg space-y-3 p-5"><h2 className="font-display text-lg font-semibold">Admin access required</h2><p className="text-sm text-mist-500">Your account isn't a platform admin. For local development you can paste the backend's <code>ADMIN_BOOTSTRAP_TOKEN</code>.</p>
          <Field label="Admin token"><input className="field" type="password" value={token} onChange={(e) => setToken(e.target.value)} /></Field><button className="btn-primary" onClick={() => { session.setAdminToken(token || null); force((n) => n + 1); }}>Use token</button></div>
      ) : probe.isLoading ? <PageLoader /> : (
        <>
          <Tabs tabs={[{ id: 'dashboard', label: 'Overview' }, { id: 'moderation', label: 'Moderation' }, { id: 'flags', label: 'Feature flags' }, { id: 'audit', label: 'Audit log' }]} value={tab} onChange={setTab} />
          {tab === 'dashboard' && <Overview d={probe.data} />}{tab === 'moderation' && <Moderation />}{tab === 'flags' && <Flags />}{tab === 'audit' && <Audit />}
        </>
      )}
    </>
  );
}

function Overview({ d }: { d: any }) {
  const stats = [['Users', d.totalUsers], ['Workspaces', d.totalOrganizations], ['Projects', d.totalProjects], ['AI generations today', d.aiGenerationsToday]];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{stats.map(([l, v]) => <div key={l} className="panel p-5"><p className="text-sm text-mist-500">{l}</p><p className="mt-1 font-display text-3xl font-bold">{Number(v).toLocaleString()}</p></div>)}</div>
      <section className="panel p-5"><h2 className="mb-3 font-display text-lg font-semibold">Newest workspaces</h2><table className="w-full text-left text-sm"><thead className="text-xs text-mist-500"><tr><th className="py-1">Name</th><th>Plan</th><th>Members</th></tr></thead><tbody>{d.recentOrganizations?.map((o: any) => <tr key={o.id} className="border-t border-ink-800"><td className="py-2">{o.name}</td><td><Badge tone="brand">{o.plan || '—'}</Badge></td><td>{o.member_count}</td></tr>)}</tbody></table></section>
    </div>
  );
}

function Moderation() {
  const qc = useQueryClient(); const [status, setStatus] = useState('pending'); const [f, setF] = useState({ targetType: 'asset' as 'asset' | 'template', targetId: '', reason: '' }); const [notes, setNotes] = useState<Record<string, string>>({});
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'mod', status], queryFn: () => api.admin.moderation(status) }); const inv = () => qc.invalidateQueries({ queryKey: ['admin', 'mod'] });
  const review = useMutation({ mutationFn: (v: { id: string; status: 'approved' | 'rejected' }) => api.admin.review(v.id, { status: v.status, reviewNotes: notes[v.id] }), onSuccess: () => { toast.success('Decision saved'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const flag = useMutation({ mutationFn: () => api.admin.flagContent(f), onSuccess: () => { toast.success('Flag created'); setF({ ...f, targetId: '', reason: '' }); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section>
        <div className="mb-3 flex gap-1">{['pending', 'approved', 'rejected'].map((s) => <button key={s} onClick={() => setStatus(s)} className={`rounded-full border px-3 py-1 text-sm capitalize ${status === s ? 'border-brand-400 bg-brand-500/15' : 'border-ink-600'}`}>{s}</button>)}</div>
        {isLoading ? <PageLoader /> : !data?.length ? <Empty title={`No ${status} flags`} /> : <ul className="space-y-3">{data.map((m) => <li key={m.id} className="panel space-y-2 p-4"><div className="flex items-center justify-between"><p className="text-sm"><Badge>{m.target_type}</Badge> <code className="ml-1 text-xs text-mist-500">{m.target_id}</code></p><Badge tone={statusTone(m.status)}>{m.status}</Badge></div><p className="text-sm">{m.reason}</p>{m.status === 'pending' ? <div className="flex gap-2"><input className="field-sm flex-1" placeholder="Review notes (optional)" value={notes[m.id] || ''} onChange={(e) => setNotes({ ...notes, [m.id]: e.target.value })} /><button className="btn-primary !py-1" onClick={() => review.mutate({ id: m.id, status: 'approved' })}>Approve</button><button className="btn-danger !py-1" onClick={() => review.mutate({ id: m.id, status: 'rejected' })}>Reject</button></div> : m.review_notes && <p className="text-xs text-mist-500">Notes: {m.review_notes}</p>}</li>)}</ul>}
      </section>
      <aside className="panel h-fit space-y-3 p-4"><h3 className="font-display font-semibold">Flag content</h3>
        <Field label="Type"><select className="field" value={f.targetType} onChange={(e) => setF({ ...f, targetType: e.target.value as any })}><option value="asset">Asset</option><option value="template">Template</option></select></Field>
        <Field label="Target ID"><input className="field" placeholder="UUID" value={f.targetId} onChange={(e) => setF({ ...f, targetId: e.target.value })} /></Field>
        <Field label="Reason"><textarea className="field" rows={3} maxLength={500} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={!f.targetId || !f.reason || flag.isPending} onClick={() => flag.mutate()}>Create flag</button></aside>
    </div>
  );
}

function Flags() {
  const qc = useQueryClient(); const [f, setF] = useState({ key: '', description: '', environment: 'production', isEnabled: false, rolloutPercentage: 0 });
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'flags'], queryFn: api.admin.flags }); const inv = () => qc.invalidateQueries({ queryKey: ['admin', 'flags'] });
  const save = useMutation({ mutationFn: () => api.admin.saveFlag(f), onSuccess: () => { toast.success('Flag saved'); setF({ ...f, key: '', description: '' }); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const upd = useMutation({ mutationFn: (v: { id: string; isEnabled?: boolean; rolloutPercentage?: number }) => api.admin.updateFlag(v.id, v), onSuccess: inv, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: (id: string) => api.admin.deleteFlag(id), onSuccess: () => { toast.success('Flag deleted'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <section>{isLoading ? <PageLoader /> : !data?.length ? <Empty title="No feature flags" /> : <div className="panel overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-ink-700 text-xs text-mist-500"><tr><th className="px-4 py-2">Key</th><th>Env</th><th>On</th><th>Rollout</th><th /></tr></thead><tbody>{data.map((fl) => <tr key={fl.id} className="border-b border-ink-800 last:border-0"><td className="px-4 py-2.5"><p className="font-medium">{fl.key}</p><p className="text-xs text-mist-500">{fl.description}</p></td><td><Badge>{fl.environment}</Badge></td><td><input type="checkbox" className="accent-brand-500" checked={fl.is_enabled} onChange={(e) => upd.mutate({ id: fl.id, isEnabled: e.target.checked })} aria-label={`Enable ${fl.key}`} /></td><td><input type="number" min={0} max={100} className="field-sm w-16" defaultValue={fl.rollout_percentage} onBlur={(e) => +e.target.value !== fl.rollout_percentage && upd.mutate({ id: fl.id, rolloutPercentage: Math.min(100, Math.max(0, +e.target.value)) })} />%</td><td className="pr-3 text-right"><button className="p-1.5 text-bad" aria-label="Delete flag" onClick={() => confirm(`Delete ${fl.key}?`) && del.mutate(fl.id)}><Trash2 className="h-4 w-4" /></button></td></tr>)}</tbody></table></div>}</section>
      <aside className="panel h-fit space-y-3 p-4"><h3 className="font-display font-semibold">Create or update flag</h3>
        <Field label="Key"><input className="field" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></Field>
        <Field label="Description"><input className="field" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Environment"><select className="field" value={f.environment} onChange={(e) => setF({ ...f, environment: e.target.value })}>{['development', 'staging', 'production'].map((x) => <option key={x}>{x}</option>)}</select></Field>
        <Field label={`Rollout ${f.rolloutPercentage}%`}><input type="range" className="w-full" min={0} max={100} value={f.rolloutPercentage} onChange={(e) => setF({ ...f, rolloutPercentage: +e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-500" checked={f.isEnabled} onChange={(e) => setF({ ...f, isEnabled: e.target.checked })} />Enabled</label>
        <button className="btn-primary w-full" disabled={!f.key || save.isPending} onClick={() => save.mutate()}>Save flag</button></aside>
    </div>
  );
}

function Audit() {
  const [action, setAction] = useState(''); const [orgId, setOrgId] = useState(''); const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'audit', action, orgId, page], queryFn: () => api.admin.audit({ action: action || undefined, orgId: orgId || undefined, limit: 50, page }) });
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-3"><input className="field w-64" placeholder="Filter by action (e.g. subscription.plan_changed)" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} /><input className="field w-80" placeholder="Filter by workspace ID" value={orgId} onChange={(e) => { setOrgId(e.target.value); setPage(1); }} /></div>
      {isLoading ? <PageLoader /> : !data?.length ? <Empty title="No audit entries" /> : <><div className="panel overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-ink-700 text-xs text-mist-500"><tr><th className="px-4 py-2">When</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>{data.map((l) => <tr key={l.id} className="border-b border-ink-800 align-top last:border-0"><td className="whitespace-nowrap px-4 py-2 text-mist-500">{fmtDateTime(l.created_at)}</td><td className="font-medium">{l.action}</td><td className="text-xs text-mist-500">{l.target_type}{l.target_id && <><br />{l.target_id}</>}</td><td><code className="text-xs text-mist-500">{l.metadata ? JSON.stringify(l.metadata) : ''}</code></td></tr>)}</tbody></table></div><div className="mt-4 flex justify-center gap-2"><button className="btn-ghost" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-ghost" disabled={data.length < 50} onClick={() => setPage(page + 1)}>Next</button></div></>}
    </>
  );
}
