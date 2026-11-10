'use client';

import { useState } from 'react';
import { 
  ShieldCheck, 
  Plus, 
  Key, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  Copy, 
  RotateCw, 
  ExternalLink,
  ShieldAlert,
  Activity,
  Lock,
  Globe
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth, isAdminRole } from '@/lib/auth';
import { Modal, Field, PageLoader, Spinner, Badge, errMsg } from '@/components/ui';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import type { SsoConnection, SsoLoginEvent } from '@/lib/types';

interface SsoManagerProps {
  orgId: string;
}

export function SsoManager({ orgId }: SsoManagerProps) {
  const qc = useQueryClient();
  const { role } = useAuth();
  const admin = isAdminRole(role());

  const [createModal, setCreateModal] = useState(false);
  const [metadataModal, setMetadataModal] = useState<SsoConnection | null>(null);
  const [rotateCertModal, setRotateCertModal] = useState<SsoConnection | null>(null);
  const [testResult, setTestResult] = useState<any | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  // Form
  const [name, setName] = useState('');
  const [provider, setProvider] = useState<'saml' | 'oidc' | 'okta' | 'azure_ad' | 'google_workspace'>('saml');
  const [domain, setDomain] = useState('');
  const [isEnforced, setIsEnforced] = useState(false);
  const [idpEntityId, setIdpEntityId] = useState('');
  const [idpSsoUrl, setIdpSsoUrl] = useState('');
  const [x509Cert, setX509Cert] = useState('');
  const [clientId, setClientId] = useState('');
  const [issuerUrl, setIssuerUrl] = useState('');
  const [newCert, setNewCert] = useState('');

  // Queries
  const { data: connections = [], isLoading: connectionsLoading } = useQuery<SsoConnection[]>({
    queryKey: ['org-sso', orgId],
    queryFn: () => api.orgs.sso(orgId),
  });

  const { data: ssoEvents = [], isLoading: eventsLoading } = useQuery<SsoLoginEvent[]>({
    queryKey: ['org-sso-events', orgId],
    queryFn: () => api.orgs.ssoEvents(orgId),
    enabled: admin,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org-sso', orgId] });
    qc.invalidateQueries({ queryKey: ['org-sso-events', orgId] });
  };

  // Create SSO Mutation
  const createMutation = useMutation({
    mutationFn: () =>
      api.orgs.createSso(orgId, {
        name: name || undefined,
        provider,
        domain,
        isEnforced,
        idpEntityId: idpEntityId || undefined,
        idpSsoUrl: idpSsoUrl || undefined,
        x509Cert: x509Cert || undefined,
        clientId: clientId || undefined,
        issuerUrl: issuerUrl || undefined,
      }),
    onSuccess: (conn) => {
      toast.success(`SSO Connection "${conn.name}" configured`);
      setCreateModal(false);
      setName('');
      setDomain('');
      setIdpEntityId('');
      setIdpSsoUrl('');
      setX509Cert('');
      setClientId('');
      setIssuerUrl('');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Toggle Enforce SSO Mutation
  const toggleEnforceMutation = useMutation({
    mutationFn: (conn: SsoConnection) =>
      api.orgs.updateSso(orgId, conn.id, { isEnforced: !conn.is_enforced }),
    onSuccess: () => {
      toast.success('SSO enforcement setting updated');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Delete SSO Connection
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.orgs.deleteSso(orgId, id),
    onSuccess: () => {
      toast.success('SSO connection removed');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Rotate Certificate Mutation
  const rotateCertMutation = useMutation({
    mutationFn: () => {
      if (!rotateCertModal || !newCert) throw new Error('Enter valid X.509 certificate');
      return api.orgs.rotateSsoCert(orgId, rotateCertModal.id, newCert);
    },
    onSuccess: () => {
      toast.success('X.509 Certificate successfully rotated');
      setRotateCertModal(null);
      setNewCert('');
      invalidate();
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Test Connection
  const handleTestConnection = async (connId: string) => {
    setTestingId(connId);
    try {
      const res = await api.orgs.testSso(orgId, connId);
      setTestResult(res);
      if (res.success) {
        toast.success('SSO pre-flight connectivity test passed!');
      } else {
        toast.error('SSO test encountered configuration warnings');
      }
      invalidate();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to test SSO connection');
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-800 pb-4">
        <div>
          <h2 className="text-lg font-bold text-mist-100 flex items-center gap-2">
            <Lock className="h-5 w-5 text-brand-400" />
            Enterprise SSO & SAML 2.0 Identity
          </h2>
          <p className="text-xs text-mist-400">
            Enforce corporate authentication via Microsoft Entra ID, Okta, Google Workspace, or custom SAML 2.0 / OIDC.
          </p>
        </div>

        {admin && (
          <button
            type="button"
            onClick={() => setCreateModal(true)}
            className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1.5 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Connection</span>
          </button>
        )}
      </div>

      {/* SSO Connections Grid */}
      {connectionsLoading ? (
        <PageLoader />
      ) : connections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-800 p-8 text-center text-xs text-mist-500">
          No SSO configurations active for this organization. Click &quot;Add Connection&quot; to configure SAML or OIDC.
        </div>
      ) : (
        <div className="space-y-4">
          {connections.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-ink-800 bg-ink-900/90 p-5 shadow-sm transition hover:border-ink-700"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <h3 className="font-display text-sm font-bold text-mist-100">{c.name}</h3>
                    <Badge tone="brand" className="text-[10px] uppercase">
                      {c.provider.replace('_', ' ')}
                    </Badge>
                    {c.is_enforced && (
                      <Badge tone="ok" className="text-[10px]">
                        SSO Enforced
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-mist-400 flex items-center gap-2">
                    <span>Corporate Domain:</span>
                    <span className="font-mono font-semibold text-brand-300">@{c.domain}</span>
                    <span>· Configured {fmtDate(c.created_at)}</span>
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMetadataModal(c)}
                    className="btn-ghost !py-1 !px-2.5 text-xs border border-ink-700 flex items-center gap-1"
                  >
                    <span>SP Metadata</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>

                  <button
                    type="button"
                    disabled={testingId === c.id}
                    onClick={() => handleTestConnection(c.id)}
                    className="btn-ghost !py-1 !px-2.5 text-xs border border-ink-700 flex items-center gap-1 text-mist-300 hover:text-white"
                  >
                    {testingId === c.id ? <Spinner /> : <RotateCw className="h-3 w-3" />}
                    <span>Test Connection</span>
                  </button>

                  {c.x509_cert && admin && (
                    <button
                      type="button"
                      onClick={() => setRotateCertModal(c)}
                      className="btn-ghost !py-1 !px-2.5 text-xs border border-ink-700 text-mist-300 hover:text-amber-300"
                    >
                      Rotate Cert
                    </button>
                  )}

                  {admin && (
                    <label className="flex items-center gap-1.5 text-xs text-mist-300 cursor-pointer ml-1">
                      <input
                        type="checkbox"
                        checked={c.is_enforced}
                        onChange={() => toggleEnforceMutation.mutate(c)}
                        className="accent-brand-500 rounded"
                      />
                      <span>Enforce</span>
                    </label>
                  )}

                  {admin && (
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Delete SSO connection "${c.name}"?`)) {
                          deleteMutation.mutate(c.id);
                        }
                      }}
                      className="p-1.5 text-mist-500 hover:text-rose-400 rounded-md hover:bg-ink-800 transition"
                      title="Delete SSO Connection"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* SSO Authentication Logs Section */}
      {admin && (
        <div className="rounded-2xl border border-ink-800 bg-ink-900/60 p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-ink-800 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand-400" />
              <h3 className="text-xs font-semibold text-mist-200 uppercase tracking-wider">
                SSO Identity Authentication Audit Logs ({ssoEvents.length})
              </h3>
            </div>
            <span className="text-[11px] text-mist-500">Live Identity Assertions</span>
          </div>

          {eventsLoading ? (
            <PageLoader />
          ) : ssoEvents.length === 0 ? (
            <p className="text-xs text-mist-500 py-4 text-center">
              No SSO login assertions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-ink-850">
              {ssoEvents.slice(0, 8).map((evt) => (
                <div key={evt.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <Badge tone={evt.status === 'success' ? 'ok' : 'bad'} className="text-[9px] uppercase">
                      {evt.status}
                    </Badge>
                    <span className="font-semibold text-mist-200">{evt.email}</span>
                    <span className="text-mist-500">
                      {evt.connection_name ? `via ${evt.connection_name}` : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-mist-500">
                    {evt.error_message && (
                      <span className="text-rose-400 truncate max-w-xs">{evt.error_message}</span>
                    )}
                    <span>{fmtDateTime(evt.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREATE SSO MODAL */}
      <Modal
        open={createModal}
        onClose={() => setCreateModal(false)}
        title="Configure Enterprise SSO"
        wide
        footer={
          <>
            <button type="button" className="btn-ghost text-xs" onClick={() => setCreateModal(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary text-xs"
              disabled={!domain.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending && <Spinner />}
              <span>Save Connection</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Connection Name">
              <input
                type="text"
                placeholder="e.g. Corporate Okta SAML"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field"
              />
            </Field>

            <Field label="Identity Protocol Provider">
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as any)}
                className="field"
              >
                <option value="saml">SAML 2.0 (Generic)</option>
                <option value="okta">Okta Workforce Identity (SAML)</option>
                <option value="azure_ad">Microsoft Entra ID (Azure AD)</option>
                <option value="google_workspace">Google Workspace (OIDC)</option>
                <option value="oidc">OpenID Connect (OIDC)</option>
              </select>
            </Field>
          </div>

          <Field label="Corporate Email Domain">
            <input
              type="text"
              placeholder="e.g. acme-studios.com"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="field"
              required
            />
          </Field>

          {/* SAML Fields */}
          {(provider === 'saml' || provider === 'okta' || provider === 'azure_ad') && (
            <div className="space-y-3 pt-2 border-t border-ink-800">
              <Field label="Identity Provider Entity ID (Issuer)">
                <input
                  type="text"
                  placeholder="https://identity.okta.com/exk123"
                  value={idpEntityId}
                  onChange={(e) => setIdpEntityId(e.target.value)}
                  className="field font-mono text-xs"
                />
              </Field>

              <Field label="Identity Provider Single Sign-On URL">
                <input
                  type="url"
                  placeholder="https://identity.okta.com/app/sso/saml"
                  value={idpSsoUrl}
                  onChange={(e) => setIdpSsoUrl(e.target.value)}
                  className="field font-mono text-xs"
                />
              </Field>

              <Field label="X.509 Public Certificate">
                <textarea
                  placeholder="-----BEGIN CERTIFICATE-----&#10;MIIDpDCCAoygAwIBAgIGAXvY...&#10;-----END CERTIFICATE-----"
                  value={x509Cert}
                  onChange={(e) => setX509Cert(e.target.value)}
                  className="field font-mono text-xs min-h-[90px]"
                />
              </Field>
            </div>
          )}

          {/* OIDC Fields */}
          {(provider === 'oidc' || provider === 'google_workspace') && (
            <div className="space-y-3 pt-2 border-t border-ink-800">
              <Field label="OIDC Issuer URL">
                <input
                  type="url"
                  placeholder="https://accounts.google.com"
                  value={issuerUrl}
                  onChange={(e) => setIssuerUrl(e.target.value)}
                  className="field font-mono text-xs"
                />
              </Field>

              <Field label="Client ID">
                <input
                  type="text"
                  placeholder="e.g. 1029384756-client.apps.googleusercontent.com"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="field font-mono text-xs"
                />
              </Field>
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-mist-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={isEnforced}
              onChange={(e) => setIsEnforced(e.target.checked)}
              className="accent-brand-500 rounded"
            />
            <span>Strictly enforce SSO (prevent password logins for this domain)</span>
          </label>
        </div>
      </Modal>

      {/* SERVICE PROVIDER METADATA MODAL */}
      {metadataModal && (
        <Modal
          open
          onClose={() => setMetadataModal(null)}
          title={`Service Provider (SP) Metadata: ${metadataModal.name}`}
          wide
          footer={
            <button type="button" className="btn-primary text-xs" onClick={() => setMetadataModal(null)}>
              Done
            </button>
          }
        >
          <div className="space-y-4 text-xs">
            <p className="text-mist-400">
              Paste these Service Provider credentials into your Identity Provider (Okta, Entra ID, Google) to complete federation.
            </p>

            <Field label="SP Entity ID (Audience URI)">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={metadataModal.sp_entity_id || `https://animatepro.studio/api/v1/auth/sso/metadata/${orgId}`}
                  className="field font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(metadataModal.sp_entity_id || '');
                    toast.success('Copied Entity ID');
                  }}
                  className="btn-ghost !px-2.5 !py-2"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </Field>

            <Field label="Assertion Consumer Service (ACS) URL">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={metadataModal.sp_acs_url || `https://animatepro.studio/api/v1/auth/sso/callback/${orgId}`}
                  className="field font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(metadataModal.sp_acs_url || '');
                    toast.success('Copied ACS URL');
                  }}
                  className="btn-ghost !px-2.5 !py-2"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </Field>

            <Field label="NameID Format">
              <input
                readOnly
                value={metadataModal.name_id_format || 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress'}
                className="field font-mono text-xs"
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* ROTATE CERTIFICATE MODAL */}
      {rotateCertModal && (
        <Modal
          open
          onClose={() => setRotateCertModal(null)}
          title={`Rotate X.509 Certificate: ${rotateCertModal.name}`}
          footer={
            <>
              <button type="button" className="btn-ghost text-xs" onClick={() => setRotateCertModal(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary text-xs"
                disabled={!newCert || newCert.length < 20 || rotateCertMutation.isPending}
                onClick={() => rotateCertMutation.mutate()}
              >
                {rotateCertMutation.isPending && <Spinner />}
                <span>Rotate Certificate</span>
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-400">
              Provide your newly generated IdP certificate string. Old sessions remain active until their standard token expiration.
            </p>
            <Field label="New X.509 Certificate">
              <textarea
                placeholder="-----BEGIN CERTIFICATE-----&#10;MIIDpDCCAoygAwIBAgIGAXvY...&#10;-----END CERTIFICATE-----"
                value={newCert}
                onChange={(e) => setNewCert(e.target.value)}
                className="field font-mono text-xs min-h-[120px]"
                required
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* TEST RESULT MODAL */}
      {testResult && (
        <Modal
          open
          onClose={() => setTestResult(null)}
          title={`SSO Test Report: ${testResult.connectionName}`}
          footer={
            <button type="button" className="btn-primary text-xs" onClick={() => setTestResult(null)}>
              Close Report
            </button>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-ink-950 border border-ink-800">
              {testResult.success ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />
              )}
              <div>
                <p className="font-semibold text-mist-100">
                  {testResult.success
                    ? 'All pre-flight connection checks PASSED'
                    : 'Configuration checks completed with warnings'}
                </p>
                <p className="text-[11px] text-mist-500">Tested at {fmtDateTime(testResult.timestamp)}</p>
              </div>
            </div>

            <div className="divide-y divide-ink-800 rounded-xl border border-ink-800 overflow-hidden">
              {testResult.checks?.map((chk: any) => (
                <div key={chk.name} className="flex items-center justify-between p-3 bg-ink-900/40">
                  <div>
                    <p className="font-medium text-mist-200">{chk.name}</p>
                    <p className="text-[11px] font-mono text-mist-500">{chk.detail}</p>
                  </div>
                  <Badge tone={chk.pass ? 'ok' : 'bad'} className="text-[10px]">
                    {chk.pass ? 'PASS' : 'FAIL'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
