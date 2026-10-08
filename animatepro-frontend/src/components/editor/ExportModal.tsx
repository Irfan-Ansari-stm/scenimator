'use client';
import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Field, Meter, Modal, Spinner, statusTone, errMsg } from '../ui';
import { api } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { useAuth } from '@/lib/auth';
import { fmtBytes, timeAgo } from '@/lib/utils';
import type { ExportJob } from '@/lib/types';

const FORMATS = [['mp4', 'MP4 video'], ['webm', 'WebM video'], ['gif', 'Animated GIF'], ['png_sequence', 'PNG sequence'], ['svg', 'SVG'], ['project_file', 'Project file']];
const RES: Record<string, [number, number][]> = { landscape: [[1920, 1080], [1280, 720], [854, 480]], portrait: [[1080, 1920], [720, 1280], [480, 854]], square: [[1080, 1080], [720, 720], [480, 480]] };

export function ExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const project = useEditor((s) => s.project)!; const orgId = useAuth((s) => s.orgId); const qc = useQueryClient();
  const [format, setFormat] = useState('mp4'); const [quality, setQuality] = useState('high'); const [ri, setRi] = useState(0); const [active, setActive] = useState<string | null>(null);
  const key = useRef(crypto.randomUUID());
  const shape = project.canvas_width > project.canvas_height ? 'landscape' : project.canvas_width < project.canvas_height ? 'portrait' : 'square'; const [w, h] = RES[shape][ri];
  const usage = useQuery({ queryKey: ['usage', orgId], queryFn: () => api.billing.usage(orgId!), enabled: open && !!orgId });
  const jobs = useQuery({ queryKey: ['exports', project.id], queryFn: () => api.exports.list(project.id, { limit: 10 }), enabled: open, refetchInterval: (q) => ((q.state.data || []).some((j) => ['queued', 'processing'].includes(j.status)) ? 2000 : false) });
  useEffect(() => { if (open) key.current = crypto.randomUUID(); }, [open]);
  const start = useMutation({
    mutationFn: () => api.exports.create(project.id, { format, quality, resolutionWidth: w, resolutionHeight: h, idempotencyKey: key.current }),
    onSuccess: (j) => { setActive(j.id); key.current = crypto.randomUUID(); qc.invalidateQueries({ queryKey: ['exports', project.id] }); qc.invalidateQueries({ queryKey: ['usage'] }); qc.invalidateQueries({ queryKey: ['notifications'] }); toast.success(j.status === 'succeeded' ? 'Export finished' : 'Export started'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const cur = jobs.data?.find((j) => j.id === active);
  const row = (j: ExportJob) => (
    <li key={j.id} className="flex items-center justify-between gap-2 rounded border border-ink-700 px-3 py-2 text-xs"><div><p className="font-medium uppercase">{j.format.replace('_', ' ')} <span className="font-normal normal-case text-mist-500">· {j.resolution_width ? `${j.resolution_width}×${j.resolution_height}` : 'native'} · {timeAgo(j.requested_at)}</span></p>{j.error_message && <p className="text-bad">{j.error_message}</p>}{['queued', 'processing'].includes(j.status) && <div className="mt-1 h-1.5 w-40 rounded bg-ink-700"><div className="h-full rounded bg-brand-500" style={{ width: `${j.progress_pct}%` }} /></div>}</div>
      <div className="flex items-center gap-2"><Badge tone={statusTone(j.status)}>{j.status}</Badge>{j.status === 'succeeded' && j.output_url && <a className="btn-ghost !px-2 !py-1" href={j.output_url} target="_blank" rel="noreferrer"><Download className="h-3.5 w-3.5" />{j.output_file_size_bytes ? fmtBytes(j.output_file_size_bytes) : 'Download'}</a>}</div></li>);
  return (
    <Modal open={open} onClose={onClose} title="Export" wide footer={<><button className="btn-ghost" onClick={onClose}>Close</button><button className="btn-key" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending && <Spinner />}Export {format.replace('_', ' ')}</button></>}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <div><span className="label">Format</span><div className="grid grid-cols-2 gap-1.5">{FORMATS.map(([k, l]) => <button key={k} onClick={() => setFormat(k)} className={`rounded-lg border px-3 py-2 text-left text-sm ${format === k ? 'border-brand-400 bg-brand-500/10' : 'border-ink-600 hover:bg-ink-800'}`}>{l}</button>)}</div></div>
          {format !== 'project_file' && <><Field label="Resolution"><select className="field" value={ri} onChange={(e) => setRi(+e.target.value)}>{RES[shape].map(([a, b], i) => <option key={i} value={i}>{a}×{b}{i === 0 ? ' (full)' : ''}</option>)}</select></Field>
            <Field label="Quality" hint="Draft renders fastest; high is the largest file."><select className="field" value={quality} onChange={(e) => setQuality(e.target.value)}><option value="draft">Draft</option><option value="medium">Medium</option><option value="high">High</option></select></Field></>}
          {usage.data && format !== 'project_file' && <Meter label="Export minutes this cycle" used={usage.data.export_minutes_used} limit={usage.data.export_minutes_limit} />}
        </div>
        <div><h3 className="mb-2 text-sm font-semibold">{cur ? 'Current export' : 'Recent exports'}</h3>
          <ul className="space-y-2">{cur ? row(cur) : (jobs.data || []).map(row)}{!cur && !jobs.data?.length && <li className="text-xs text-mist-500">No exports yet.</li>}</ul></div>
      </div>
    </Modal>
  );
}
