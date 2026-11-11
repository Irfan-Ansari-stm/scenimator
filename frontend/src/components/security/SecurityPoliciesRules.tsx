'use client';

import React, { useState } from 'react';
import {
  Shield, ShieldCheck, ShieldAlert, Plus, Edit3, Trash2, CheckCircle2,
  XCircle, Filter, RefreshCw, Lock, AlertTriangle, Layers, Sliders, Check
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, PageLoader, Spinner, errMsg } from '@/components/ui';
import { fmtDateTime, cn } from '@/lib/utils';
import type { SecurityPolicyItem, SecurityPolicyStats, SecurityPolicyViolationItem } from '@/lib/types';

export function SecurityPoliciesRules() {
  const qc = useQueryClient();

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editPolicy, setEditPolicy] = useState<SecurityPolicyItem | null>(null);
  const [deletePolicy, setDeletePolicy] = useState<SecurityPolicyItem | null>(null);

  // Form State for Create
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<'auth' | 'mfa' | 'session' | 'access_control' | 'network' | 'data_security'>('auth');
  const [newSeverity, setNewSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [newDescription, setNewDescription] = useState('');
  const [newRulesJson, setNewRulesJson] = useState('{\n  "max_attempts": 5,\n  "lockout_minutes": 15\n}');

  // Queries
  const statsQuery = useQuery<SecurityPolicyStats>({
    queryKey: ['security', 'policyStats'],
    queryFn: () => api.security.policyStats(),
  });

  const policiesQuery = useQuery({
    queryKey: ['security', 'policies', { categoryFilter, search }],
    queryFn: () =>
      api.security.listPolicies({
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        search: search.trim() || undefined,
      }),
  });

  const violationsQuery = useQuery({
    queryKey: ['security', 'violations'],
    queryFn: () => api.security.listViolations({ limit: 10 }),
  });

  // Mutations
  const toggleMutation = useMutation({
    mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) =>
      api.security.togglePolicy(id, isEnabled),
    onSuccess: (p) => {
      toast.success(`Policy '${p.name}' ${p.is_enabled ? 'enabled' : 'disabled'}.`);
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const createMutation = useMutation({
    mutationFn: (data: Partial<SecurityPolicyItem>) => api.security.createPolicy(data),
    onSuccess: (p) => {
      toast.success(`Security policy '${p.name}' created and activated.`);
      setCreateModalOpen(false);
      resetForm();
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<SecurityPolicyItem> }) =>
      api.security.updatePolicy(id, data),
    onSuccess: (p) => {
      toast.success(`Policy '${p.name}' updated to version ${p.version}.`);
      setEditPolicy(null);
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.security.deletePolicy(id),
    onSuccess: () => {
      toast.success('Custom security policy deleted.');
      setDeletePolicy(null);
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const policies = policiesQuery.data?.policies || [];
  const violations = violationsQuery.data?.violations || [];

  const resetForm = () => {
    setNewName('');
    setNewCategory('auth');
    setNewSeverity('medium');
    setNewDescription('');
    setNewRulesJson('{\n  "max_attempts": 5,\n  "lockout_minutes": 15\n}');
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsedRules = JSON.parse(newRulesJson);
      createMutation.mutate({
        name: newName,
        category: newCategory,
        severity: newSeverity,
        description: newDescription,
        rules: parsedRules,
      });
    } catch {
      toast.error('Invalid JSON formatting in policy rules payload.');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. OVERVIEW METRICS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Policies</span>
            <Shield className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white font-mono">{stats?.totalPolicies ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Active engine rulesets</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Rules</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400 font-mono">{stats?.activePolicies ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Enforced by middleware</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Disabled</span>
            <XCircle className="h-4 w-4 text-mist-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-mist-400 font-mono">{stats?.disabledPolicies ?? 0}</div>
          <p className="mt-1 text-[11px] text-mist-500">Temporarily bypassed</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Violations Intercepted</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300 font-mono">{stats?.policyViolations ?? 0}</div>
          <p className="mt-1 text-[11px] text-mist-500">Security blocks logged</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Engine Status</span>
            <CheckCircle2 className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-sm font-bold text-emerald-300 flex items-center gap-1.5 pt-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {stats?.complianceStatus ?? 'Enforcing'}
          </div>
          <p className="mt-1 text-[11px] text-mist-500">Continuous policy gate</p>
        </div>
      </div>

      {/* 2. CATEGORY PILLS & SEARCH BAR */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Policies' },
            { id: 'auth', label: 'Authentication' },
            { id: 'mfa', label: 'MFA' },
            { id: 'session', label: 'Sessions' },
            { id: 'access_control', label: 'Access Control' },
            { id: 'network', label: 'Network' },
            { id: 'data_security', label: 'Data Security' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                categoryFilter === cat.id
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-ink-900/80 text-mist-400 hover:text-white hover:bg-ink-850'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative min-w-[160px]">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search policy name..."
              className="w-full rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-1.5 text-xs text-white placeholder-mist-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-brand-600 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Custom Policy</span>
          </button>
        </div>
      </div>

      {/* 3. POLICIES GRID */}
      {policiesQuery.isLoading ? (
        <div className="p-12"><PageLoader /></div>
      ) : policies.length === 0 ? (
        <div className="rounded-xl border border-ink-800 bg-ink-950 p-12 text-center text-mist-500 text-xs">
          No policies configured in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {policies.map((p) => {
            const isSystem = p.is_system;
            return (
              <div
                key={p.id}
                className={cn(
                  'rounded-xl border p-5 transition flex flex-col justify-between',
                  p.is_enabled
                    ? 'border-ink-800 bg-ink-950 shadow-sm'
                    : 'border-ink-850/60 bg-ink-950/40 opacity-70'
                )}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className={cn(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-xs',
                        p.is_enabled ? 'border-brand-500/30 bg-brand-500/10 text-brand-300' : 'border-ink-800 bg-ink-900 text-mist-500'
                      )}>
                        <Lock className="h-4 w-4" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-white flex items-center gap-1.5">
                          {p.name}
                          {isSystem ? (
                            <span className="rounded bg-indigo-500/15 border border-indigo-500/30 px-1.5 py-0.2 text-[9px] font-semibold text-indigo-300 uppercase">
                              System Baseline
                            </span>
                          ) : (
                            <span className="rounded bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.2 text-[9px] font-semibold text-cyan-300 uppercase">
                              Custom Rule
                            </span>
                          )}
                        </h4>
                        <div className="text-[11px] text-mist-500 font-mono mt-0.5">
                          slug: {p.slug} • version v{p.version}
                        </div>
                      </div>
                    </div>

                    {/* Master Enable Toggle */}
                    <button
                      type="button"
                      onClick={() => toggleMutation.mutate({ id: p.id, isEnabled: !p.is_enabled })}
                      disabled={toggleMutation.isPending}
                      className={cn(
                        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none',
                        p.is_enabled ? 'bg-brand-500' : 'bg-ink-800'
                      )}
                    >
                      <span
                        className={cn(
                          'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                          p.is_enabled ? 'translate-x-4' : 'translate-x-0'
                        )}
                      />
                    </button>
                  </div>

                  {/* Description */}
                  {p.description && (
                    <p className="mt-3 text-xs text-mist-400 leading-relaxed">
                      {p.description}
                    </p>
                  )}

                  {/* Active Enforcement Rules Preview */}
                  <div className="mt-3 rounded-lg border border-ink-850 bg-ink-900/80 p-3 font-mono text-[11px] text-mist-300">
                    <div className="text-[10px] uppercase font-semibold text-mist-500 mb-1 font-sans">
                      Active Parameter Values:
                    </div>
                    <div className="space-y-1">
                      {Object.entries(p.rules || {}).map(([key, val]) => (
                        <div key={key} className="flex items-center justify-between">
                          <span className="text-mist-400">{key}:</span>
                          <span className="text-brand-300 font-bold">{String(val)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="mt-4 pt-3 border-t border-ink-850 flex items-center justify-between text-xs text-mist-400">
                  <span className={cn(
                    'rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                    p.severity === 'critical' && 'bg-rose-500/15 text-rose-300',
                    p.severity === 'high' && 'bg-amber-500/15 text-amber-300',
                    p.severity === 'medium' && 'bg-blue-500/15 text-blue-300',
                    p.severity === 'low' && 'bg-ink-800 text-mist-400'
                  )}>
                    Severity: {p.severity}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setEditPolicy(p)}
                      className="p-1 rounded text-mist-400 hover:text-white hover:bg-ink-850 transition"
                      title="Edit Policy Parameters"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {!isSystem && (
                      <button
                        onClick={() => setDeletePolicy(p)}
                        className="p-1 rounded text-mist-400 hover:text-rose-400 hover:bg-ink-850 transition"
                        title="Delete Custom Policy"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. RECENT INTERCEPTED VIOLATIONS */}
      <div className="rounded-xl border border-ink-800 bg-ink-950 p-5 shadow-sm">
        <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
          <ShieldAlert className="h-4 w-4 text-amber-400" />
          Real-time Policy Violation Ingress Log
        </h3>

        {violations.length === 0 ? (
          <div className="text-xs text-mist-500 py-4 text-center">
            No policy violations intercepted in the active monitoring cycle.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-mist-300">
              <thead className="border-b border-ink-800 text-mist-500 uppercase text-[10px]">
                <tr>
                  <th className="py-2 px-3">Timestamp</th>
                  <th className="py-2 px-3">Policy Target</th>
                  <th className="py-2 px-3">Violation Type</th>
                  <th className="py-2 px-3">Severity</th>
                  <th className="py-2 px-3">Subject / Identity</th>
                  <th className="py-2 px-3">Source IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-850">
                {violations.map((v) => (
                  <tr key={v.id} className="hover:bg-ink-900/40 transition">
                    <td className="py-2 px-3 font-mono text-[11px] text-mist-400">{fmtDateTime(v.created_at)}</td>
                    <td className="py-2 px-3 font-semibold text-white">{v.policy_name}</td>
                    <td className="py-2 px-3 font-mono text-rose-300">{v.violation_type}</td>
                    <td className="py-2 px-3 uppercase text-[10px] font-bold text-amber-400">{v.severity}</td>
                    <td className="py-2 px-3 text-mist-300">{v.user_email || 'Unauthenticated'}</td>
                    <td className="py-2 px-3 font-mono text-mist-400">{v.ip_address || '127.0.0.1'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE MODAL */}
      {createModalOpen && (
        <Modal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          title="Create Security Policy"
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs text-mist-300">
            <div>
              <label className="font-semibold text-white block mb-1">Policy Name</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Production Session Timeout Guard"
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-white block mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as any)}
                  className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
                >
                  <option value="auth">Authentication</option>
                  <option value="mfa">MFA</option>
                  <option value="session">Session</option>
                  <option value="access_control">Access Control</option>
                  <option value="network">Network</option>
                  <option value="data_security">Data Security</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-white block mb-1">Severity</label>
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as any)}
                  className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-semibold text-white block mb-1">Description</label>
              <textarea
                rows={2}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Operational purpose of this rule..."
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-white block mb-1">Rule Constraints (JSON)</label>
              <textarea
                rows={5}
                required
                value={newRulesJson}
                onChange={(e) => setNewRulesJson(e.target.value)}
                className="w-full font-mono text-[11px] rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-brand-300 focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="px-4 py-1.5 rounded-lg bg-brand-500 font-semibold text-white hover:bg-brand-600 transition"
              >
                {createMutation.isPending ? <Spinner /> : 'Save & Enforce'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* EDIT MODAL */}
      {editPolicy && (
        <Modal
          open={Boolean(editPolicy)}
          onClose={() => setEditPolicy(null)}
          title={`Edit Policy: ${editPolicy.name}`}
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div>
              <label className="font-semibold text-white block mb-1">Policy Name</label>
              <input
                type="text"
                defaultValue={editPolicy.name}
                id="editPolicyName"
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-white block mb-1">Description</label>
              <textarea
                rows={2}
                defaultValue={editPolicy.description || ''}
                id="editPolicyDesc"
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-white block mb-1">Rules (JSON)</label>
              <textarea
                rows={5}
                defaultValue={JSON.stringify(editPolicy.rules, null, 2)}
                id="editPolicyRules"
                className="w-full font-mono text-[11px] rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-brand-300 focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditPolicy(null)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() => {
                  const nameVal = (document.getElementById('editPolicyName') as HTMLInputElement)?.value;
                  const descVal = (document.getElementById('editPolicyDesc') as HTMLTextAreaElement)?.value;
                  const rulesStr = (document.getElementById('editPolicyRules') as HTMLTextAreaElement)?.value;
                  try {
                    const parsedRules = JSON.parse(rulesStr);
                    updateMutation.mutate({
                      id: editPolicy.id,
                      data: {
                        name: nameVal,
                        description: descVal,
                        rules: parsedRules,
                      },
                    });
                  } catch {
                    toast.error('Invalid JSON in rules field.');
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-brand-500 font-semibold text-white hover:bg-brand-600 transition"
              >
                {updateMutation.isPending ? <Spinner /> : 'Update Policy'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* DELETE CONFIRM */}
      {deletePolicy && (
        <Modal
          open={Boolean(deletePolicy)}
          onClose={() => setDeletePolicy(null)}
          title="Delete Policy"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                Are you sure you want to permanently delete custom policy <strong className="text-white">{deletePolicy.name}</strong>?
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletePolicy(null)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deletePolicy.id)}
                className="px-4 py-1.5 rounded-lg bg-rose-600 font-semibold text-white hover:bg-rose-500 transition"
              >
                {deleteMutation.isPending ? <Spinner /> : 'Delete Policy'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
