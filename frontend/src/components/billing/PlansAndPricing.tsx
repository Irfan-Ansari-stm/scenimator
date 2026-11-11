'use client';

import React, { useState } from 'react';
import {
  CreditCard, Check, Sparkles, Plus, Search, Edit3, Copy, Trash2,
  DollarSign, TrendingUp, Users, Calendar, ArrowRight, ShieldCheck,
  AlertTriangle, RefreshCw, Zap, CheckCircle2, ChevronDown, CheckCircle
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, Field, Spinner, PageLoader, Badge, errMsg, Empty } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { BillingPlanItem, BillingPlanStats, BillingSubscriptionItem } from '@/lib/types';

export function PlansAndPricing() {
  const qc = useQueryClient();
  const { user, orgId } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin') || user?.permissions?.includes('billing.plans.manage'));

  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'public' | 'internal'>('all');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<BillingPlanItem | null>(null);
  const [duplicatePlan, setDuplicatePlan] = useState<BillingPlanItem | null>(null);
  const [deleteConfirmPlan, setDeleteConfirmPlan] = useState<BillingPlanItem | null>(null);
  const [subscribePlan, setSubscribePlan] = useState<BillingPlanItem | null>(null);

  // Queries
  const statsQuery = useQuery<BillingPlanStats>({
    queryKey: ['billing', 'planStats'],
    queryFn: () => api.billing.getPlanStats(),
  });

  const plansQuery = useQuery<BillingPlanItem[]>({
    queryKey: ['billing', 'plans', { search, activeFilter }],
    queryFn: () => api.billing.listPlans({
      search: search.trim() || undefined,
      isPublic: activeFilter === 'public' ? true : activeFilter === 'internal' ? false : undefined,
    }),
  });

  const subQuery = useQuery<BillingSubscriptionItem>({
    queryKey: ['billing', 'subscription', orgId],
    queryFn: () => api.billing.getSubscription(orgId || undefined),
    retry: false,
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: Partial<BillingPlanItem>) => api.billing.createPlan(data),
    onSuccess: (newPlan) => {
      toast.success(`Plan '${newPlan.display_name}' created successfully`);
      setCreateModalOpen(false);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<BillingPlanItem> }) =>
      api.billing.updatePlan(id, data),
    onSuccess: (updated) => {
      toast.success(`Plan '${updated.display_name}' updated`);
      setEditPlan(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const duplicateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      api.billing.duplicatePlan(id, data),
    onSuccess: (cloned) => {
      toast.success(`Plan cloned as '${cloned.display_name}'`);
      setDuplicatePlan(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.billing.deletePlan(id),
    onSuccess: (res) => {
      toast.success(res.message || 'Plan deleted');
      setDeleteConfirmPlan(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const subscribeMutation = useMutation({
    mutationFn: ({ planKey, billingInterval }: { planKey: string; billingInterval: 'month' | 'year' }) =>
      api.billing.subscribe({ planKey, billingInterval, orgId: orgId || undefined }),
    onSuccess: () => {
      toast.success('Subscription updated successfully!');
      setSubscribePlan(null);
      qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const plans = plansQuery.data || [];
  const stats = statsQuery.data;
  const currentSub = subQuery.data;

  return (
    <div className="space-y-6">
      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Monthly Run Rate</span>
            <DollarSign className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.mrrFormatted : '$0.00'}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            ARR: {stats ? stats.arrFormatted : '$0.00'}
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Subscribers</span>
            <Users className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.activeSubscribers : 0}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            {stats ? `${stats.annualSubscriptions} Annual · ${stats.monthlySubscriptions} Monthly` : 'No data'}
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Current Tier</span>
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50 capitalize">
            {currentSub?.plan_name || 'Starter Plan'}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            Status: <span className="text-emerald-400 uppercase font-semibold">{currentSub?.status || 'active'}</span>
          </p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Plans</span>
            <CreditCard className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-ink-50">
            {stats ? stats.activePlans : 0}
          </div>
          <p className="mt-1 text-xs text-mist-500">
            {stats ? `${stats.paidPlans} Paid tiers · ${stats.freePlans} Free tier` : 'Configuring tiers'}
          </p>
        </div>
      </div>

      {/* Control Bar: Monthly/Annual Switch + Search + Filter + Add Plan */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        {/* Interval Selector */}
        <div className="flex items-center rounded-xl bg-ink-850 p-1 border border-ink-700/60">
          <button
            onClick={() => setInterval('month')}
            className={cn(
              'px-4 py-1.5 text-xs font-semibold rounded-lg transition-all',
              interval === 'month'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-ink-100'
            )}
          >
            Monthly Billing
          </button>
          <button
            onClick={() => setInterval('year')}
            className={cn(
              'flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg transition-all',
              interval === 'year'
                ? 'bg-brand-500 text-white shadow-sm'
                : 'text-mist-400 hover:text-ink-100'
            )}
          >
            <span>Annual Billing</span>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
              Save 20%
            </span>
          </button>
        </div>

        {/* Search, Filter & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-400" />
            <input
              type="text"
              placeholder="Filter plans..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-44 rounded-lg border border-ink-750 bg-ink-900 pl-8 pr-3 text-xs text-ink-100 placeholder-mist-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex rounded-lg border border-ink-750 bg-ink-900 p-0.5 text-xs">
            <button
              onClick={() => setActiveFilter('all')}
              className={cn('px-2.5 py-1 rounded-md transition', activeFilter === 'all' ? 'bg-ink-750 text-white font-medium' : 'text-mist-400 hover:text-mist-200')}
            >
              All
            </button>
            <button
              onClick={() => setActiveFilter('public')}
              className={cn('px-2.5 py-1 rounded-md transition', activeFilter === 'public' ? 'bg-ink-750 text-white font-medium' : 'text-mist-400 hover:text-mist-200')}
            >
              Public
            </button>
            <button
              onClick={() => setActiveFilter('internal')}
              className={cn('px-2.5 py-1 rounded-md transition', activeFilter === 'internal' ? 'bg-ink-750 text-white font-medium' : 'text-mist-400 hover:text-mist-200')}
            >
              Internal
            </button>
          </div>

          {isSuperAdmin && (
            <button
              onClick={() => setCreateModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-xs font-medium text-white shadow hover:bg-brand-600 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Plan</span>
            </button>
          )}
        </div>
      </div>

      {/* Plan Cards Grid */}
      {plansQuery.isLoading ? (
        <PageLoader />
      ) : plans.length === 0 ? (
        <Empty
          icon={<CreditCard className="h-8 w-8" />}
          title="No pricing plans found"
          body="Create a new subscription tier or adjust your search filter."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => {
            const isCurrent = currentSub?.plan_key === p.key;
            const priceCents = interval === 'year'
              ? (p.annual_price_cents || p.monthly_price_cents * 10)
              : p.monthly_price_cents;
            const monthlyEquivalent = interval === 'year' && p.annual_price_cents
              ? Math.round(p.annual_price_cents / 12)
              : p.monthly_price_cents;

            const isCustom = p.key === 'enterprise';

            return (
              <div
                key={p.id}
                className={cn(
                  'relative flex flex-col justify-between rounded-2xl border p-6 transition-all duration-200',
                  isCurrent
                    ? 'border-brand-500 bg-brand-950/20 shadow-lg shadow-brand-500/10'
                    : 'border-ink-800 bg-ink-900/60 hover:border-ink-700'
                )}
              >
                {/* Popular / Current Ribbon */}
                {isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand-500 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white shadow">
                    Current Plan
                  </div>
                )}
                {p.key === 'pro' && !isCurrent && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white shadow">
                    Most Popular
                  </div>
                )}

                <div>
                  {/* Top info */}
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-ink-100">{p.display_name}</h3>
                    {!p.is_public && (
                      <span className="rounded bg-ink-800 px-1.5 py-0.5 text-[10px] text-mist-400 font-mono">
                        Internal
                      </span>
                    )}
                  </div>
                  <p className="mt-1 min-h-[36px] text-xs text-mist-400 leading-relaxed">
                    {p.description || `Enterprise-grade animation features for ${p.display_name} tier.`}
                  </p>

                  {/* Price */}
                  <div className="my-5">
                    {isCustom ? (
                      <div className="text-2xl font-black text-ink-50">Custom SLA</div>
                    ) : (
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-ink-50">
                          ${(monthlyEquivalent / 100).toFixed(0)}
                        </span>
                        <span className="text-xs text-mist-400">
                          / month
                        </span>
                      </div>
                    )}
                    {interval === 'year' && !isCustom && p.annual_price_cents > 0 && (
                      <p className="mt-0.5 text-[11px] text-emerald-400">
                        Billed annually (${(p.annual_price_cents / 100).toFixed(0)}/yr)
                      </p>
                    )}
                    {p.trial_days > 0 && (
                      <p className="mt-0.5 text-[11px] text-mist-500">
                        Includes {p.trial_days}-day free trial
                      </p>
                    )}
                  </div>

                  {/* Limits and Quotas */}
                  <div className="mb-4 space-y-2 rounded-xl bg-ink-950/60 p-3 text-xs border border-ink-800/80">
                    <div className="flex justify-between text-mist-300">
                      <span>AI Generations:</span>
                      <strong className="text-ink-100 font-mono">
                        {p.ai_generation_limit ? `${p.ai_generation_limit}/mo` : 'Unlimited'}
                      </strong>
                    </div>
                    <div className="flex justify-between text-mist-300">
                      <span>Render Minutes:</span>
                      <strong className="text-ink-100 font-mono">
                        {p.render_quota_minutes ? `${p.render_quota_minutes} min` : 'Custom'}
                      </strong>
                    </div>
                    <div className="flex justify-between text-mist-300">
                      <span>Max Resolution:</span>
                      <strong className="text-ink-100 font-mono uppercase">{p.max_resolution || '1080p'}</strong>
                    </div>
                    <div className="flex justify-between text-mist-300">
                      <span>Storage Quota:</span>
                      <strong className="text-ink-100 font-mono">
                        {p.storage_limit_mb ? `${p.storage_limit_mb >= 1024 ? `${p.storage_limit_mb / 1024} GB` : `${p.storage_limit_mb} MB`}` : 'Unlimited'}
                      </strong>
                    </div>
                    <div className="flex justify-between text-mist-300">
                      <span>Seats & Collab:</span>
                      <strong className="text-ink-100 font-mono">
                        {p.seat_limit ? `${p.seat_limit} Seat${p.seat_limit > 1 ? 's' : ''}` : 'Unlimited'}
                      </strong>
                    </div>
                  </div>

                  {/* Features List */}
                  <div className="mb-6 space-y-2 text-xs">
                    {(p.features || []).slice(0, 6).map((feat, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-mist-300">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Card CTA & Admin Actions */}
                <div className="space-y-2 pt-2 border-t border-ink-800/80">
                  {isCustom ? (
                    <button
                      onClick={() => toast.info('Our enterprise team will reach out within 2 hours. Email sent to sales@animatepro.com')}
                      className="w-full rounded-xl bg-ink-800 py-2.5 text-center text-xs font-semibold text-ink-100 hover:bg-ink-750 transition"
                    >
                      Contact Sales
                    </button>
                  ) : isCurrent ? (
                    <button
                      disabled
                      className="w-full rounded-xl bg-brand-500/20 py-2.5 text-center text-xs font-semibold text-brand-300 border border-brand-500/40 cursor-default"
                    >
                      Active Plan
                    </button>
                  ) : (
                    <button
                      onClick={() => setSubscribePlan(p)}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-brand-500 py-2.5 text-xs font-semibold text-white hover:bg-brand-600 transition shadow"
                    >
                      <span>Choose {p.display_name}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {/* Super admin quick management tools */}
                  {isSuperAdmin && (
                    <div className="flex items-center justify-between pt-2 text-mist-400 text-xs">
                      <span className="font-mono text-[10px] text-mist-500">
                        {p.subscriber_count || 0} sub(s)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setEditPlan(p)}
                          className="hover:text-ink-100 transition p-1"
                          title="Edit plan specs"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDuplicatePlan(p)}
                          className="hover:text-ink-100 transition p-1"
                          title="Duplicate plan"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteConfirmPlan(p)}
                          className="hover:text-rose-400 transition p-1"
                          title="Delete plan"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE PLAN MODAL */}
      {createModalOpen && (
        <PlanFormModal
          title="Create New Subscription Plan"
          onClose={() => setCreateModalOpen(false)}
          onSubmit={(data) => createMutation.mutate(data)}
          isPending={createMutation.isPending}
        />
      )}

      {/* EDIT PLAN MODAL */}
      {editPlan && (
        <PlanFormModal
          title={`Edit '${editPlan.display_name}' Plan`}
          initialData={editPlan}
          onClose={() => setEditPlan(null)}
          onSubmit={(data) => updateMutation.mutate({ id: editPlan.id, data })}
          isPending={updateMutation.isPending}
        />
      )}

      {/* DUPLICATE PLAN MODAL */}
      {duplicatePlan && (
        <Modal
          open={true}
          title={`Duplicate '${duplicatePlan.display_name}'`}
          onClose={() => setDuplicatePlan(null)}
        >
          <div className="space-y-4 text-sm">
            <p className="text-mist-400 text-xs">
              This will create a new draft tier pre-populated with features, quotas, and limits from {duplicatePlan.display_name}.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                duplicateMutation.mutate({
                  id: duplicatePlan.id,
                  data: {
                    key: fd.get('key'),
                    displayName: fd.get('displayName'),
                  },
                });
              }}
              className="space-y-4"
            >
              <Field label="New Plan Display Name">
                <input
                  name="displayName"
                  defaultValue={`${duplicatePlan.display_name} (Copy)`}
                  required
                  className="input w-full"
                />
              </Field>
              <Field label="Unique Slug / Key">
                <input
                  name="key"
                  defaultValue={`${duplicatePlan.key}_copy`}
                  required
                  className="input w-full font-mono text-xs"
                />
              </Field>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDuplicatePlan(null)}
                  className="btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={duplicateMutation.isPending}
                  className="btn-primary"
                >
                  {duplicateMutation.isPending ? <Spinner /> : 'Clone Plan'}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {/* SUBSCRIBE CONFIRMATION MODAL */}
      {subscribePlan && (
        <Modal
          open={true}
          title={`Confirm Subscription to ${subscribePlan.display_name}`}
          onClose={() => setSubscribePlan(null)}
        >
          <div className="space-y-4 text-sm">
            <p className="text-mist-300">
              You are switching your workspace subscription to the{' '}
              <strong className="text-ink-100">{subscribePlan.display_name}</strong> plan.
            </p>

            <div className="rounded-xl border border-ink-800 bg-ink-950/80 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-mist-400">Selected Interval:</span>
                <span className="font-semibold text-ink-100 capitalize">{interval}ly billing</span>
              </div>
              <div className="flex justify-between">
                <span className="text-mist-400">Total Billed:</span>
                <span className="font-semibold text-emerald-400 font-mono text-sm">
                  ${interval === 'year'
                    ? ((subscribePlan.annual_price_cents || subscribePlan.monthly_price_cents * 10) / 100).toFixed(2)
                    : (subscribePlan.monthly_price_cents / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-mist-400">Seat Capacity:</span>
                <span className="font-mono text-ink-200">
                  {subscribePlan.seat_limit ? `${subscribePlan.seat_limit} seats` : 'Unlimited seats'}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubscribePlan(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={subscribeMutation.isPending}
                onClick={() =>
                  subscribeMutation.mutate({
                    planKey: subscribePlan.key,
                    billingInterval: interval,
                  })
                }
                className="btn-primary"
              >
                {subscribeMutation.isPending ? <Spinner /> : 'Confirm & Switch'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteConfirmPlan && (
        <Modal
          open={true}
          title={`Delete Plan '${deleteConfirmPlan.display_name}'?`}
          onClose={() => setDeleteConfirmPlan(null)}
        >
          <div className="space-y-4 text-sm">
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                This will permanently delete this plan tier. Any plan with active subscribers cannot be removed.
              </span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmPlan(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteConfirmPlan.id)}
                className="btn-danger"
              >
                {deleteMutation.isPending ? <Spinner /> : 'Delete Plan'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Plan Form Modal for Create & Edit
function PlanFormModal({
  title,
  initialData,
  onClose,
  onSubmit,
  isPending,
}: {
  title: string;
  initialData?: BillingPlanItem;
  onClose: () => void;
  onSubmit: (data: Partial<BillingPlanItem>) => void;
  isPending: boolean;
}) {
  const [key, setKey] = useState(initialData?.key || '');
  const [displayName, setDisplayName] = useState(initialData?.display_name || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [monthlyDollars, setMonthlyDollars] = useState(
    initialData?.monthly_price_cents ? (initialData.monthly_price_cents / 100).toString() : '0'
  );
  const [annualDollars, setAnnualDollars] = useState(
    initialData?.annual_price_cents ? (initialData.annual_price_cents / 100).toString() : '0'
  );
  const [trialDays, setTrialDays] = useState(initialData?.trial_days || 0);
  const [aiLimit, setAiLimit] = useState(initialData?.ai_generation_limit ?? 500);
  const [renderMins, setRenderMins] = useState(initialData?.render_quota_minutes ?? 120);
  const [storageMb, setStorageMb] = useState(initialData?.storage_limit_mb ?? 5000);
  const [seats, setSeats] = useState(initialData?.seat_limit ?? 5);
  const [resolution, setResolution] = useState(initialData?.max_resolution || '4k');
  const [supportLevel, setSupportLevel] = useState(initialData?.support_level || 'Priority 24/7');
  const [featuresText, setFeaturesText] = useState(
    (initialData?.features || ['4K Ultra HD Export', 'Full AI Rigging Suite', 'Custom Brand Assets', 'Commercial License']).join('\n')
  );
  const [isPublic, setIsPublic] = useState(initialData?.is_public ?? true);
  const [isActive, setIsActive] = useState(initialData?.is_active ?? true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const features = featuresText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    onSubmit({
      key,
      display_name: displayName,
      description,
      monthly_price_cents: Math.round(parseFloat(monthlyDollars || '0') * 100),
      annual_price_cents: Math.round(parseFloat(annualDollars || '0') * 100),
      currency: 'usd',
      trial_days: Number(trialDays),
      ai_generation_limit: Number(aiLimit) || null,
      render_quota_minutes: Number(renderMins) || null,
      storage_limit_mb: Number(storageMb) || null,
      seat_limit: Number(seats) || null,
      max_resolution: resolution,
      support_level: supportLevel,
      features,
      is_public: isPublic,
      is_active: isActive,
    });
  };

  return (
    <Modal open={true} title={title} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs max-h-[75vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Display Name">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Studio Pro"
              required
              className="input w-full"
            />
          </Field>
          <Field label="Unique Slug Key">
            <input
              type="text"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="studio_pro"
              disabled={Boolean(initialData)}
              required
              className="input w-full font-mono"
            />
          </Field>
        </div>

        <Field label="Description">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief tier summary..."
            rows={2}
            className="input w-full"
          />
        </Field>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Monthly Price ($)">
            <input
              type="number"
              step="0.01"
              value={monthlyDollars}
              onChange={(e) => setMonthlyDollars(e.target.value)}
              className="input w-full font-mono"
            />
          </Field>
          <Field label="Annual Price ($)">
            <input
              type="number"
              step="0.01"
              value={annualDollars}
              onChange={(e) => setAnnualDollars(e.target.value)}
              className="input w-full font-mono"
            />
          </Field>
          <Field label="Free Trial (Days)">
            <input
              type="number"
              value={trialDays}
              onChange={(e) => setTrialDays(parseInt(e.target.value) || 0)}
              className="input w-full font-mono"
            />
          </Field>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="AI Credits / mo">
            <input
              type="number"
              value={aiLimit}
              onChange={(e) => setAiLimit(parseInt(e.target.value) || 0)}
              className="input w-full font-mono"
            />
          </Field>
          <Field label="Render Quota (min)">
            <input
              type="number"
              value={renderMins}
              onChange={(e) => setRenderMins(parseInt(e.target.value) || 0)}
              className="input w-full font-mono"
            />
          </Field>
          <Field label="Storage (MB)">
            <input
              type="number"
              value={storageMb}
              onChange={(e) => setStorageMb(parseInt(e.target.value) || 0)}
              className="input w-full font-mono"
            />
          </Field>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Seat Limit">
            <input
              type="number"
              value={seats}
              onChange={(e) => setSeats(parseInt(e.target.value) || 0)}
              className="input w-full font-mono"
            />
          </Field>
          <Field label="Max Resolution">
            <select
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              className="input w-full"
            >
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
              <option value="4k">4K Ultra HD</option>
              <option value="8k">8K Cinema</option>
            </select>
          </Field>
          <Field label="Support SLA">
            <select
              value={supportLevel}
              onChange={(e) => setSupportLevel(e.target.value)}
              className="input w-full"
            >
              <option value="Community">Community</option>
              <option value="Standard">Standard</option>
              <option value="Priority 24/7">Priority 24/7</option>
              <option value="Dedicated TAM">Dedicated TAM</option>
            </select>
          </Field>
        </div>

        <Field label="Features (one per line)">
          <textarea
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            rows={4}
            className="input w-full font-mono text-[11px]"
          />
        </Field>

        <div className="flex items-center gap-6 pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="rounded border-ink-700 bg-ink-900"
            />
            <span className="text-ink-200">Publicly visible on pricing catalog</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-ink-700 bg-ink-900"
            />
            <span className="text-ink-200">Active (Accepts new subscribers)</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="submit" disabled={isPending} className="btn-primary">
            {isPending ? <Spinner /> : 'Save Plan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
