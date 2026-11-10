'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Film, Sparkles, FileCode, Image as ImageIcon, CheckCircle2, ExternalLink } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Field, Meter, Modal, Spinner, statusTone, errMsg } from '../ui';
import { api } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { useAuth } from '@/lib/auth';
import { fmtBytes, timeAgo } from '@/lib/utils';
import type { ExportJob } from '@/lib/types';

const FORMATS = [
  ['mp4', 'MP4 video (H.264)'],
  ['webm', 'WebM video (VP9)'],
  ['gif', 'Animated GIF'],
  ['png_sequence', 'PNG snapshot'],
  ['svg', 'Vector SVG'],
  ['project_file', 'Project backup (.json)'],
];

const RES: Record<string, [number, number][]> = {
  landscape: [[1920, 1080], [1280, 720], [854, 480]],
  portrait: [[1080, 1920], [720, 1280], [480, 854]],
  square: [[1080, 1080], [720, 720], [480, 480]],
};

export function ExportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const editor = useEditor();
  const project = editor.project!;
  const orgId = useAuth((s) => s.orgId);
  const qc = useQueryClient();

  const [format, setFormat] = useState('mp4');
  const [quality, setQuality] = useState('high');
  const [ri, setRi] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const key = useRef(crypto.randomUUID());

  const shape =
    project.canvas_width > project.canvas_height
      ? 'landscape'
      : project.canvas_width < project.canvas_height
      ? 'portrait'
      : 'square';
  const [w, h] = RES[shape][ri] || [1920, 1080];

  const usage = useQuery({
    queryKey: ['usage', orgId],
    queryFn: () => api.billing.usage(orgId!),
    enabled: open && !!orgId,
  });

  const jobs = useQuery({
    queryKey: ['exports', project.id],
    queryFn: () => api.exports.list(project.id, { limit: 10 }),
    enabled: open,
    refetchInterval: (q) =>
      (q.state.data || []).some((j) => ['queued', 'processing'].includes(j.status)) ? 1500 : false,
  });

  useEffect(() => {
    if (open) key.current = crypto.randomUUID();
  }, [open]);

  // Helper to resolve working local backend download URL
  const getDownloadUrl = (rawUrl?: string | null, jobId?: string) => {
    const base = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').replace(/\/api\/v1\/?$/, '');
    if (!rawUrl && jobId) return `${base}/api/v1/export/${jobId}/download`;
    if (!rawUrl) return '';
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      if (rawUrl.includes('cdn.animatepro.example')) {
        const parts = rawUrl.split('/');
        const filename = parts[parts.length - 1];
        const extractedId = filename.split('.')[0];
        return `${base}/api/v1/export/${extractedId}/download`;
      }
      return rawUrl;
    }
    return `${base}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  };

  const start = useMutation({
    mutationFn: () =>
      api.exports.create(project.id, {
        format,
        quality,
        resolutionWidth: w,
        resolutionHeight: h,
        idempotencyKey: key.current,
      }),
    onSuccess: (j) => {
      setActive(j.id);
      key.current = crypto.randomUUID();
      qc.invalidateQueries({ queryKey: ['exports', project.id] });
      qc.invalidateQueries({ queryKey: ['usage'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      toast.success(j.status === 'succeeded' ? 'Export finished! File ready to download.' : 'Export processing in background...');
      
      // If completed immediately, trigger browser download
      if (j.status === 'succeeded' && j.output_url) {
        const downloadUrl = getDownloadUrl(j.output_url, j.id);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = '';
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  // Client-Side Instant Local Direct Exports
  const handleInstantJson = () => {
    const payload = {
      app: 'AnimatePro Studio',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      project,
      scenes: editor.scenes,
      objects: editor.objects,
      tracks: editor.tracks,
      keyframes: editor.kfs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(project.name || 'project').replace(/\s+/g, '_')}.animatepro.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Instant Project JSON backup downloaded');
  };

  const handleInstantSvg = () => {
    const svgEl = document.getElementById('animatepro-canvas-svg') as SVGElement | null;
    let svgString = '';
    if (svgEl) {
      svgString = new XMLSerializer().serializeToString(svgEl);
    } else {
      svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${project.background_color || '#0E1018'}"/></svg>`;
    }
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(project.name || 'animation').replace(/\s+/g, '_')}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Instant Vector SVG downloaded');
  };

  const cur = jobs.data?.find((j) => j.id === active);

  const row = (j: ExportJob) => {
    const dlUrl = getDownloadUrl(j.output_url, j.id);
    return (
      <li
        key={j.id}
        className="flex items-center justify-between gap-3 rounded-xl border border-ink-700 bg-ink-900/80 p-3 text-xs"
      >
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white uppercase tracking-wider text-[11px]">
            {j.format.replace('_', ' ')}{' '}
            <span className="font-normal normal-case text-mist-400">
              · {j.resolution_width ? `${j.resolution_width}×${j.resolution_height}` : 'native'} · {timeAgo(j.requested_at)}
            </span>
          </p>
          {j.error_message && <p className="text-bad text-[11px] mt-0.5">{j.error_message}</p>}
          {['queued', 'processing'].includes(j.status) && (
            <div className="mt-1.5 h-1.5 w-full max-w-xs rounded-full bg-ink-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-brand-500 transition-all duration-300"
                style={{ width: `${Math.max(15, j.progress_pct)}%` }}
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Badge tone={statusTone(j.status)}>{j.status}</Badge>
          {j.status === 'succeeded' && dlUrl && (
            <a
              className="btn-primary !px-3 !py-1 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
              href={dlUrl}
              download
              target="_blank"
              rel="noreferrer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{j.output_file_size_bytes ? fmtBytes(j.output_file_size_bytes) : 'Download'}</span>
            </a>
          )}
        </div>
      </li>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Export Animation"
      wide
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn-key !px-5 !py-2 text-xs font-semibold flex items-center gap-2"
            disabled={start.isPending}
            onClick={() => start.mutate()}
          >
            {start.isPending && <Spinner />}
            <Download className="h-4 w-4" />
            <span>Export {format.replace('_', ' ').toUpperCase()}</span>
          </button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        {/* Left: Format & Settings */}
        <div className="space-y-4">
          <div>
            <span className="label text-mist-300 font-semibold mb-2 block">Choose Format</span>
            <div className="grid grid-cols-2 gap-2">
              {FORMATS.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFormat(k)}
                  className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                    format === k
                      ? 'border-brand-400 bg-brand-500/15 text-white font-semibold shadow-sm'
                      : 'border-ink-700 bg-ink-900/60 text-mist-300 hover:bg-ink-800'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          {format !== 'project_file' && (
            <>
              <Field label="Resolution">
                <select className="field" value={ri} onChange={(e) => setRi(+e.target.value)}>
                  {RES[shape].map(([a, b], i) => (
                    <option key={i} value={i}>
                      {a}×{b}
                      {i === 0 ? ' (Full Native)' : ''}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Quality Preset" hint="Draft renders fastest; high is the sharpest output.">
                <select className="field" value={quality} onChange={(e) => setQuality(e.target.value)}>
                  <option value="draft">Draft (Fastest)</option>
                  <option value="medium">Medium</option>
                  <option value="high">High (Production Quality)</option>
                </select>
              </Field>
            </>
          )}

          {/* Quick Direct Client Local Export Actions */}
          <div className="pt-2 border-t border-ink-800/80">
            <span className="text-[11px] font-mono text-mist-400 block mb-2 font-semibold uppercase tracking-wider">
              Instant Local Direct Actions
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleInstantJson}
                className="btn-ghost !px-2.5 !py-1 text-[11px] border border-ink-700 flex items-center gap-1.5 text-mist-300 hover:text-white"
                title="Immediately download raw project data"
              >
                <FileCode className="h-3.5 w-3.5 text-brand-400" />
                <span>Save JSON</span>
              </button>

              <button
                type="button"
                onClick={handleInstantSvg}
                className="btn-ghost !px-2.5 !py-1 text-[11px] border border-ink-700 flex items-center gap-1.5 text-mist-300 hover:text-white"
                title="Immediately download rendered vector SVG"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>Save SVG</span>
              </button>
            </div>
          </div>

          {usage.data && format !== 'project_file' && (
            <Meter
              label="Export minutes this billing cycle"
              used={usage.data.export_minutes_used}
              limit={usage.data.export_minutes_limit}
            />
          )}
        </div>

        {/* Right: Output and Recent Exports */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">
              {cur ? 'Current Export' : 'Recent Exports'}
            </h3>
            <Link
              href="/projects?tab=exports"
              className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1 font-medium transition-colors"
            >
              <span>Full Render Queue</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          <ul className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {cur ? row(cur) : (jobs.data || []).map(row)}
            {!cur && !jobs.data?.length && (
              <li className="rounded-xl border border-dashed border-ink-800 p-8 text-center text-xs text-mist-500">
                No exports generated yet. Select a format and click Export above.
              </li>
            )}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
