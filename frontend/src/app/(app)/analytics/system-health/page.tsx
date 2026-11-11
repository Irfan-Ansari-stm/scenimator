'use client';

import React, { useState } from 'react';
import { 
  Activity, Server, Database, HardDrive, Cpu, AlertTriangle, 
  CheckCircle2, Clock, ShieldAlert, RefreshCw, Edit3, Check, Filter
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageLoader, Empty, Badge, Modal, Spinner, errMsg } from '@/components/ui';
import { AnalyticsHeader } from '@/components/analytics/AnalyticsHeader';
import { KpiCard } from '@/components/analytics/KpiCard';
import type { SystemHealthData, SystemIncidentsResponse, SystemIncident } from '@/lib/types';
import { fmtDateTime, cn } from '@/lib/utils';
import { toast } from 'sonner';

export default function SystemHealthPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [range, setRange] = useState<string>('30d');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [editingIncident, setEditingIncident] = useState<SystemIncident | null>(null);
  const [newStatus, setNewStatus] = useState<string>('investigating');
  const [resolutionText, setResolutionText] = useState<string>('');

  // Fetch Live Telemetry
  const healthQuery = useQuery<SystemHealthData>({
    queryKey: ['analytics', 'system-health'],
    queryFn: () => api.analytics.getSystemHealth(),
    staleTime: 15_000,
  });

  // Fetch System Incidents
  const incidentsQuery = useQuery<SystemIncidentsResponse>({
    queryKey: ['analytics', 'system-incidents', { status: statusFilter, severity: severityFilter, page }],
    queryFn: () => api.analytics.listIncidents({
      status: statusFilter || undefined,
      severity: severityFilter || undefined,
      page,
      limit: 10
    }),
    staleTime: 15_000,
  });

  // Incident Status Mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, status, resolutionDetails }: { id: string; status: string; resolutionDetails?: string }) =>
      api.analytics.updateIncidentStatus(id, { status, resolutionDetails }),
    onSuccess: () => {
      toast.success('Incident status updated');
      setEditingIncident(null);
      qc.invalidateQueries({ queryKey: ['analytics', 'system-incidents'] });
      qc.invalidateQueries({ queryKey: ['analytics', 'system-health'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const healthData = healthQuery.data;
  const incidentsData = incidentsQuery.data;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'healthy':
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30"><span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" /> Operational</span>;
      case 'warning':
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 border border-amber-500/30"><span className="h-2 w-2 rounded-full bg-amber-400" /> Elevated Latency</span>;
      case 'degraded':
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300 border border-rose-500/30"><span className="h-2 w-2 rounded-full bg-rose-400 animate-ping" /> Degraded Service</span>;
      case 'critical':
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600/20 px-2.5 py-0.5 text-xs font-bold text-red-400 border border-red-500/40">Critical Outage</span>;
      default:
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-800 px-2.5 py-0.5 text-xs text-mist-400">Unknown</span>;
    }
  };

  const getIncidentSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'critical': return <Badge tone="bad">CRITICAL</Badge>;
      case 'high': return <Badge tone="warn">HIGH</Badge>;
      case 'medium': return <Badge tone="warn">MEDIUM</Badge>;
      default: return <Badge tone="neutral">LOW</Badge>;
    }
  };

  const handleOpenEdit = (inc: SystemIncident) => {
    setEditingIncident(inc);
    setNewStatus(inc.status);
    setResolutionText(inc.resolution_details || '');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <AnalyticsHeader
        title="System Health & Infrastructure Telemetry"
        description="Live operational telemetry across API clusters, PostgreSQL connection pools, GPU worker nodes, CloudFront CDN, and service incidents."
        domain="system-health"
        range={range}
        onRangeChange={setRange}
        isRefreshing={healthQuery.isRefetching || incidentsQuery.isRefetching}
        onRefresh={() => {
          healthQuery.refetch();
          incidentsQuery.refetch();
        }}
        lastUpdated={healthData?.lastUpdated}
      />

      {healthQuery.isLoading ? (
        <PageLoader />
      ) : !healthData ? (
        <Empty title="No telemetry data available" body="Could not connect to infrastructure health daemon." />
      ) : (
        <>
          {/* Top KPI Telemetry Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              kpi={{
                id: 'api_uptime',
                title: 'API Cluster Uptime',
                value: healthData.metrics.apiUptime,
                formattedValue: `${healthData.metrics.apiUptime}%`,
                changePct: 0.02,
                trend: 'up',
                periodLabel: 'High availability SLA > 99.9%',
                subtext: `${healthData.metrics.apiErrorRate}% global error rate`
              }}
              icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            />

            <KpiCard
              kpi={{
                id: 'api_latency',
                title: 'Mean Edge Response Time',
                value: healthData.metrics.apiLatencyMs,
                formattedValue: `${healthData.metrics.apiLatencyMs}ms`,
                changePct: -4.2,
                trend: 'up',
                periodLabel: 'Target SLA < 80ms',
                subtext: 'Fast JSON payload serialization'
              }}
              icon={<Clock className="h-4 w-4 text-brand-400" />}
            />

            <KpiCard
              kpi={{
                id: 'server_compute',
                title: 'Cluster CPU & Memory',
                value: healthData.metrics.serverCpuPct,
                formattedValue: `${healthData.metrics.serverCpuPct}% CPU`,
                changePct: 3.1,
                trend: 'up',
                periodLabel: `${healthData.metrics.serverMemoryPct}% Memory Allocated`,
                subtext: 'Autoscaled Kubernetes pods'
              }}
              icon={<Cpu className="h-4 w-4 text-amber-400" />}
            />

            <KpiCard
              kpi={{
                id: 'database_health',
                title: 'PostgreSQL Relational DB',
                value: healthData.metrics.dbLatencyMs,
                formattedValue: `${healthData.metrics.dbLatencyMs}ms query`,
                changePct: -2.0,
                trend: 'up',
                periodLabel: '10/10 connection pool capacity',
                subtext: 'Row-Level Security active'
              }}
              icon={<Database className="h-4 w-4 text-emerald-400" />}
            />
          </div>

          {/* Core Services Operational Matrix */}
          <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-mist-100 text-sm">Core Service Nodes & Subsystem States</h3>
                <p className="text-xs text-mist-500">Real-time health probes configured with automated threshold escalation.</p>
              </div>
              <div>{getStatusBadge(healthData.overallStatus)}</div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {healthData.services.map((svc) => (
                <div key={svc.id} className="rounded-xl border border-ink-800 bg-ink-950 p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h4 className="font-semibold text-xs text-mist-100">{svc.name}</h4>
                      {getStatusBadge(svc.status)}
                    </div>

                    <div className="space-y-1.5 text-xs text-mist-400 pt-2 border-t border-ink-850">
                      {svc.uptimePct !== undefined && (
                        <div className="flex justify-between">
                          <span>Uptime SLA:</span>
                          <span className="font-mono text-mist-200">{svc.uptimePct}%</span>
                        </div>
                      )}
                      {svc.latencyMs !== undefined && (
                        <div className="flex justify-between">
                          <span>Latency:</span>
                          <span className="font-mono text-mist-200">{svc.latencyMs}ms</span>
                        </div>
                      )}
                      {svc.errorRatePct !== undefined && (
                        <div className="flex justify-between">
                          <span>Error Rate:</span>
                          <span className="font-mono text-mist-200">{svc.errorRatePct}%</span>
                        </div>
                      )}
                      {svc.workersAvailable !== undefined && (
                        <div className="flex justify-between">
                          <span>Worker Nodes:</span>
                          <span className="font-mono text-brand-300">{svc.workersAvailable} / {svc.totalWorkers} Online</span>
                        </div>
                      )}
                      {svc.queueDepth !== undefined && (
                        <div className="flex justify-between">
                          <span>Active Queue Depth:</span>
                          <span className="font-mono text-mist-200">{svc.queueDepth} pending</span>
                        </div>
                      )}
                      {svc.activeConnections !== undefined && (
                        <div className="flex justify-between">
                          <span>DB Pool Usage:</span>
                          <span className="font-mono text-mist-200">{svc.activeConnections} / {svc.maxPool} conn</span>
                        </div>
                      )}
                      {svc.invalidationLatencyMs !== undefined && (
                        <div className="flex justify-between">
                          <span>CDN Invalidation:</span>
                          <span className="font-mono text-mist-200">{svc.invalidationLatencyMs}ms</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* System Incidents Table */}
          <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-mist-100 text-sm">System Incident Management & Root-Cause Logs</h3>
                <p className="text-xs text-mist-500">Traceable tracking of anomalies, outages, mitigation notes, and lifecycle resolution.</p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="field py-1 text-xs"
                >
                  <option value="">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="acknowledged">Acknowledged</option>
                  <option value="investigating">Investigating</option>
                  <option value="resolved">Resolved</option>
                </select>

                <select
                  value={severityFilter}
                  onChange={(e) => {
                    setSeverityFilter(e.target.value);
                    setPage(1);
                  }}
                  className="field py-1 text-xs"
                >
                  <option value="">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ink-800 text-[11px] text-mist-400 bg-ink-950/60">
                    <th className="py-2.5 px-3">Severity</th>
                    <th className="py-2.5 px-3">Service & Title</th>
                    <th className="py-2.5 px-3">Affected Component</th>
                    <th className="py-2.5 px-3">Duration</th>
                    <th className="py-2.5 px-3">First Detected</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {incidentsQuery.isLoading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-mist-500">
                        Loading incident logs...
                      </td>
                    </tr>
                  ) : !incidentsData?.incidents.length ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-mist-500">
                        No system incidents match active filter criteria.
                      </td>
                    </tr>
                  ) : (
                    incidentsData.incidents.map((inc) => (
                      <tr key={inc.id} className="hover:bg-ink-850/50 transition">
                        <td className="py-2 px-3">
                          {getIncidentSeverityBadge(inc.severity)}
                        </td>
                        <td className="py-2 px-3">
                          <span className="font-semibold text-mist-100 block">{inc.title}</span>
                          <span className="text-[11px] text-mist-500">{inc.service_name}</span>
                        </td>
                        <td className="py-2 px-3 font-mono text-mist-300">
                          {inc.affected_component}
                        </td>
                        <td className="py-2 px-3 font-mono text-mist-400">
                          {inc.duration_seconds ? `${Math.round(inc.duration_seconds / 60)} min` : '< 1 min'}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-mist-500 whitespace-nowrap">
                          {fmtDateTime(inc.first_detected)}
                        </td>
                        <td className="py-2 px-3">
                          <Badge tone={inc.status === 'resolved' ? 'ok' : (inc.status === 'open' ? 'bad' : 'warn')}>
                            {inc.status.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            onClick={() => handleOpenEdit(inc)}
                            className="p-1 rounded text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition"
                            title="Update incident lifecycle"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {incidentsData && incidentsData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-mist-400 pt-2 border-t border-ink-800">
                <span>
                  Showing page {incidentsData.pagination.page} of {incidentsData.pagination.totalPages} ({incidentsData.pagination.total} incidents)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="btn-ghost py-1 px-2.5 text-xs disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    disabled={page >= incidentsData.pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="btn-ghost py-1 px-2.5 text-xs disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Incident Status Update Modal */}
      {editingIncident && (
        <Modal
          open={Boolean(editingIncident)}
          onClose={() => setEditingIncident(null)}
          title={`Update Incident Lifecycle — ${editingIncident.service_name}`}
          wide
          footer={
            <div className="flex items-center gap-2">
              <button onClick={() => setEditingIncident(null)} className="btn-ghost text-xs">
                Cancel
              </button>
              <button
                onClick={() => updateMutation.mutate({
                  id: editingIncident.id,
                  status: newStatus,
                  resolutionDetails: resolutionText
                })}
                disabled={updateMutation.isPending}
                className="btn-primary flex items-center gap-2 text-xs"
              >
                {updateMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                <span>Save Incident State</span>
              </button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-ink-800 bg-ink-950 p-3">
              <span className="font-semibold text-mist-100 block text-sm">{editingIncident.title}</span>
              <p className="text-mist-400 mt-1">{editingIncident.description}</p>
            </div>

            <div>
              <label className="label">Incident State</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                className="field text-xs"
              >
                <option value="open">Open (Initial Discovery)</option>
                <option value="acknowledged">Acknowledged (Triage)</option>
                <option value="investigating">Investigating (Active Mitigation)</option>
                <option value="resolved">Resolved (Root Cause Solved)</option>
              </select>
            </div>

            <div>
              <label className="label">Mitigation & Root Cause Details</label>
              <textarea
                rows={4}
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Document technical mitigation steps, commit SHA, or infrastructure adjustments..."
                className="field text-xs resize-none"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
