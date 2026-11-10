'use client';

import { Download, Terminal, CheckCircle2, AlertCircle, Clock, Server, Film, X } from 'lucide-react';
import type { RenderJobItem } from '@/lib/types';
import { fmtBytes, timeAgo } from '@/lib/utils';
import { api } from '@/lib/api';

interface RenderJobDetailsModalProps {
  job: RenderJobItem | null;
  open: boolean;
  onClose: () => void;
  onRetry?: (id: string) => void;
  onCancel?: (id: string) => void;
}

export function RenderJobDetailsModal({ job, open, onClose, onRetry, onCancel }: RenderJobDetailsModalProps) {
  if (!open || !job) return null;

  const downloadUrl = api.render.jobs.downloadUrl(job.id);
  const logs = Array.isArray(job.render_logs) ? job.render_logs : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-ink-900 border border-ink-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-ink-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-400 border border-brand-500/20">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-ink-100">{job.project_name}</h2>
                <span className="text-xs px-2 py-0.5 rounded font-mono bg-ink-800 text-ink-300">
                  {job.id.substring(0, 8)}
                </span>
              </div>
              <p className="text-xs text-ink-400">
                Requested by {job.requested_by_name || job.requested_by_email || 'User'} &bull; {timeAgo(job.requested_at)}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-ink-400 hover:text-ink-200 hover:bg-ink-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 flex-1">
          {/* Status & Telemetry Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3 bg-ink-950 border border-ink-800 rounded-xl">
              <span className="text-xs text-ink-400 block mb-1">Status</span>
              <div className="flex items-center gap-1.5 font-semibold text-sm">
                {job.status === 'completed' || job.status === 'succeeded' ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Completed
                  </span>
                ) : job.status === 'processing' ? (
                  <span className="text-amber-400 flex items-center gap-1">
                    <Clock className="w-4 h-4 animate-spin" /> Processing ({job.progress_pct}%)
                  </span>
                ) : job.status === 'failed' ? (
                  <span className="text-red-400 flex items-center gap-1">
                    <AlertCircle className="w-4 h-4" /> Failed
                  </span>
                ) : (
                  <span className="text-ink-300">{job.status}</span>
                )}
              </div>
            </div>

            <div className="p-3 bg-ink-950 border border-ink-800 rounded-xl">
              <span className="text-xs text-ink-400 block mb-1">Target Format</span>
              <span className="font-semibold text-sm text-ink-100 uppercase">
                {job.format} ({job.video_codec || 'h264'} / {job.audio_codec || 'aac'})
              </span>
            </div>

            <div className="p-3 bg-ink-950 border border-ink-800 rounded-xl">
              <span className="text-xs text-ink-400 block mb-1">Resolution</span>
              <span className="font-semibold text-sm text-ink-100">
                {job.resolution_width}x{job.resolution_height} @ {job.fps || 30}fps
              </span>
            </div>

            <div className="p-3 bg-ink-950 border border-ink-800 rounded-xl">
              <span className="text-xs text-ink-400 block mb-1">Output Size</span>
              <span className="font-semibold text-sm text-ink-100">
                {job.output_file_size_bytes ? fmtBytes(job.output_file_size_bytes) : '—'}
              </span>
            </div>
          </div>

          {/* Worker Assignment */}
          <div className="p-4 bg-ink-950 border border-ink-800 rounded-xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-ink-900 rounded-lg text-ink-400">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-ink-400 block">Assigned Render Farm Worker</span>
                <span className="text-sm font-semibold text-ink-200">
                  {job.worker_name || 'AnimatePro Primary Host Node'}
                </span>
              </div>
            </div>
            {job.render_duration_ms && (
              <div className="text-right">
                <span className="text-xs text-ink-400 block">Render Duration</span>
                <span className="text-sm font-mono text-emerald-400">
                  {(job.render_duration_ms / 1000).toFixed(2)}s
                </span>
              </div>
            )}
          </div>

          {/* Error Notice */}
          {job.error_message && (
            <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-3 text-red-400">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold block uppercase tracking-wider mb-1">Render Error</span>
                <p className="text-sm">{job.error_message}</p>
              </div>
            </div>
          )}

          {/* Render Execution Logs */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-ink-300 uppercase tracking-wider flex items-center gap-1.5">
                <Terminal className="w-4 h-4 text-brand-400" />
                Pipeline Execution Logs ({logs.length})
              </span>
            </div>
            <div className="bg-black/90 border border-ink-800 rounded-xl p-4 font-mono text-xs text-ink-300 max-h-56 overflow-y-auto space-y-1">
              {logs.length === 0 ? (
                <span className="text-ink-600">No logs recorded yet.</span>
              ) : (
                logs.map((l: any, i: number) => (
                  <div key={i} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-ink-600 shrink-0">
                      {new Date(l.timestamp).toLocaleTimeString()}
                    </span>
                    <span
                      className={`font-semibold shrink-0 uppercase text-[10px] px-1 rounded ${
                        l.level === 'error'
                          ? 'bg-red-500/20 text-red-400'
                          : l.level === 'warn'
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-brand-500/20 text-brand-400'
                      }`}
                    >
                      {l.level}
                    </span>
                    <span className="text-ink-200 break-all">{l.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between p-6 border-t border-ink-800 bg-ink-950/50">
          <div className="flex items-center gap-2">
            {job.status === 'failed' && onRetry && (
              <button
                onClick={() => onRetry(job.id)}
                className="px-4 py-2 text-xs font-semibold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-xl transition-colors"
              >
                Retry Render
              </button>
            )}
            {['queued', 'processing'].includes(job.status) && onCancel && (
              <button
                onClick={() => onCancel(job.id)}
                className="px-4 py-2 text-xs font-semibold text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-xl transition-colors"
              >
                Cancel Job
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs text-ink-400 hover:text-ink-200 hover:bg-ink-800 rounded-xl transition-colors"
            >
              Close
            </button>
            {(job.status === 'completed' || job.status === 'succeeded') && (
              <a
                href={downloadUrl}
                download
                className="px-5 py-2 text-xs font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download Output ({fmtBytes(job.output_file_size_bytes || 0)})
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
