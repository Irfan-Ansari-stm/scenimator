'use client';

import { useState } from 'react';
import { 
  Cpu, 
  Plus, 
  Key, 
  Trash2, 
  Copy, 
  Activity, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink,
  RefreshCw,
  Sliders,
  ShieldCheck,
  RotateCw
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth, isAdminRole } from '@/lib/auth';
import { Modal, Field, PageLoader, Spinner, Badge, errMsg } from '@/components/ui';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import type { ScimConfig, ScimToken, ScimLog } from '@/lib/types';

interface ScimManagerProps {
  orgId: string;
}

export function ScimManager({ orgId }: ScimManagerProps) {
  const qc = useQueryClient();
  const { role } = useAuth();
  const admin = isAdminRole(role());

  const [secretToken, setSecretToken] = useState<string | null>(null);

  // Queries
  const { data: config, isLoading: configLoading } = useQuery<ScimConfig>({
    queryKey: ['org-scim-config', orgId],
    queryFn: () => api.orgs.scimConfig(orgId),
  });

  const { data: tokens = [], isLoading: tokensLoading } = useQuery<ScimToken[]>({
    queryKey: ['org-scim-tokens', orgId],
    queryFn: () => api.orgs.scim(orgId),
  });

  const { data: logs = [], isLoading: logsLoading } = useQuery<ScimLog[]>({
    queryKey: ['org-scim-logs', orgId],
    queryFn: () => api.orgs.scimLogs(orgId),
    enabled: admin,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org-scim-config', orgId] });
    qc.invalidateQueries({ queryKey: ['org-scim-tokens', orgId] });
    qc.invalidateQueries({ queryKey: ['org-scim-logs', orgId] });
  };

  // Generate Token Mutation
  const generateTokenMutation = useMutation({
    mutationFn: () => api.orgs.createScim(orgId),
    onSuccess: (data) => {
      setSecretToken(data.token || (data as any).rawToken || 'scim_generated');
      toast.success('SCIM 2.0 Bearer Token generated');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Revoke Token Mutation
  const revokeTokenMutation = useMutation({
    mutationFn: (tokenId: string) => api.orgs.revokeScim(orgId, tokenId),
    onSuccess: () => {
      toast.success('SCIM token revoked');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Update Config Mutation
  const updateConfigMutation = useMutation({
    mutationFn: (params: Partial<ScimConfig>) => api.orgs.updateScimConfig(orgId, params),
    onSuccess: () => {
      toast.success('SCIM configuration updated');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-mist-100 flex items-center gap-2">
            <Cpu className="h-5 w-5 text-brand-400" />
            SCIM 2.0 Automated User Provisioning
          </h2>
          <p className="text-xs text-mist-400">
            Automatically synchronize employee lifecycles, user onboardings, deactivations, and roles via Okta, Entra ID, or OneLogin.
          </p>
        </div>

        {admin && (
          <button
            type="button"
            disabled={generateTokenMutation.isPending}
            onClick={() => generateTokenMutation.mutate()}
            className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1.5 shrink-0"
          >
            {generateTokenMutation.isPending ? <Spinner /> : <Plus className="h-3.5 w-3.5" />}
            <span>Generate Provisioning Token</span>
          </button>
        )}
      </div>

      {/* SCIM Protocol Configuration Panel */}
      {configLoading ? (
        <PageLoader />
      ) : (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/90 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-ink-800 pb-3">
            <div>
              <h3 className="font-semibold text-xs text-mist-200 uppercase tracking-wider">
                SCIM 2.0 Protocol Endpoint Configuration
              </h3>
              <p className="text-xs text-mist-400">
                Compatible with RFC 7643 & RFC 7644 user and group schema specifications.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-mist-300 font-medium">SCIM Status:</span>
              <Badge tone={config?.is_enabled ? 'ok' : 'neutral'} className="text-[10px]">
                {config?.is_enabled ? 'ACTIVE' : 'DISABLED'}
              </Badge>
            </div>
          </div>

          {/* SCIM Base URL & Tenant Info */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="SCIM 2.0 Base Endpoint URL">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={config?.scimBaseUrl || 'https://animatepro.studio/api/v1/scim/v2'}
                  className="field font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(config?.scimBaseUrl || 'https://animatepro.studio/api/v1/scim/v2');
                    toast.success('Copied SCIM URL');
                  }}
                  className="btn-ghost !px-2.5 !py-2"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </Field>

            <Field label="Default Enrolled Role">
              <select
                disabled={!admin}
                value={config?.default_role || 'editor'}
                onChange={(e) => updateConfigMutation.mutate({ default_role: e.target.value })}
                className="field"
              >
                <option value="editor">Editor (Standard Creative Animator)</option>
                <option value="contributor">Contributor (Upload Media & Audio)</option>
                <option value="viewer">Viewer (Read-Only Preview)</option>
              </select>
            </Field>
          </div>

          {admin && (
            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 text-xs text-mist-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config?.is_enabled)}
                  onChange={(e) => updateConfigMutation.mutate({ is_enabled: e.target.checked })}
                  className="accent-brand-500 rounded"
                />
                <span>Enable automatic inbound user provisioning and group synchronization</span>
              </label>

              <div className="flex items-center gap-2 text-xs text-mist-500">
                <span>Active SCIM Tokens:</span>
                <span className="font-semibold text-mist-300">{config?.activeTokens || 0}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Tokens Table */}
      <div className="rounded-2xl border border-ink-800 bg-ink-900/90 p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-ink-800 pb-3">
          <h3 className="font-semibold text-xs text-mist-200 uppercase tracking-wider flex items-center gap-2">
            <Key className="h-4 w-4 text-brand-400" />
            Provisioning Bearer Tokens ({tokens.length})
          </h3>
          <span className="text-[11px] text-mist-500">SHA-256 Hashed at Rest</span>
        </div>

        {tokensLoading ? (
          <PageLoader />
        ) : tokens.length === 0 ? (
          <p className="text-xs text-mist-500 py-4 text-center">
            No SCIM provisioning tokens generated yet. Click &quot;Generate Provisioning Token&quot; above.
          </p>
        ) : (
          <div className="divide-y divide-ink-850">
            {tokens.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-mist-200">
                      Bearer scim_••••••••••••••••
                    </span>
                    <Badge tone={t.revoked_at ? 'bad' : 'ok'} className="text-[9px]">
                      {t.revoked_at ? 'REVOKED' : 'ACTIVE'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-mist-500 mt-0.5">
                    Created {fmtDate(t.created_at)} · Last used{' '}
                    {t.last_used_at ? fmtDateTime(t.last_used_at) : 'never'}
                  </p>
                </div>

                {admin && !t.revoked_at && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Revoke this SCIM Bearer token? All future sync requests with this token will fail.')) {
                        revokeTokenMutation.mutate(t.id);
                      }
                    }}
                    className="btn-danger !py-1 !px-2.5 text-xs"
                  >
                    Revoke Token
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SCIM Provisioning Audit Logs */}
      {admin && (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/60 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-ink-800 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand-400" />
              <h3 className="text-xs font-semibold text-mist-200 uppercase tracking-wider">
                SCIM Identity Provisioning Audit History ({logs.length})
              </h3>
            </div>
            <span className="text-[11px] text-mist-500">IdP Inbound Sync Operations</span>
          </div>

          {logsLoading ? (
            <PageLoader />
          ) : logs.length === 0 ? (
            <p className="text-xs text-mist-500 py-4 text-center">
              No provisioning events logged yet. Events will appear when your Identity Provider issues requests.
            </p>
          ) : (
            <div className="divide-y divide-ink-850">
              {logs.slice(0, 10).map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <Badge tone={l.status === 'success' ? 'ok' : 'bad'} className="text-[9px] uppercase">
                      {l.status}
                    </Badge>
                    <span className="font-mono font-semibold text-mist-200">{l.operation}</span>
                    <span className="text-mist-400">
                      [{l.resource_type}] {l.resource_id ? `ID: ${l.resource_id.slice(0, 8)}…` : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-mist-500">
                    {l.error_message && (
                      <span className="text-rose-400 truncate max-w-xs">{l.error_message}</span>
                    )}
                    <span>{fmtDateTime(l.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ONE-TIME SCIM TOKEN VIEW MODAL */}
      {secretToken && (
        <Modal
          open
          onClose={() => setSecretToken(null)}
          title="Your SCIM 2.0 Bearer Token"
          footer={
            <button type="button" className="btn-primary text-xs" onClick={() => setSecretToken(null)}>
              Done
            </button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3 text-amber-300">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>
                Copy this provisioning token now. For security purposes, it will never be displayed again.
              </span>
            </div>

            <Field label="SCIM Bearer Token">
              <div className="flex items-center gap-2">
                <code className="flex-1 block break-all rounded-xl bg-ink-950 p-3 font-mono text-xs text-mist-100 border border-ink-800 select-all">
                  {secretToken}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(secretToken);
                    toast.success('Token copied to clipboard');
                  }}
                  className="btn-ghost !px-3 !py-2.5"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
