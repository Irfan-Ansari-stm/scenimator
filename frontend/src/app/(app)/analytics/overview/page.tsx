'use client';

import React, { useState } from 'react';
import { 
  Users, FolderKanban, Sparkles, Video, HardDrive, DollarSign, 
  Layers, ArrowRight, ShieldCheck, Film, Activity
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageLoader, Empty } from '@/components/ui';
import { AnalyticsHeader } from '@/components/analytics/AnalyticsHeader';
import { KpiCard } from '@/components/analytics/KpiCard';
import { AreaTrendChart, BarMetricChart } from '@/components/analytics/AnalyticsCharts';
import type { PlatformOverviewData } from '@/lib/types';

export default function PlatformOverviewPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<string>('30d');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [customStart, setCustomStart] = useState<string | undefined>();
  const [customEnd, setCustomEnd] = useState<string | undefined>();

  // Fetch available organizations for filter
  const { data: filtersData } = useQuery({
    queryKey: ['analytics', 'filters'],
    queryFn: () => api.analytics.getFilters(),
    staleTime: 60_000,
  });

  // Fetch Platform Overview Metrics
  const { data, isLoading, isRefetching, refetch, error } = useQuery<PlatformOverviewData>({
    queryKey: ['analytics', 'overview', { orgId, range, customStart, customEnd }],
    queryFn: () => api.analytics.getOverview({
      orgId: orgId || undefined,
      range,
      startDate: customStart,
      endDate: customEnd
    }),
    staleTime: 30_000,
  });

  const getKpiIcon = (id: string) => {
    switch (id) {
      case 'total_users': return <Users className="h-4 w-4" />;
      case 'active_workspaces': return <Layers className="h-4 w-4" />;
      case 'total_projects': return <FolderKanban className="h-4 w-4" />;
      case 'total_animations': return <Film className="h-4 w-4" />;
      case 'ai_generations': return <Sparkles className="h-4 w-4 text-amber-400" />;
      case 'render_jobs': return <Video className="h-4 w-4 text-brand-400" />;
      case 'storage_usage': return <HardDrive className="h-4 w-4" />;
      case 'mrr_revenue': return <DollarSign className="h-4 w-4 text-emerald-400" />;
      default: return <Activity className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header with Title, Date Range, Organization Filter, and Export */}
      <AnalyticsHeader
        title="Platform Overview & KPIs"
        description="Executive-level telemetry across platform growth, render cluster performance, AI inference volume, and recurring revenue."
        domain="overview"
        range={range}
        onRangeChange={setRange}
        orgId={orgId}
        onOrgChange={setOrgId}
        organizations={filtersData?.organizations}
        isRefreshing={isRefetching}
        onRefresh={() => refetch()}
        lastUpdated={data?.lastUpdated}
        customStartDate={customStart}
        customEndDate={customEnd}
        onCustomDatesChange={(s, e) => {
          setCustomStart(s);
          setCustomEnd(e);
        }}
      />

      {isLoading ? (
        <PageLoader />
      ) : error || !data ? (
        <Empty
          title="Failed to load platform analytics"
          body="There was an issue connecting to the analytics service. Please verify database connectivity."
          action={
            <button onClick={() => refetch()} className="btn-primary text-xs">
              Retry Query
            </button>
          }
        />
      ) : (
        <>
          {/* Executive KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.kpis.map((kpi) => (
              <KpiCard key={kpi.id} kpi={kpi} icon={getKpiIcon(kpi.id)} />
            ))}
          </div>

          {/* Interactive Trend Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Platform Growth (Users & Projects) */}
            <AreaTrendChart
              title="Platform Growth Trajectory"
              subtitle="Daily registrations and animation studio projects initialized."
              data={data.trends.daily}
              dateKey="date"
              series={[
                { key: 'newProjects', label: 'Projects Created', color: '#6366f1', gradientId: 'gradProjects' },
                { key: 'newUsers', label: 'User Signups', color: '#10b981', gradientId: 'gradUsers' }
              ]}
            />

            {/* Chart 2: Compute Workloads (AI Generations vs Render Jobs) */}
            <AreaTrendChart
              title="Compute & Engine Workload"
              subtitle="AI generative inferences vs Cloud rendering pipeline dispatches."
              data={data.trends.daily}
              dateKey="date"
              series={[
                { key: 'renderJobs', label: 'Render Jobs', color: '#ec4899', gradientId: 'gradRenders' },
                { key: 'aiRequests', label: 'AI Inferences', color: '#f59e0b', gradientId: 'gradAi' }
              ]}
            />
          </div>

          {/* Quick Submenu Access Hub */}
          <div className="rounded-xl border border-ink-800 bg-ink-950/70 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-mist-100 text-sm">Deep-Dive Analytics Modules</h3>
                <p className="text-xs text-mist-500">Access specialized operational metrics across the studio stack.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Link
                href="/analytics/studio-render"
                className="group rounded-lg border border-ink-800 bg-ink-900/60 p-4 transition hover:border-brand-500/40 hover:bg-ink-850"
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-md bg-brand-500/10 p-2 text-brand-400 group-hover:bg-brand-500/20 transition">
                    <Video className="h-4 w-4" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-mist-500 group-hover:text-brand-300 transition group-hover:translate-x-0.5" />
                </div>
                <h4 className="mt-3 text-xs font-semibold text-mist-200 group-hover:text-mist-100">Studio & Render Metrics</h4>
                <p className="mt-1 text-[11px] text-mist-500">Timeline activity, worker nodes, and transcode queue analytics.</p>
              </Link>

              <Link
                href="/analytics/ai-utilization"
                className="group rounded-lg border border-ink-800 bg-ink-900/60 p-4 transition hover:border-amber-500/40 hover:bg-ink-850"
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-md bg-amber-500/10 p-2 text-amber-400 group-hover:bg-amber-500/20 transition">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-mist-500 group-hover:text-amber-300 transition group-hover:translate-x-0.5" />
                </div>
                <h4 className="mt-3 text-xs font-semibold text-mist-200 group-hover:text-mist-100">AI Utilization Trends</h4>
                <p className="mt-1 text-[11px] text-mist-500">Prompt-to-animation credits, model load, and inference latency.</p>
              </Link>

              <Link
                href="/analytics/user-growth"
                className="group rounded-lg border border-ink-800 bg-ink-900/60 p-4 transition hover:border-emerald-500/40 hover:bg-ink-850"
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-md bg-emerald-500/10 p-2 text-emerald-400 group-hover:bg-emerald-500/20 transition">
                    <Users className="h-4 w-4" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-mist-500 group-hover:text-emerald-300 transition group-hover:translate-x-0.5" />
                </div>
                <h4 className="mt-3 text-xs font-semibold text-mist-200 group-hover:text-mist-100">User Growth & Retention</h4>
                <p className="mt-1 text-[11px] text-mist-500">DAU/MAU ratios, cohort retention heatmaps, and churn diagnostics.</p>
              </Link>

              <Link
                href="/analytics/system-health"
                className="group rounded-lg border border-ink-800 bg-ink-900/60 p-4 transition hover:border-rose-500/40 hover:bg-ink-850"
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-md bg-rose-500/10 p-2 text-rose-400 group-hover:bg-rose-500/20 transition">
                    <Activity className="h-4 w-4" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-mist-500 group-hover:text-rose-300 transition group-hover:translate-x-0.5" />
                </div>
                <h4 className="mt-3 text-xs font-semibold text-mist-200 group-hover:text-mist-100">System Health Reports</h4>
                <p className="mt-1 text-[11px] text-mist-500">API uptime, database pool utilization, and live incident records.</p>
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
