'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Gauge, ShieldAlert, CheckCircle2, Sliders,
  RefreshCw, TrendingUp, AlertTriangle, Layers
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, Field, PageLoader, Empty, errMsg, Badge } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { RateLimitPolicyItem } from '@/lib/types';

export function RateLimitsManager() {
  const qc = useQueryClient();
  const [timeRange, setTimeRange] = useState<'24h' | '7d' | '30d'>('7d');
  const [editPolicy, setEditPolicy] = useState<RateLimitPolicyItem | null>(null);

  // Queries
  const statsQuery = useQuery({
    queryKey: ['developer', 'rateLimits', 'stats'],
    queryFn: () => api.developer.getRateLimitStats(),
  });

  const policiesQuery = useQuery({
    queryKey: ['developer', 'rateLimits', 'policies'],
    queryFn: () => api.developer.listPolicies(),
  });

  const usageQuery = useQuery({
    queryKey: ['developer', 'rateLimits', 'usage', timeRange],
    queryFn: () => api.developer.getUsage(timeRange),
  });

  // Mutation
  const updatePolicyMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<RateLimitPolicyItem> }) =>
      api.developer.updatePolicy(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['developer', 'rateLimits'] });
      setEditPolicy(null);
      toast.success('Rate limit policy updated successfully.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const policies = policiesQuery.data || [];
  const usage = usageQuery.data;

  return (
    <div className="space-y-6">
      {/* 1. TOP METRICS CARDS */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-mist-400">
            <span>Requests Today</span>
            <Gauge className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.requestsToday?.toLocaleString() ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">
            {stats?.activeKeysToday ?? 0} active credentials
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>Allowed Requests</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-300 tracking-tight">
            {stats?.allowedToday?.toLocaleString() ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-emerald-400/70">
            Compliant traffic within limits
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between text-xs text-amber-300">
            <span>Throttled (HTTP 429)</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300 tracking-tight">
            {stats?.rejectedToday ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-amber-400/70">
            Rate-limit ceiling violations
          </div>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-mist-400">
            <span>Monthly Quota Meter</span>
            <TrendingUp className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.monthlyQuotaUsedPct ?? 0}%
          </div>
          <div className="mt-1 text-[11px] text-mist-500">
            {stats?.requestsThisMonth?.toLocaleString() ?? 0} of {stats?.monthlyQuota?.toLocaleString() ?? 0}
          </div>
        </div>
      </div>

      {/* 2. RATE LIMIT POLICIES CATALOG */}
      <div className="rounded-2xl border border-ink-800 bg-ink-950 p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-ink-850 mb-4">
          <div>
            <h3 className="font-bold text-sm text-mist-100">Rate Limit Policies & Tier Ceilings</h3>
            <p className="text-xs text-mist-500">
              Configure requests-per-minute (RPM), hourly, daily ceilings, and monthly request allowances.
            </p>
          </div>

          <button
            type="button"
            onClick={() => qc.invalidateQueries({ queryKey: ['developer', 'rateLimits'] })}
            className="btn-ghost flex items-center gap-1.5 text-xs text-mist-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {policiesQuery.isLoading ? (
          <PageLoader />
        ) : policies.length === 0 ? (
          <Empty title="No policies found" body="Default platform rate limits are applied." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-mist-300">
              <thead className="border-b border-ink-800 bg-ink-900/40 text-[11px] font-semibold uppercase text-mist-400">
                <tr>
                  <th className="px-4 py-3">Policy Tier</th>
                  <th className="px-3 py-3">Requests / Min (RPM)</th>
                  <th className="px-3 py-3">Requests / Hour</th>
                  <th className="px-3 py-3">Daily Ceiling</th>
                  <th className="px-3 py-3">Burst Allowance</th>
                  <th className="px-3 py-3">Monthly Quota</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-850">
                {policies.map((pol) => (
                  <tr key={pol.id} className="hover:bg-ink-900/30 transition">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-mist-100">{pol.name}</div>
                      <div className="font-mono text-[10px] text-mist-500 uppercase">
                        scope: {pol.scope_type} · target: {pol.target_id}
                      </div>
                    </td>

                    <td className="px-3 py-3 font-mono font-bold text-emerald-400">
                      {pol.requests_per_minute} rpm
                    </td>

                    <td className="px-3 py-3 font-mono text-mist-300">
                      {pol.requests_per_hour.toLocaleString()}
                    </td>

                    <td className="px-3 py-3 font-mono text-mist-300">
                      {pol.requests_per_day.toLocaleString()}
                    </td>

                    <td className="px-3 py-3 font-mono text-amber-400">
                      +{pol.burst_limit} burst
                    </td>

                    <td className="px-3 py-3 font-mono text-mist-300">
                      {pol.monthly_quota.toLocaleString()} calls
                    </td>

                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setEditPolicy(pol)}
                        className="rounded p-1.5 text-mist-400 hover:bg-ink-850 hover:text-white transition"
                        title="Configure Policy"
                      >
                        <Sliders className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. CONSUMPTION & VIOLATION BREAKDOWN */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top Throttled & Active Endpoints */}
        <div className="rounded-xl border border-ink-800 bg-ink-950 p-5 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-ink-850 mb-3">
            <h4 className="font-bold text-xs text-mist-100">Top API Endpoints & Throttles</h4>
            <div className="flex items-center gap-1 text-[11px]">
              {(['24h', '7d', '30d'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setTimeRange(r)}
                  className={cn(
                    'px-2 py-0.5 rounded font-mono transition',
                    timeRange === r
                      ? 'bg-brand-500/20 text-brand-300 font-bold'
                      : 'text-mist-500 hover:text-white'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {usageQuery.isLoading ? (
            <PageLoader />
          ) : !usage?.topEndpoints || usage.topEndpoints.length === 0 ? (
            <div className="py-8 text-center text-xs text-mist-500 italic">
              No API requests recorded during this window.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase font-semibold text-mist-500">
                  <tr>
                    <th className="pb-2">Endpoint</th>
                    <th className="pb-2">Total Calls</th>
                    <th className="pb-2">Throttled (429)</th>
                    <th className="pb-2 text-right">Avg Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-900 font-mono text-[11px]">
                  {usage.topEndpoints.map((ep) => (
                    <tr key={`${ep.method}-${ep.endpoint}`} className="hover:bg-ink-900/30">
                      <td className="py-2 text-mist-200">
                        <span className="font-bold text-brand-400 mr-1.5">{ep.method}</span>
                        <span>{ep.endpoint}</span>
                      </td>
                      <td className="py-2 text-mist-300">{ep.request_count.toLocaleString()}</td>
                      <td className="py-2 text-amber-400 font-bold">{ep.throttled_count}</td>
                      <td className="py-2 text-right text-mist-400">{ep.avg_latency_ms}ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* API Usage by Credential */}
        <div className="rounded-xl border border-ink-800 bg-ink-950 p-5 shadow-sm">
          <div className="flex items-center justify-between pb-3 border-b border-ink-850 mb-3">
            <h4 className="font-bold text-xs text-mist-100">API Requests by Credential</h4>
            <span className="text-[10px] text-mist-500 font-mono">Last {timeRange}</span>
          </div>

          {usageQuery.isLoading ? (
            <PageLoader />
          ) : !usage?.topKeys || usage.topKeys.length === 0 ? (
            <div className="py-8 text-center text-xs text-mist-500 italic">
              No API key calls recorded during this window.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase font-semibold text-mist-500">
                  <tr>
                    <th className="pb-2">Key Name</th>
                    <th className="pb-2">Prefix</th>
                    <th className="pb-2">Total Requests</th>
                    <th className="pb-2 text-right">Throttled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-900 text-[11px]">
                  {usage.topKeys.map((k) => (
                    <tr key={k.id} className="hover:bg-ink-900/30">
                      <td className="py-2 font-semibold text-mist-200">{k.name}</td>
                      <td className="py-2 font-mono text-mist-400">{k.key_prefix}••••</td>
                      <td className="py-2 font-mono text-mist-300">{k.request_count.toLocaleString()}</td>
                      <td className="py-2 text-right font-mono font-bold text-amber-400">{k.throttled_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 4. EDIT POLICY MODAL */}
      {editPolicy && (
        <Modal
          open={true}
          title={`Configure Policy: ${editPolicy.name}`}
          onClose={() => setEditPolicy(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              updatePolicyMutation.mutate({
                id: editPolicy.id,
                data: {
                  requestsPerMinute: Number(fd.get('rpm')),
                  requestsPerHour: Number(fd.get('rph')),
                  requestsPerDay: Number(fd.get('rpd')),
                  burstLimit: Number(fd.get('burst')),
                  monthlyQuota: Number(fd.get('monthlyQuota')),
                },
              });
            }}
            className="space-y-4 text-xs"
          >
            <Field label="Requests Per Minute (RPM)">
              <input
                name="rpm"
                type="number"
                min={10}
                max={50000}
                defaultValue={editPolicy.requests_per_minute}
                required
                className="input w-full font-mono"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Hourly Limit">
                <input
                  name="rph"
                  type="number"
                  min={100}
                  max={500000}
                  defaultValue={editPolicy.requests_per_hour}
                  className="input w-full font-mono"
                />
              </Field>
              <Field label="Burst Limit">
                <input
                  name="burst"
                  type="number"
                  min={1}
                  max={1000}
                  defaultValue={editPolicy.burst_limit}
                  className="input w-full font-mono"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Daily Limit">
                <input
                  name="rpd"
                  type="number"
                  min={1000}
                  max={5000000}
                  defaultValue={editPolicy.requests_per_day}
                  className="input w-full font-mono"
                />
              </Field>
              <Field label="Monthly Quota">
                <input
                  name="monthlyQuota"
                  type="number"
                  min={5000}
                  max={50000000}
                  defaultValue={editPolicy.monthly_quota}
                  className="input w-full font-mono"
                />
              </Field>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setEditPolicy(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatePolicyMutation.isPending}
                className="btn-primary"
              >
                {updatePolicyMutation.isPending ? 'Saving...' : 'Save Policy'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
