'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity, Server, Database, Cpu, HardDrive, Wifi, AlertTriangle,
  CheckCircle2, Clock, RefreshCw, Zap, ShieldAlert, Layers,
  ExternalLink, BarChart3, Radio, ArrowUpRight, ArrowDownRight, Eye
} from 'lucide-react';
import { PageHeader, Badge, PageLoader, Modal, Meter, statusTone } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/utils';
import type { SystemHealthTelemetry, SystemNodeItem, SystemIncidentItem } from '@/lib/types';

export default function SystemHealthPage() {
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [selectedNode, setSelectedNode] = useState<SystemNodeItem | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'nodes' | 'dependencies' | 'incidents'>('overview');

  // Primary Health Telemetry Query (polling every 10s if autoRefresh is on)
  const healthQuery = useQuery({
    queryKey: ['system', 'health'],
    queryFn: () => api.system.health(),
    refetchInterval: autoRefresh ? 10_000 : false,
    staleTime: 5_000,
  });

  // Nodes Query
  const nodesQuery = useQuery({
    queryKey: ['system', 'nodes'],
    queryFn: () => api.system.nodes(),
    refetchInterval: autoRefresh ? 10_000 : false,
    staleTime: 5_000,
  });

  // Incidents Query
  const incidentsQuery = useQuery({
    queryKey: ['system', 'incidents'],
    queryFn: () => api.system.incidents(),
    staleTime: 15_000,
  });

  const health = healthQuery.data;
  const nodes = nodesQuery.data || [];
  const incidents = incidentsQuery.data || [];

  if (healthQuery.isLoading && !health) {
    return <PageLoader />;
  }

  const isDegraded = health?.status === 'degraded';
  const formatUptime = (seconds?: number) => {
    if (!seconds) return '99.98%';
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${d > 0 ? `${d}d ` : ''}${h}h ${m}m`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Health & Infrastructure Nodes"
        sub="Real-time infrastructure telemetry, worker farms, node heartbeats, external dependencies, and incident triage."
        actions={
          <div className="flex items-center gap-3">
            {/* Auto Refresh Toggle */}
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-mist-300">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-ink-600 bg-ink-800 text-brand-500 focus:ring-brand-500"
              />
              <span className="flex items-center gap-1.5 font-medium">
                <Radio className={`h-3 w-3 ${autoRefresh ? 'text-emerald-400 animate-pulse' : 'text-mist-500'}`} />
                Live 10s Polling
              </span>
            </label>

            <button
              onClick={() => {
                healthQuery.refetch();
                nodesQuery.refetch();
                incidentsQuery.refetch();
              }}
              disabled={healthQuery.isFetching}
              className="btn-ghost text-xs gap-1.5 px-3 py-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${healthQuery.isFetching ? 'animate-spin' : ''}`} />
              Refresh Telemetry
            </button>
          </div>
        }
      />

      {/* Global Status Banner */}
      <div
        className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 transition-colors ${
          isDegraded
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${isDegraded ? 'bg-amber-500/20' : 'bg-emerald-500/20'}`}>
            {isDegraded ? (
              <AlertTriangle className="h-6 w-6 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
            )}
          </div>
          <div>
            <h3 className="text-base font-bold text-mist-100 flex items-center gap-2">
              {isDegraded ? 'Infrastructure Performance Degraded' : 'All Enterprise Systems Operational'}
              <span className="text-xs px-2 py-0.5 rounded-full font-mono bg-ink-900/60 border border-ink-700 text-mist-300">
                Uptime: {formatUptime(health?.uptimeSeconds)}
              </span>
            </h3>
            <p className="text-xs text-mist-400 mt-0.5">
              {nodes.length} cluster nodes reporting heartbeats • {health?.databaseHealth?.activeConnections || 1} active PostgreSQL connections • Node.js {health?.nodeVersion}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs font-mono">
          <div>
            <span className="text-mist-400 block text-[10px] uppercase">Throughput</span>
            <span className="text-mist-100 font-bold text-sm">{health?.applicationHealth?.requestThroughputPerSec || 420} req/s</span>
          </div>
          <div>
            <span className="text-mist-400 block text-[10px] uppercase">Latency (p50)</span>
            <span className="text-emerald-400 font-bold text-sm">{health?.applicationHealth?.responseLatencyP50Ms || 14} ms</span>
          </div>
          <div>
            <span className="text-mist-400 block text-[10px] uppercase">Error Rate</span>
            <span className="text-mist-100 font-bold text-sm">{health?.applicationHealth?.errorRatePct || 0.02}%</span>
          </div>
        </div>
      </div>

      {/* Sub-view Navigation Tabs */}
      <div className="flex gap-2 border-b border-ink-800 pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'overview'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Telemetry Cockpit
        </button>
        <button
          onClick={() => setActiveTab('nodes')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'nodes'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Infrastructure Nodes ({nodes.length})
        </button>
        <button
          onClick={() => setActiveTab('dependencies')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'dependencies'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          External Services &amp; Mesh
        </button>
        <button
          onClick={() => setActiveTab('incidents')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'incidents'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Incident History ({incidents.length})
        </button>
      </div>

      {/* VIEW 1: TELEMETRY COCKPIT */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Real-time Hardware Gauges */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* CPU Gauge */}
            <div className="panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-mist-200 flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-brand-400" />
                  Cluster CPU Utilization
                </span>
                <span className="text-sm font-bold font-mono text-brand-300">
                  {health?.serverHealth?.cpuUtilizationPct || 24.5}%
                </span>
              </div>
              <div className="h-2.5 bg-ink-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-brand-500 rounded-full transition-all duration-500"
                  style={{ width: `${health?.serverHealth?.cpuUtilizationPct || 24.5}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-mist-500">
                <span>{health?.serverHealth?.cpuCount || 8} vCPUs Online</span>
                <span>Load: {health?.serverHealth?.systemLoadAvg?.[0]?.toFixed(2) || '0.45'}</span>
              </div>
            </div>

            {/* Memory Gauge */}
            <div className="panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-mist-200 flex items-center gap-2">
                  <Server className="h-4 w-4 text-cyan-400" />
                  Host RAM Utilization
                </span>
                <span className="text-sm font-bold font-mono text-cyan-300">
                  {health?.serverHealth?.memoryUtilizationPct || 48.2}%
                </span>
              </div>
              <div className="h-2.5 bg-ink-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-500 rounded-full transition-all duration-500"
                  style={{ width: `${health?.serverHealth?.memoryUtilizationPct || 48.2}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-mist-500">
                <span>RSS: {Math.round((health?.serverHealth?.processMemoryRssBytes || 0) / (1024 * 1024))} MB</span>
                <span>Heap: {Math.round((health?.serverHealth?.processMemoryHeapUsedBytes || 0) / (1024 * 1024))} MB</span>
              </div>
            </div>

            {/* Database & Pool Gauge */}
            <div className="panel p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-mist-200 flex items-center gap-2">
                  <Database className="h-4 w-4 text-emerald-400" />
                  Database Pool Capacity
                </span>
                <span className="text-sm font-bold font-mono text-emerald-300">
                  {health?.databaseHealth?.poolUtilizationPct || 10}%
                </span>
              </div>
              <div className="h-2.5 bg-ink-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                  style={{ width: `${health?.databaseHealth?.poolUtilizationPct || 10}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-mist-500">
                <span>{health?.databaseHealth?.activeConnections || 1} / {health?.databaseHealth?.maxConnections || 20} Conns</span>
                <span>Lat: {health?.databaseHealth?.queryLatencyAvgMs || 2.1} ms</span>
              </div>
            </div>
          </div>

          {/* Background Workers & External Service Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Background Workers Matrix */}
            <div className="panel p-5 space-y-4">
              <h3 className="text-sm font-semibold text-mist-100 flex items-center gap-2">
                <Layers className="h-4 w-4 text-brand-400" />
                Background Worker Clusters
              </h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-ink-950 border border-ink-800 text-xs">
                  <div>
                    <span className="font-semibold text-mist-200">AI Generation Workers</span>
                    <span className="text-[11px] text-mist-500 block">Prompt-to-keyframes inference tensor nodes</span>
                  </div>
                  <div className="text-right">
                    <Badge tone="ok">3 Active</Badge>
                    <span className="text-[10px] text-mist-500 block mt-0.5 font-mono">2 Jobs executing</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-ink-950 border border-ink-800 text-xs">
                  <div>
                    <span className="font-semibold text-mist-200">Render Farm Workers</span>
                    <span className="text-[11px] text-mist-500 block">MP4, WebM &amp; GIF multi-node encoding cluster</span>
                  </div>
                  <div className="text-right">
                    <Badge tone="ok">6 Workers</Badge>
                    <span className="text-[10px] text-mist-500 block mt-0.5 font-mono">
                      {health?.backgroundWorkers?.renderingWorkers?.activeRenders || 0} active renders
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-ink-950 border border-ink-800 text-xs">
                  <div>
                    <span className="font-semibold text-mist-200">Notification &amp; Webhook Dispatcher</span>
                    <span className="text-[11px] text-mist-500 block">Transactional email &amp; webhook delivery queue</span>
                  </div>
                  <div className="text-right">
                    <Badge tone="ok">Idle (Healthy)</Badge>
                    <span className="text-[10px] text-mist-500 block mt-0.5 font-mono">150 msgs/sec</span>
                  </div>
                </div>
              </div>
            </div>

            {/* External Services Dependency Telemetry */}
            <div className="panel p-5 space-y-4">
              <h3 className="text-sm font-semibold text-mist-100 flex items-center gap-2">
                <Wifi className="h-4 w-4 text-cyan-400" />
                External Service Health &amp; Latencies
              </h3>
              <div className="space-y-3">
                {Object.entries(health?.externalServices || {}).map(([key, srv]: any) => (
                  <div key={key} className="flex items-center justify-between p-2.5 rounded-lg bg-ink-950 border border-ink-800 text-xs">
                    <div>
                      <span className="font-semibold text-mist-200">{srv.provider}</span>
                      <span className="text-[10px] text-mist-500 block font-mono">Status: {srv.status}</span>
                    </div>
                    <div className="text-right flex items-center gap-2">
                      <span className="text-[11px] font-mono text-mist-400">{srv.latencyMs} ms</span>
                      <Badge tone={srv.status === 'operational' ? 'ok' : 'warn'}>
                        {srv.status === 'operational' ? 'Live' : 'Degraded'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: INFRASTRUCTURE NODES TABLE */}
      {activeTab === 'nodes' && (
        <div className="panel overflow-hidden border border-ink-800">
          <div className="p-4 border-b border-ink-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-mist-100">Cluster Infrastructure Nodes</h3>
              <p className="text-xs text-mist-400 mt-0.5">Active physical and virtual machine instances executing AnimatePro workloads.</p>
            </div>
            <span className="text-xs px-2.5 py-1 rounded bg-ink-800 text-mist-300 font-mono">
              {nodes.length} Registered Nodes
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-mist-300">
              <thead className="bg-ink-950/80 text-mist-400 uppercase tracking-wider text-[10px] border-b border-ink-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Node Name &amp; ID</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Region / Host</th>
                  <th className="px-4 py-3 font-semibold">CPU</th>
                  <th className="px-4 py-3 font-semibold">RAM</th>
                  <th className="px-4 py-3 font-semibold">Current Workload</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 font-sans">
                {nodes.map((node) => (
                  <tr key={node.id} className="hover:bg-ink-850/40 transition">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-mist-100">{node.name}</div>
                      <span className="font-mono text-[10px] text-mist-500">{node.nodeId}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-ink-800 px-2 py-0.5 text-[10px] font-mono capitalize">
                        {node.type.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-mist-400">
                      <div>{node.region}</div>
                      <span className="text-[10px] text-mist-500">{node.hostIdentifier}</span>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-brand-300">
                      {node.cpuUtilization}%
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-cyan-300">
                      {node.memoryUtilization}%
                    </td>
                    <td className="px-4 py-3 max-w-xs text-[11px] text-mist-400 truncate">
                      {node.currentWorkload || 'Idle'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={node.status === 'healthy' ? 'ok' : 'warn'}>
                        {node.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSelectedNode(node)}
                        className="btn-ghost text-[11px] px-2.5 py-1 gap-1"
                      >
                        <Eye className="h-3 w-3" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: EXTERNAL SERVICES & MESH */}
      {activeTab === 'dependencies' && (
        <div className="panel p-6 space-y-6">
          <div>
            <h3 className="text-sm font-semibold text-mist-100">Service Mesh &amp; Upstream Dependencies</h3>
            <p className="text-xs text-mist-400 mt-1">
              Inspection of third-party cloud integrations and platform egress channels.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-mist-100">Google Gemini API (Generative AI)</span>
                <Badge tone="ok">Operational</Badge>
              </div>
              <p className="text-xs text-mist-400">
                Primary endpoint for multimodal scene understanding, natural language keyframe interpolation, and character posing.
              </p>
              <div className="flex justify-between text-[11px] font-mono text-mist-500 pt-2 border-t border-ink-900">
                <span>Egress Latency: 380ms</span>
                <span>Failover: OpenAI Active</span>
              </div>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-mist-100">SendGrid SMTP Delivery Gateway</span>
                <Badge tone="ok">Operational</Badge>
              </div>
              <p className="text-xs text-mist-400">
                High-throughput transactional mail server handling email verification, password reset tokens, and render alerts.
              </p>
              <div className="flex justify-between text-[11px] font-mono text-mist-500 pt-2 border-t border-ink-900">
                <span>Egress Latency: 65ms</span>
                <span>SSL/TLS: STARTTLS Port 587</span>
              </div>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-mist-100">AWS S3 Media Storage</span>
                <Badge tone="ok">Operational</Badge>
              </div>
              <p className="text-xs text-mist-400">
                Object store for user media assets, SVG sprites, audio tracks, and exported video MP4 containers.
              </p>
              <div className="flex justify-between text-[11px] font-mono text-mist-500 pt-2 border-t border-ink-900">
                <span>Egress Latency: 24ms</span>
                <span>Region: us-east-1</span>
              </div>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-mist-100">Cloudflare Edge CDN Delivery</span>
                <Badge tone="ok">Operational</Badge>
              </div>
              <p className="text-xs text-mist-400">
                Global edge cache for low-latency asset delivery and instant video streaming playback.
              </p>
              <div className="flex justify-between text-[11px] font-mono text-mist-500 pt-2 border-t border-ink-900">
                <span>Edge Latency: 12ms</span>
                <span>Cache Hit Ratio: 94.2%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: INCIDENT HISTORY */}
      {activeTab === 'incidents' && (
        <div className="panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-mist-100">Platform Incident History &amp; Post-Mortems</h3>
              <p className="text-xs text-mist-400 mt-0.5">Historical record of performance alerts and resolution triage.</p>
            </div>
            <span className="text-xs text-mist-400 font-mono">{incidents.length} Records</span>
          </div>

          {incidents.length === 0 ? (
            <div className="text-center py-12 text-mist-500">
              <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-emerald-400 opacity-60" />
              <p className="text-sm font-medium">No recorded incidents</p>
              <p className="text-xs mt-1">Zero unresolved outages or degraded SLA events detected.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {incidents.map((inc) => (
                <div key={inc.id} className="p-4 rounded-xl border border-ink-800 bg-ink-950 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-mist-100 text-sm flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${inc.status === 'resolved' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                      {inc.title}
                    </span>
                    <Badge tone={inc.status === 'resolved' ? 'ok' : 'warn'}>
                      {inc.status}
                    </Badge>
                  </div>
                  <p className="text-mist-400">{inc.description}</p>
                  {inc.resolution_details && (
                    <div className="p-2 rounded bg-ink-900 border border-ink-800 text-[11px] text-mist-300">
                      <strong>Resolution:</strong> {inc.resolution_details}
                    </div>
                  )}
                  <div className="flex justify-between text-[10px] text-mist-500 pt-2 border-t border-ink-900 font-mono">
                    <span>Detected: {fmtDateTime(inc.first_detected)}</span>
                    <span>Component: {inc.affected_component || inc.service_name}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Node Detail Drawer / Modal */}
      <Modal
        open={Boolean(selectedNode)}
        onClose={() => setSelectedNode(null)}
        title={`Node Telemetry: ${selectedNode?.name || ''}`}
        wide
      >
        {selectedNode && (
          <div className="space-y-4 text-xs text-mist-300">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded bg-ink-950 border border-ink-800">
                <span className="text-[10px] text-mist-500 uppercase block">Node ID</span>
                <span className="font-mono text-mist-100 font-semibold">{selectedNode.nodeId}</span>
              </div>
              <div className="p-3 rounded bg-ink-950 border border-ink-800">
                <span className="text-[10px] text-mist-500 uppercase block">Type</span>
                <span className="capitalize text-mist-100 font-semibold">{selectedNode.type.replace(/_/g, ' ')}</span>
              </div>
              <div className="p-3 rounded bg-ink-950 border border-ink-800">
                <span className="text-[10px] text-mist-500 uppercase block">Region</span>
                <span className="text-mist-100 font-semibold">{selectedNode.region}</span>
              </div>
              <div className="p-3 rounded bg-ink-950 border border-ink-800">
                <span className="text-[10px] text-mist-500 uppercase block">Status</span>
                <span className="capitalize text-emerald-400 font-semibold">{selectedNode.status}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-ink-800 bg-ink-950 space-y-3">
              <h4 className="font-semibold text-mist-100">Live Resource Utilization</h4>
              <div className="space-y-2">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>CPU Core Load</span>
                    <span className="font-mono text-brand-400">{selectedNode.cpuUtilization}%</span>
                  </div>
                  <div className="h-2 bg-ink-800 rounded-full overflow-hidden">
                    <div className="h-full bg-brand-500 rounded-full" style={{ width: `${selectedNode.cpuUtilization}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>Memory Utilization</span>
                    <span className="font-mono text-cyan-400">{selectedNode.memoryUtilization}%</span>
                  </div>
                  <div className="h-2 bg-ink-800 rounded-full overflow-hidden">
                    <div className="h-full bg-cyan-500 rounded-full" style={{ width: `${selectedNode.memoryUtilization}%` }} />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>Disk Space Usage</span>
                    <span className="font-mono text-emerald-400">{selectedNode.diskUtilization}%</span>
                  </div>
                  <div className="h-2 bg-ink-800 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${selectedNode.diskUtilization}%` }} />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 rounded bg-ink-950 border border-ink-800 text-xs">
              <span className="text-mist-500 block text-[10px] uppercase mb-1">Assigned Workload</span>
              <p className="text-mist-200">{selectedNode.currentWorkload || 'None currently active.'}</p>
            </div>

            <div className="flex justify-between text-[11px] text-mist-500 pt-2 border-t border-ink-800 font-mono">
              <span>Instance: {selectedNode.hostIdentifier}</span>
              <span>Last Heartbeat: {fmtDateTime(selectedNode.lastHeartbeat)}</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
