'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Key, Plus, RefreshCw, Copy, Check, ShieldAlert,
  Search, Eye, RotateCw, Trash2, Shield, AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, Field, PageLoader, Empty, errMsg, Badge } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { ApiKeyItem, ApiKeyCreatedResponse } from '@/lib/types';

export function ApiKeysManager() {
  const qc = useQueryClient();

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createdResult, setCreatedResult] = useState<ApiKeyCreatedResponse | null>(null);
  const [inspectKeyId, setInspectKeyId] = useState<string | null>(null);
  const [rotateKeyTarget, setRotateKeyTarget] = useState<ApiKeyItem | null>(null);
  const [revokeKeyTarget, setRevokeKeyTarget] = useState<ApiKeyItem | null>(null);
  const [deleteKeyTarget, setDeleteKeyTarget] = useState<ApiKeyItem | null>(null);

  // Form states for creation
  const [keyName, setKeyName] = useState('');
  const [environment, setEnvironment] = useState<'live' | 'test'>('live');
  const [expiresInDays, setExpiresInDays] = useState(365);
  const [rateLimitRpm, setRateLimitRpm] = useState(120);
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    'projects:read',
    'projects:write',
    'renders:read',
    'assets:read',
  ]);

  // Queries
  const statsQuery = useQuery({
    queryKey: ['developer', 'keys', 'stats'],
    queryFn: () => api.developer.getKeyStats(),
  });

  const keysQuery = useQuery({
    queryKey: ['developer', 'keys', { search, status: statusFilter }],
    queryFn: () =>
      api.developer.listKeys({
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        limit: 50,
      }),
  });

  const scopesQuery = useQuery({
    queryKey: ['developer', 'keys', 'scopes'],
    queryFn: () => api.developer.getScopes(),
  });

  const inspectQuery = useQuery({
    queryKey: ['developer', 'keys', 'inspect', inspectKeyId],
    queryFn: () => api.developer.getKey(inspectKeyId!),
    enabled: Boolean(inspectKeyId),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: {
      name: string;
      environment: 'live' | 'test';
      scopes: string[];
      expiresInDays: number;
      rateLimitRpm: number;
    }) => api.developer.createKey(data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['developer', 'keys'] });
      setCreateModalOpen(false);
      setCreatedResult(res);
      toast.success('API key generated successfully!');
      // Reset creation form
      setKeyName('');
      setEnvironment('live');
      setSelectedScopes(['projects:read', 'projects:write', 'renders:read', 'assets:read']);
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const rotateMutation = useMutation({
    mutationFn: (keyId: string) => api.developer.rotateKey(keyId),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['developer', 'keys'] });
      setRotateKeyTarget(null);
      setCreatedResult(res);
      toast.success('API key secret rotated successfully!');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ keyId, reason }: { keyId: string; reason: string }) =>
      api.developer.revokeKey(keyId, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['developer', 'keys'] });
      setRevokeKeyTarget(null);
      toast.success('API key revoked.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (keyId: string) => api.developer.deleteKey(keyId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['developer', 'keys'] });
      setDeleteKeyTarget(null);
      toast.success('API key deleted permanently.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const keys = keysQuery.data?.keys || [];
  const scopesList = scopesQuery.data || [];

  const handleCopySecret = (secretText: string) => {
    navigator.clipboard.writeText(secretText);
    setCopiedSecret(true);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopiedSecret(false), 2500);
  };

  const toggleScope = (scopeId: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. TOP METRICS CARDS */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-mist-400">
            <span>Total Credentials</span>
            <Key className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.totalKeys ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">
            {stats?.activeKeys ?? 0} active in production
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>Requests Today</span>
            <Shield className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-300 tracking-tight">
            {stats?.requestsToday?.toLocaleString() ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-emerald-400/70">
            {stats?.avgDurationMs ?? 0}ms average latency
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="flex items-center justify-between text-xs text-rose-300">
            <span>Failed / Throttled</span>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-300 tracking-tight">
            {stats?.failedRequestsToday ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-rose-400/70">HTTP 4xx/5xx requests</div>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-mist-400">
            <span>Revoked / Expired</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {(stats?.revokedKeys ?? 0) + (stats?.expiredKeys ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">Terminated or elapsed</div>
        </div>
      </div>

      {/* 2. SEARCH & ACTION CONTROLS */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2 max-w-md">
          <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              placeholder="Search by key name or prefix..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-9 w-full text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input w-36 text-xs"
          >
            <option value="all">All Status</option>
            <option value="active">Active Only</option>
            <option value="revoked">Revoked</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => qc.invalidateQueries({ queryKey: ['developer', 'keys'] })}
            className="btn-ghost flex items-center gap-1.5 text-xs text-mist-300"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="btn-primary flex items-center gap-1.5 text-xs"
          >
            <Plus className="h-4 w-4" />
            <span>Generate New API Key</span>
          </button>
        </div>
      </div>

      {/* 3. API KEYS TABLE */}
      {keysQuery.isLoading ? (
        <PageLoader />
      ) : keys.length === 0 ? (
        <Empty
          icon={<Key className="h-8 w-8" />}
          title="No API keys found"
          body="Generate an API key to enable programmatic REST API access to AnimatePro studio tools."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-950 shadow-sm">
          <table className="w-full text-left text-xs text-mist-300">
            <thead className="border-b border-ink-800 bg-ink-900/60 text-[11px] font-semibold uppercase text-mist-400">
              <tr>
                <th className="px-4 py-3">Key Name & Token Prefix</th>
                <th className="px-3 py-3">Environment</th>
                <th className="px-3 py-3">Allowed Scopes</th>
                <th className="px-3 py-3">Rate Limit</th>
                <th className="px-3 py-3">Last Activity</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-850">
              {keys.map((k) => {
                const isRevoked = !k.is_active || Boolean(k.revoked_at);
                const isExpired = Boolean(k.expires_at && new Date(k.expires_at) <= new Date());
                const isActive = !isRevoked && !isExpired;
                const isTest = k.key_secret_prefix === 'anp_test_';

                return (
                  <tr key={k.id} className="hover:bg-ink-900/40 transition">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={cn(
                            'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs',
                            isActive
                              ? 'border-brand-500/30 bg-brand-500/10 text-brand-300'
                              : 'border-ink-800 bg-ink-900 text-mist-500'
                          )}
                        >
                          <Key className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <div className="font-semibold text-mist-100">{k.name}</div>
                          <div className="flex items-center gap-2 mt-0.5 font-mono text-[11px] text-mist-400">
                            <span>{k.key_prefix}••••••••</span>
                            <button
                              type="button"
                              onClick={() => handleCopySecret(k.key_prefix)}
                              title="Copy Prefix"
                              className="text-mist-500 hover:text-white"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          'rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                          isTest
                            ? 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                            : 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20'
                        )}
                      >
                        {isTest ? 'Sandbox / Test' : 'Live Production'}
                      </span>
                    </td>

                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {k.scopes.slice(0, 3).map((sc) => (
                          <span
                            key={sc}
                            className="rounded bg-ink-850 px-1.5 py-0.5 font-mono text-[10px] text-mist-300 border border-ink-800"
                          >
                            {sc}
                          </span>
                        ))}
                        {k.scopes.length > 3 && (
                          <span className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[10px] text-mist-400">
                            +{k.scopes.length - 3} more
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3 font-mono text-mist-300">
                      {k.rate_limit_rpm} rpm
                    </td>

                    <td className="px-3 py-3 text-mist-400">
                      {k.last_used_at ? (
                        <div>
                          <span>{fmtDate(k.last_used_at)}</span>
                          {k.last_used_ip && (
                            <span className="block text-[10px] font-mono text-mist-500">
                              {k.last_used_ip}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="italic text-mist-600">Never used</span>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      {isActive ? (
                        <Badge tone="good">Active</Badge>
                      ) : isRevoked ? (
                        <Badge tone="bad">Revoked</Badge>
                      ) : (
                        <Badge tone="warn">Expired</Badge>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectKeyId(k.id)}
                          title="Inspect Telemetry & Logs"
                          className="rounded p-1.5 text-mist-400 hover:bg-ink-850 hover:text-white transition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>

                        {isActive && (
                          <>
                            <button
                              type="button"
                              onClick={() => setRotateKeyTarget(k)}
                              title="Rotate Secret"
                              className="rounded p-1.5 text-mist-400 hover:bg-ink-850 hover:text-amber-300 transition"
                            >
                              <RotateCw className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRevokeKeyTarget(k)}
                              title="Revoke Credential"
                              className="rounded p-1.5 text-mist-400 hover:bg-rose-500/20 hover:text-rose-400 transition"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}

                        {isRevoked && (
                          <button
                            type="button"
                            onClick={() => setDeleteKeyTarget(k)}
                            title="Delete Metadata"
                            className="rounded p-1.5 text-mist-400 hover:bg-rose-500/20 hover:text-rose-400 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 4. ONE-TIME SECRET DISPLAY MODAL */}
      {createdResult && (
        <Modal
          open={true}
          title="Save Your New API Key"
          onClose={() => setCreatedResult(null)}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Copy your API Key Secret now</span>
                <p className="mt-1 text-amber-400/90 text-[11px] leading-relaxed">
                  For your security, we never store plaintext API keys and will not show this secret to you again. If you lose this key, you will need to rotate or generate a new one.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4">
              <span className="text-[11px] font-semibold text-mist-400 block mb-1">
                API Secret Key:
              </span>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-ink-750 bg-ink-900 p-2.5 font-mono text-xs text-emerald-400 break-all">
                <span>{createdResult.secret}</span>
                <button
                  type="button"
                  onClick={() => handleCopySecret(createdResult.secret)}
                  className="btn-primary flex shrink-0 items-center gap-1.5 px-3 py-1 text-xs"
                >
                  {copiedSecret ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-mist-400 pt-2 border-t border-ink-800">
              <div>
                <span>Name: </span>
                <strong className="text-mist-200">{createdResult.name}</strong>
              </div>
              <div>
                <span>Rate Limit: </span>
                <strong className="text-mist-200">{createdResult.rate_limit_rpm} req/min</strong>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setCreatedResult(null)}
                className="btn-ghost text-xs"
              >
                I Have Safely Saved My Secret
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 5. CREATE API KEY WIZARD MODAL */}
      {createModalOpen && (
        <Modal
          open={true}
          title="Generate New API Credential"
          onClose={() => setCreateModalOpen(false)}
          wide
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (selectedScopes.length === 0) {
                toast.error('Please select at least one permission scope.');
                return;
              }
              createMutation.mutate({
                name: keyName,
                environment,
                scopes: selectedScopes,
                expiresInDays: Number(expiresInDays),
                rateLimitRpm: Number(rateLimitRpm),
              });
            }}
            className="space-y-5 text-xs"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Key Name / Identifier">
                <input
                  type="text"
                  placeholder="e.g. CI/CD Pipeline, iOS App, Unity Integration"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  required
                  className="input w-full"
                />
              </Field>

              <Field label="Target Environment">
                <select
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value as 'live' | 'test')}
                  className="input w-full"
                >
                  <option value="live">Live Production (anp_live_...)</option>
                  <option value="test">Sandbox / Testing (anp_test_...)</option>
                </select>
              </Field>

              <Field label="Expiration Period">
                <select
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  className="input w-full"
                >
                  <option value={30}>30 Days</option>
                  <option value={90}>90 Days</option>
                  <option value={180}>180 Days</option>
                  <option value={365}>1 Year (Recommended)</option>
                  <option value={730}>2 Years</option>
                </select>
              </Field>

              <Field label="Rate Limit Ceiling">
                <select
                  value={rateLimitRpm}
                  onChange={(e) => setRateLimitRpm(Number(e.target.value))}
                  className="input w-full"
                >
                  <option value={60}>60 Requests / Minute</option>
                  <option value={120}>120 Requests / Minute (Default)</option>
                  <option value={300}>300 Requests / Minute (High)</option>
                  <option value={1000}>1,000 Requests / Minute (Studio SLA)</option>
                </select>
              </Field>
            </div>

            {/* Scope Selection Grid */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-mist-200">Permission Scopes:</span>
                <span className="text-[11px] text-mist-500 font-mono">
                  {selectedScopes.length} selected
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 max-h-56 overflow-y-auto pr-1">
                {scopesList.map((sc) => {
                  const isChecked = selectedScopes.includes(sc.id);
                  return (
                    <label
                      key={sc.id}
                      className={cn(
                        'flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition',
                        isChecked
                          ? 'border-brand-500/40 bg-brand-500/10 text-mist-100'
                          : 'border-ink-800 bg-ink-900/40 text-mist-400 hover:border-ink-750'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleScope(sc.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-ink-800 bg-ink-900 text-brand-500 focus:ring-0"
                      />
                      <div>
                        <div className="font-semibold text-xs text-mist-100">{sc.label}</div>
                        <div className="text-[10px] text-mist-400 leading-snug">{sc.description}</div>
                        <div className="mt-1 font-mono text-[9px] text-brand-400">{sc.id}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Generating Secret...' : 'Generate API Key'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* 6. ROTATE CONFIRMATION MODAL */}
      {rotateKeyTarget && (
        <Modal
          open={true}
          title={`Rotate Secret: ${rotateKeyTarget.name}`}
          onClose={() => setRotateKeyTarget(null)}
        >
          <div className="space-y-4 text-xs">
            <p className="text-mist-300">
              Rotating this API key will <strong className="text-amber-400">immediately invalidate</strong> the existing secret key. Any active servers or applications using the old secret will begin receiving HTTP 401 Unauthorized errors until updated.
            </p>
            <div className="rounded-lg border border-ink-800 bg-ink-900/80 p-3 font-mono text-[11px] text-mist-400">
              Target Prefix: {rotateKeyTarget.key_prefix}••••••••
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setRotateKeyTarget(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rotateMutation.isPending}
                onClick={() => rotateMutation.mutate(rotateKeyTarget.id)}
                className="rounded-lg bg-amber-600 px-3.5 py-1.5 font-semibold text-white hover:bg-amber-500 transition disabled:opacity-50"
              >
                {rotateMutation.isPending ? 'Rotating...' : 'Confirm Secret Rotation'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 7. REVOKE CONFIRMATION MODAL */}
      {revokeKeyTarget && (
        <Modal
          open={true}
          title={`Revoke API Key: ${revokeKeyTarget.name}`}
          onClose={() => setRevokeKeyTarget(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              revokeMutation.mutate({
                keyId: revokeKeyTarget.id,
                reason: (fd.get('reason') as string) || 'Revoked by admin',
              });
            }}
            className="space-y-4 text-xs"
          >
            <p className="text-mist-300">
              Are you sure you want to revoke this API credential? All further requests bearing this token will be denied immediately.
            </p>
            <Field label="Revocation Reason">
              <input
                name="reason"
                defaultValue="Scheduled credential rotation or security retirement"
                required
                className="input w-full"
              />
            </Field>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setRevokeKeyTarget(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={revokeMutation.isPending}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 font-semibold text-white hover:bg-rose-500 transition disabled:opacity-50"
              >
                {revokeMutation.isPending ? 'Revoking...' : 'Revoke Immediately'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* 8. DELETE CONFIRMATION MODAL */}
      {deleteKeyTarget && (
        <Modal
          open={true}
          title={`Delete Metadata: ${deleteKeyTarget.name}`}
          onClose={() => setDeleteKeyTarget(null)}
        >
          <div className="space-y-4 text-xs">
            <p className="text-mist-300">
              Permanently delete metadata and logs for this revoked API key? This action is irreversible.
            </p>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setDeleteKeyTarget(null)}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteKeyTarget.id)}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 font-semibold text-white hover:bg-rose-500 transition disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 9. INSPECT / TELEMETRY DRAWER */}
      {inspectKeyId && (
        <Modal
          open={true}
          title="API Key Telemetry & Request Audit"
          onClose={() => setInspectKeyId(null)}
          wide
        >
          {inspectQuery.isLoading ? (
            <PageLoader />
          ) : !inspectQuery.data ? (
            <Empty title="Key details not found" body="Unable to retrieve details." />
          ) : (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-ink-800 bg-ink-950 p-3">
                <div>
                  <span className="text-mist-500">Name:</span>
                  <div className="font-bold text-mist-100">{inspectQuery.data.key.name}</div>
                </div>
                <div>
                  <span className="text-mist-500">Prefix:</span>
                  <div className="font-mono text-mist-200">{inspectQuery.data.key.key_prefix}••••</div>
                </div>
                <div>
                  <span className="text-mist-500">Rate Limit:</span>
                  <div className="font-mono text-mist-200">{inspectQuery.data.key.rate_limit_rpm} rpm</div>
                </div>
                <div>
                  <span className="text-mist-500">Created:</span>
                  <div className="text-mist-200">{fmtDate(inspectQuery.data.key.created_at)}</div>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-mist-200 mb-2">Recent API Request Audit (Last 25 Calls)</h4>
                {inspectQuery.data.recentLogs.length === 0 ? (
                  <div className="rounded-lg border border-ink-800 p-6 text-center text-mist-500">
                    No requests have been logged yet for this credential.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-ink-800">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-ink-900 border-b border-ink-800 text-mist-400 uppercase text-[10px]">
                        <tr>
                          <th className="px-3 py-2">Method & Endpoint</th>
                          <th className="px-2 py-2">Status</th>
                          <th className="px-2 py-2">Latency</th>
                          <th className="px-2 py-2">IP Address</th>
                          <th className="px-3 py-2">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink-850">
                        {inspectQuery.data.recentLogs.map((log: any) => (
                          <tr key={log.id} className="hover:bg-ink-900/30">
                            <td className="px-3 py-2 font-mono">
                              <span className="font-bold text-brand-400 mr-2">{log.method}</span>
                              <span className="text-mist-200">{log.endpoint}</span>
                            </td>
                            <td className="px-2 py-2">
                              <span
                                className={cn(
                                  'font-bold',
                                  log.status_code < 300
                                    ? 'text-emerald-400'
                                    : log.status_code === 429
                                    ? 'text-amber-400'
                                    : 'text-rose-400'
                                )}
                              >
                                {log.status_code}
                              </span>
                            </td>
                            <td className="px-2 py-2 font-mono text-mist-400">{log.duration_ms}ms</td>
                            <td className="px-2 py-2 font-mono text-mist-500">{log.ip_address}</td>
                            <td className="px-3 py-2 text-mist-400">{fmtDate(log.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
