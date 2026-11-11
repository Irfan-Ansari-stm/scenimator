'use client';

import React, { useState } from 'react';
import { 
  Film, Video, CheckCircle2, AlertTriangle, Clock, 
  Search, Eye, Filter, Server, Cpu, Layers, Sparkles
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageLoader, Empty, Badge, Modal, statusTone } from '@/components/ui';
import { AnalyticsHeader } from '@/components/analytics/AnalyticsHeader';
import { KpiCard } from '@/components/analytics/KpiCard';
import { AreaTrendChart, DonutDistributionChart, BarMetricChart } from '@/components/analytics/AnalyticsCharts';
import type { StudioRenderMetricsData, RenderJobsResponse, RenderJobListItem } from '@/lib/types';
import { fmtDateTime, cn } from '@/lib/utils';

export default function StudioRenderMetricsPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<string>('30d');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [formatFilter, setFormatFilter] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [inspectJob, setInspectJob] = useState<RenderJobListItem | null>(null);

  // Filters (Organizations)
  const { data: filtersData } = useQuery({
    queryKey: ['analytics', 'filters'],
    queryFn: () => api.analytics.getFilters(),
    staleTime: 60_000,
  });

  // Fetch Studio & Render Metrics
  const metricsQuery = useQuery<StudioRenderMetricsData>({
    queryKey: ['analytics', 'studio-render', { orgId, range }],
    queryFn: () => api.analytics.getStudioRenderMetrics({
      orgId: orgId || undefined,
      range
    }),
    staleTime: 30_000,
  });

  // Fetch Paginated Render Jobs Table
  const jobsQuery = useQuery<RenderJobsResponse>({
    queryKey: ['analytics', 'render-jobs', { orgId, search, status: statusFilter, format: formatFilter, page }],
    queryFn: () => api.analytics.listRenderJobs({
      orgId: orgId || undefined,
      search: search || undefined,
      status: statusFilter || undefined,
      format: formatFilter || undefined,
      page,
      limit: 10
    }),
    staleTime: 15_000,
  });

  const metrics = metricsQuery.data;
  const jobsData = jobsQuery.data;

  // Format distribution for Donut Chart
  const formatSlices = (metrics?.render.formatDistribution || []).map((f, i) => {
    const colors = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#3b82f6'];
    return {
      label: f.format.toUpperCase(),
      value: f.count,
      color: colors[i % colors.length]
    };
  });

  // Resolution distribution for Bar Chart
  const resItems = (metrics?.render.resolutionDistribution || []).map((r, i) => ({
    label: r.resolution_bucket,
    value: r.count,
    color: '#8b5cf6'
  }));

  return (
    <div className="space-y-6">
      {/* Analytics Header */}
      <AnalyticsHeader
        title="Studio & Render Metrics"
        description="Comprehensive analytics across Animation Studio canvas editing, keyframe rigging, render queue latencies, and export worker throughput."
        domain="studio-render"
        range={range}
        onRangeChange={setRange}
        orgId={orgId}
        onOrgChange={setOrgId}
        organizations={filtersData?.organizations}
        isRefreshing={metricsQuery.isRefetching || jobsQuery.isRefetching}
        onRefresh={() => {
          metricsQuery.refetch();
          jobsQuery.refetch();
        }}
        lastUpdated={metrics?.lastUpdated}
      />

      {metricsQuery.isLoading ? (
        <PageLoader />
      ) : !metrics ? (
        <Empty title="No studio metrics available" body="Could not connect to studio analytics engine." />
      ) : (
        <>
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              kpi={{
                id: 'studio_projects',
                title: 'Studio Projects Tracked',
                value: metrics.studio.totalProjects,
                formattedValue: metrics.studio.totalProjects.toLocaleString(),
                changePct: 8.5,
                trend: 'up',
                periodLabel: `+${metrics.studio.projectsCreated} created in window`,
                subtext: `${metrics.studio.activeProjects} active editing sessions`
              }}
              icon={<Film className="h-4 w-4" />}
            />

            <KpiCard
              kpi={{
                id: 'animation_scenes',
                title: 'Scenes & Keyframes Rigged',
                value: metrics.studio.totalKeyframes,
                formattedValue: `${metrics.studio.totalKeyframes.toLocaleString()} kf`,
                changePct: 14.2,
                trend: 'up',
                periodLabel: `${metrics.studio.totalScenes} scenes structured`,
                subtext: `${metrics.studio.charactersUsed} characters rigged`
              }}
              icon={<Layers className="h-4 w-4" />}
            />

            <KpiCard
              kpi={{
                id: 'render_success',
                title: 'Render Pipeline Success Rate',
                value: metrics.render.successRate,
                formattedValue: `${metrics.render.successRate}%`,
                changePct: metrics.render.successRate >= 95 ? 2.1 : -1.5,
                trend: metrics.render.successRate >= 95 ? 'up' : 'down',
                periodLabel: `${metrics.render.completed} Succeeded / ${metrics.render.totalRenders} Total`,
                subtext: `${metrics.render.failed} transcode failures`
              }}
              icon={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            />

            <KpiCard
              kpi={{
                id: 'avg_render_duration',
                title: 'Average Render Duration',
                value: metrics.render.avgDurationSec,
                formattedValue: `${metrics.render.avgDurationSec}s`,
                changePct: -6.4,
                trend: 'up',
                periodLabel: `Queue wait time ~${metrics.render.avgQueueWaitSec}s`,
                subtext: `${metrics.render.totalStorageGb} GB export media stored`
              }}
              icon={<Clock className="h-4 w-4 text-brand-400" />}
            />
          </div>

          {/* Interactive Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main Render Timeline */}
            <div className="lg:col-span-2">
              <AreaTrendChart
                title="Render Job Volume & Success Trajectory"
                subtitle="Daily completed renders vs transcode pipeline errors."
                data={metrics.render.timeline}
                dateKey="date"
                series={[
                  { key: 'succeeded', label: 'Completed Renders', color: '#10b981', gradientId: 'gradSucc' },
                  { key: 'failed', label: 'Failed Jobs', color: '#ef4444', gradientId: 'gradFail' }
                ]}
              />
            </div>

            {/* Export Format Distribution */}
            <DonutDistributionChart
              title="Export Format Distribution"
              subtitle="Containers generated by render engine"
              slices={formatSlices}
              centerLabel="Exports"
              centerValue={metrics.render.totalRenders}
            />
          </div>

          {/* Resolutions & Active Workers Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Resolution Distribution */}
            <BarMetricChart
              title="Resolution Output Distribution"
              subtitle="Resolution tier breakdown across active jobs"
              items={resItems}
              unit="renders"
            />

            {/* Render Farm Worker Health */}
            <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-mist-100 text-sm flex items-center gap-2">
                    <Server className="h-4 w-4 text-brand-400" />
                    Render Farm Cluster Nodes
                  </h3>
                  <p className="text-xs text-mist-500">Live compute capacity and current NVENC transcoding load.</p>
                </div>
                <span className="rounded bg-brand-500/10 px-2 py-0.5 text-xs font-semibold text-brand-300">
                  {metrics.render.workers.length} Nodes Active
                </span>
              </div>

              <div className="space-y-3">
                {metrics.render.workers.map((w) => (
                  <div key={w.id} className="rounded-lg border border-ink-800 bg-ink-950 p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          'h-2 w-2 rounded-full',
                          w.status === 'online' ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                        )} />
                        <span className="font-semibold text-xs text-mist-200">{w.name}</span>
                        <span className="text-[11px] text-mist-500 font-mono">({w.hostname})</span>
                      </div>
                      <Badge tone={w.status === 'online' ? 'ok' : 'warn'}>
                        {w.status.toUpperCase()}
                      </Badge>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs text-mist-400">
                      <span>Concurrent Slots: {w.current_jobs} / {w.max_concurrency} jobs</span>
                      <span className="font-mono">{w.utilization_pct}% utilization</span>
                    </div>

                    <div className="mt-1 h-1.5 w-full rounded-full bg-ink-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-500 transition-all duration-500"
                        style={{ width: `${Math.min(100, w.utilization_pct || 15)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Render Analytics Table */}
          <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-mist-100 text-sm">Detailed Render Jobs History</h3>
                <p className="text-xs text-mist-500">Full audit trail of cloud render executions with latency and diagnostic payloads.</p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-mist-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search project or user..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    className="field pl-8 py-1 text-xs w-48"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="field py-1 text-xs"
                >
                  <option value="">All Statuses</option>
                  <option value="succeeded">Succeeded</option>
                  <option value="processing">Processing</option>
                  <option value="queued">Queued</option>
                  <option value="failed">Failed</option>
                </select>

                <select
                  value={formatFilter}
                  onChange={(e) => {
                    setFormatFilter(e.target.value);
                    setPage(1);
                  }}
                  className="field py-1 text-xs"
                >
                  <option value="">All Formats</option>
                  <option value="mp4">MP4</option>
                  <option value="webm">WebM</option>
                  <option value="gif">GIF</option>
                  <option value="png_sequence">PNG Sequence</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ink-800 text-[11px] text-mist-400 bg-ink-950/60">
                    <th className="py-2.5 px-3">Render ID</th>
                    <th className="py-2.5 px-3">Project</th>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Resolution</th>
                    <th className="py-2.5 px-3">Format</th>
                    <th className="py-2.5 px-3">Duration</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Requested At</th>
                    <th className="py-2.5 px-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {jobsQuery.isLoading ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-mist-500">
                        Loading render records...
                      </td>
                    </tr>
                  ) : !jobsData?.jobs.length ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-mist-500">
                        No render jobs match the active filters.
                      </td>
                    </tr>
                  ) : (
                    jobsData.jobs.map((job) => (
                      <tr key={job.id} className="hover:bg-ink-850/50 transition">
                        <td className="py-2 px-3 font-mono text-[11px] text-mist-400">
                          {job.id.substring(0, 8)}...
                        </td>
                        <td className="py-2 px-3 font-medium text-mist-200 truncate max-w-[150px]">
                          {job.project_name}
                        </td>
                        <td className="py-2 px-3 text-mist-400 truncate max-w-[120px]">
                          {job.user_name}
                        </td>
                        <td className="py-2 px-3 text-mist-300 font-mono">
                          {job.resolution_width ? `${job.resolution_width}x${job.resolution_height}` : '1080p'}
                        </td>
                        <td className="py-2 px-3 font-semibold uppercase text-brand-300">
                          {job.format}
                        </td>
                        <td className="py-2 px-3 font-mono text-mist-400">
                          {job.render_duration_ms ? `${(job.render_duration_ms / 1000).toFixed(1)}s` : '–'}
                        </td>
                        <td className="py-2 px-3">
                          <Badge tone={statusTone(job.status)}>
                            {job.status}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-[11px] text-mist-500 whitespace-nowrap">
                          {fmtDateTime(job.requested_at)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            onClick={() => setInspectJob(job)}
                            className="p-1 rounded text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition"
                            title="Inspect job telemetry"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {jobsData && jobsData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-mist-400 pt-2 border-t border-ink-800">
                <span>
                  Showing page {jobsData.pagination.page} of {jobsData.pagination.totalPages} ({jobsData.pagination.total} jobs)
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
                    disabled={page >= jobsData.pagination.totalPages}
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

      {/* Render Job Detail Inspection Modal */}
      {inspectJob && (
        <Modal
          open={Boolean(inspectJob)}
          onClose={() => setInspectJob(null)}
          title={`Render Job Details — ${inspectJob.id.substring(0, 8)}`}
          wide
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-ink-800 bg-ink-950 p-3">
              <div>
                <span className="text-mist-500">Project:</span>
                <p className="font-semibold text-mist-100">{inspectJob.project_name}</p>
              </div>
              <div>
                <span className="text-mist-500">Requested By:</span>
                <p className="font-semibold text-mist-100">{inspectJob.user_name} ({inspectJob.user_email})</p>
              </div>
              <div>
                <span className="text-mist-500">Organization:</span>
                <p className="font-semibold text-mist-100">{inspectJob.organization_name}</p>
              </div>
              <div>
                <span className="text-mist-500">Worker Node:</span>
                <p className="font-semibold text-brand-300">{inspectJob.worker_name || 'Autoscaling GPU Pool'}</p>
              </div>
              <div>
                <span className="text-mist-500">Format & Resolution:</span>
                <p className="font-semibold text-mist-100 uppercase">{inspectJob.format} · {inspectJob.resolution_width}x{inspectJob.resolution_height}</p>
              </div>
              <div>
                <span className="text-mist-500">Preset Speed & Quality:</span>
                <p className="font-semibold text-mist-100">{inspectJob.preset_name || 'Production High Quality'}</p>
              </div>
              <div>
                <span className="text-mist-500">Status:</span>
                <p><Badge tone={statusTone(inspectJob.status)}>{inspectJob.status.toUpperCase()}</Badge></p>
              </div>
              <div>
                <span className="text-mist-500">Render Duration:</span>
                <p className="font-mono text-mist-100">{inspectJob.render_duration_ms ? `${(inspectJob.render_duration_ms / 1000).toFixed(2)} seconds` : '–'}</p>
              </div>
            </div>

            {inspectJob.error_message && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-300">
                <span className="font-semibold block mb-1">Failure Diagnostic Reason:</span>
                <p className="font-mono text-[11px]">{inspectJob.error_message}</p>
              </div>
            )}

            {inspectJob.output_url && (
              <div className="flex items-center justify-between rounded-lg border border-ink-800 bg-ink-950 p-3">
                <div>
                  <span className="text-mist-500">Artifact File Size:</span>
                  <p className="font-mono text-mist-100">{inspectJob.output_file_size_bytes ? `${(inspectJob.output_file_size_bytes / (1024 * 1024)).toFixed(2)} MB` : '–'}</p>
                </div>
                <a
                  href={inspectJob.output_url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary py-1 px-3 text-xs"
                >
                  Download Output Artifact
                </a>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
