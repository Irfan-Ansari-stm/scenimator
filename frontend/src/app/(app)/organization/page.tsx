'use client';
import { useState, useEffect } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Empty, Field, Modal, PageHeader, PageLoader, Spinner, Tabs, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { isAdminRole, useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime } from '@/lib/utils';
import type { Role } from '@/lib/types';

type Tab = 'general' | 'members' | 'sso' | 'scim' | 'keys' | 'webhooks';
const ROLES: Role[] = ['viewer', 'editor', 'admin', 'owner'];
const EVENTS = ['export.completed', 'ai.generation.completed'];

export default function OrgPage() {
  const { orgId, role } = useAuth();
  const [tab, setTab] = useState<Tab>('general');
  const admin = isAdminRole(role());

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('tab');
      if (q && ['general', 'members', 'sso', 'scim', 'keys', 'webhooks'].includes(q)) {
        setTab(q as Tab);
      } else if (q === 'teams') {
        setTab('members');
      }
    }
  }, []);
  if (!orgId) return <Empty title="No workspace selected" />;
  const tabs: { id: Tab; label: string }[] = [{ id: 'general', label: 'General' }, { id: 'members', label: 'Members' }, ...(admin ? [{ id: 'sso' as Tab, label: 'Single sign-on' }, { id: 'scim' as Tab, label: 'SCIM' }, { id: 'keys' as Tab, label: 'API keys' }, { id: 'webhooks' as Tab, label: 'Webhooks' }] : [])];
  return (
    <>
      <PageHeader title="Workspace" sub={`Your role: ${role() ?? '—'}`} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'general' && <General orgId={orgId} />}{tab === 'members' && <Members orgId={orgId} admin={admin} />}
      {tab === 'sso' && <SSO orgId={orgId} />}{tab === 'scim' && <Scim orgId={orgId} />}{tab === 'keys' && <Keys orgId={orgId} />}{tab === 'webhooks' && <Hooks orgId={orgId} />}
    </>
  );
}

