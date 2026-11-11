'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Flag, Plus, Search, Filter, RefreshCw, RotateCcw, AlertTriangle,
  Trash2, Edit2, ShieldAlert, Check, X, Sliders, CheckCircle2,
  Calendar, Building2, Users, Layers, ExternalLink, Play
} from 'lucide-react';
import { PageHeader, Badge, PageLoader, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { fmtDateTime } from '@/lib/utils';
import type { FeatureFlagItem } from '@/lib/types';

const ENVIRONMENTS = [
  { id: 'all', label: 'All Environments' },
  { id: 'production', label: 'Production' },
  { id: 'staging', label: 'Staging' },
  { id: 'development', label: 'Development' },
];

export default function FeatureFlagsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [envFilter, setEnvFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled'>('all');

  // Modals
  const [createModal, setCreateModal] = useState(false);
  const [editFlag, setEditFlag] = useState<FeatureFlagItem | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [killSwitchId, setKillSwitchId] = useState<FeatureFlagItem | null>(null);
  const [evalModal, setEvalModal] = useState<FeatureFlagItem | null>(null);

  // Form states for Create/Edit
  const [formData, setFormData] = useState({
    key: '',
    name: '',
    description: '',
    category: 'Animation Studio',
    environment: 'production' as 'production' | 'staging' | 'development',
    isEnabled: false,
    rolloutPercentage: 0,
    orgAllowList: '',
    userGroupAllowList: '',
    activationAt: '',
    expiresAt: '',
  });

  // Evaluate test state
  const [evalOrgId, setEvalOrgId] = useState('');
  const [evalResult, setEvalResult] = useState<{ isEnabled: boolean; reason: string } | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['system', 'feature-flags'],
    queryFn: () => api.system.flags(),
    staleTime: 30_000,
  });

  const flags = data?.flags || [];
  const categories = data?.categories || [];

  // Toggle Mutation
  const toggleMutation = useMutation({
    mutationFn: async ({ id, isEnabled }: { id: string; isEnabled: boolean }) => {
      return api.system.updateFlag(id, { isEnabled });
    },
    onSuccess: (updated) => {
      toast.success(`Flag '${updated.key}' ${updated.isEnabled ? 'enabled' : 'disabled'}.`);
      qc.invalidateQueries({ queryKey: ['system', 'feature-flags'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Rollback Mutation
  const rollbackMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.system.rollbackFlag(id);
    },
    onSuccess: (restored) => {
      toast.success(`Rolled back '${restored.key}' to previous configuration.`);
      qc.invalidateQueries({ queryKey: ['system', 'feature-flags'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Emergency Kill Switch Mutation
  const killSwitchMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.system.updateFlag(id, { isEnabled: false, rolloutPercentage: 0 });
    },
    onSuccess: (killed) => {
      toast.success(`Emergency Kill Switch triggered for '${killed.key}'. Feature disabled.`);
      setKillSwitchId(null);
      qc.invalidateQueries({ queryKey: ['system', 'feature-flags'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Create Flag Mutation
  const createMutation = useMutation({
    mutationFn: async (payload: any) => {
      return api.system.createFlag(payload);
    },
    onSuccess: () => {
      toast.success('Feature flag successfully created.');
      setCreateModal(false);
      qc.invalidateQueries({ queryKey: ['system', 'feature-flags'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Update Flag Mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      return api.system.updateFlag(id, payload);
    },
    onSuccess: () => {
      toast.success('Feature flag successfully updated.');
      setEditFlag(null);
      qc.invalidateQueries({ queryKey: ['system', 'feature-flags'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Delete Flag Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return api.system.deleteFlag(id);
    },
    onSuccess: () => {
      toast.success('Feature flag deleted.');
      setDeleteId(null);
      qc.invalidateQueries({ queryKey: ['system', 'feature-flags'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const handleOpenEdit = (flag: FeatureFlagItem) => {
    setEditFlag(flag);
    setFormData({
      key: flag.key,
      name: flag.name,
      description: flag.description || '',
      category: flag.category,
      environment: flag.environment,
      isEnabled: flag.isEnabled,
      rolloutPercentage: flag.rolloutPercentage,
      orgAllowList: (flag.orgAllowList || []).join(', '),
      userGroupAllowList: (flag.userGroupAllowList || []).join(', '),
      activationAt: flag.activationAt ? flag.activationAt.substring(0, 16) : '',
      expiresAt: flag.expiresAt ? flag.expiresAt.substring(0, 16) : '',
    });
  };

  const handleOpenCreate = () => {
    setFormData({
      key: '',
      name: '',
      description: '',
      category: 'Animation Studio',
      environment: 'production',
      isEnabled: true,
      rolloutPercentage: 100,
      orgAllowList: '',
      userGroupAllowList: '',
      activationAt: '',
      expiresAt: '',
    });
    setCreateModal(true);
  };

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      key: formData.key.trim().toLowerCase().replace(/\s+/g, '-'),
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      category: formData.category,
      environment: formData.environment,
      isEnabled: formData.isEnabled,
      rolloutPercentage: formData.rolloutPercentage,
      orgAllowList: formData.orgAllowList.split(',').map((s) => s.trim()).filter(Boolean),
      userGroupAllowList: formData.userGroupAllowList.split(',').map((s) => s.trim()).filter(Boolean),
      activationAt: formData.activationAt ? new Date(formData.activationAt).toISOString() : null,
      expiresAt: formData.expiresAt ? new Date(formData.expiresAt).toISOString() : null,
    });
  };

  const submitUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFlag) return;
    updateMutation.mutate({
      id: editFlag.id,
      payload: {
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
        category: formData.category,
        isEnabled: formData.isEnabled,
        rolloutPercentage: formData.rolloutPercentage,
        orgAllowList: formData.orgAllowList.split(',').map((s) => s.trim()).filter(Boolean),
        userGroupAllowList: formData.userGroupAllowList.split(',').map((s) => s.trim()).filter(Boolean),
        activationAt: formData.activationAt ? new Date(formData.activationAt).toISOString() : null,
        expiresAt: formData.expiresAt ? new Date(formData.expiresAt).toISOString() : null,
      },
    });
  };

  const handleTestEvaluate = async () => {
    if (!evalModal) return;
    setEvaluating(true);
    try {
      const res = await api.system.evaluateFlag({
        key: evalModal.key,
        orgId: evalOrgId.trim() || undefined,
        environment: evalModal.environment,
      });
      setEvalResult(res);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setEvaluating(false);
    }
  };

  // Filtered flags
  const filteredFlags = useMemo(() => {
    return flags.filter((f) => {
      if (envFilter !== 'all' && f.environment !== envFilter) return false;
      if (catFilter !== 'all' && f.category !== catFilter) return false;
      if (statusFilter === 'enabled' && !f.isEnabled) return false;
      if (statusFilter === 'disabled' && f.isEnabled) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          f.key.toLowerCase().includes(q) ||
          f.name.toLowerCase().includes(q) ||
          f.category.toLowerCase().includes(q) ||
          (f.description && f.description.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [flags, envFilter, catFilter, statusFilter, search]);

  const enabledCount = flags.filter((f) => f.isEnabled).length;
  const disabledCount = flags.filter((f) => !f.isEnabled).length;

  if (isLoading) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feature Flags & Toggles"
        sub="Control gradual rollouts, enterprise beta features, kill switches, and targeted organizational overrides."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="btn-ghost text-xs gap-1.5 px-3 py-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleOpenCreate}
              className="btn-primary text-xs gap-1.5 px-4 py-1.5 shadow-md shadow-brand-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
              New Feature Flag
            </button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="panel p-4 border-l-4 border-l-brand-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Total Feature Flags</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-100">{flags.length} Flags</span>
            <Badge tone="brand">{categories.length} Categories</Badge>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Centrally evaluated across all layers</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Active &amp; Enabled</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-emerald-400">{enabledCount} Active</span>
            <Badge tone="ok">Operational</Badge>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">{Math.round((enabledCount / (flags.length || 1)) * 100)}% of catalog enabled</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Targeted &amp; Staged</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-amber-400">
              {flags.filter((f) => f.rolloutPercentage > 0 && f.rolloutPercentage < 100).length} Staged
            </span>
            <span className="text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 font-mono">percentage</span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Deterministic percentage hashing active</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-rose-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Disabled / Dark</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-300">{disabledCount} Inactive</span>
            <span className="text-xs px-2 py-0.5 rounded bg-ink-800 text-mist-400">Offline</span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Protected by backend guard rails</div>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
            <input
              className="field pl-9 text-xs py-1.5"
              placeholder="Search flags by name, key, or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Environment Filter */}
          <select
            className="field text-xs py-1.5 w-auto"
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
          >
            {ENVIRONMENTS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>

          {/* Category Filter */}
          <select
            className="field text-xs py-1.5 w-auto max-w-[200px]"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="all">All Categories ({categories.length})</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            className="field text-xs py-1.5 w-auto"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
          >
            <option value="all">All Statuses</option>
            <option value="enabled">Enabled Only</option>
            <option value="disabled">Disabled Only</option>
          </select>
        </div>

        <div className="text-xs text-mist-400 font-mono">
          Showing <strong>{filteredFlags.length}</strong> of <strong>{flags.length}</strong>
        </div>
      </div>

      {/* Feature Flags Grid / Table */}
      <div className="panel overflow-hidden border border-ink-800">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-mist-300">
            <thead className="bg-ink-950/80 text-mist-400 uppercase tracking-wider text-[10px] border-b border-ink-800">
              <tr>
                <th className="px-4 py-3 font-semibold">Feature / Key</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Environment</th>
                <th className="px-4 py-3 font-semibold">State &amp; Rollout</th>
                <th className="px-4 py-3 font-semibold">Targets</th>
                <th className="px-4 py-3 font-semibold">Last Modified</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 font-sans">
              {filteredFlags.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-mist-500">
                    <Flag className="h-7 w-7 mx-auto mb-2 opacity-40" />
                    <p className="text-sm font-medium">No matching feature flags</p>
                    <p className="text-xs mt-1">Adjust filters or create a new flag to get started.</p>
                  </td>
                </tr>
              ) : (
                filteredFlags.map((flag) => {
                  const hasPrevious = Boolean(flag.previousState);
                  return (
                    <tr key={flag.id} className="hover:bg-ink-850/40 transition">
                      {/* Name & Key */}
                      <td className="px-4 py-3">
                        <div className="font-semibold text-mist-100 flex items-center gap-1.5">
                          <span>{flag.name}</span>
                          {flag.activationAt && (
                            <span className="text-[10px] px-1 rounded bg-amber-500/10 text-amber-300" title="Scheduled activation">
                              Timed
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-mist-500 block">{flag.key}</span>
                        {flag.description && (
                          <p className="text-[11px] text-mist-400 mt-0.5 line-clamp-1 max-w-xs">{flag.description}</p>
                        )}
                      </td>

                      {/* Category */}
                      <td className="px-4 py-3">
                        <span className="rounded bg-ink-800/80 px-2 py-0.5 text-[10px] font-medium text-mist-300 border border-ink-700/50">
                          {flag.category}
                        </span>
                      </td>

                      {/* Environment */}
                      <td className="px-4 py-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-mono capitalize ${
                            flag.environment === 'production'
                              ? 'bg-brand-500/15 text-brand-300 border border-brand-500/30'
                              : flag.environment === 'staging'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                          }`}
                        >
                          {flag.environment}
                        </span>
                      </td>

                      {/* State & Rollout Slider */}
                      <td className="px-4 py-3 min-w-[160px]">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleMutation.mutate({ id: flag.id, isEnabled: !flag.isEnabled })}
                            disabled={toggleMutation.isPending}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              flag.isEnabled ? 'bg-brand-500' : 'bg-ink-700'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                flag.isEnabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <div>
                            <span className="text-[11px] font-semibold text-mist-200 block">
                              {flag.isEnabled ? `${flag.rolloutPercentage}% Rollout` : 'Disabled'}
                            </span>
                            {flag.isEnabled && flag.rolloutPercentage < 100 && (
                              <div className="w-16 h-1.5 bg-ink-800 rounded-full overflow-hidden mt-1">
                                <div
                                  className="h-full bg-brand-400 rounded-full"
                                  style={{ width: `${flag.rolloutPercentage}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Targets */}
                      <td className="px-4 py-3">
                        <div className="text-[11px] text-mist-400 space-y-0.5">
                          {flag.orgAllowList.length > 0 ? (
                            <span className="text-mist-200 block">
                              {flag.orgAllowList.length} Whitelisted Orgs
                            </span>
                          ) : (
                            <span className="text-mist-500 block">All Organizations</span>
                          )}
                          {flag.userGroupAllowList.length > 0 && (
                            <span className="text-cyan-400 block text-[10px]">
                              {flag.userGroupAllowList.length} User Groups
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Last Modified */}
                      <td className="px-4 py-3 text-[11px] text-mist-400">
                        <div>{fmtDateTime(flag.updatedAt)}</div>
                        <span className="text-[10px] text-mist-500">by {flag.updatedBy}</span>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Test Evaluator */}
                          <button
                            onClick={() => {
                              setEvalModal(flag);
                              setEvalOrgId('');
                              setEvalResult(null);
                            }}
                            className="p-1 rounded text-mist-400 hover:text-mist-100 hover:bg-ink-800 transition"
                            title="Evaluate Flag for Org"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>

                          {/* Rollback button if previous state exists */}
                          {hasPrevious && (
                            <button
                              onClick={() => rollbackMutation.mutate(flag.id)}
                              disabled={rollbackMutation.isPending}
                              className="p-1 rounded text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 transition"
                              title="Rollback to previous state"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Edit Flag */}
                          <button
                            onClick={() => handleOpenEdit(flag)}
                            className="p-1 rounded text-mist-400 hover:text-brand-300 hover:bg-brand-500/10 transition"
                            title="Edit flag"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>

                          {/* Emergency Kill Switch */}
                          {flag.isEnabled && (
                            <button
                              onClick={() => setKillSwitchId(flag)}
                              className="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition"
                              title="Emergency Kill Switch (Turn Off Instantly)"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Delete Flag */}
                          <button
                            onClick={() => setDeleteId(flag.id)}
                            className="p-1 rounded text-mist-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                            title="Delete flag"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Feature Flag Modal */}
      <Modal
        open={createModal || Boolean(editFlag)}
        onClose={() => {
          setCreateModal(false);
          setEditFlag(null);
        }}
        title={editFlag ? `Edit Flag: ${editFlag.name}` : 'Create Feature Flag'}
        wide
      >
        <form onSubmit={editFlag ? submitUpdate : submitCreate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Flag ID / Key" required hint="Unique alphanumeric slug, e.g. neural-cloth-sim">
              <input
                className="field text-xs font-mono"
                required
                disabled={Boolean(editFlag)}
                value={formData.key}
                onChange={(e) => setFormData({ ...formData, key: e.target.value })}
                placeholder="e.g. dynamic-camera-rigs"
              />
            </Field>

            <Field label="Display Name" required hint="Human readable name for the feature">
              <input
                className="field text-xs"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Dynamic Camera Rigs"
              />
            </Field>
          </div>

          <Field label="Description" hint="Explain the platform capability controlled by this flag">
            <textarea
              rows={2}
              className="field text-xs"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="e.g. Enables multi-camera keyframe interpolation on Studio timeline."
            />
          </Field>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Feature Category" required>
              <select
                className="field text-xs"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Target Environment" required>
              <select
                className="field text-xs"
                disabled={Boolean(editFlag)}
                value={formData.environment}
                onChange={(e) => setFormData({ ...formData, environment: e.target.value as any })}
              >
                <option value="production">Production</option>
                <option value="staging">Staging</option>
                <option value="development">Development</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-ink-800 pt-3">
            <div className="space-y-2">
              <label className="text-xs font-medium text-mist-200">Global Activation Status</label>
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="flag-enabled"
                  checked={formData.isEnabled}
                  onChange={(e) => setFormData({ ...formData, isEnabled: e.target.checked })}
                  className="h-4 w-4 rounded border-ink-600 bg-ink-800 text-brand-500 focus:ring-brand-500"
                />
                <label htmlFor="flag-enabled" className="text-xs text-mist-300 cursor-pointer">
                  {formData.isEnabled ? 'Active (Feature is serving traffic)' : 'Disabled (Dark code state)'}
                </label>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-mist-200">Rollout Percentage</span>
                <span className="font-mono text-brand-400 font-semibold">{formData.rolloutPercentage}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={formData.rolloutPercentage}
                onChange={(e) => setFormData({ ...formData, rolloutPercentage: parseInt(e.target.value, 10) })}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-ink-800 pt-3">
            <Field label="Target Organizations (UUID Allowlist)" hint="Comma separated workspace IDs">
              <input
                className="field text-xs font-mono"
                value={formData.orgAllowList}
                onChange={(e) => setFormData({ ...formData, orgAllowList: e.target.value })}
                placeholder="UUID1, UUID2"
              />
            </Field>

            <Field label="Target User Groups" hint="e.g. beta-testers, enterprise-admins">
              <input
                className="field text-xs font-mono"
                value={formData.userGroupAllowList}
                onChange={(e) => setFormData({ ...formData, userGroupAllowList: e.target.value })}
                placeholder="beta-testers, enterprise-designers"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-ink-800 pt-3">
            <Field label="Scheduled Activation Date" hint="Optional future automatic start">
              <input
                type="datetime-local"
                className="field text-xs"
                value={formData.activationAt}
                onChange={(e) => setFormData({ ...formData, activationAt: e.target.value })}
              />
            </Field>

            <Field label="Scheduled Expiration Date" hint="Optional automatic expiration">
              <input
                type="datetime-local"
                className="field text-xs"
                value={formData.expiresAt}
                onChange={(e) => setFormData({ ...formData, expiresAt: e.target.value })}
              />
            </Field>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-ink-800">
            <button
              type="button"
              onClick={() => {
                setCreateModal(false);
                setEditFlag(null);
              }}
              className="btn-ghost text-xs px-3 py-1.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="btn-primary text-xs px-4 py-1.5"
            >
              {createMutation.isPending || updateMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : editFlag ? 'Update Flag' : 'Create Flag'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Emergency Kill Switch Modal */}
      <Modal
        open={Boolean(killSwitchId)}
        onClose={() => setKillSwitchId(null)}
        title="EMERGENCY KILL SWITCH"
      >
        <div className="space-y-4 text-sm text-mist-300">
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-rose-300">Immediate Traffic Disconnect</div>
              <p className="text-xs text-rose-200 mt-0.5">
                Triggering the Emergency Kill Switch will instantly deactivate <strong>{killSwitchId?.name}</strong> and set rollout to 0% across all cluster nodes.
              </p>
            </div>
          </div>
          <p className="text-xs text-mist-400">
            Existing sessions executing this feature will fall back to stable degradation baselines immediately.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setKillSwitchId(null)}
              className="btn-ghost text-xs px-3 py-1.5"
            >
              Cancel
            </button>
            <button
              onClick={() => killSwitchId && killSwitchMutation.mutate(killSwitchId.id)}
              disabled={killSwitchMutation.isPending}
              className="btn-danger text-xs px-4 py-1.5"
            >
              {killSwitchMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Confirm Kill Switch'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        title="Delete Feature Flag"
      >
        <div className="space-y-4 text-sm text-mist-300">
          <p>Are you sure you want to delete this feature flag? This action cannot be undone.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setDeleteId(null)} className="btn-ghost text-xs px-3 py-1.5">
              Cancel
            </button>
            <button
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              disabled={deleteMutation.isPending}
              className="btn-danger text-xs px-4 py-1.5"
            >
              {deleteMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Delete Flag'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Feature Flag Evaluation Simulator Modal */}
      <Modal
        open={Boolean(evalModal)}
        onClose={() => setEvalModal(null)}
        title={`Evaluate Flag: ${evalModal?.key}`}
      >
        <div className="space-y-4 text-xs text-mist-300">
          <p className="text-mist-400">
            Simulate how the backend evaluation engine will resolve this feature flag for a specific tenant organization.
          </p>

          <Field label="Organization UUID" hint="Leave empty to test unauthenticated / public default context">
            <input
              className="field text-xs font-mono"
              placeholder="e.g. 1a2b3c4d-0000-0000-0000-000000000000"
              value={evalOrgId}
              onChange={(e) => setEvalOrgId(e.target.value)}
            />
          </Field>

          <div className="flex justify-end">
            <button
              onClick={handleTestEvaluate}
              disabled={evaluating}
              className="btn-primary text-xs gap-1.5 px-3 py-1.5"
            >
              {evaluating ? <Spinner className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              Run Evaluation Engine
            </button>
          </div>

          {evalResult && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                evalResult.isEnabled
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {evalResult.isEnabled ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Feature is ENABLED for this target
                  </>
                ) : (
                  <>
                    <X className="h-4 w-4 text-rose-400" />
                    Feature is DISABLED for this target
                  </>
                )}
              </div>
              <p className="text-[11px] opacity-90">Reason: {evalResult.reason}</p>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
