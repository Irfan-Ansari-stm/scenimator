'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Server,
  Cpu,
  Activity,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Power,
  Trash2,
  Plus,
  RefreshCw,
  HardDrive,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { RenderWorkerItem, RenderSummary } from '@/lib/types';
import { fmtBytes, timeAgo } from '@/lib/utils';
import { RegisterWorkerModal } from '@/components/render/RegisterWorkerModal';

export default function RenderFarmWorkersPage() {
  const qc = useQueryClient();
  const [registerOpen, setRegisterOpen] = useState(false);

  // Workers List
  const { data: workers = [], isLoading, refetch, isFetching } = useQuery<RenderWorkerItem[]>({
    queryKey: ['render', 'workers'],
    queryFn: () => api.render.workers.list(),
    refetchInterval: 8_000,
  });

  // Summary Metrics
  const { data: summary } = useQuery<RenderSummary>({
    queryKey: ['render', 'summary'],
    queryFn: () => api.render.summary(),
    refetchInterval: 10_000,
  });

  const toggleWorkerStatus = useMutation({
    mutationFn: ({ id, status, is_active }: { id: string; status: any; is_active: boolean }) =>
      api.render.workers.update(id, { status, is_active }),
    onSuccess: () => {
      toast.success('Worker status updated');
      qc.invalidateQueries({ queryKey: ['render', 'workers'] });
    },
    onError: (err: any) => toast.error('Update failed', { description: err.message }),
  });

  const deleteWorker = useMutation({
    mutationFn: (id: string) => api.render.workers.delete(id),
    onSuccess: () => {
      toast.success('Worker node removed from farm');
      qc.invalidateQueries({ queryKey: ['render', 'workers'] });
    },
    onError: (err: any) => toast.error('Delete failed', { description: err.message }),
  });

  const telemetry = summary?.systemTelemetry;

  return (
    <div className="space-y-6">
      {/* Header & Dynamic Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 text-xs text-ink-400 mb-1">
            <Link href="/dashboard" className="hover:text-ink-200 transition-colors">
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-ink-300">Render & Export Engine</span>
            <span>/</span>
            <span className="text-brand-400 font-medium">Render Farm & Workers</span>
          </nav>
          <h1 className="text-2xl font-bold text-ink-100 flex items-center gap-2.5">
            <Server className="w-6 h-6 text-brand-400" />
            Render Farm & Compute Nodes
          </h1>
          <p className="text-sm text-ink-400 mt-0.5">
            Infrastructure telemetry, worker node concurrency, and distributed encoding cluster health
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => refetch()}
            className="p-2.5 bg-ink-900 border border-ink-800 text-ink-300 hover:text-ink-100 hover:bg-ink-800 rounded-xl transition-colors"
            title="Refresh workers"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-brand-400' : ''}`} />
          </button>
          <button
            onClick={() => setRegisterOpen(true)}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Connect Compute Node
          </button>
        </div>
      </div>

      {/* Farm Overview Telemetry */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>Total Compute Nodes</span>
            <Server className="w-4 h-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold text-ink-100">{workers.length} Nodes</div>
          <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {workers.filter((w) => w.status === 'online' || w.status === 'idle').length} Active & Ready
          </div>
        </div>

        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>Farm Render Concurrency</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400">
            {workers.reduce((acc, w) => acc + (w.current_jobs || 0), 0)} /{' '}
            {workers.reduce((acc, w) => acc + (w.max_concurrency || 0), 0)} Jobs
          </div>
          <div className="text-[11px] text-ink-400 mt-1">Available processing slots</div>
        </div>

        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>Host CPU Utilization</span>
            <Cpu className="w-4 h-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold text-ink-100">{telemetry?.cpuUsagePct ?? 14}%</div>
          <div className="text-[11px] text-ink-400 mt-1 truncate">
            {telemetry?.cpuCores ?? 8} Physical / Logical Cores
          </div>
        </div>

        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>System Memory Pool</span>
            <Activity className="w-4 h-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold text-ink-100">{telemetry?.memoryUsagePct ?? 42}%</div>
          <div className="text-[11px] text-ink-400 mt-1">
            {telemetry?.memoryTotalBytes ? fmtBytes(telemetry.memoryTotalBytes) : '16 GB'} Total System RAM
          </div>
        </div>
      </div>

      {/* Compute Nodes Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isLoading ? (
          <div className="col-span-full p-12 text-center text-ink-400">
            <Clock className="w-6 h-6 animate-spin mx-auto text-brand-400 mb-2" />
            Loading render farm compute nodes...
          </div>
        ) : workers.length === 0 ? (
          <div className="col-span-full p-12 bg-ink-900 border border-ink-800 rounded-2xl text-center text-ink-400">
            No worker nodes connected.
          </div>
        ) : (
          workers.map((worker) => {
            const isOnline = worker.status === 'online' || worker.status === 'idle' || worker.status === 'busy';
            const loadPct = worker.max_concurrency > 0
              ? Math.round(((worker.current_jobs || 0) / worker.max_concurrency) * 100)
              : 0;

            return (
              <div
                key={worker.id}
                className="p-6 bg-ink-900 border border-ink-800 rounded-2xl shadow-sm flex flex-col justify-between hover:border-ink-700 transition-colors"
              >
                <div>
                  {/* Top Bar */}
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`p-3 rounded-xl border ${
                          isOnline
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                            : 'bg-ink-800 text-ink-400 border-ink-700'
                        }`}
                      >
                        <Server className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-ink-100">{worker.name}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                              worker.status === 'busy'
                                ? 'bg-amber-500/20 text-amber-400'
                                : worker.status === 'idle' || worker.status === 'online'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-ink-800 text-ink-400'
                            }`}
                          >
                            {worker.status}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-ink-400 mt-0.5">
                          {worker.hostname} &bull; {worker.ip_address}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() =>
                          toggleWorkerStatus.mutate({
                            id: worker.id,
                            status: worker.status === 'maintenance' ? 'idle' : 'maintenance',
                            is_active: worker.status === 'maintenance',
                          })
                        }
                        className={`p-2 rounded-lg border transition-colors ${
                          worker.status === 'maintenance'
                            ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                            : 'bg-ink-800 text-ink-300 hover:text-ink-100 border-ink-700'
                        }`}
                        title={worker.status === 'maintenance' ? 'Exit maintenance mode' : 'Put in maintenance mode'}
                      >
                        <Power className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => {
                          if (confirm(`Remove compute node "${worker.name}" from render farm?`)) {
                            deleteWorker.mutate(worker.id);
                          }
                        }}
                        className="p-2 rounded-lg bg-ink-800 text-ink-400 hover:text-red-400 border border-ink-700 transition-colors"
                        title="Remove node"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Node Hardware & Specs */}
                  <div className="grid grid-cols-2 gap-3 mb-4 p-3 bg-ink-950 rounded-xl border border-ink-800 text-xs">
                    <div>
                      <span className="text-ink-400 block text-[11px]">System Environment</span>
                      <span className="text-ink-200 font-medium">
                        {worker.system_info?.os || 'Linux Ubuntu / Windows'}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-400 block text-[11px]">Hardware Acceleration</span>
                      <span className="text-ink-200 font-medium truncate block">
                        {worker.system_info?.gpu || 'CPU Multi-threaded Engine'}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-400 block text-[11px]">Encoder Pipeline</span>
                      <span className="text-ink-200 font-mono text-[11px]">
                        {worker.system_info?.ffmpeg || 'FFmpeg 7.0 NVENC / x264'}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-400 block text-[11px]">Last Heartbeat</span>
                      <span className="text-ink-200 font-medium">
                        {worker.last_heartbeat_at ? timeAgo(worker.last_heartbeat_at) : 'Active now'}
                      </span>
                    </div>
                  </div>

                  {/* Capabilities Tags */}
                  <div className="mb-4">
                    <span className="text-[11px] font-semibold text-ink-400 uppercase tracking-wider block mb-1.5">
                      Supported Encoders & Containers
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(worker.capabilities || []).map((cap: string, i: number) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-ink-800 text-ink-300 border border-ink-700/50 uppercase"
                        >
                          {cap}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Concurrency & Utilization Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-ink-400">Node Job Slot Concurrency</span>
                      <span className="font-semibold text-ink-200">
                        {worker.current_jobs || 0} / {worker.max_concurrency} ({loadPct}%)
                      </span>
                    </div>
                    <div className="w-full bg-ink-950 rounded-full h-2 overflow-hidden border border-ink-800">
                      <div
                        className={`h-full transition-all duration-300 ${
                          loadPct >= 80 ? 'bg-amber-500' : 'bg-brand-500'
                        }`}
                        style={{ width: `${Math.max(4, loadPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Telemetry Footer */}
                <div className="mt-5 pt-4 border-t border-ink-800 flex items-center justify-between text-xs text-ink-400">
                  <div className="flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-brand-400" />
                    <span>CPU: {worker.metrics?.cpu_pct ?? 12}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-emerald-400" />
                    <span>RAM: {worker.metrics?.memory_pct ?? 34}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Up: {Math.round((worker.metrics?.uptime_sec || 3600) / 3600)}h</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Connect Compute Node Modal */}
      <RegisterWorkerModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
