'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Film,
  Plus,
  Search,
  Filter,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Download,
  RotateCcw,
  Trash2,
  Eye,
  Server,
  Layers,
  Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { RenderJobItem, RenderSummary } from '@/lib/types';
import { fmtBytes, timeAgo } from '@/lib/utils';
import { NewRenderJobModal } from '@/components/render/NewRenderJobModal';
import { RenderJobDetailsModal } from '@/components/render/RenderJobDetailsModal';

export default function ActiveRenderJobsPage() {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formatFilter, setFormatFilter] = useState('all');
  const [selectedJob, setSelectedJob] = useState<RenderJobItem | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [newJobModalOpen, setNewJobModalOpen] = useState(false);

  // Summary Metrics
  const { data: summary } = useQuery<RenderSummary>({
    queryKey: ['render', 'summary'],
    queryFn: () => api.render.summary(),
    refetchInterval: 10_000,
  });

  // Jobs List with active polling if jobs are running
  const { data: jobsData, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['render', 'jobs', statusFilter, formatFilter, search],
    queryFn: () =>
      api.render.jobs.list({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        format: formatFilter !== 'all' ? formatFilter : undefined,
        search: search.trim() || undefined,
        limit: 50,
      }),
    refetchInterval: (query) => {
      const list = query.state.data?.jobs || [];
      const hasActive = list.some((j: RenderJobItem) => ['queued', 'processing', 'pending'].includes(j.status));
      return hasActive ? 3000 : 15000;
    },
  });

  const jobs: RenderJobItem[] = jobsData?.jobs || [];

  // Mutations for Cancel, Retry, Delete
  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.render.jobs.cancel(id),
    onSuccess: () => {
      toast.success('Render job cancelled');
      qc.invalidateQueries({ queryKey: ['render'] });
      setDetailsOpen(false);
    },
    onError: (err: any) => toast.error('Failed to cancel job', { description: err.message }),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => api.render.jobs.retry(id),
    onSuccess: () => {
      toast.success('Render job re-queued');
      qc.invalidateQueries({ queryKey: ['render'] });
      setDetailsOpen(false);
    },
    onError: (err: any) => toast.error('Failed to retry job', { description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.render.jobs.delete(id),
    onSuccess: () => {
      toast.success('Job record deleted');
      qc.invalidateQueries({ queryKey: ['render'] });
      setDetailsOpen(false);
    },
    onError: (err: any) => toast.error('Failed to delete job', { description: err.message }),
  });

  const handleOpenDetails = (job: RenderJobItem) => {
    setSelectedJob(job);
    setDetailsOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Dynamic Breadcrumbs & Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 text-xs text-ink-400 mb-1">
            <Link href="/dashboard" className="hover:text-ink-200 transition-colors">
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-ink-300">Render & Export Engine</span>
            <span>/</span>
            <span className="text-brand-400 font-medium">Active Render Jobs</span>
          </nav>
          <h1 className="text-2xl font-bold text-ink-100 flex items-center gap-2.5">
            <Film className="w-6 h-6 text-brand-400" />
            Active Render Jobs & Pipeline
          </h1>
          <p className="text-sm text-ink-400 mt-0.5">
            Monitor real-time rendering, background queue distribution, and exported media deliverables
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => refetch()}
            className="p-2.5 bg-ink-900 border border-ink-800 text-ink-300 hover:text-ink-100 hover:bg-ink-800 rounded-xl transition-colors"
            title="Refresh jobs"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-brand-400' : ''}`} />
          </button>
          <button
            onClick={() => setNewJobModalOpen(true)}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Queue New Render
          </button>
        </div>
      </div>

      {/* Metrics Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <span className="text-xs font-medium text-ink-400 block mb-1">Total Jobs</span>
          <span className="text-2xl font-bold text-ink-100">{summary?.jobs.total_jobs ?? 0}</span>
        </div>
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <span className="text-xs font-medium text-amber-400 block mb-1">In Pipeline</span>
          <span className="text-2xl font-bold text-amber-400">
            {(summary?.jobs.queued_jobs ?? 0) + (summary?.jobs.processing_jobs ?? 0)}
          </span>
        </div>
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <span className="text-xs font-medium text-emerald-400 block mb-1">Completed</span>
          <span className="text-2xl font-bold text-emerald-400">{summary?.jobs.completed_jobs ?? 0}</span>
        </div>
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <span className="text-xs font-medium text-red-400 block mb-1">Failed</span>
          <span className="text-2xl font-bold text-red-400">{summary?.jobs.failed_jobs ?? 0}</span>
        </div>
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <span className="text-xs font-medium text-ink-400 block mb-1">Avg Duration</span>
          <span className="text-2xl font-bold text-ink-100">
            {summary?.jobs.avg_duration_ms ? `${(summary.jobs.avg_duration_ms / 1000).toFixed(1)}s` : '—'}
          </span>
        </div>
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <span className="text-xs font-medium text-ink-400 block mb-1">Total Deliverables</span>
          <span className="text-2xl font-bold text-brand-400">
            {summary?.jobs.total_output_bytes ? fmtBytes(summary.jobs.total_output_bytes) : '0 MB'}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-ink-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by project name or Job ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-ink-950 border border-ink-800 rounded-xl pl-9 pr-4 py-2 text-xs text-ink-100 placeholder:text-ink-500 focus:outline-none focus:border-brand-500"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <div className="flex items-center gap-1.5 text-xs text-ink-400">
            <Filter className="w-3.5 h-3.5" /> Filter:
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-ink-950 border border-ink-800 rounded-xl px-3 py-1.5 text-xs text-ink-200 focus:outline-none focus:border-brand-500"
          >
            <option value="all">All Statuses</option>
            <option value="queued">Queued</option>
            <option value="processing">Processing</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            className="bg-ink-950 border border-ink-800 rounded-xl px-3 py-1.5 text-xs text-ink-200 focus:outline-none focus:border-brand-500"
          >
            <option value="all">All Formats</option>
            <option value="mp4">MP4 Video</option>
            <option value="webm">WebM</option>
            <option value="mov">QuickTime MOV</option>
            <option value="gif">Animated GIF</option>
            <option value="png_sequence">PNG Snapshot</option>
            <option value="wav">WAV Audio</option>
            <option value="mp3">MP3</option>
            <option value="svg">Vector SVG</option>
            <option value="project_file">Project JSON</option>
          </select>
        </div>
      </div>

      {/* Render Jobs Interactive Table */}
      <div className="bg-ink-900 border border-ink-800 rounded-2xl overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="p-12 text-center text-ink-400 text-sm flex flex-col items-center justify-center gap-2">
            <Clock className="w-6 h-6 animate-spin text-brand-400" />
            Loading render pipeline...
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-16 text-center text-ink-400 flex flex-col items-center justify-center gap-3">
            <div className="p-4 rounded-2xl bg-ink-800/50 text-ink-400">
              <Film className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-ink-200">No Render Jobs Found</h3>
              <p className="text-xs text-ink-400 mt-1 max-w-sm">
                Queue your first animation render job to begin generating professional media deliverables.
              </p>
            </div>
            <button
              onClick={() => setNewJobModalOpen(true)}
              className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-brand-500 hover:bg-brand-600 rounded-xl transition-colors"
            >
              Queue Render Now
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-ink-800 bg-ink-950/40 text-ink-400 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Project & Job ID</th>
                  <th className="py-3 px-4">Format & Specs</th>
                  <th className="py-3 px-4">Status & Progress</th>
                  <th className="py-3 px-4">Worker Node</th>
                  <th className="py-3 px-4">Duration & Size</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/50 text-ink-200">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-ink-800/30 transition-colors">
                    {/* Project & Job ID */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink-100 flex items-center gap-1.5">
                        {job.project_name}
                      </div>
                      <span className="font-mono text-[11px] text-ink-400">
                        {job.id.substring(0, 8)}...
                      </span>
                    </td>

                    {/* Format & Specs */}
                    <td className="py-3 px-4">
                      <span className="inline-block px-2 py-0.5 rounded font-mono font-bold text-[10px] uppercase bg-brand-500/10 text-brand-400 border border-brand-500/20 mb-0.5">
                        {job.format}
                      </span>
                      <div className="text-[11px] text-ink-400">
                        {job.resolution_width}x{job.resolution_height} &bull; {job.fps || 30}fps
                      </div>
                    </td>

                    {/* Status & Progress */}
                    <td className="py-3 px-4 min-w-[160px]">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        {job.status === 'completed' || job.status === 'succeeded' ? (
                          <span className="text-emerald-400 flex items-center gap-1 font-semibold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                          </span>
                        ) : job.status === 'processing' ? (
                          <span className="text-amber-400 flex items-center gap-1 font-semibold text-[11px]">
                            <Clock className="w-3.5 h-3.5 animate-spin" /> Processing
                          </span>
                        ) : job.status === 'failed' ? (
                          <span className="text-red-400 flex items-center gap-1 font-semibold text-[11px]">
                            <AlertCircle className="w-3.5 h-3.5" /> Failed
                          </span>
                        ) : job.status === 'cancelled' || job.status === 'canceled' ? (
                          <span className="text-ink-400 flex items-center gap-1 text-[11px]">
                            <XCircle className="w-3.5 h-3.5" /> Cancelled
                          </span>
                        ) : (
                          <span className="text-ink-300 flex items-center gap-1 font-medium text-[11px]">
                            <Clock className="w-3.5 h-3.5" /> Queued
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-ink-400 ml-auto">
                          {job.progress_pct}%
                        </span>
                      </div>
                      <div className="w-full bg-ink-950 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            job.status === 'failed'
                              ? 'bg-red-500'
                              : job.status === 'completed' || job.status === 'succeeded'
                              ? 'bg-emerald-500'
                              : 'bg-brand-500'
                          }`}
                          style={{ width: `${Math.max(4, job.progress_pct)}%` }}
                        />
                      </div>
                    </td>

                    {/* Worker Node */}
                    <td className="py-3 px-4">
                      <div className="text-xs text-ink-200 flex items-center gap-1.5">
                        <Server className="w-3.5 h-3.5 text-ink-400 shrink-0" />
                        <span className="truncate max-w-[130px]">
                          {job.worker_name || 'Primary Host Engine'}
                        </span>
                      </div>
                    </td>

                    {/* Duration & Size */}
                    <td className="py-3 px-4 font-mono text-xs">
                      <div className="text-ink-200">
                        {job.render_duration_ms ? `${(job.render_duration_ms / 1000).toFixed(2)}s` : '—'}
                      </div>
                      <div className="text-[11px] text-ink-400">
                        {job.output_file_size_bytes ? fmtBytes(job.output_file_size_bytes) : '—'}
                      </div>
                    </td>

                    {/* Submitted */}
                    <td className="py-3 px-4 text-ink-400 text-[11px]">
                      {timeAgo(job.requested_at)}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenDetails(job)}
                          className="p-1.5 hover:bg-ink-800 text-ink-300 hover:text-ink-100 rounded-lg transition-colors"
                          title="View render logs & details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {(job.status === 'completed' || job.status === 'succeeded') && (
                          <a
                            href={api.render.jobs.downloadUrl(job.id)}
                            download
                            className="p-1.5 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-colors"
                            title="Download rendered file"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        )}

                        {job.status === 'failed' && (
                          <button
                            onClick={() => retryMutation.mutate(job.id)}
                            className="p-1.5 hover:bg-amber-500/20 text-amber-400 rounded-lg transition-colors"
                            title="Retry failed render"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}

                        {['queued', 'processing'].includes(job.status) && (
                          <button
                            onClick={() => cancelMutation.mutate(job.id)}
                            className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                            title="Cancel render job"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}

                        <button
                          onClick={() => {
                            if (confirm('Delete this render job history record?')) {
                              deleteMutation.mutate(job.id);
                            }
                          }}
                          className="p-1.5 hover:bg-red-500/20 text-ink-500 hover:text-red-400 rounded-lg transition-colors"
                          title="Delete job history"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Render Job Modal */}
      <NewRenderJobModal
        open={newJobModalOpen}
        onClose={() => setNewJobModalOpen(false)}
        onSuccess={() => refetch()}
      />

      {/* Render Job Details Modal */}
      <RenderJobDetailsModal
        job={selectedJob}
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        onRetry={(id) => retryMutation.mutate(id)}
        onCancel={(id) => cancelMutation.mutate(id)}
      />
    </div>
  );
}
