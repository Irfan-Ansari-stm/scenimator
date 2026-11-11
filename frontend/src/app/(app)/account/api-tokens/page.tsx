'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { 
  Key, 
  Plus, 
  Copy, 
  Check, 
  RefreshCw, 
  Trash2, 
  Shield, 
  Clock, 
  AlertTriangle, 
  Activity, 
  ExternalLink, 
  Terminal, 
  CheckCircle2, 
  Info,
  Calendar,
  Lock
} from 'lucide-react';
import { api } from '@/lib/api';
import { Badge, Modal, Spinner, errMsg } from '@/components/ui';
import type { 
  PersonalApiTokenItem, 
  PersonalApiTokenScope, 
  PersonalApiTokenAnalytics, 
  PersonalApiTokenUsageItem 
} from '@/lib/types';

export default function PersonalApiTokensPage() {
  const queryClient = useQueryClient();

  // Queries
  const { data: tokens, isLoading: tokensLoading, refetch: refetchTokens } = useQuery<PersonalApiTokenItem[]>({
    queryKey: ['account-api-tokens'],
    queryFn: () => api.account.listApiTokens(),
  });

  const { data: analytics, isLoading: analyticsLoading } = useQuery<PersonalApiTokenAnalytics>({
    queryKey: ['account-api-tokens-analytics'],
    queryFn: () => api.account.getApiTokenAnalytics(),
  });

  const { data: scopes, isLoading: scopesLoading } = useQuery<PersonalApiTokenScope[]>({
    queryKey: ['account-api-token-scopes'],
    queryFn: () => api.account.getApiTokenScopes(),
  });

  // Create Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [tokenName, setTokenName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['profile:read', 'projects:read', 'animations:read']);
  const [expirationDays, setExpirationDays] = useState<number>(90);

  // Newly created token display modal
  const [createdTokenResult, setCreatedTokenResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Usage modal state
  const [usageModalOpen, setUsageModalOpen] = useState(false);
  const [activeUsageToken, setActiveUsageToken] = useState<PersonalApiTokenItem | null>(null);

  const { data: tokenUsage, isLoading: usageLoading } = useQuery<PersonalApiTokenUsageItem[]>({
    queryKey: ['account-token-usage', activeUsageToken?.id],
    queryFn: () => api.account.getApiTokenUsage(activeUsageToken!.id),
    enabled: Boolean(activeUsageToken?.id && usageModalOpen),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: () => api.account.createApiToken({
      name: tokenName,
      scopes: selectedScopes,
      expirationDays
    }),
    onSuccess: (data) => {
      setCreatedTokenResult(data.plaintextToken);
      setCreateModalOpen(false);
      setTokenName('');
      refetchTokens();
      queryClient.invalidateQueries({ queryKey: ['account-api-tokens-analytics'] });
      toast.success('Personal API Token created successfully');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => api.account.revokeApiToken(id),
    onSuccess: () => {
      toast.success('API token revoked immediately');
      refetchTokens();
      queryClient.invalidateQueries({ queryKey: ['account-api-tokens-analytics'] });
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const regenerateMutation = useMutation({
    mutationFn: (id: string) => api.account.regenerateApiToken(id, { expirationDays: 90 }),
    onSuccess: (data) => {
      setCreatedTokenResult(data.plaintextToken);
      refetchTokens();
      queryClient.invalidateQueries({ queryKey: ['account-api-tokens-analytics'] });
      toast.success('Token regenerated! Copy your new key below.');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  function toggleScope(scopeId: string) {
    if (selectedScopes.includes(scopeId)) {
      if (selectedScopes.length === 1) {
        toast.error('Token must have at least one authorized scope.');
        return;
      }
      setSelectedScopes(selectedScopes.filter((s) => s !== scopeId));
    } else {
      setSelectedScopes([...selectedScopes, scopeId]);
    }
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-8">
      {/* Top Header Card */}
      <div className="panel border-ink-800 bg-gradient-to-r from-ink-900/90 via-ink-900/60 to-purple-950/20 p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
        <div>
          <h1 className="text-2xl font-display font-bold text-mist-50 tracking-tight flex items-center gap-2.5">
            <Key className="h-6 w-6 text-brand-400" />
            Personal API Tokens
          </h1>
          <p className="text-sm text-mist-400 mt-1">
            Authenticate CLI scripts, pipeline exporters, and external rendering tools with granular scope permissions.
          </p>
        </div>

        <button
          onClick={() => setCreateModalOpen(true)}
          className="btn-primary flex items-center gap-2 text-xs"
        >
          <Plus className="h-4 w-4" />
          Generate New Token
        </button>
      </div>

      {/* Analytics KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl shadow-lg">
          <p className="text-xs text-mist-400 font-medium">Active Tokens</p>
          <h3 className="text-2xl font-bold font-display text-mist-50 mt-1">
            {analytics?.activeTokens || 0}
          </h3>
          <p className="text-[11px] text-mist-500 mt-1">{analytics?.totalTokens || 0} total tokens created</p>
        </div>

        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl shadow-lg">
          <p className="text-xs text-mist-400 font-medium">Revoked Tokens</p>
          <h3 className="text-2xl font-bold font-display text-bad mt-1">
            {analytics?.revokedTokens || 0}
          </h3>
          <p className="text-[11px] text-mist-500 mt-1">Access immediately blocked</p>
        </div>

        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl shadow-lg">
          <p className="text-xs text-mist-400 font-medium">Total API Requests</p>
          <h3 className="text-2xl font-bold font-display text-brand-300 mt-1">
            {analytics?.totalRequests || 0}
          </h3>
          <p className="text-[11px] text-mist-500 mt-1">Telemetry requests processed</p>
        </div>

        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl shadow-lg">
          <p className="text-xs text-mist-400 font-medium">Last API Activity</p>
          <h3 className="text-sm font-bold font-display text-mist-50 mt-1 truncate">
            {analytics?.lastRequestAt ? new Date(analytics.lastRequestAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'No recent calls'}
          </h3>
          <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" /> Authenticated via Bearer
          </p>
        </div>
      </div>

      {/* Security Architecture Callout */}
      <div className="panel border-brand-500/20 bg-brand-950/10 p-4 rounded-xl flex items-start gap-3 text-xs text-mist-300">
        <Info className="h-5 w-5 text-brand-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-mist-100">Cryptographic Storage & Scope Scoping</p>
          <p className="text-mist-400">
            Personal tokens begin with <code className="text-brand-300 bg-brand-950/40 px-1 py-0.5 rounded font-mono">anp_pat_</code>. Plaintext tokens are NEVER stored in the database; only a SHA-256 cryptographic digest is preserved. If you lose a token, revoke it immediately and regenerate a replacement.
          </p>
        </div>
      </div>

      {/* Tokens Table */}
      <div className="panel border-ink-800 bg-ink-900/60 rounded-2xl overflow-hidden shadow-lg space-y-4 p-6">
        <div className="flex items-center justify-between border-b border-ink-800 pb-4">
          <h2 className="text-lg font-display font-semibold text-mist-100 flex items-center gap-2">
            <Terminal className="h-5 w-5 text-brand-400" />
            Configured Personal Tokens
          </h2>
          <span className="text-xs text-mist-400">{tokens?.length || 0} tokens registered</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 text-[11px] uppercase font-semibold text-mist-400">
              <tr>
                <th className="py-2.5 px-3">Token Name</th>
                <th className="py-2.5 px-3">Prefix / Identifier</th>
                <th className="py-2.5 px-3">Authorized Scopes</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Expires</th>
                <th className="py-2.5 px-3">Last Active</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/40 text-mist-300">
              {tokens && tokens.length > 0 ? (
                tokens.map((t) => (
                  <tr key={t.id} className="hover:bg-ink-800/20 transition-colors">
                    <td className="py-3 px-3 font-semibold text-mist-100">{t.name}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-brand-300">{t.prefix}</td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {t.scopes.slice(0, 3).map((s) => (
                          <span key={s} className="bg-ink-800 border border-ink-700/60 px-1.5 py-0.5 rounded text-[10px] text-mist-300 font-mono">
                            {s}
                          </span>
                        ))}
                        {t.scopes.length > 3 && (
                          <span className="bg-ink-800 text-[10px] px-1 py-0.5 rounded text-mist-400">
                            +{t.scopes.length - 3}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={t.status === 'active' ? 'ok' : t.status === 'expired' ? 'warn' : 'bad'}>
                        {t.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-mist-400">
                      {t.expiresAt ? new Date(t.expiresAt).toLocaleDateString() : 'Never'}
                    </td>
                    <td className="py-3 px-3 text-mist-400">
                      {t.lastUsedAt ? new Date(t.lastUsedAt).toLocaleDateString() : 'Never used'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveUsageToken(t);
                            setUsageModalOpen(true);
                          }}
                          className="btn-secondary text-[11px] px-2 py-1 flex items-center gap-1"
                          title="View API usage telemetry"
                        >
                          <Activity className="h-3 w-3" />
                          Usage
                        </button>

                        {t.status === 'active' && (
                          <>
                            <button
                              type="button"
                              onClick={() => confirm(`Regenerate token '${t.name}'? Old key will be immediately revoked.`) && regenerateMutation.mutate(t.id)}
                              disabled={regenerateMutation.isPending}
                              className="btn-secondary text-[11px] px-2 py-1 flex items-center gap-1"
                              title="Revoke and issue replacement"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Roll
                            </button>

                            <button
                              type="button"
                              onClick={() => confirm(`Revoke token '${t.name}' immediately?`) && revokeMutation.mutate(t.id)}
                              disabled={revokeMutation.isPending}
                              className="btn-secondary text-[11px] px-2 py-1 text-bad border-bad/30 hover:bg-bad/10"
                              title="Revoke token"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-mist-500">
                    No personal API tokens created yet. Click "Generate New Token" above to authenticate external tools.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Token Modal */}
      {createModalOpen && (
        <Modal open={createModalOpen} onClose={() => setCreateModalOpen(false)} title="Generate Personal API Token">
          <div className="space-y-5 p-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-mist-200 font-medium">Token Description / Name *</label>
              <input
                type="text"
                value={tokenName}
                onChange={(e) => setTokenName(e.target.value)}
                placeholder="e.g. CLI Render Farm Exporter"
                className="field w-full"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-mist-200 font-medium">Expiration Period</label>
              <select
                value={expirationDays}
                onChange={(e) => setExpirationDays(parseInt(e.target.value, 10))}
                className="field w-full cursor-pointer appearance-none"
              >
                <option value={7}>7 Days</option>
                <option value={30}>30 Days</option>
                <option value={60}>60 Days</option>
                <option value={90}>90 Days (Recommended)</option>
                <option value={365}>1 Year</option>
                <option value={0}>Never Expire</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-mist-200 font-medium flex items-center justify-between">
                <span>Authorized API Scopes ({selectedScopes.length} selected)</span>
                <span className="text-[11px] text-mist-400">Least privilege recommended</span>
              </label>

              <div className="max-h-56 overflow-y-auto space-y-1.5 border border-ink-800 rounded-xl p-2 bg-ink-950/40 divide-y divide-ink-800/40">
                {scopes?.map((s) => {
                  const checked = selectedScopes.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-ink-800/40 cursor-pointer pt-2"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(s.id)}
                        className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500 mt-0.5"
                      />
                      <div className="space-y-0.5">
                        <span className="font-semibold text-mist-200 font-mono text-[11px]">{s.id}</span>
                        <p className="text-[11px] text-mist-400">{s.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button type="button" onClick={() => setCreateModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={createMutation.isPending || !tokenName.trim() || selectedScopes.length === 0}
                onClick={() => createMutation.mutate()}
                className="btn-primary"
              >
                {createMutation.isPending && <Spinner />}
                Generate Token
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Newly Created Token Display Modal */}
      {createdTokenResult && (
        <Modal open={Boolean(createdTokenResult)} onClose={() => setCreatedTokenResult(null)} title="Personal API Token Created">
          <div className="space-y-4 p-4 text-xs">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-400" /> Copy your token now
              </p>
              <p className="text-[11px]">
                This is the only time this plaintext token will ever be displayed. If you leave or refresh, you will not be able to retrieve it again.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-mist-300 font-medium">Your API Secret Token</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={createdTokenResult}
                  className="field w-full font-mono text-xs select-all bg-ink-950 text-brand-300 border-brand-500/40"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(createdTokenResult)}
                  className="btn-primary flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-3 space-y-1.5 text-[11px] text-mist-400">
              <p className="font-semibold text-mist-200">Example Authorization Header:</p>
              <code className="block bg-ink-900 p-2 rounded text-mist-300 font-mono text-[10px] break-all border border-ink-800">
                curl -H "Authorization: Bearer {createdTokenResult}" https://api.animatepro.dev/api/projects
              </code>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setCreatedTokenResult(null)}
                className="btn-primary"
              >
                I have saved this token safely
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Token Usage Telemetry Modal */}
      {usageModalOpen && activeUsageToken && (
        <Modal open={usageModalOpen} onClose={() => setUsageModalOpen(false)} title={`Usage Telemetry: ${activeUsageToken.name}`}>
          <div className="space-y-4 p-4 text-xs">
            <div className="flex items-center justify-between text-mist-400 border-b border-ink-800 pb-2">
              <span>Token Prefix: <code className="text-brand-300 font-mono">{activeUsageToken.prefix}</code></span>
              <span>Showing last 50 API requests</span>
            </div>

            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ink-800 text-[10px] uppercase font-semibold text-mist-400">
                  <tr>
                    <th className="py-2 px-2">Method</th>
                    <th className="py-2 px-2">Endpoint</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 px-2">Latency</th>
                    <th className="py-2 px-2">Client IP</th>
                    <th className="py-2 px-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/40 text-mist-300">
                  {tokenUsage && tokenUsage.length > 0 ? (
                    tokenUsage.map((u) => (
                      <tr key={u.id} className="hover:bg-ink-800/20">
                        <td className="py-2 px-2 font-mono text-[10px] font-bold text-mist-100">{u.method}</td>
                        <td className="py-2 px-2 font-mono text-[11px] truncate max-w-[150px]">{u.endpoint}</td>
                        <td className="py-2 px-2">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${u.statusCode < 400 ? 'text-emerald-400 bg-emerald-500/10' : 'text-bad bg-bad/10'}`}>
                            {u.statusCode}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-mist-400">{u.responseTimeMs}ms</td>
                        <td className="py-2 px-2 font-mono text-[10px]">{u.ipAddress}</td>
                        <td className="py-2 px-2 text-mist-400 text-[10px]">{new Date(u.createdAt).toLocaleTimeString()}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-mist-500">
                        No requests logged yet for this token.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-ink-800">
              <button type="button" onClick={() => setUsageModalOpen(false)} className="btn-secondary">Close</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
