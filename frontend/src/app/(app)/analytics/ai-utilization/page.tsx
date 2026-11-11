'use client';

import React, { useState } from 'react';
import { 
  Sparkles, Zap, CheckCircle2, AlertTriangle, Clock, 
  Search, Eye, ShieldAlert, Cpu, BarChart2, Layers
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PageLoader, Empty, Badge, Modal, statusTone } from '@/components/ui';
import { AnalyticsHeader } from '@/components/analytics/AnalyticsHeader';
import { KpiCard } from '@/components/analytics/KpiCard';
import { AreaTrendChart, DonutDistributionChart, BarMetricChart } from '@/components/analytics/AnalyticsCharts';
import type { AiUtilizationData, AiGenerationsResponse, AiGenerationListItem } from '@/lib/types';
import { fmtDateTime, cn } from '@/lib/utils';

export default function AiUtilizationPage() {
  const { user } = useAuth();
  const [range, setRange] = useState<string>('30d');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [modelFilter, setModelFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [inspectGen, setInspectGen] = useState<AiGenerationListItem | null>(null);

  // Filters (Organizations)
  const { data: filtersData } = useQuery({
    queryKey: ['analytics', 'filters'],
    queryFn: () => api.analytics.getFilters(),
    staleTime: 60_000,
  });

  // Fetch AI Utilization Metrics
  const aiQuery = useQuery<AiUtilizationData>({
    queryKey: ['analytics', 'ai-utilization', { orgId, range }],
    queryFn: () => api.analytics.getAiUtilization({
      orgId: orgId || undefined,
      range
    }),
    staleTime: 30_000,
  });

  // Fetch Paginated Generation History
  const historyQuery = useQuery<AiGenerationsResponse>({
    queryKey: ['analytics', 'ai-generations', { orgId, search, model: modelFilter, status: statusFilter, page }],
    queryFn: () => api.analytics.listAiGenerations({
      orgId: orgId || undefined,
      search: search || undefined,
      model: modelFilter || undefined,
      status: statusFilter || undefined,
      page,
      limit: 10
    }),
    staleTime: 15_000,
  });

  const aiData = aiQuery.data;
  const historyData = historyQuery.data;

  // Animation type donut slices
  const typeSlices = (aiData?.animationTypes || []).map((t, idx) => {
    const colors = ['#f59e0b', '#8b5cf6', '#ec4899', '#3b82f6', '#10b981'];
    return {
      label: t.animation_type.replace(/_/g, ' ').toUpperCase(),
      value: t.count,
      color: colors[idx % colors.length]
    };
  });

  // Model breakdown items for Bar chart
  const modelBarItems = (aiData?.models || []).map((m) => ({
    label: m.model_name,
    value: m.total_usage,
    color: '#f59e0b'
  }));

  return (
    <div className="space-y-6">
      {/* Analytics Header */}
      <AnalyticsHeader
        title="AI Utilization Trends"
        description="Generative AI inference telemetry across Prompt-to-Animation, motion presets, credit quota burn velocity, and LLM provider latency."
        domain="ai-utilization"
        range={range}
        onRangeChange={setRange}
        orgId={orgId}
        onOrgChange={setOrgId}
        organizations={filtersData?.organizations}
        isRefreshing={aiQuery.isRefetching || historyQuery.isRefetching}
        onRefresh={() => {
          aiQuery.refetch();
          historyQuery.refetch();
        }}
        lastUpdated={aiData?.lastUpdated}
      />

      {aiQuery.isLoading ? (
        <PageLoader />
      ) : !aiData ? (
        <Empty title="No AI metrics available" body="Could not connect to generative AI analytics provider." />
      ) : (
        <>
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              kpi={{
                id: 'ai_total_requests',
                title: 'Total AI Generative Inferences',
                value: aiData.overview.totalRequests,
                formattedValue: aiData.overview.totalRequests.toLocaleString(),
                changePct: 18.2,
                trend: 'up',
                periodLabel: `${aiData.overview.successfulRequests} Succeeded · ${aiData.overview.failedRequests} Failed`,
                subtext: `${aiData.overview.successRate}% inference success rate`
              }}
              icon={<Sparkles className="h-4 w-4 text-amber-400" />}
            />

            <KpiCard
              kpi={{
                id: 'credits_consumed',
                title: 'AI Credits Metered',
                value: aiData.overview.totalCreditsConsumed,
                formattedValue: aiData.overview.totalCreditsConsumed.toLocaleString(),
                changePct: 22.4,
                trend: 'up',
                periodLabel: `~${aiData.overview.avgCreditsPerGeneration} credits / generation`,
                subtext: `${aiData.overview.remainingQuotaCredits.toLocaleString()} quota remaining`
              }}
              icon={<Zap className="h-4 w-4 text-brand-400" />}
            />

            <KpiCard
              kpi={{
                id: 'ai_duration',
                title: 'Mean Inference Duration',
                value: aiData.overview.avgDurationSec,
                formattedValue: `${aiData.overview.avgDurationSec}s`,
                changePct: -8.1,
                trend: 'up',
                periodLabel: `Model latency ~${aiData.overview.avgLatencyMs}ms`,
                subtext: 'High-throughput diffusion queue'
              }}
              icon={<Clock className="h-4 w-4 text-mist-400" />}
            />

            <KpiCard
              kpi={{
                id: 'quota_consumption',
                title: 'Monthly Quota Utilization',
                value: Math.round((aiData.overview.totalCreditsConsumed / aiData.overview.monthlyQuota) * 100),
                formattedValue: `${Math.round((aiData.overview.totalCreditsConsumed / aiData.overview.monthlyQuota) * 100)}%`,
                changePct: 5.2,
                trend: 'up',
                periodLabel: `${aiData.overview.totalCreditsConsumed} / ${aiData.overview.monthlyQuota}`,
                subtext: 'Quota refreshes on billing anniversary'
              }}
              icon={<BarChart2 className="h-4 w-4 text-emerald-400" />}
            />
          </div>

          {/* Interactive Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Main AI Generation Trajectory */}
            <div className="lg:col-span-2">
              <AreaTrendChart
                title="AI Inference Volume & Credit Consumption"
                subtitle="Daily requests and credit consumption across creative pipelines."
                data={aiData.timeline}
                dateKey="date"
                series={[
                  { key: 'creditsConsumed', label: 'Credits Consumed', color: '#f59e0b', gradientId: 'gradCredits' },
                  { key: 'requests', label: 'Total Inferences', color: '#8b5cf6', gradientId: 'gradReqs' }
                ]}
              />
            </div>

            {/* Animation Type Distribution */}
            <DonutDistributionChart
              title="Animation Technique Distribution"
              subtitle="Breakdown by prompt and rigging modes"
              slices={typeSlices}
              centerLabel="Inferences"
              centerValue={aiData.overview.totalRequests}
            />
          </div>

          {/* AI Models & Guardrails Catalog Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <BarMetricChart
              title="Model Utilization Frequency"
              subtitle="Total inferences executed per underlying AI model"
              items={modelBarItems}
              unit="requests"
            />

            {/* Active AI Models Table */}
            <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-mist-100 text-sm flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-amber-400" />
                    AI Models & Provider Guardrails
                  </h3>
                  <p className="text-xs text-mist-500">Registered inference providers and safety thresholds.</p>
                </div>
                <Badge tone="ok">{aiData.models.length} Models Operational</Badge>
              </div>

              <div className="divide-y divide-ink-800 text-xs">
                {aiData.models.map((m) => (
                  <div key={m.model_key} className="py-2.5 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-mist-200">{m.model_name}</span>
                        <span className="text-[11px] text-mist-500 font-mono">({m.credit_cost} credits)</span>
                      </div>
                      <span className="text-[11px] text-mist-500">
                        {m.total_usage} total inferences executed · {m.tokens_consumed.toLocaleString()} tokens
                      </span>
                    </div>

                    <div className="text-right">
                      <span className={cn(
                        'text-xs font-mono font-semibold',
                        m.failureRate <= 5 ? 'text-emerald-400' : 'text-amber-400'
                      )}>
                        {m.failureRate}% failure
                      </span>
                      <span className="block text-[10px] text-mist-500">
                        {m.is_enabled ? 'Active Guardrail' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* AI Generations History Table */}
          <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-mist-100 text-sm">AI Generation Audit History</h3>
                <p className="text-xs text-mist-500">Full generative history with prompt texts, credit metering debits, and model performance.</p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-mist-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search prompt or user..."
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
                  <option value="failed">Failed</option>
                  <option value="pending">Pending</option>
                </select>

                <select
                  value={modelFilter}
                  onChange={(e) => {
                    setModelFilter(e.target.value);
                    setPage(1);
                  }}
                  className="field py-1 text-xs"
                >
                  <option value="">All Models</option>
                  {aiData.models.map((m) => (
                    <option key={m.model_key} value={m.model_key}>
                      {m.model_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-ink-800 text-[11px] text-mist-400 bg-ink-950/60">
                    <th className="py-2.5 px-3">Generation ID</th>
                    <th className="py-2.5 px-3">Prompt Excerpt</th>
                    <th className="py-2.5 px-3">Type & Style</th>
                    <th className="py-2.5 px-3">User</th>
                    <th className="py-2.5 px-3">Credits</th>
                    <th className="py-2.5 px-3">Duration</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {historyQuery.isLoading ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-mist-500">
                        Loading generation records...
                      </td>
                    </tr>
                  ) : !historyData?.generations.length ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-mist-500">
                        No AI generation records match active criteria.
                      </td>
                    </tr>
                  ) : (
                    historyData.generations.map((gen) => (
                      <tr key={gen.id} className="hover:bg-ink-850/50 transition">
                        <td className="py-2 px-3 font-mono text-[11px] text-mist-400">
                          {gen.id.substring(0, 8)}...
                        </td>
                        <td className="py-2 px-3 font-medium text-mist-200 truncate max-w-[200px]" title={gen.prompt}>
                          {gen.prompt}
                        </td>
                        <td className="py-2 px-3 text-mist-300 font-mono capitalize">
                          {gen.animation_type.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2 px-3 text-mist-400 truncate max-w-[120px]">
                          {gen.user_name}
                        </td>
                        <td className="py-2 px-3 font-mono text-amber-400 font-semibold">
                          {gen.tokens_used ? `${gen.tokens_used} cr` : '–'}
                        </td>
                        <td className="py-2 px-3 font-mono text-mist-400">
                          {gen.duration_seconds ? `${gen.duration_seconds}s` : '–'}
                        </td>
                        <td className="py-2 px-3">
                          <Badge tone={statusTone(gen.status)}>
                            {gen.status}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-[11px] text-mist-500 whitespace-nowrap">
                          {fmtDateTime(gen.requested_at)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            onClick={() => setInspectGen(gen)}
                            className="p-1 rounded text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition"
                            title="Inspect prompt & token telemetry"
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
            {historyData && historyData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-mist-400 pt-2 border-t border-ink-800">
                <span>
                  Showing page {historyData.pagination.page} of {historyData.pagination.totalPages} ({historyData.pagination.total} records)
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
                    disabled={page >= historyData.pagination.totalPages}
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

      {/* Generation Detail Modal */}
      {inspectGen && (
        <Modal
          open={Boolean(inspectGen)}
          onClose={() => setInspectGen(null)}
          title={`AI Inference Telemetry — ${inspectGen.id.substring(0, 8)}`}
          wide
        >
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-ink-800 bg-ink-950 p-3 space-y-2">
              <span className="text-mist-500 font-semibold block">Full Prompt Text:</span>
              <p className="text-mist-100 font-mono bg-ink-900 p-2.5 rounded border border-ink-800 leading-relaxed">
                {inspectGen.prompt}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-ink-800 bg-ink-950 p-3">
              <div>
                <span className="text-mist-500">Project:</span>
                <p className="font-semibold text-mist-100">{inspectGen.project_name}</p>
              </div>
              <div>
                <span className="text-mist-500">Designer:</span>
                <p className="font-semibold text-mist-100">{inspectGen.user_name} ({inspectGen.user_email})</p>
              </div>
              <div>
                <span className="text-mist-500">Animation Mode:</span>
                <p className="font-semibold text-mist-100 capitalize">{inspectGen.animation_type.replace(/_/g, ' ')}</p>
              </div>
              <div>
                <span className="text-mist-500">Motion Style:</span>
                <p className="font-semibold text-mist-100 capitalize">{inspectGen.motion_style}</p>
              </div>
              <div>
                <span className="text-mist-500">Tokens / Credits Debited:</span>
                <p className="font-mono text-amber-400 font-bold">{inspectGen.tokens_used || 0} credits</p>
              </div>
              <div>
                <span className="text-mist-500">Inference Latency:</span>
                <p className="font-mono text-mist-100">{inspectGen.duration_seconds} seconds</p>
              </div>
              <div>
                <span className="text-mist-500">Status:</span>
                <p><Badge tone={statusTone(inspectGen.status)}>{inspectGen.status.toUpperCase()}</Badge></p>
              </div>
              <div>
                <span className="text-mist-500">Requested Timestamp:</span>
                <p className="font-mono text-mist-400">{fmtDateTime(inspectGen.requested_at)}</p>
              </div>
            </div>

            {inspectGen.error_message && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-300">
                <span className="font-semibold block mb-1">Inference Error:</span>
                <p className="font-mono text-[11px]">{inspectGen.error_message}</p>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
