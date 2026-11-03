'use client';
import { useState } from 'react';
import { Check, History, MessageSquare, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Modal, Spinner, errMsg } from '../ui';
import { api } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { useAuth } from '@/lib/auth';
import { fmtMs, timeAgo, fmtDateTime } from '@/lib/utils';

export function CommentsPanel() {
  const s = useEditor(); const pid = s.project!.id; const qc = useQueryClient(); const me = useAuth((a) => a.user); const [body, setBody] = useState(''); const [all, setAll] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['comments', pid, all], queryFn: () => api.comments.list(pid, all) }); const inv = () => qc.invalidateQueries({ queryKey: ['comments', pid] });
  const add = useMutation({ mutationFn: () => api.comments.create(pid, { body, objectId: s.selectedId ?? undefined, timeMs: s.time }), onSuccess: () => { setBody(''); inv(); }, onError: (e) => toast.error(errMsg(e)) });
  const res = useMutation({ mutationFn: api.comments.resolve, onSuccess: inv, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: api.comments.remove, onSuccess: inv, onError: (e) => toast.error(errMsg(e)) });
  return (
    <div className="p-3">
      <textarea className="field-sm" rows={3} maxLength={2000} placeholder={`Comment at ${fmtMs(s.time)}${s.selectedId ? ' on the selected object' : ''}`} value={body} onChange={(e) => setBody(e.target.value)} aria-label="New comment" />
      <button className="btn-primary mt-2 w-full !py-1.5 text-xs" disabled={!body.trim() || add.isPending} onClick={() => add.mutate()}>{add.isPending && <Spinner />}Post comment</button>
      <label className="mt-3 flex items-center gap-2 text-xs text-mist-500"><input type="checkbox" className="accent-brand-500" checked={all} onChange={(e) => setAll(e.target.checked)} />Show resolved</label>
      <ul className="mt-3 space-y-2">{isLoading ? <Spinner /> : !data?.length ? <li className="text-xs text-mist-500"><MessageSquare className="mb-1 h-4 w-4" />No comments yet.</li> : data.map((c) => (
        <li key={c.id} className={`rounded border border-ink-700 p-2 text-xs ${c.resolved_at ? 'opacity-60' : ''}`}><div className="flex justify-between text-mist-500"><span className="font-medium text-mist-100">{c.author_name}</span><span>{timeAgo(c.created_at)}</span></div><p className="mt-1 whitespace-pre-wrap">{c.body}</p>
          <div className="mt-1.5 flex items-center gap-3 text-mist-500">{c.time_ms != null && <button className="text-brand-300 underline" onClick={() => s.setTime(c.time_ms!)}>{fmtMs(c.time_ms)}</button>}{!c.resolved_at && <button className="flex items-center gap-1 hover:text-ok" onClick={() => res.mutate(c.id)}><Check className="h-3 w-3" />Resolve</button>}{(c.author_id === me?.id) && <button className="flex items-center gap-1 hover:text-bad" onClick={() => del.mutate(c.id)}><Trash2 className="h-3 w-3" />Delete</button>}</div></li>))}</ul>
    </div>
  );
}

export function VersionsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pid = useEditor((s) => s.project!.id); const qc = useQueryClient(); const [label, setLabel] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['versions', pid], queryFn: () => api.projects.versions(pid), enabled: open });
  const create = useMutation({ mutationFn: () => api.projects.createVersion(pid, label || undefined), onSuccess: () => { toast.success('Version saved'); setLabel(''); qc.invalidateQueries({ queryKey: ['versions', pid] }); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <Modal open={open} onClose={onClose} title="Version history">
      <div className="mb-4 flex gap-2"><input className="field" placeholder="Label, e.g. Before client feedback" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} /><button className="btn-primary shrink-0" disabled={create.isPending} onClick={() => create.mutate()}>Save version</button></div>
      {isLoading ? <Spinner /> : !data?.length ? <p className="text-sm text-mist-500">No saved versions yet. Save a snapshot before big changes.</p> : <ul className="divide-y divide-ink-700">{data.map((v) => <li key={v.id} className="flex items-center gap-2 py-2 text-sm"><History className="h-4 w-4 text-mist-500" /><span className="flex-1">{v.label || 'Untitled snapshot'}</span><span className="text-xs text-mist-500">{fmtDateTime(v.created_at)}</span></li>)}</ul>}
    </Modal>
  );
}

export function PublishTemplateModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pid = useEditor((s) => s.project!.id); const [category, setCategory] = useState('social'); const [description, setDescription] = useState(''); const [isPublic, setPublic] = useState(true);
  const m = useMutation({ mutationFn: () => api.projects.publishTemplate(pid, { category, description: description || undefined, isPublic }), onSuccess: () => { toast.success('Saved as template'); onClose(); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <Modal open={open} onClose={onClose} title="Save as template" footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={m.isPending} onClick={() => m.mutate()}>Publish template</button></>}>
      <div className="space-y-4"><label className="block"><span className="label">Category</span><select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>{['social', 'explainer', 'cards', 'education', 'product', 'other'].map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="block"><span className="label">Description</span><textarea className="field" rows={3} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-500" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} />Visible in the public template gallery</label></div>
    </Modal>
  );
}
