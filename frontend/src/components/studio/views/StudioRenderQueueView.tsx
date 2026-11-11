'use client';

import { useState } from 'react';
import {
  Video,
  Download,
  Play,
  RotateCw,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Terminal,
  Cpu,
  Trash2,
  HardDrive,
  FileCode,
  Image as ImageIcon,
  Film,
  Sparkles,
  ExternalLink,
  ChevronRight
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEditor } from '@/lib/editorStore';
import { api, API_URL } from '@/lib/api';
import { cn, fmtBytes, fmtDateTime, timeAgo } from '@/lib/utils';
import { Spinner, Modal, Badge, statusTone } from '@/components/ui';
import type { ExportJob } from '@/lib/types';

const FORMATS = [
  { id: 'mp4', name: 'MP4 Video (H.264 / AAC)', ext: 'mp4', desc: 'Universally compatible video file' },
  { id: 'webm', name: 'WebM Video (VP9)', ext: 'webm', desc: 'Modern web video with transparency support' },
  { id: 'gif', name: 'Animated GIF', ext: 'gif', desc: 'Looped web & social graphic animation' },
  { id: 'png_sequence', name: 'PNG Image Sequence', ext: 'png', desc: 'Lossless frame-by-frame image export' },
  { id: 'svg', name: 'Scalable Vector Graphic (SVG)', ext: 'svg', desc: 'Vector asset snapshot' },
  { id: 'project_file', name: 'AnimatePro Project Backup (.json)', ext: 'json', desc: 'Full project document with keyframes' },
];

const RESOLUTIONS = [
  { label: '1080p Full HD (1920 × 1080)', width: 1920, height: 1080 },
  { label: '4K Ultra HD (3840 × 2160)', width: 3840, height: 2160 },
  { label: '720p HD (1280 × 720)', width: 1280, height: 720 },
  { label: '9:16 Shorts / TikTok (1080 × 1920)', width: 1080, height: 1920 },
  { label: '1:1 Square (1080 × 1080)', width: 1080, height: 1080 },
];

