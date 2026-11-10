'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { AiJobItem, AiQueueResponse } from '@/lib/types';
import {
  Layers,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Search,
  Filter,
  Eye,
  X,
  ExternalLink,
  Coins,
  AlertTriangle,
  RefreshCw,
  Ban
} from 'lucide-react';

export default function GenerationQueuePage() {
  const [queueData, setQueueData] = useState<AiQueueResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [inspectJob, setInspectJob] = useState<AiJobItem | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchQueue = async () => {
    try {
      const data = await api.ai.listQueue({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
        limit: 50
      });
      setQueueData(data);
    } catch (err: any) {
      console.error('Failed to load generation queue', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, [statusFilter, search]);

  // Auto-refresh interval
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchQueue();
    }, 4000);
    return () => clearInterval(interval);
  }, [autoRefresh, statusFilter, search]);

  const handleRetry = async (jobId: string) => {
    setActionLoadingId(jobId);
    setError(null);
    try {
      await api.ai.retryJob(jobId);
      setSuccessMsg('Job re-queued successfully!');
      fetchQueue();
    } catch (err: any) {
      setError(err?.message || 'Failed to retry job');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCancel = async (jobId: string) => {
    if (!confirm('Are you sure you want to cancel this AI generation job? Credits will be refunded.')) return;
    setActionLoadingId(jobId);
    setError(null);
    try {
      await api.ai.cancelJob(jobId);
      setSuccessMsg('Job cancelled and credit refunded.');
      fetchQueue();
    } catch (err: any) {
      setError(err?.message || 'Failed to cancel job');
    } finally {
      setActionLoadingId(null);
    }
  };

  const summary = queueData?.summary || {
    total_jobs: 0,
    in_progress: 0,
    succeeded: 0,
    failed: 0,
    total_tokens: 0
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">AI Generation Queue</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Workspace AI kinematics queue, active synthesis tasks, and keyframe generation history.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              autoRefresh
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${autoRefresh ? 'animate-spin' : ''}`} />
            <span>{autoRefresh ? 'Live Polling ON' : 'Live Polling Paused'}</span>
          </button>

          <button
            onClick={fetchQueue}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Refresh now"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-sm flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
          <div className="flex-1">{error}</div>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div className="flex-1">{successMsg}</div>
        </div>
      )}

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Tasks</span>
          <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{summary.total_jobs}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs font-semibold text-blue-500 uppercase tracking-wider">In Progress</span>
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">{summary.in_progress}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs font-semibold text-emerald-500 uppercase tracking-wider">Succeeded</span>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{summary.succeeded}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <span className="text-xs font-semibold text-rose-500 uppercase tracking-wider">Failed / Stopped</span>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">{summary.failed}</div>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm col-span-2 md:col-span-1">
          <span className="text-xs font-semibold text-indigo-500 uppercase tracking-wider">Tokens Synthesized</span>
          <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{summary.total_tokens}</div>
        </div>
      </div>

      {/* Filter Tabs and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {['all', 'processing', 'succeeded', 'failed', 'cancelled'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prompts or projects..."
            className="w-full pl-9 pr-3.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none"
          />
        </div>
      </div>

      {/* Queue Jobs Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Prompt & Parameters</th>
                <th className="py-3 px-4">Target Project / Object</th>
                <th className="py-3 px-4">Requested By</th>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <div className="h-6 w-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    <span>Loading queue jobs...</span>
                  </td>
                </tr>
              ) : !queueData?.jobs || queueData.jobs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    No generation tasks matching the current filter.
                  </td>
                </tr>
              ) : (
                queueData.jobs.map((job) => {
                  const isProcessing = job.status === 'processing';
                  const isSucceeded = job.status === 'succeeded';
                  const isFailed = job.status === 'failed';
                  const isCancelled = job.status === 'cancelled';

                  return (
                    <tr key={job.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                      {/* Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            isProcessing
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                              : isSucceeded
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : isFailed
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {isProcessing && <div className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />}
                          {isSucceeded && <CheckCircle2 className="h-3 w-3 text-emerald-500" />}
                          {isFailed && <XCircle className="h-3 w-3 text-rose-500" />}
                          {isCancelled && <Ban className="h-3 w-3 text-slate-400" />}
                          <span className="capitalize">{job.status}</span>
                        </span>
                      </td>

                      {/* Prompt */}
                      <td className="py-3 px-4 max-w-xs">
                        <p className="font-medium text-slate-900 dark:text-white line-clamp-1">{job.prompt}</p>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400 font-mono">
                          <span className="capitalize">{job.animation_type?.replace('_', ' ')}</span>
                          <span>•</span>
                          <span>{job.motion_style || 'natural'}</span>
                          <span>•</span>
                          <span>{((job.duration_ms || 3000) / 1000).toFixed(1)}s</span>
                        </div>
                      </td>

                      {/* Target */}
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {job.project_title || 'Untitled Project'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {job.object_name ? `Object: ${job.object_name}` : 'Unattached track'}
                        </div>
                      </td>

                      {/* Requester */}
                      <td className="py-3 px-4">
                        <div className="text-slate-700 dark:text-slate-300">
                          {job.requester_name || job.requester_email || 'System User'}
                        </div>
                      </td>

                      {/* Timestamp */}
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                        {new Date(job.requested_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setInspectJob(job)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="View Payload & Keyframes"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {isProcessing && (
                            <button
                              onClick={() => handleCancel(job.id)}
                              disabled={actionLoadingId === job.id}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              title="Cancel Task"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}

                          {(isFailed || isSucceeded || isCancelled) && (
                            <button
                              onClick={() => handleRetry(job.id)}
                              disabled={actionLoadingId === job.id}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Re-synthesize prompt"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}

                          {job.project_id && (
                            <Link
                              href={`/dashboard?studio=canvas&projectId=${job.project_id}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Open project in Studio Canvas"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Modal: Keyframe Payload & Diagnostic Logs */}
      {inspectJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-2xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">Task Details & Kinematic Payload</h3>
                <p className="text-xs text-slate-500">ID: {inspectJob.id}</p>
              </div>
              <button
                onClick={() => setInspectJob(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block mb-0.5">Status</span>
                <span className="font-semibold text-slate-900 dark:text-white capitalize">{inspectJob.status}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block mb-0.5">Duration</span>
                <span className="font-semibold text-slate-900 dark:text-white font-mono">{inspectJob.duration_ms}ms</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block mb-0.5">Intensity</span>
                <span className="font-semibold text-slate-900 dark:text-white font-mono">{inspectJob.motion_intensity}%</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block mb-0.5">Tokens Used</span>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400 font-mono">{inspectJob.tokens_used || 128}</span>
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1">
                Prompt
              </span>
              <p className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300">
                {inspectJob.prompt}
              </p>
            </div>

            {inspectJob.error_message && (
              <div>
                <span className="text-xs font-semibold text-red-500 uppercase tracking-wider block mb-1">
                  Error Details
                </span>
                <p className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-xs text-red-600 dark:text-red-300 border border-red-200 dark:border-red-900">
                  {inspectJob.error_message}
                </p>
              </div>
            )}

            <div>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-1">
                Synthesized Keyframes Payload
              </span>
              <pre className="p-3 rounded-xl bg-slate-950 text-indigo-300 font-mono text-[11px] max-h-48 overflow-y-auto border border-slate-800">
                {JSON.stringify(inspectJob.result_payload || {}, null, 2)}
              </pre>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setInspectJob(null)}
                className="py-2 px-4 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
