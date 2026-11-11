'use client';

import React, { useState } from 'react';
import {
  Activity, Zap, Clock, HardDrive, Users, Layers, AlertTriangle,
  CheckCircle2, Plus, RefreshCw, TrendingUp, Calendar, ChevronRight
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, Field, Spinner, PageLoader, Badge, errMsg, Empty } from '@/components/ui';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import type { BillingUsageStats, BillingUsageEvent } from '@/lib/types';

export function UsageAndQuotas() {
  const qc = useQueryClient();
  const { user, orgId } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin') || user?.permissions?.includes('billing.quotas.manage'));

  const [metricFilter, setMetricFilter] = useState<string>('all');
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);

  // Queries
  const usageQuery = useQuery<BillingUsageStats>({
    queryKey: ['billing', 'usageStats', orgId],
    queryFn: () => api.billing.getUsageStats(orgId || undefined),
  });

  const historyQuery = useQuery({
    queryKey: ['billing', 'usageHistory', { metricFilter, orgId }],
    queryFn: () => api.billing.getUsageHistory({
      orgId: orgId || undefined,
      metricType: metricFilter !== 'all' ? metricFilter : undefined,
      limit: 50,
    }),
  });

  // Mutation to adjust quota
  const adjustMutation = useMutation({
    mutationFn: (data: { metricType: string; adjustmentDelta: number; reason: string }) =>
      api.billing.adjustQuota({ ...data, orgId: orgId || undefined }),
    onSuccess: (res) => {
      toast.success(res.message || 'Quota adjusted successfully');
      setAdjustModalOpen(false);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = usageQuery.data;
  const events: BillingUsageEvent[] = historyQuery.data?.events || [];

  return (
    <div className="space-y-6">
      {/* Overview & Burn Rate Header */}
      <div className="rounded-2xl border border-ink-800 bg-gradient-to-r from-ink-900 via-ink-900/90 to-brand-950/20 p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-brand-500/10 p-1.5 text-brand-400">
                <Activity className="h-5 w-5" />
              </span>
              <h2 className="text-xl font-bold text-ink-50">Usage & Quota Metering</h2>
            </div>
            <p className="mt-1 text-xs text-mist-400">
              Live consumption telemetry across AI generative inference, cloud rendering, and asset storage.
            </p>
          </div>

          <div className="flex items-center gap-3">
            {isSuperAdmin && (
              <button
                onClick={() => setAdjustModalOpen(true)}
                className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-xs font-semibold text-white shadow hover:bg-brand-600 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adjust Quota / Add Credits</span>
              </button>
            )}
            <button
              onClick={() => qc.invalidateQueries({ queryKey: ['billing'] })}
              className="flex items-center gap-1.5 rounded-lg border border-ink-750 bg-ink-900 px-3 py-2 text-xs font-medium text-mist-300 hover:text-ink-100 hover:bg-ink-800 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Velocity / Cycle countdown */}
        {stats && (
          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-ink-800/80 pt-4 sm:grid-cols-4 text-xs">
            <div>
              <span className="text-mist-500">Billing Cycle:</span>
              <p className="font-semibold text-ink-100">
                {stats.subscription?.periodStart && stats.subscription?.periodEnd
                  ? `${fmtDate(stats.subscription.periodStart)} – ${fmtDate(stats.subscription.periodEnd)}`
                  : 'Current Monthly Cycle'}
              </p>
            </div>
            <div>
              <span className="text-mist-500">Days Remaining:</span>
              <p className="font-semibold text-emerald-400 font-mono">
                {stats.burnRate?.daysRemaining ?? 30} days left
              </p>
            </div>
            <div>
              <span className="text-mist-500">Cycle Elapsed:</span>
              <p className="font-semibold text-ink-100">
                {stats.burnRate
                  ? `${Math.round((stats.burnRate.daysElapsed / Math.max(1, stats.burnRate.periodDaysTotal)) * 100)}% of month`
                  : '0% of month'}
              </p>
            </div>
            <div>
              <span className="text-mist-500">Forecast AI Run-rate:</span>
              <p className="font-semibold text-amber-400 font-mono">
                ~{stats.burnRate?.projectedEndCredits ?? 0} credits projected
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Consumption Gauges Grid */}
      {usageQuery.isLoading ? (
        <PageLoader />
      ) : !stats ? (
        <Empty icon={<Activity className="h-8 w-8" />} title="No usage data" body="Start generating animations to track telemetry." />
      ) : (() => {
        const aiCredits = stats?.metrics?.aiCredits || { used: 0, limit: 1000, percentUsed: 0, isOverQuota: false };
        const renderMinutes = stats?.metrics?.renderMinutes || { used: 0, limit: 60, percentUsed: 0, isOverQuota: false };
        const storageMb = stats?.metrics?.storageMb || { used: 0, limit: 5120, percentUsed: 0, isOverQuota: false };
        const seats = stats?.metrics?.seats || { used: 1, limit: 5, percentUsed: 20 };
        const workspaces = stats?.metrics?.workspaces || { used: 1, limit: 3, percentUsed: 33 };

        return (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {/* AI Generations Gauge */}
            <QuotaCard
              title="AI Generation Credits"
              icon={Zap}
              iconColor="text-amber-400"
              used={aiCredits.used}
              limit={aiCredits.limit}
              percent={aiCredits.percentUsed}
              isOver={aiCredits.isOverQuota}
              unit="credits"
              footer="Resets monthly on billing renewal"
            />

            {/* Cloud Render Quota */}
            <QuotaCard
              title="Cloud Render Minutes"
              icon={Clock}
              iconColor="text-sky-400"
              used={renderMinutes.used}
              limit={renderMinutes.limit}
              percent={renderMinutes.percentUsed}
              isOver={renderMinutes.isOverQuota}
              unit="minutes"
              footer="GPU cluster encoding time"
            />

            {/* Cloud Storage */}
            <QuotaCard
              title="Media & Assets Storage"
              icon={HardDrive}
              iconColor="text-indigo-400"
              used={storageMb.used}
              limit={storageMb.limit}
              percent={storageMb.percentUsed}
              isOver={storageMb.isOverQuota}
              unit="MB"
              footer={`${((storageMb.used || 0) / 1024).toFixed(2)} GB utilized`}
            />

            {/* Workspace Seats */}
            <QuotaCard
              title="Active Workspace Seats"
              icon={Users}
              iconColor="text-emerald-400"
              used={seats.used}
              limit={seats.limit}
              percent={seats.percentUsed}
              isOver={false}
              unit="seats"
              footer="Team collaborators assigned"
            />

            {/* Multi-Tenant Workspaces */}
            <QuotaCard
              title="Workspaces Provisioned"
              icon={Layers}
              iconColor="text-rose-400"
              used={workspaces.used}
              limit={workspaces.limit}
              percent={workspaces.percentUsed}
              isOver={false}
              unit="workspaces"
              footer="Project isolation boundaries"
            />
          </div>
        );
      })()}

      {/* Usage Events Audit Trail */}
      <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-ink-100">Telemetry Consumption History</h3>
            <p className="text-xs text-mist-400">Detailed metering events logged by the engine.</p>
          </div>

          <div className="flex items-center gap-2">
            {['all', 'ai_credits', 'render_minutes', 'storage_mb'].map((m) => (
              <button
                key={m}
                onClick={() => setMetricFilter(m)}
                className={cn(
                  'px-2.5 py-1 text-xs rounded-md capitalize transition',
                  metricFilter === m ? 'bg-brand-500 text-white font-medium' : 'text-mist-400 hover:text-ink-100 bg-ink-800'
                )}
              >
                {m.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {historyQuery.isLoading ? (
          <PageLoader />
        ) : events.length === 0 ? (
          <div className="py-8 text-center text-xs text-mist-500">
            No recent consumption events recorded in this cycle.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-ink-800 text-mist-400 font-semibold uppercase text-[11px]">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Metric Type</th>
                  <th className="py-2.5 px-3">Units</th>
                  <th className="py-2.5 px-3">Description / Event</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 text-ink-200">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-ink-800/40 transition">
                    <td className="py-2.5 px-3 text-mist-400 font-mono">
                      {fmtDateTime(ev.created_at)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="rounded bg-ink-800 px-2 py-0.5 text-[10px] font-mono uppercase text-brand-300">
                        {ev.metric_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-ink-100">
                      {ev.quantity > 0 ? `+${ev.quantity}` : ev.quantity}
                    </td>
                    <td className="py-2.5 px-3 text-mist-300">
                      {ev.description || 'System operation'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADJUST QUOTA MODAL */}
      {adjustModalOpen && (
        <Modal open={true} title="Adjust Quota / Add Bonus Credits" onClose={() => setAdjustModalOpen(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              adjustMutation.mutate({
                metricType: fd.get('metricType') as string,
                adjustmentDelta: parseFloat(fd.get('delta') as string),
                reason: fd.get('reason') as string,
              });
            }}
            className="space-y-4 text-xs"
          >
            <p className="text-mist-300">
              Manually grant bonus AI generations or increase cloud render allocation for this workspace.
            </p>

            <Field label="Quota Metric">
              <select name="metricType" className="input w-full">
                <option value="ai_credits">AI Generation Credits</option>
                <option value="render_minutes">Render Quota Minutes</option>
                <option value="storage_mb">Storage Quota (MB)</option>
              </select>
            </Field>

            <Field label="Adjustment Quantity (+ to add, - to deduct)">
              <input
                name="delta"
                type="number"
                defaultValue={100}
                required
                className="input w-full font-mono"
              />
            </Field>

            <Field label="Audit Reason">
              <textarea
                name="reason"
                required
                rows={2}
                placeholder="e.g. Promotional goodwill grant, enterprise overage settlement..."
                className="input w-full"
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setAdjustModalOpen(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={adjustMutation.isPending}
                className="btn-primary"
              >
                {adjustMutation.isPending ? <Spinner /> : 'Apply Adjustment'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function QuotaCard({
  title,
  icon: Icon,
  iconColor,
  used,
  limit,
  percent,
  isOver,
  unit,
  footer,
}: {
  title: string;
  icon: any;
  iconColor: string;
  used: number;
  limit: number;
  percent: number;
  isOver: boolean;
  unit: string;
  footer: string;
}) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
      <div>
        <div className="flex items-center justify-between text-mist-400">
          <span className="text-xs font-semibold uppercase tracking-wider">{title}</span>
          <Icon className={cn('h-4 w-4', iconColor)} />
        </div>

        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-2xl font-black text-ink-50 font-mono">{used.toLocaleString()}</span>
          <span className="text-xs text-mist-400">
            / {limit === 999999 ? 'Unlimited' : limit.toLocaleString()} {unit}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-3">
          <div className="flex justify-between text-[11px] mb-1">
            <span className={cn('font-semibold font-mono', isOver ? 'text-rose-400' : 'text-mist-400')}>
              {percent}% consumed
            </span>
            {isOver && (
              <span className="text-rose-400 flex items-center gap-1 font-semibold">
                <AlertTriangle className="h-3 w-3" /> Over Quota
              </span>
            )}
          </div>
          <div className="h-2 w-full rounded-full bg-ink-950 overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-300',
                isOver ? 'bg-rose-500' : percent > 80 ? 'bg-amber-500' : 'bg-brand-500'
              )}
              style={{ width: `${Math.min(100, percent)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-ink-800/60 text-[11px] text-mist-500">
        {footer}
      </div>
    </div>
  );
}
