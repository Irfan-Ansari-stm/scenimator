'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, Copy, Film, MoreVertical, Trash2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Field, Modal, Spinner, errMsg } from './ui';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/utils';
import type { Project } from '@/lib/types';

export const RATIOS = [
  { id: '16:9', label: '16:9 Landscape', w: 1920, h: 1080 }, { id: '9:16', label: '9:16 Vertical', w: 1080, h: 1920 },
  { id: '1:1', label: '1:1 Square', w: 1080, h: 1080 }, { id: '4:5', label: '4:5 Portrait', w: 1080, h: 1350 },
];

export function NewProjectModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter(); const qc = useQueryClient();
  const [name, setName] = useState('Untitled Project'); const [ratio, setRatio] = useState('16:9'); const [fps, setFps] = useState(30); const [dur, setDur] = useState(10); const [bg, setBg] = useState('#FFFFFF');
  const m = useMutation({
    mutationFn: () => { const r = RATIOS.find((x) => x.id === ratio)!; return api.projects.create({ name, canvasWidth: r.w, canvasHeight: r.h, frameRate: fps, durationMs: dur * 1000, backgroundColor: bg }); },
    onSuccess: (p) => { qc.invalidateQueries({ queryKey: ['projects'] }); onClose(); router.push(`/editor/${p.id}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal open={open} onClose={onClose} title="New project" footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending && <Spinner />}Create & open editor</button></>}>
      <div className="space-y-4">
        <Field label="Project name"><input className="field" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></Field>
        <div><span className="label">Canvas</span><div className="grid grid-cols-2 gap-2">{RATIOS.map((r) => <button key={r.id} onClick={() => setRatio(r.id)} className={`rounded-lg border px-3 py-2 text-left text-sm ${ratio === r.id ? 'border-brand-400 bg-brand-500/10' : 'border-ink-600 hover:bg-ink-800'}`}>{r.label}<span className="block text-xs text-mist-500">{r.w}×{r.h}</span></button>)}</div></div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Frame rate"><select className="field" value={fps} onChange={(e) => setFps(+e.target.value)}>{[24, 30, 60].map((f) => <option key={f} value={f}>{f} fps</option>)}</select></Field>
          <Field label="Length (s)"><input className="field" type="number" min={1} max={600} value={dur} onChange={(e) => setDur(Math.max(1, +e.target.value))} /></Field>
          <Field label="Background"><input type="color" value={bg} onChange={(e) => setBg(e.target.value.toUpperCase())} /></Field>
        </div>
      </div>
    </Modal>
  );
}

export function ProjectCard({ p }: { p: Project }) {
  const qc = useQueryClient(); const [menu, setMenu] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['projects'] });
  const dup = useMutation({ mutationFn: () => api.projects.duplicate(p.id, `${p.name} (copy)`), onSuccess: () => { toast.success('Project duplicated'); refresh(); }, onError: (e) => toast.error(errMsg(e)) });
  const arch = useMutation({ mutationFn: () => api.projects.update(p.id, { isArchived: !p.is_archived }), onSuccess: () => { toast.success(p.is_archived ? 'Restored' : 'Archived'); refresh(); }, onError: (e) => toast.error(errMsg(e)) });
  const del = useMutation({ mutationFn: () => api.projects.remove(p.id), onSuccess: () => { toast.success('Project deleted'); refresh(); }, onError: (e) => toast.error(errMsg(e)) });
  const aspect = p.canvas_width / p.canvas_height;
  return (
    <div className="panel group relative overflow-hidden">
      <Link href={`/editor/${p.id}`} className="block">
        <div className="flex aspect-video items-center justify-center bg-ink-800">
          {p.thumbnail_url ? <img src={p.thumbnail_url} alt="" className="h-full w-full object-cover" /> : <div className="flex items-center justify-center rounded border border-ink-500" style={{ height: aspect >= 1 ? '55%' : '80%', aspectRatio: String(aspect), background: p.background_color }}><Film className="h-5 w-5 text-ink-500" /></div>}
        </div>
        <div className="p-3"><p className="truncate font-semibold">{p.name}</p><p className="text-xs text-mist-500">{p.canvas_width}×{p.canvas_height} · {Math.round(p.duration_ms / 1000)}s · opened {timeAgo(p.last_opened_at ?? p.created_at)}</p></div>
      </Link>
      <button onClick={() => setMenu(!menu)} className="absolute right-2 top-2 rounded bg-ink-950/70 p-1.5 opacity-0 backdrop-blur group-hover:opacity-100 focus:opacity-100" aria-label="Project actions"><MoreVertical className="h-4 w-4" /></button>
      {menu && (
        <div className="absolute right-2 top-10 z-10 w-44 rounded-lg border border-ink-600 bg-ink-900 p-1 text-sm shadow-xl" onMouseLeave={() => setMenu(false)}>
          <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-ink-700" onClick={() => { setMenu(false); dup.mutate(); }}><Copy className="h-4 w-4" />Duplicate</button>
          <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-ink-700" onClick={() => { setMenu(false); arch.mutate(); }}>{p.is_archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}{p.is_archived ? 'Restore' : 'Archive'}</button>
          <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-bad hover:bg-ink-700" onClick={() => { setMenu(false); if (confirm(`Delete "${p.name}"? This can't be undone.`)) del.mutate(); }}><Trash2 className="h-4 w-4" />Delete</button>
        </div>
      )}
    </div>
  );
}