function General({ orgId }: { orgId: string }) {
  const { reloadOrgs, role } = useAuth(); const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['org', orgId], queryFn: () => api.orgs.get(orgId) });
  const [f, setF] = useState<{ name?: string; brandColor?: string; logoUrl?: string; dataResidency?: string }>({});
  const admin = isAdminRole(role());
  const save = useMutation({ mutationFn: () => api.orgs.update(orgId, { ...f, logoUrl: f.logoUrl || undefined }), onSuccess: async () => { toast.success('Workspace updated'); setF({}); await reloadOrgs(); qc.invalidateQueries({ queryKey: ['org', orgId] }); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: () => api.orgs.remove(orgId), onSuccess: async () => { toast.success('Workspace deleted'); await reloadOrgs(); window.location.href = '/dashboard'; }, onError: (e) => toast.error(errMsg(e)) });
  if (isLoading || !data) return <PageLoader />;
  const v = { name: f.name ?? data.name, brandColor: f.brandColor ?? data.brand_color ?? '#6E56FF', logoUrl: f.logoUrl ?? data.logo_url ?? '', dataResidency: f.dataResidency ?? data.data_residency ?? 'us' };
  return (
    <div className="max-w-lg space-y-6">
      <div className="panel space-y-4 p-5">
        <Field label="Workspace name"><input className="field" disabled={!admin} value={v.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Brand color"><input type="color" disabled={!admin} value={v.brandColor} onChange={(e) => setF({ ...f, brandColor: e.target.value.toUpperCase() })} /></Field>
          <Field label="Data residency"><select className="field" disabled={!admin} value={v.dataResidency} onChange={(e) => setF({ ...f, dataResidency: e.target.value })}><option value="us">United States</option><option value="eu">European Union</option><option value="uk">United Kingdom</option></select></Field>
        </div>
        <Field label="Logo URL"><input className="field" type="url" disabled={!admin} value={v.logoUrl} onChange={(e) => setF({ ...f, logoUrl: e.target.value })} placeholder="https://…" /></Field>
        {admin && <button className="btn-primary" disabled={!Object.keys(f).length || save.isPending} onClick={() => save.mutate()}>{save.isPending && <Spinner />}Save changes</button>}
      </div>
      {role() === 'owner' && <div className="panel border-bad/30 p-5"><h3 className="font-display font-semibold text-bad">Delete workspace</h3><p className="mt-1 text-sm text-mist-500">Removes the workspace and everything in it for all members.</p><button className="btn-danger mt-3" onClick={() => confirm(`Delete workspace "${data.name}"? This cannot be undone.`) && del.mutate()}>Delete workspace</button></div>}
    </div>
  );
}

function Members({ orgId, admin }: { orgId: string; admin: boolean }) {
  const qc = useQueryClient(); const { user } = useAuth(); const [open, setOpen] = useState(false); const [email, setEmail] = useState(''); const [role, setRole] = useState<Role>('editor');
  const { data, isLoading } = useQuery({ queryKey: ['members', orgId], queryFn: () => api.orgs.members(orgId) });
  const inv = () => qc.invalidateQueries({ queryKey: ['members', orgId] });
  const invite = useMutation({ mutationFn: () => api.orgs.invite(orgId, { email, role }), onSuccess: () => { toast.success('Member added'); setOpen(false); setEmail(''); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const change = useMutation({ mutationFn: (v: { id: string; role: Role }) => api.orgs.setRole(orgId, v.id, v.role), onSuccess: () => { toast.success('Role updated'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const remove = useMutation({ mutationFn: (id: string) => api.orgs.removeMember(orgId, id), onSuccess: () => { toast.success('Member removed'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <>
      <div className="mb-4 flex justify-between"><p className="text-sm text-mist-500">Seat limits depend on your plan.</p>{admin && <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add member</button>}</div>
      {isLoading ? <PageLoader /> : (
        <div className="panel overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-ink-700 text-xs text-mist-500"><tr><th className="px-4 py-2">Member</th><th>Role</th><th>Joined</th><th /></tr></thead>
          <tbody>{data?.map((m) => (
            <tr key={m.id} className="border-b border-ink-800 last:border-0"><td className="px-4 py-3"><p className="font-medium">{m.display_name}{m.user_id === user?.id && <span className="ml-2 text-xs text-mist-500">(you)</span>}</p><p className="text-xs text-mist-500">{m.email}</p></td>
              <td>{admin ? <select className="field-sm w-28" value={m.role} onChange={(e) => change.mutate({ id: m.id, role: e.target.value as Role })} aria-label={`Role for ${m.display_name}`}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select> : <Badge>{m.role}</Badge>}</td>
              <td className="text-mist-500">{fmtDate(m.joined_at || m.invited_at)}</td>
              <td className="pr-4 text-right">{admin && <button className="p-1.5 text-bad" aria-label="Remove member" onClick={() => confirm(`Remove ${m.display_name}?`) && remove.mutate(m.id)}><Trash2 className="h-4 w-4" /></button>}</td></tr>
          ))}</tbody></table></div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add a member" footer={<><button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={!email || invite.isPending} onClick={() => invite.mutate()}>Add member</button></>}>
        <div className="space-y-4"><p className="text-sm text-mist-500">The person needs an existing AnimatePro account with this email.</p><Field label="Email"><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Field label="Role"><select className="field" value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field></div>
      </Modal>
    </>
  );
}

function Secret({ label, value, onClose }: { label: string; value: string; onClose: () => void }) {
  return <Modal open onClose={onClose} title={label} footer={<button className="btn-primary" onClick={onClose}>Done</button>}><p className="mb-3 text-sm text-key-400">Copy this now. You won't be able to see it again.</p><div className="flex items-center gap-2"><code className="block flex-1 break-all rounded-md bg-ink-800 p-3 text-sm">{value}</code><button className="btn-ghost" onClick={() => { navigator.clipboard.writeText(value); toast.success('Copied'); }} aria-label="Copy"><Copy className="h-4 w-4" /></button></div></Modal>;
}

function SSO({ orgId }: { orgId: string }) {
  const qc = useQueryClient(); const [open, setOpen] = useState(false); const [f, setF] = useState({ provider: 'okta', domain: '', metadataUrl: '', isEnforced: false });
  const { data, isLoading } = useQuery({ queryKey: ['sso', orgId], queryFn: () => api.orgs.sso(orgId) }); const inv = () => qc.invalidateQueries({ queryKey: ['sso', orgId] });
  const create = useMutation({ mutationFn: () => api.orgs.createSso(orgId, { provider: f.provider, domain: f.domain, isEnforced: f.isEnforced, metadata: f.metadataUrl ? { metadataUrl: f.metadataUrl } : {} }), onSuccess: () => { toast.success('SSO connection added'); setOpen(false); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const upd = useMutation({ mutationFn: (v: { id: string; isEnforced: boolean }) => api.orgs.updateSso(orgId, v.id, { isEnforced: v.isEnforced }), onSuccess: inv, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: (id: string) => api.orgs.deleteSso(orgId, id), onSuccess: () => { toast.success('Removed'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <>
      <div className="mb-4 flex justify-between"><p className="text-sm text-mist-500">Let people sign in with your identity provider.</p><button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add connection</button></div>
      {isLoading ? <PageLoader /> : !data?.length ? <Empty title="No SSO connections" body="Connect SAML, OIDC, Okta, Azure AD or Google Workspace." /> : (
        <ul className="panel divide-y divide-ink-700">{data.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3"><div><p className="font-medium capitalize">{s.provider.replace('_', ' ')} <span className="font-normal text-mist-500">· {s.domain}</span></p><p className="text-xs text-mist-500">Added {fmtDate(s.created_at)}</p></div>
            <div className="flex items-center gap-4"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-500" checked={s.is_enforced} onChange={(e) => upd.mutate({ id: s.id, isEnforced: e.target.checked })} />Require SSO</label><button className="p-1.5 text-bad" aria-label="Delete connection" onClick={() => confirm('Remove this SSO connection?') && del.mutate(s.id)}><Trash2 className="h-4 w-4" /></button></div></li>))}</ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add SSO connection" footer={<><button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={f.domain.length < 3 || create.isPending} onClick={() => create.mutate()}>Add connection</button></>}>
        <div className="space-y-4"><Field label="Provider"><select className="field" value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })}>{['saml', 'oidc', 'okta', 'azure_ad', 'google_workspace'].map((p) => <option key={p} value={p}>{p.replace('_', ' ')}</option>)}</select></Field><Field label="Email domain"><input className="field" placeholder="company.com" value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} /></Field><Field label="Metadata URL (optional)"><input className="field" type="url" value={f.metadataUrl} onChange={(e) => setF({ ...f, metadataUrl: e.target.value })} /></Field><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-500" checked={f.isEnforced} onChange={(e) => setF({ ...f, isEnforced: e.target.checked })} />Require SSO for this domain</label></div>
      </Modal>
    </>
  );
}

function Scim({ orgId }: { orgId: string }) {
  const qc = useQueryClient(); const [secret, setSecret] = useState<string | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['scim', orgId], queryFn: () => api.orgs.scim(orgId) }); const inv = () => qc.invalidateQueries({ queryKey: ['scim', orgId] });
  const create = useMutation({ mutationFn: () => api.orgs.createScim(orgId), onSuccess: (t) => { setSecret((t.token as string) || (t as any).rawToken || (t as any).secret || JSON.stringify(t)); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const revoke = useMutation({ mutationFn: (id: string) => api.orgs.revokeScim(orgId, id), onSuccess: () => { toast.success('Token revoked'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <>
      <div className="mb-4 flex justify-between"><p className="text-sm text-mist-500">Bearer tokens for automatic user provisioning from your identity provider.</p><button className="btn-primary" onClick={() => create.mutate()} disabled={create.isPending}><Plus className="h-4 w-4" />Generate token</button></div>
      {isLoading ? <PageLoader /> : !data?.length ? <Empty title="No SCIM tokens" /> : <ul className="panel divide-y divide-ink-700">{data.map((t) => <li key={t.id} className="flex items-center justify-between px-4 py-3 text-sm"><div><p>Token created {fmtDate(t.created_at)}</p><p className="text-xs text-mist-500">Last used {t.last_used_at ? fmtDateTime(t.last_used_at) : 'never'}</p></div>{t.revoked_at ? <Badge tone="bad">Revoked</Badge> : <button className="btn-danger" onClick={() => revoke.mutate(t.id)}>Revoke</button>}</li>)}</ul>}
      {secret && <Secret label="SCIM token" value={secret} onClose={() => setSecret(null)} />}
    </>
  );
}

function Keys({ orgId }: { orgId: string }) {
  const qc = useQueryClient(); const [open, setOpen] = useState(false); const [name, setName] = useState(''); const [scopes, setScopes] = useState('projects:read,projects:write'); const [secret, setSecret] = useState<string | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['keys', orgId], queryFn: () => api.orgs.apiKeys(orgId) }); const inv = () => qc.invalidateQueries({ queryKey: ['keys', orgId] });
  const create = useMutation({ mutationFn: () => api.orgs.createApiKey(orgId, { name, scopes: scopes.split(',').map((s) => s.trim()).filter(Boolean) }), onSuccess: (k) => { setOpen(false); setName(''); setSecret(k.key || (k as any).apiKey || (k as any).rawKey || JSON.stringify(k)); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const revoke = useMutation({ mutationFn: (id: string) => api.orgs.revokeApiKey(orgId, id), onSuccess: () => { toast.success('Key revoked'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <>
      <div className="mb-4 flex justify-between"><p className="text-sm text-mist-500">Keys for server-to-server integrations.</p><button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Create key</button></div>
      {isLoading ? <PageLoader /> : !data?.length ? <Empty title="No API keys" /> : <div className="panel overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-ink-700 text-xs text-mist-500"><tr><th className="px-4 py-2">Name</th><th>Key</th><th>Last used</th><th /></tr></thead><tbody>{data.map((k) => <tr key={k.id} className="border-b border-ink-800 last:border-0"><td className="px-4 py-3 font-medium">{k.name}<p className="text-xs font-normal text-mist-500">{(k.scopes || []).join(', ')}</p></td><td><code className="text-xs">{k.key_prefix}…</code></td><td className="text-mist-500">{k.last_used_at ? fmtDate(k.last_used_at) : 'never'}</td><td className="pr-4 text-right">{k.revoked_at ? <Badge tone="bad">Revoked</Badge> : <button className="btn-danger" onClick={() => confirm('Revoke this key?') && revoke.mutate(k.id)}>Revoke</button>}</td></tr>)}</tbody></table></div>}
      <Modal open={open} onClose={() => setOpen(false)} title="Create API key" footer={<><button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={!name || create.isPending} onClick={() => create.mutate()}>Create key</button></>}>
        <div className="space-y-4"><Field label="Name"><input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="CI pipeline" /></Field><Field label="Scopes" hint="Comma separated"><input className="field" value={scopes} onChange={(e) => setScopes(e.target.value)} /></Field></div>
      </Modal>
      {secret && <Secret label="Your new API key" value={secret} onClose={() => setSecret(null)} />}
    </>
  );
}

function Hooks({ orgId }: { orgId: string }) {
  const qc = useQueryClient(); const [open, setOpen] = useState(false); const [url, setUrl] = useState('https://'); const [events, setEvents] = useState<string[]>(EVENTS); const [secret, setSecret] = useState<string | null>(null); const [viewing, setViewing] = useState<string | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ['hooks', orgId], queryFn: () => api.orgs.webhooks(orgId) }); const inv = () => qc.invalidateQueries({ queryKey: ['hooks', orgId] });
  const create = useMutation({ mutationFn: () => api.orgs.createWebhook(orgId, { url, eventTypes: events }), onSuccess: (w) => { setOpen(false); const s = w.signing_secret || w.secret; if (s) setSecret(s); else toast.success('Webhook added'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const toggle = useMutation({ mutationFn: (v: { id: string; isActive: boolean }) => api.orgs.updateWebhook(orgId, v.id, { isActive: v.isActive }), onSuccess: inv, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: (id: string) => api.orgs.deleteWebhook(orgId, id), onSuccess: () => { toast.success('Webhook deleted'); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const deliveries = useQuery({ queryKey: ['deliveries', viewing], queryFn: () => api.orgs.deliveries(orgId, viewing!), enabled: !!viewing });
  return (
    <>
      <div className="mb-4 flex justify-between"><p className="text-sm text-mist-500">Signed HTTPS callbacks for export and AI events.</p><button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add webhook</button></div>
      {isLoading ? <PageLoader /> : !data?.length ? <Empty title="No webhooks" /> : <ul className="panel divide-y divide-ink-700">{data.map((w) => <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><div className="min-w-0"><p className="truncate font-medium">{w.url}</p><p className="text-xs text-mist-500">{(w.event_types || []).join(', ') || 'all events'}</p></div><div className="flex items-center gap-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-500" checked={w.is_active} onChange={(e) => toggle.mutate({ id: w.id, isActive: e.target.checked })} />Active</label><button className="btn-ghost" onClick={() => setViewing(w.id)}>Deliveries</button><button className="p-1.5 text-bad" aria-label="Delete webhook" onClick={() => confirm('Delete this webhook?') && del.mutate(w.id)}><Trash2 className="h-4 w-4" /></button></div></li>)}</ul>}
      <Modal open={open} onClose={() => setOpen(false)} title="Add webhook" footer={<><button className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={!url.startsWith('https://') || create.isPending} onClick={() => create.mutate()}>Add webhook</button></>}>
        <div className="space-y-4"><Field label="Endpoint URL" hint="Must be HTTPS and publicly reachable."><input className="field" type="url" value={url} onChange={(e) => setUrl(e.target.value)} /></Field><div><span className="label">Events</span>{EVENTS.map((ev) => <label key={ev} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" className="accent-brand-500" checked={events.includes(ev)} onChange={(e) => setEvents(e.target.checked ? [...events, ev] : events.filter((x) => x !== ev))} />{ev}</label>)}</div></div>
      </Modal>
      <Modal open={!!viewing} onClose={() => setViewing(null)} title="Recent deliveries" wide>
        {deliveries.isLoading ? <PageLoader /> : !deliveries.data?.length ? <p className="text-sm text-mist-500">No deliveries yet.</p> : <table className="w-full text-left text-sm"><thead className="text-xs text-mist-500"><tr><th className="py-1">Event</th><th>Status</th><th>HTTP</th><th>When</th></tr></thead><tbody>{deliveries.data.map((d) => <tr key={d.id} className="border-t border-ink-800"><td className="py-2">{d.event_type}</td><td><Badge tone={d.status === 'delivered' || d.status === 'succeeded' ? 'ok' : d.status === 'failed' ? 'bad' : 'key'}>{d.status}</Badge></td><td>{d.response_status ?? '—'}</td><td className="text-mist-500">{fmtDateTime(d.created_at)}</td></tr>)}</tbody></table>}
      </Modal>
      {secret && <Secret label="Signing secret" value={secret} onClose={() => setSecret(null)} />}
    </>
  );
}
