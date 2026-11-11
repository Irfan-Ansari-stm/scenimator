'use client';

import React, { useState } from 'react';
import { 
  Users, UserCheck, UserPlus, UserX, Activity, 
  Search, ShieldAlert, Award, TrendingUp, Layers, CheckCircle2
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageLoader, Empty, Badge } from '@/components/ui';
import { AnalyticsHeader } from '@/components/analytics/AnalyticsHeader';
import { KpiCard } from '@/components/analytics/KpiCard';
import { AreaTrendChart, RetentionCohortMatrix } from '@/components/analytics/AnalyticsCharts';
import type { UserGrowthData, UserAnalyticsResponse, UserAnalyticsListItem } from '@/lib/types';
import { fmtDateTime, fmtDate, cn } from '@/lib/utils';

export default function UserGrowthPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<string>('30d');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  // Filters (Organizations)
  const { data: filtersData } = useQuery({
    queryKey: ['analytics', 'filters'],
    queryFn: () => api.analytics.getFilters(),
    staleTime: 60_000,
  });

  // Fetch User Growth & Retention Metrics
  const growthQuery = useQuery<UserGrowthData>({
    queryKey: ['analytics', 'users-growth', { orgId, range }],
    queryFn: () => api.analytics.getUserGrowth({
      orgId: orgId || undefined,
      range
    }),
    staleTime: 30_000,
  });

  // Fetch Paginated User Analytics Directory
  const usersQuery = useQuery<UserAnalyticsResponse>({
    queryKey: ['analytics', 'users-engagement', { search, status: statusFilter, page }],
    queryFn: () => api.analytics.listUserAnalytics({
      search: search || undefined,
      status: statusFilter || undefined,
      page,
      limit: 10
    }),
    staleTime: 15_000,
  });

  const growthData = growthQuery.data;
  const usersData = usersQuery.data;

  const getEngagementBadge = (category: string) => {
    switch (category) {
      case 'champion':
        return <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300 border border-amber-500/30">Champion (Power User)</span>;
      case 'active':
        return <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 border border-emerald-500/30">Active Studio</span>;
      case 'casual':
        return <span className="inline-flex items-center gap-1 rounded bg-brand-500/20 px-2 py-0.5 text-[11px] font-semibold text-brand-300 border border-brand-500/30">Casual Creator</span>;
      case 'at_risk':
        return <span className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-300 border border-rose-500/30">At Risk (Dormant)</span>;
      case 'suspended':
        return <span className="inline-flex items-center gap-1 rounded bg-ink-800 px-2 py-0.5 text-[11px] font-semibold text-mist-400">Suspended</span>;
      default:
        return <span className="text-mist-400">Standard</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Analytics Header */}
      <AnalyticsHeader
        title="User Growth & Retention"
        description="SaaS user cohort analysis, activation velocity, DAU/WAU/MAU ratios, churn indicators, and multi-tenant engagement indexing."
        domain="user-growth"
        range={range}
        onRangeChange={setRange}
        orgId={orgId}
        onOrgChange={setOrgId}
        organizations={filtersData?.organizations}
        isRefreshing={growthQuery.isRefetching || usersQuery.isRefetching}
        onRefresh={() => {
          growthQuery.refetch();
          usersQuery.refetch();
        }}
        lastUpdated={growthData?.lastUpdated}
      />

      {growthQuery.isLoading ? (
        <PageLoader />
      ) : !growthData ? (
        <Empty title="No user analytics available" body="Could not connect to user analytics engine." />
      ) : (
        <>
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              kpi={{
                id: 'total_user_identities',
                title: 'Total Registered Identities',
                value: growthData.overview.totalUsers,
                formattedValue: growthData.overview.totalUsers.toLocaleString(),
                changePct: 15.4,
                trend: 'up',
                periodLabel: `+${growthData.overview.newUsers} in window`,
                subtext: `${growthData.overview.verifiedUsers} verified accounts`
              }}
              icon={<Users className="h-4 w-4" />}
            />

            <KpiCard
              kpi={{
                id: 'active_dau_mau',
                title: 'Active Engagement (DAU / MAU)',
                value: growthData.overview.dau,
                formattedValue: `${growthData.overview.dau} / ${growthData.overview.mau}`,
                changePct: 12.8,
                trend: 'up',
                periodLabel: `${growthData.overview.wau} Weekly Active Users`,
                subtext: `${growthData.overview.returningUsers} returning accounts`
              }}
              icon={<Activity className="h-4 w-4 text-emerald-400" />}
            />

            <KpiCard
              kpi={{
                id: 'activation_rate',
                title: 'User Activation Rate',
                value: growthData.overview.activationRate,
                formattedValue: `${growthData.overview.activationRate}%`,
                changePct: 4.5,
                trend: 'up',
                periodLabel: 'Users created ≥ 1 animation project',
                subtext: `${growthData.overview.invitedUsers} invitations pending`
              }}
              icon={<UserCheck className="h-4 w-4 text-brand-400" />}
            />

            <KpiCard
              kpi={{
                id: 'retention_benchmarks',
                title: '30-Day Cohort Retention',
                value: growthData.overview.day30Retention,
                formattedValue: `${growthData.overview.day30Retention}%`,
                changePct: 3.2,
                trend: 'up',
                periodLabel: `Day 1: ${growthData.overview.day1Retention}% · Day 7: ${growthData.overview.day7Retention}%`,
                subtext: `${growthData.overview.churnRate}% monthly logo churn`
              }}
              icon={<TrendingUp className="h-4 w-4 text-amber-400" />}
            />
          </div>

          {/* User Registration & Growth Trajectory Chart */}
          <AreaTrendChart
            title="Cumulative User Base & Registration Velocity"
            subtitle="Cumulative total registered users and daily new signups."
            data={growthData.growthTimeline}
            dateKey="date"
            series={[
              { key: 'cumulativeUsers', label: 'Cumulative Users', color: '#10b981', gradientId: 'gradCumUsers' },
              { key: 'newUsers', label: 'Daily New Signups', color: '#6366f1', gradientId: 'gradNewUsers' }
            ]}
          />

          {/* Retention Cohort Analysis Heatmap Matrix */}
          <RetentionCohortMatrix cohorts={growthData.cohorts} />

          {/* Detailed User Analytics Table */}
          <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-mist-100 text-sm">User Directory & Engagement Index</h3>
                <p className="text-xs text-mist-500">Cross-cutting activity telemetry spanning projects, generative AI, render jobs, and engagement score.</p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-mist-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search name or email..."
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
                  <option value="active">Active</option>
                  <option value="pending_verification">Pending Verification</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ink-800 text-[11px] text-mist-400 bg-ink-950/60">
                    <th className="py-2.5 px-3">User & Email</th>
                    <th className="py-2.5 px-3">Organization</th>
                    <th className="py-2.5 px-3">Plan</th>
                    <th className="py-2.5 px-3">Projects</th>
                    <th className="py-2.5 px-3">AI Inferences</th>
                    <th className="py-2.5 px-3">Renders</th>
                    <th className="py-2.5 px-3">Engagement Level</th>
                    <th className="py-2.5 px-3">Last Active</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {usersQuery.isLoading ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-mist-500">
                        Loading user analytics...
                      </td>
                    </tr>
                  ) : !usersData?.users.length ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-mist-500">
                        No user accounts match current criteria.
                      </td>
                    </tr>
                  ) : (
                    usersData.users.map((u) => (
                      <tr key={u.id} className="hover:bg-ink-850/50 transition">
                        <td className="py-2 px-3">
                          <span className="font-semibold text-mist-100 block">{u.display_name}</span>
                          <span className="text-[11px] text-mist-500 font-mono">{u.email}</span>
                        </td>
                        <td className="py-2 px-3 text-mist-300 truncate max-w-[140px]">
                          {u.organization_name}
                        </td>
                        <td className="py-2 px-3 font-medium text-brand-300">
                          {u.subscription_plan}
                        </td>
                        <td className="py-2 px-3 font-mono text-mist-200">
                          {u.projects_count}
                        </td>
                        <td className="py-2 px-3 font-mono text-amber-400">
                          {u.ai_generations_count}
                        </td>
                        <td className="py-2 px-3 font-mono text-mist-200">
                          {u.render_jobs_count}
                        </td>
                        <td className="py-2 px-3">
                          {getEngagementBadge(u.engagementCategory)}
                        </td>
                        <td className="py-2 px-3 text-[11px] text-mist-500 whitespace-nowrap">
                          {u.last_login_at ? fmtDate(u.last_login_at) : 'Never'}
                        </td>
                        <td className="py-2 px-3">
                          <Badge tone={u.status === 'suspended' ? 'bad' : (u.is_active ? 'ok' : 'warn')}>
                            {u.status || (u.is_active ? 'active' : 'inactive')}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {usersData && usersData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-mist-400 pt-2 border-t border-ink-800">
                <span>
                  Showing page {usersData.pagination.page} of {usersData.pagination.totalPages} ({usersData.pagination.total} users)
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
                    disabled={page >= usersData.pagination.totalPages}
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
    </div>
  );
}
