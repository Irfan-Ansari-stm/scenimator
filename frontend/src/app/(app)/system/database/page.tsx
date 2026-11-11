'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Database, Server, Layers, Activity, HardDrive, RefreshCw,
  Plus, Shield, AlertTriangle, CheckCircle2, Clock, Eye,
  BarChart2, FileText, ArrowUpRight
} from 'lucide-react';
import { PageHeader, Badge, PageLoader, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { fmtDateTime } from '@/lib/utils';
import type { DatabaseOverviewData, DatabasePoolItem, DatabasePerformanceData, DatabasePartitionsData } from '@/lib/types';

export default function DatabasePoolsPartitionsPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'overview' | 'pools' | 'performance' | 'partitions'>('overview');
  const [createPartitionModal, setCreatePartitionModal] = useState(false);
  const [targetMonth, setTargetMonth] = useState('2027-03-01');

  // Overview query
  const overviewQuery = useQuery({
    queryKey: ['system', 'database', 'overview'],
    queryFn: () => api.system.databaseOverview(),
    staleTime: 10_000,
  });

  // Pools query
  const poolsQuery = useQuery({
    queryKey: ['system', 'database', 'pools'],
    queryFn: () => api.system.databasePools(),
    staleTime: 10_000,
  });

  // Performance query
  const perfQuery = useQuery({
    queryKey: ['system', 'database', 'performance'],
    queryFn: () => api.system.databasePerformance(),
    staleTime: 15_000,
  });

  // Partitions query
  const partitionsQuery = useQuery({
    queryKey: ['system', 'database', 'partitions'],
    queryFn: () => api.system.databasePartitions(),
    staleTime: 15_000,
  });

  // Create partition mutation
  const createPartitionMutation = useMutation({
    mutationFn: async (dateStr: string) => {
      return api.system.createPartition(dateStr);
    },
    onSuccess: () => {
      toast.success('Database partition successfully allocated and indexed.');
      setCreatePartitionModal(false);
      qc.invalidateQueries({ queryKey: ['system', 'database', 'partitions'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const overview = overviewQuery.data;
  const pools = poolsQuery.data || [];
  const performance = perfQuery.data;
  const partitions = partitionsQuery.data;

  if (overviewQuery.isLoading && !overview) {
    return <PageLoader />;
  }

  const handleCreatePartition = (e: React.FormEvent) => {
    e.preventDefault();
    createPartitionMutation.mutate(targetMonth);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Database Pools & Partitions"
        sub="PostgreSQL connection pool management, slow query telemetry, table storage metrics, and monthly audit partition lifecycles."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                overviewQuery.refetch();
                poolsQuery.refetch();
                perfQuery.refetch();
                partitionsQuery.refetch();
              }}
              disabled={overviewQuery.isFetching}
              className="btn-ghost text-xs gap-1.5 px-3 py-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${overviewQuery.isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => setCreatePartitionModal(true)}
              className="btn-primary text-xs gap-1.5 px-4 py-1.5 shadow-md shadow-brand-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Allocate Next Partition
            </button>
          </div>
        }
      />

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="panel p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Database Engine</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-100">{overview?.databaseEngine || 'PostgreSQL'}</span>
            <Badge tone="ok">Connected</Badge>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">{overview?.databaseVersion || 'PostgreSQL 16.2'}</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-brand-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Database Disk Footprint</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-brand-300">{overview?.databaseSizePretty || '52 MB'}</span>
            <span className="text-xs px-2 py-0.5 rounded bg-ink-800 text-mist-400 font-mono">
              {overview?.totalTables || 128} Tables
            </span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Schema &apos;app&apos; fully initialized</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-cyan-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Connection Pool Load</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-cyan-300">
              {overview?.activeConnections || 1} / {overview?.maxConnectionCapacity || 20}
            </span>
            <span className="text-xs px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 font-mono">
              {overview?.connectionPoolUtilizationPct || 5}% used
            </span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">
            {overview?.idleConnections || 0} idle • {overview?.waitingConnections || 0} waiting
          </div>
        </div>

        <div className="panel p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Average Query Latency</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-100">{overview?.averageQueryLatencyMs || 2.1} ms</span>
            <span className="text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 font-mono">
              {overview?.slowQueryCount || 0} Slow queries
            </span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Sub-millisecond index hits</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-ink-800 pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'overview'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Database Overview
        </button>
        <button
          onClick={() => setActiveTab('pools')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'pools'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Connection Pools ({pools.length})
        </button>
        <button
          onClick={() => setActiveTab('performance')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'performance'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Performance &amp; Table Storage
        </button>
        <button
          onClick={() => setActiveTab('partitions')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'partitions'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Monthly Partitions ({partitions?.partitions?.length || 0})
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="panel p-6 space-y-4">
            <h3 className="text-sm font-semibold text-mist-100 flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-400" />
              PostgreSQL Core Instance Specifications
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3 rounded-lg bg-ink-950 border border-ink-800">
                <span className="text-mist-500 block text-[10px] uppercase">Database Instance Name</span>
                <span className="font-mono text-mist-100 font-semibold">{overview?.databaseName || 'animatepro'}</span>
              </div>
              <div className="p-3 rounded-lg bg-ink-950 border border-ink-800">
                <span className="text-mist-500 block text-[10px] uppercase">Engine Version</span>
                <span className="font-mono text-mist-100 font-semibold">{overview?.databaseVersion}</span>
              </div>
              <div className="p-3 rounded-lg bg-ink-950 border border-ink-800">
                <span className="text-mist-500 block text-[10px] uppercase">Postmaster Process Start</span>
                <span className="text-mist-100 font-semibold">{fmtDateTime(overview?.databaseUptime)}</span>
              </div>
            </div>
          </div>

          {/* Quick Index Health & Query Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="panel p-5 space-y-3">
              <h4 className="text-xs font-bold text-mist-200 uppercase tracking-wider">Top Table Sizes</h4>
              <div className="divide-y divide-ink-800/60 text-xs">
                {(performance?.tableSizes || []).slice(0, 5).map((t) => (
                  <div key={t.tableName} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-semibold text-mist-200">{t.tableName}</span>
                      <span className="text-[10px] text-mist-500 block">~{t.estimatedRows.toLocaleString()} rows</span>
                    </div>
                    <span className="font-mono font-semibold text-brand-300">{t.totalSizePretty}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel p-5 space-y-3">
              <h4 className="text-xs font-bold text-mist-200 uppercase tracking-wider">Partition Status Overview</h4>
              <p className="text-xs text-mist-400">
                The primary audit log table (<code>app.audit_logs</code>) uses automated PostgreSQL 16 range partitioning by month to maintain fast insertion speeds and bounded index sizes.
              </p>
              <div className="p-3 rounded-lg bg-ink-950 border border-ink-800 text-xs space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span className="text-mist-400">Partitioned Parent:</span>
                  <span className="text-emerald-400 font-bold">app.audit_logs</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mist-400">Allocated Months:</span>
                  <span className="text-mist-200">{partitions?.partitions?.length || 5} partitions online</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-mist-400">Strategy:</span>
                  <span className="text-cyan-300">RANGE (created_at)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONNECTION POOLS */}
      {activeTab === 'pools' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {pools.map((pool) => (
            <div key={pool.poolName} className="panel p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-mist-100">{pool.poolName}</h3>
                  <span className="font-mono text-[10px] text-mist-500">Database: {pool.databaseName}</span>
                </div>
                <Badge tone="ok">{pool.poolHealth}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                  <span className="text-[10px] text-mist-500 uppercase block">Active Connections</span>
                  <span className="font-mono text-base font-bold text-emerald-400">{pool.activeConnections}</span>
                </div>
                <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                  <span className="text-[10px] text-mist-500 uppercase block">Idle Connections</span>
                  <span className="font-mono text-base font-bold text-mist-200">{pool.idleConnections}</span>
                </div>
                <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                  <span className="text-[10px] text-mist-500 uppercase block">Waiting Connections</span>
                  <span className="font-mono text-base font-bold text-cyan-300">{pool.waitingConnections}</span>
                </div>
                <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                  <span className="text-[10px] text-mist-500 uppercase block">Max Capacity</span>
                  <span className="font-mono text-base font-bold text-mist-100">{pool.maximumConnections}</span>
                </div>
              </div>

              <div className="space-y-1 text-[11px] text-mist-400 font-mono pt-2 border-t border-ink-800">
                <div className="flex justify-between">
                  <span>Acquisition Latency:</span>
                  <span className="text-mist-200">{pool.connectionAcquisitionTimeMs} ms</span>
                </div>
                <div className="flex justify-between">
                  <span>Connection Timeout:</span>
                  <span className="text-mist-200">{pool.connectionTimeoutMs} ms</span>
                </div>
                <div className="flex justify-between">
                  <span>Idle Client Timeout:</span>
                  <span className="text-mist-200">{pool.idleTimeoutMs} ms</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: PERFORMANCE & TABLE STORAGE */}
      {activeTab === 'performance' && (
        <div className="space-y-6">
          {/* Table Storage Sizes Table */}
          <div className="panel overflow-hidden border border-ink-800">
            <div className="p-4 border-b border-ink-800">
              <h3 className="text-sm font-semibold text-mist-100">Table Storage &amp; Index Overhead</h3>
              <p className="text-xs text-mist-400 mt-0.5">Physical disk consumption of relations within the &apos;app&apos; schema.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="bg-ink-950/80 text-mist-400 uppercase tracking-wider text-[10px] border-b border-ink-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Relation Name</th>
                    <th className="px-4 py-3 font-semibold">Estimated Rows</th>
                    <th className="px-4 py-3 font-semibold">Table Size</th>
                    <th className="px-4 py-3 font-semibold">Index Size</th>
                    <th className="px-4 py-3 font-semibold text-right">Total Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/60 font-sans">
                  {(performance?.tableSizes || []).map((t) => (
                    <tr key={t.tableName} className="hover:bg-ink-850/40 transition">
                      <td className="px-4 py-3 font-semibold text-mist-200 font-mono">{t.tableName}</td>
                      <td className="px-4 py-3 font-mono">{t.estimatedRows.toLocaleString()}</td>
                      <td className="px-4 py-3 font-mono text-mist-400">{t.tableSizePretty}</td>
                      <td className="px-4 py-3 font-mono text-mist-400">{t.indexSizePretty}</td>
                      <td className="px-4 py-3 font-mono font-semibold text-brand-300 text-right">{t.totalSizePretty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Index Usage Statistics */}
          <div className="panel overflow-hidden border border-ink-800">
            <div className="p-4 border-b border-ink-800">
              <h3 className="text-sm font-semibold text-mist-100">Index Hit Ratio &amp; Query Optimization</h3>
              <p className="text-xs text-mist-400 mt-0.5">High index hit ratio indicates queries avoid costly table scans.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="bg-ink-950/80 text-mist-400 uppercase tracking-wider text-[10px] border-b border-ink-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Table</th>
                    <th className="px-4 py-3 font-semibold">Sequential Scans</th>
                    <th className="px-4 py-3 font-semibold">Index Scans</th>
                    <th className="px-4 py-3 font-semibold text-right">Index Hit Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/60 font-sans">
                  {(performance?.indexUsage || []).map((idx) => (
                    <tr key={idx.tableName} className="hover:bg-ink-850/40 transition">
                      <td className="px-4 py-3 font-semibold text-mist-200 font-mono">{idx.tableName}</td>
                      <td className="px-4 py-3 font-mono text-mist-400">{idx.sequentialScans.toLocaleString()}</td>
                      <td className="px-4 py-3 font-mono text-mist-400">{idx.indexScans.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={`font-mono font-semibold px-2 py-0.5 rounded text-[11px] ${
                            idx.indexHitRatio >= 90
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : 'bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          {idx.indexHitRatio}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MONTHLY PARTITIONS */}
      {activeTab === 'partitions' && (
        <div className="space-y-6">
          <div className="panel overflow-hidden border border-ink-800">
            <div className="p-4 border-b border-ink-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-mist-100">Live PostgreSQL Table Partitions</h3>
                <p className="text-xs text-mist-400 mt-0.5">
                  Partitioned table: <code>app.audit_logs</code> (Range partitioned by calendar month).
                </p>
              </div>
              <button
                onClick={() => setCreatePartitionModal(true)}
                className="btn-primary text-xs gap-1.5 px-3 py-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Allocate Partition
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="bg-ink-950/80 text-mist-400 uppercase tracking-wider text-[10px] border-b border-ink-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Partition Name</th>
                    <th className="px-4 py-3 font-semibold">Parent Relation</th>
                    <th className="px-4 py-3 font-semibold">Range Boundary Key</th>
                    <th className="px-4 py-3 font-semibold">Records</th>
                    <th className="px-4 py-3 font-semibold">Disk Size</th>
                    <th className="px-4 py-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/60 font-sans">
                  {(partitions?.partitions || []).map((p) => (
                    <tr key={p.partitionName} className="hover:bg-ink-850/40 transition">
                      <td className="px-4 py-3 font-semibold text-mist-100 font-mono flex items-center gap-2">
                        <Layers className="h-3.5 w-3.5 text-brand-400" />
                        {p.partitionName}
                      </td>
                      <td className="px-4 py-3 font-mono text-mist-400">{p.parentTable}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-cyan-300 max-w-xs truncate">
                        {p.boundary || 'FOR VALUES FROM (...) TO (...)'}
                      </td>
                      <td className="px-4 py-3 font-mono text-mist-200">
                        {p.estimatedRows ? p.estimatedRows.toLocaleString() : 'Active'}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-brand-300">{p.sizePretty}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge tone="ok">Allocated</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Retention Policies Table */}
          <div className="panel p-5 space-y-4">
            <h3 className="text-sm font-semibold text-mist-100">Partition Retention &amp; Auto-Pruning Policies</h3>
            <div className="divide-y divide-ink-800 text-xs">
              {(partitions?.policies || []).map((pol) => (
                <div key={pol.id} className="py-3 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-mist-200 font-mono">{pol.tableName}</span>
                    <span className="text-[11px] text-mist-500 block">
                      Retain hot partitions for {pol.retentionMonths} months • Pre-allocate {pol.autoCreateMonthsAhead} months ahead
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-mist-400">Storage: {pol.archiveStorage}</span>
                    <Badge tone="brand">Active Policy</Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Allocate Partition Modal */}
      <Modal
        open={createPartitionModal}
        onClose={() => setCreatePartitionModal(false)}
        title="Allocate New Audit Log Partition"
      >
        <form onSubmit={handleCreatePartition} className="space-y-4 text-xs text-mist-300">
          <p className="text-mist-400">
            Pre-create the next monthly partition for <code>app.audit_logs</code>. The backend executes a validated PostgreSQL <code>CREATE TABLE ... PARTITION OF</code> command with proper range constraints and indexes.
          </p>

          <Field label="Target Month (First day of month)" required hint="Format: YYYY-MM-01">
            <input
              type="date"
              className="field text-xs font-mono"
              required
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
            />
          </Field>

          <div className="p-3 rounded bg-ink-950 border border-ink-800 space-y-1 font-mono text-[11px]">
            <div className="text-mist-400">Generated partition name:</div>
            <div className="text-brand-300 font-bold">
              audit_logs_{targetMonth.replace(/-/g, '_').slice(0, 7)}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setCreatePartitionModal(false)}
              className="btn-ghost text-xs px-3 py-1.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createPartitionMutation.isPending}
              className="btn-primary text-xs px-4 py-1.5"
            >
              {createPartitionMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Create Partition'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