export function StudioRenderQueueView() {
  const s = useEditor();
  const qc = useQueryClient();
  const project = s.project;

  // Render Configuration Form
  const [format, setFormat] = useState('mp4');
  const [resIndex, setResIndex] = useState(0);
  const [quality, setQuality] = useState<'draft' | 'medium' | 'high'>('high');
  const [fps, setFps] = useState(30);

  // Logs Modal
  const [selectedJob, setSelectedJob] = useState<ExportJob | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);

  // Fetch Render Jobs for Project
  const rendersQuery = useQuery({
    queryKey: ['renders', project?.id],
    queryFn: () => (project ? api.studio.listRenders(project.id) : []),
    enabled: !!project?.id,
    refetchInterval: 3000, // Poll every 3 seconds for active render progress
  });

  const jobs = rendersQuery.data || [];

  // Start Render Mutation
  const startRenderMutation = useMutation({
    mutationFn: async () => {
      if (!project) throw new Error('No project selected');
      const selectedRes = RESOLUTIONS[resIndex];
      return api.studio.submitRender(project.id, {
        format,
        resolutionWidth: selectedRes.width,
        resolutionHeight: selectedRes.height,
        quality,
        priority: 5,
      });
    },
    onSuccess: (newJob) => {
      qc.invalidateQueries({ queryKey: ['renders', project?.id] });
      toast.success('Render job queued successfully!');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to submit render job');
    },
  });

  // Cancel Job Mutation
  const cancelMutation = useMutation({
    mutationFn: async (jobId: string) => {
      return api.studio.cancelRender(jobId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['renders', project?.id] });
      toast.info('Render job cancelled');
    },
  });

  // Retry Job Mutation
  const retryMutation = useMutation({
    mutationFn: async (jobId: string) => {
      return api.studio.retryRender(jobId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['renders', project?.id] });
      toast.success('Retrying render job...');
    },
  });

  return (
    <div className="flex h-full w-full select-none bg-ink-950 overflow-hidden">
      {/* 1. LEFT PANEL: RENDER DISPATCH CONFIGURATOR */}
      <aside className="w-80 shrink-0 border-r border-ink-800 bg-ink-900/95 flex flex-col p-4 space-y-5 overflow-y-auto">
        <div className="border-b border-ink-800 pb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-mist-300 flex items-center gap-1.5">
            <Video className="h-4 w-4 text-brand-400" />
            Production Render Settings
          </h3>
        </div>

        {/* Format Selector */}
        <div className="space-y-1.5">
          <label className="text-xs text-mist-400 font-medium block">Output Container Format</label>
          <div className="space-y-1">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFormat(f.id)}
                className={cn(
                  'w-full p-2.5 rounded-lg border text-left transition flex items-center justify-between text-xs',
                  format === f.id
                    ? 'bg-brand-500/20 border-brand-500/50 text-brand-200 font-semibold'
                    : 'bg-ink-850/60 border-ink-800 text-mist-300 hover:bg-ink-800'
                )}
              >
                <div>
                  <span className="block truncate">{f.name}</span>
                  <span className="block text-[10px] text-mist-500">{f.desc}</span>
                </div>
                {format === f.id && <CheckCircle2 className="h-4 w-4 text-brand-400 shrink-0 ml-2" />}
              </button>
            ))}
          </div>
        </div>

        {/* Resolution Selector */}
        <div className="space-y-1.5">
          <label className="text-xs text-mist-400 font-medium block">Resolution & Framing</label>
          <select
            className="field text-xs py-2"
            value={resIndex}
            onChange={(e) => setResIndex(Number(e.target.value))}
          >
            {RESOLUTIONS.map((r, i) => (
              <option key={r.label} value={i}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* Quality Preset */}
        <div className="space-y-1.5">
          <label className="text-xs text-mist-400 font-medium block">Render Quality</label>
          <div className="grid grid-cols-3 gap-1.5">
            {(['draft', 'medium', 'high'] as const).map((q) => (
              <button
                key={q}
                onClick={() => setQuality(q)}
                className={cn(
                  'py-1.5 rounded-lg border text-xs capitalize font-medium transition',
                  quality === q
                    ? 'bg-brand-500/20 border-brand-500 text-brand-200'
                    : 'bg-ink-850 border-ink-800 text-mist-400 hover:bg-ink-800'
                )}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Frame Rate */}
        <div className="space-y-1.5">
          <label className="text-xs text-mist-400 font-medium block">Target Frame Rate</label>
          <select
            className="field text-xs py-2"
            value={fps}
            onChange={(e) => setFps(Number(e.target.value))}
          >
            <option value={24}>24 FPS (Cinema Standard)</option>
            <option value={30}>30 FPS (Television & Web)</option>
            <option value={60}>60 FPS (Ultra Smooth 60Hz)</option>
          </select>
        </div>

        {/* Submit Render Button */}
        <button
          onClick={() => startRenderMutation.mutate()}
          disabled={startRenderMutation.isPending || !project}
          className="btn-primary w-full justify-center gap-2 py-2.5 font-bold shadow-lg shadow-brand-500/25 disabled:opacity-50"
        >
          {startRenderMutation.isPending ? (
            <>
              <Spinner className="h-4 w-4" />
              <span>Queueing Job...</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              <span>Submit to Render Farm</span>
            </>
          )}
        </button>
      </aside>

      {/* 2. MAIN QUEUE TABLE & EXECUTION MONITOR */}
      <div className="flex-1 flex flex-col min-w-0 bg-ink-950 overflow-hidden">
        {/* Table Header Controls */}
        <div className="shrink-0 flex items-center justify-between px-6 py-3 border-b border-ink-800 bg-ink-900/80 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-mist-100 text-sm">Render Queue & Export History</span>
            <span className="text-mist-500">•</span>
            <span className="text-mist-400 font-mono text-xs">{jobs.length} jobs</span>
          </div>

          <button
            onClick={() => rendersQuery.refetch()}
            className="btn-xs btn-subtle gap-1.5"
            title="Refresh queue"
          >
            <RotateCw className={cn('h-3 w-3', rendersQuery.isFetching && 'animate-spin')} />
            Refresh
          </button>
        </div>

        {/* Queue Table */}
        <div className="flex-1 overflow-auto p-6">
          <div className="rounded-xl border border-ink-800 bg-ink-900/60 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-ink-950/80 text-mist-400 border-b border-ink-800 font-mono text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-semibold">Job ID & Project</th>
                  <th className="px-4 py-3 font-semibold">Format & Res</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Progress</th>
                  <th className="px-4 py-3 font-semibold">Output Size</th>
                  <th className="px-4 py-3 font-semibold">Submitted</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 text-mist-200">
                {jobs.map((job) => {
                  const isDone = job.status === 'completed';
                  const isRunning = job.status === 'processing' || job.status === 'rendering';
                  const isFailed = job.status === 'failed';
                  const isCancelled = job.status === 'cancelled';

                  return (
                    <tr key={job.id} className="hover:bg-ink-800/40 transition">
                      {/* Job ID & Project */}
                      <td className="px-4 py-3">
                        <span className="font-semibold text-mist-100 block">
                          {(job as any).project_name || project?.name || 'Animation Project'}
                        </span>
                        <span className="font-mono text-[10px] text-mist-500 truncate max-w-[140px] block">
                          {job.id}
                        </span>
                      </td>

                      {/* Format & Res */}
                      <td className="px-4 py-3">
                        <span className="font-mono uppercase font-bold text-brand-300 block">
                          {job.format}
                        </span>
                        <span className="text-[10px] text-mist-400 font-mono">
                          {job.resolution_width && job.resolution_height
                            ? `${job.resolution_width}×${job.resolution_height}`
                            : 'Default'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            isDone
                              ? 'ok'
                              : isRunning
                              ? 'brand'
                              : isFailed
                              ? 'bad'
                              : isCancelled
                              ? 'neutral'
                              : 'warn'
                          }
                        >
                          {job.status}
                        </Badge>
                      </td>

                      {/* Progress */}
                      <td className="px-4 py-3">
                        <div className="w-28 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span>{job.progress_pct}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-ink-800 rounded-full overflow-hidden">
                            <div
                              className={cn(
                                'h-full transition-all duration-300 rounded-full',
                                isDone
                                  ? 'bg-emerald-400'
                                  : isFailed
                                  ? 'bg-rose-500'
                                  : 'bg-brand-500 animate-pulse'
                              )}
                              style={{ width: `${job.progress_pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Output Size */}
                      <td className="px-4 py-3 font-mono text-xs">
                        {job.output_file_size_bytes
                          ? fmtBytes(job.output_file_size_bytes)
                          : isRunning
                          ? 'Rendering...'
                          : '—'}
                      </td>

                      {/* Submitted Time */}
                      <td className="px-4 py-3 text-mist-400 text-xs">
                        <span>{timeAgo(job.requested_at)}</span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Logs Button */}
                          <button
                            onClick={() => {
                              setSelectedJob(job);
                              setLogModalOpen(true);
                            }}
                            className="p-1.5 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100"
                            title="View Render Telemetry Logs"
                          >
                            <Terminal className="h-4 w-4" />
                          </button>

                          {/* Cancel if running */}
                          {isRunning && (
                            <button
                              onClick={() => cancelMutation.mutate(job.id)}
                              disabled={cancelMutation.isPending}
                              className="p-1.5 rounded hover:bg-rose-500/20 text-mist-400 hover:text-rose-400"
                              title="Cancel Render"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          )}

                          {/* Retry if failed */}
                          {isFailed && (
                            <button
                              onClick={() => retryMutation.mutate(job.id)}
                              disabled={retryMutation.isPending}
                              className="p-1.5 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100"
                              title="Retry Render"
                            >
                              <RotateCw className="h-4 w-4" />
                            </button>
                          )}

                          {/* Download if done */}
                          {isDone && (
                            <a
                              href={api.studio.downloadRenderUrl(job.id)}
                              download
                              className="btn-xs btn-primary gap-1"
                              title="Download Rendered Video / Asset"
                            >
                              <Download className="h-3 w-3" />
                              Download
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {jobs.length === 0 && (
              <div className="p-12 text-center text-mist-500 space-y-2">
                <Video className="h-8 w-8 mx-auto text-mist-600 mb-2" />
                <p className="text-sm font-semibold">No renders queued yet</p>
                <p className="text-xs">
                  Choose your desired output container format on the left and submit to start rendering.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Render Logs Modal */}
      {logModalOpen && selectedJob && (
        <Modal
          open={logModalOpen}
          onClose={() => setLogModalOpen(false)}
          title={`Render Logs: ${selectedJob.id.slice(0, 8)}`}
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-400 -mt-2">
              Telemetry logs for {selectedJob.format.toUpperCase()} export
            </p>
            <div className="rounded-lg bg-black/90 p-3 font-mono text-[11px] text-emerald-400 max-h-72 overflow-y-auto space-y-1">
              <div>[SYSTEM] Dispatching render job {selectedJob.id}...</div>
              <div>[WORKER] Node allocated: Worker Node 01 (GPU acceleration active)</div>
              <div>[ENCODER] Container: {selectedJob.format} | Resolution: {selectedJob.resolution_width}x{selectedJob.resolution_height}</div>
              <div>[STATUS] Current pipeline status: {selectedJob.status.toUpperCase()}</div>
              <div>[TELEMETRY] Progress reported: {selectedJob.progress_pct}%</div>
              {selectedJob.error_message && (
                <div className="text-rose-400">[ERROR] {selectedJob.error_message}</div>
              )}
              {selectedJob.output_url && (
                <div className="text-cyan-400">[STORAGE] Output written to {selectedJob.output_url}</div>
              )}
            </div>

            <div className="flex justify-end">
              <button onClick={() => setLogModalOpen(false)} className="btn-subtle">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
