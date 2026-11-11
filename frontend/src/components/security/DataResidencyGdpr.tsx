'use client';

import React, { useState } from 'react';
import {
  Globe, Database, ShieldCheck, Download, Trash2, Clock, CheckCircle2,
  XCircle, AlertTriangle, FileText, RefreshCw, Server, Plus, Check, ShieldAlert
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, PageLoader, Spinner, errMsg } from '@/components/ui';
import { fmtDateTime, fmtDate, cn } from '@/lib/utils';
import type { DataResidencyInfo, PrivacyRequestItem, ConsentRecordItem, DataRetentionPolicyItem } from '@/lib/types';

export function DataResidencyGdpr() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin'));

  const [activeTab, setActiveTab] = useState<'residency' | 'requests' | 'consent' | 'retention'>('residency');

  // Modals
  const [regionModalOpen, setRegionModalOpen] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState('us-east');
  const [migrationNotes, setMigrationNotes] = useState('');

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [newRequestType, setNewRequestType] = useState<'access_export' | 'rectification' | 'erasure_deletion' | 'portability'>('access_export');

  const [rejectModalItem, setRejectModalItem] = useState<PrivacyRequestItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Queries
  const residencyQuery = useQuery<DataResidencyInfo>({
    queryKey: ['security', 'dataResidency'],
    queryFn: () => api.security.getDataResidency(),
  });

  const requestsQuery = useQuery({
    queryKey: ['security', 'privacyRequests'],
    queryFn: () => api.security.listPrivacyRequests({ limit: 50 }),
  });

  const consentQuery = useQuery({
    queryKey: ['security', 'consent'],
    queryFn: () => api.security.listConsent(),
  });

  const retentionQuery = useQuery({
    queryKey: ['security', 'retentionPolicies'],
    queryFn: () => api.security.listRetentionPolicies(),
  });

  // Mutations
  const updateRegionMutation = useMutation({
    mutationFn: (data: { region: string; notes?: string }) => api.security.updateDataResidency(data),
    onSuccess: (data) => {
      toast.success(`Data residency updated to ${data.regionDetails.name}.`);
      setRegionModalOpen(false);
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const createRequestMutation = useMutation({
    mutationFn: (data: { requestType: string }) => api.security.createPrivacyRequest(data),
    onSuccess: () => {
      toast.success('GDPR privacy request submitted (30-day legal due date assigned).');
      setRequestModalOpen(false);
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const approveRequestMutation = useMutation({
    mutationFn: (id: string) => api.security.approvePrivacyRequest(id),
    onSuccess: () => {
      toast.success('Privacy request approved for execution.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const rejectRequestMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.security.rejectPrivacyRequest(id, reason),
    onSuccess: () => {
      toast.success('Privacy request rejected with audit justification.');
      setRejectModalItem(null);
      setRejectionReason('');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const processRequestMutation = useMutation({
    mutationFn: (id: string) => api.security.processPrivacyRequest(id),
    onSuccess: () => {
      toast.success('Privacy request processed & completed.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const consentMutation = useMutation({
    mutationFn: (data: { purpose: string; granted: boolean }) => api.security.recordConsent(data),
    onSuccess: () => {
      toast.success('Consent preference recorded with cryptographic timestamp.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const retentionMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<DataRetentionPolicyItem> }) =>
      api.security.updateRetentionPolicy(id, data),
    onSuccess: () => {
      toast.success('Data retention schedule updated.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const residency = residencyQuery.data;
  const requests = requestsQuery.data?.requests || [];
  const consents = consentQuery.data?.consents || [];
  const retentionPolicies = retentionQuery.data?.retentionPolicies || [];

  const handleDownloadPersonalExport = () => {
    window.open('/api/security/export-personal-data', '_blank');
    toast.success('Downloading structured personal data export (JSON)...');
  };

  return (
    <div className="space-y-6">
      {/* SUB-NAVIGATION TAB BAR */}
      <div className="flex border-b border-ink-800 gap-2">
        {[
          { id: 'residency', label: 'Data Residency & Storage Infrastructure', icon: Globe },
          { id: 'requests', label: 'GDPR Privacy Requests (DSAR)', icon: FileText },
          { id: 'consent', label: 'Consent Governance (Art. 7)', icon: ShieldCheck },
          { id: 'retention', label: 'Retention Schedules & Legal Holds', icon: Database },
        ].map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={cn(
                'flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-all',
                isActive
                  ? 'border-brand-500 text-brand-300 bg-brand-500/5'
                  : 'border-transparent text-mist-400 hover:border-ink-700 hover:text-white'
              )}
            >
              <Icon className={cn('h-4 w-4', isActive ? 'text-brand-400' : 'text-mist-500')} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* =========================================================================
          TAB 1: DATA RESIDENCY & STORAGE INFRASTRUCTURE
          ========================================================================= */}
      {activeTab === 'residency' && (
        <div className="space-y-6">
          {residencyQuery.isLoading ? (
            <PageLoader />
          ) : !residency ? (
            <div className="p-8 text-center text-xs text-mist-500">Failed to load data residency config.</div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* PRIMARY RESIDENCY CARD */}
              <div className="lg:col-span-2 rounded-2xl border border-ink-800 bg-ink-950 p-6 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-4 border-b border-ink-800">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500/10 border border-brand-500/30 text-brand-300">
                        <Globe className="h-6 w-6" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-white">
                            {residency.regionDetails?.name}
                          </h3>
                          <span className="rounded bg-brand-500/20 border border-brand-500/40 px-2 py-0.5 text-[10px] font-mono font-bold text-brand-300">
                            {residency.regionDetails?.badge}
                          </span>
                        </div>
                        <p className="text-xs text-mist-400 mt-0.5">{residency.regionDetails?.jurisdiction}</p>
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-semibold text-emerald-300 uppercase">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {residency.migration_status}
                    </span>
                  </div>

                  {/* Locations Detail Grid */}
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-ink-850 bg-ink-900/60 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-mist-400 uppercase">
                        <Database className="h-4 w-4 text-brand-400" />
                        <span>Primary Storage Cluster</span>
                      </div>
                      <div className="mt-2 text-sm font-bold text-white font-mono">
                        {residency.storage_location}
                      </div>
                      <p className="mt-1 text-[11px] text-mist-500">AES-256 field & bucket encryption at rest</p>
                    </div>

                    <div className="rounded-xl border border-ink-850 bg-ink-900/60 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-mist-400 uppercase">
                        <Server className="h-4 w-4 text-sky-400" />
                        <span>Compute & GPU Processing Farm</span>
                      </div>
                      <div className="mt-2 text-sm font-bold text-white font-mono">
                        {residency.processing_location}
                      </div>
                      <p className="mt-1 text-[11px] text-mist-500">Local compute isolation without cross-border egress</p>
                    </div>

                    <div className="rounded-xl border border-ink-850 bg-ink-900/60 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-mist-400 uppercase">
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        <span>Disaster Recovery Backup Region</span>
                      </div>
                      <div className="mt-2 text-sm font-bold text-white font-mono">
                        {residency.backup_region}
                      </div>
                      <p className="mt-1 text-[11px] text-mist-500">Encrypted asynchronous geo-replication</p>
                    </div>

                    <div className="rounded-xl border border-ink-850 bg-ink-900/60 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-mist-400 uppercase">
                        <Clock className="h-4 w-4 text-amber-400" />
                        <span>Last Infrastructure Audit</span>
                      </div>
                      <div className="mt-2 text-sm font-bold text-white font-mono">
                        {fmtDateTime(residency.last_verified_at)}
                      </div>
                      <p className="mt-1 text-[11px] text-mist-500">Automated daily connectivity check</p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-ink-800 flex items-center justify-between">
                  <span className="text-xs text-mist-400">
                    Organization Tenant: <strong className="text-white font-mono">{residency.org_id}</strong>
                  </span>

                  <button
                    onClick={() => {
                      setSelectedRegion(residency.region);
                      setRegionModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-brand-600 transition"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Migrate / Change Data Region</span>
                  </button>
                </div>
              </div>

              {/* QUICK TELEMETRY / ACTION CARD */}
              <div className="rounded-2xl border border-ink-800 bg-ink-950 p-6 flex flex-col justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2 mb-3">
                    <ShieldCheck className="h-4 w-4 text-brand-400" />
                    Data Governance Readiness
                  </h4>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-ink-900 border border-ink-850">
                      <span className="text-mist-400">Total GDPR Privacy Requests</span>
                      <span className="font-bold text-white font-mono">{residency.stats?.privacyRequestsTotal ?? 0}</span>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-lg bg-ink-900 border border-ink-850">
                      <span className="text-mist-400">Active Consent Records</span>
                      <span className="font-bold text-emerald-400 font-mono">{residency.stats?.activeConsentRecords ?? 0}</span>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-lg bg-ink-900 border border-ink-850">
                      <span className="text-mist-400">Configured Retention Schedules</span>
                      <span className="font-bold text-sky-400 font-mono">{residency.stats?.retentionPoliciesActive ?? 0}</span>
                    </div>
                  </div>

                  <div className="mt-4 p-3 rounded-lg bg-brand-500/10 border border-brand-500/20 text-xs text-brand-300">
                    <p className="font-semibold">Self-Service Data Portability (Art. 20):</p>
                    <p className="mt-1 text-[11px] text-mist-400">
                      Download a structured machine-readable JSON copy of all user profile metadata, organizations, projects, and activities.
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <button
                    onClick={handleDownloadPersonalExport}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-brand-500/20 border border-brand-500/40 py-2.5 text-xs font-semibold text-brand-300 hover:bg-brand-500/30 transition shadow-sm"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Personal Data Export (JSON)</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 2: GDPR PRIVACY REQUESTS (DSAR)
          ========================================================================= */}
      {activeTab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Data Subject Access & Privacy Requests (DSAR)</h3>
              <p className="text-xs text-mist-400">Formal workflows for Right to Erasure, Access, and Portability.</p>
            </div>

            <button
              onClick={() => setRequestModalOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-brand-600 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Submit Privacy Request</span>
            </button>
          </div>

          <div className="rounded-xl border border-ink-800 bg-ink-950 overflow-hidden shadow-sm">
            {requestsQuery.isLoading ? (
              <div className="p-12"><PageLoader /></div>
            ) : requests.length === 0 ? (
              <div className="p-12 text-center text-xs text-mist-500">
                No active privacy requests in queue.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-mist-300">
                  <thead className="border-b border-ink-800 bg-ink-900/50 text-[11px] font-semibold uppercase text-mist-400">
                    <tr>
                      <th className="px-4 py-3">Request ID</th>
                      <th className="px-3 py-3">Subject / User</th>
                      <th className="px-3 py-3">Request Type</th>
                      <th className="px-3 py-3">Submission Date</th>
                      <th className="px-3 py-3">Legal Due Date</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-850">
                    {requests.map((r) => {
                      const isCompleted = r.status === 'completed';
                      const isRejected = r.status === 'rejected';
                      return (
                        <tr key={r.id} className="hover:bg-ink-900/40 transition">
                          <td className="px-4 py-3 font-mono text-[11px] text-mist-400">
                            {r.id.slice(0, 8)}...
                          </td>
                          <td className="px-3 py-3 font-semibold text-white">
                            {r.user_email}
                          </td>
                          <td className="px-3 py-3 font-medium text-brand-300 capitalize">
                            {r.request_type.replace('_', ' ')}
                          </td>
                          <td className="px-3 py-3 text-mist-400">
                            {fmtDate(r.created_at)}
                          </td>
                          <td className="px-3 py-3 font-mono text-amber-300 font-semibold">
                            {fmtDate(r.due_date)}
                          </td>
                          <td className="px-3 py-3">
                            <span className={cn(
                              'rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                              isCompleted && 'bg-emerald-500/15 text-emerald-300',
                              isRejected && 'bg-rose-500/15 text-rose-300',
                              !isCompleted && !isRejected && 'bg-amber-500/15 text-amber-300'
                            )}>
                              {r.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {r.status === 'submitted' && isSuperAdmin && (
                                <button
                                  onClick={() => approveRequestMutation.mutate(r.id)}
                                  className="px-2 py-1 rounded bg-brand-500/15 text-brand-300 border border-brand-500/30 hover:bg-brand-500/25 transition text-[11px]"
                                >
                                  Approve
                                </button>
                              )}
                              {(r.status === 'submitted' || r.status === 'approved') && isSuperAdmin && (
                                <button
                                  onClick={() => processRequestMutation.mutate(r.id)}
                                  className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition text-[11px]"
                                >
                                  Process / Fulfill
                                </button>
                              )}
                              {!isCompleted && !isRejected && isSuperAdmin && (
                                <button
                                  onClick={() => setRejectModalItem(r)}
                                  className="px-2 py-1 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 transition text-[11px]"
                                >
                                  Reject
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
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 3: CONSENT GOVERNANCE (ART. 7)
          ========================================================================= */}
      {activeTab === 'consent' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-ink-800 bg-ink-950 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-white mb-1">Consent Preferences & Audit Ledger</h3>
            <p className="text-xs text-mist-400 mb-4">
              Granular affirmative consent records with IP and timestamp telemetry.
            </p>

            <div className="space-y-3">
              {[
                { purpose: 'essential_service', title: 'Essential Core Service Delivery', desc: 'Required for account authentication, project saving, and render processing.' },
                { purpose: 'analytics_telemetry', title: 'Product Analytics & Performance Telemetry', desc: 'Anonymous usage data to optimize video rendering speeds.' },
                { purpose: 'marketing_updates', title: 'Product News & Release Announcements', desc: 'Quarterly newsletters and feature enhancement notices.' },
                { purpose: 'ai_model_training_optin', title: 'AI Model Continuous Improvement Opt-In', desc: 'Allow anonymized prompt patterns to fine-tune motion generation models.' },
              ].map((item) => {
                const existing = consents.find((c) => c.purpose === item.purpose);
                const isGranted = existing ? existing.granted : item.purpose === 'essential_service';

                return (
                  <div key={item.purpose} className="flex items-center justify-between p-4 rounded-xl border border-ink-850 bg-ink-900/60">
                    <div>
                      <h4 className="font-semibold text-xs text-white">{item.title}</h4>
                      <p className="text-[11px] text-mist-400 mt-0.5">{item.desc}</p>
                    </div>

                    <button
                      type="button"
                      disabled={item.purpose === 'essential_service' || consentMutation.isPending}
                      onClick={() => consentMutation.mutate({ purpose: item.purpose, granted: !isGranted })}
                      className={cn(
                        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50',
                        isGranted ? 'bg-brand-500' : 'bg-ink-800'
                      )}
                    >
                      <span
                        className={cn(
                          'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                          isGranted ? 'translate-x-4' : 'translate-x-0'
                        )}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 4: DATA RETENTION & LEGAL HOLDS
          ========================================================================= */}
      {activeTab === 'retention' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-ink-800 bg-ink-950 p-5 shadow-sm">
            <h3 className="text-sm font-bold text-white mb-1">Data Retention Schedules & Automated Lifecycle</h3>
            <p className="text-xs text-mist-400 mb-4">
              Schedule automated archival or hard deletion of historical project versions and audit logs.
            </p>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="border-b border-ink-800 text-mist-500 uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Data Category</th>
                    <th className="py-2.5 px-3">Retention Window</th>
                    <th className="py-2.5 px-3">Lifecycle Action</th>
                    <th className="py-2.5 px-3">Legal Hold State</th>
                    <th className="py-2.5 px-3 text-right">Settings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {retentionPolicies.map((p) => (
                    <tr key={p.id} className="hover:bg-ink-900/40 transition">
                      <td className="py-3 px-3 font-semibold text-white capitalize">
                        {p.data_category.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-brand-300">
                        {p.retention_days} Days
                      </td>
                      <td className="py-3 px-3 uppercase text-[10px] font-semibold text-mist-400">
                        {p.action_after_retention.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-3">
                        {p.legal_hold_active ? (
                          <span className="rounded bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-300 uppercase">
                            Legal Hold Active
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] text-emerald-300 uppercase">
                            Standard Schedule
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {isSuperAdmin && (
                          <button
                            onClick={() =>
                              retentionMutation.mutate({
                                id: p.id,
                                data: { legal_hold_active: !p.legal_hold_active },
                              })
                            }
                            className="text-xs font-semibold text-mist-400 hover:text-white transition"
                          >
                            {p.legal_hold_active ? 'Release Hold' : 'Apply Legal Hold'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* REGION SELECTION MODAL */}
      {regionModalOpen && (
        <Modal
          open={regionModalOpen}
          onClose={() => setRegionModalOpen(false)}
          title="Migrate Data Residency Region"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <p>
              Select an authorized sovereign deployment region for your organization's database and asset storage:
            </p>

            <div className="space-y-2">
              {[
                { id: 'us-east', name: 'United States (East / N. Virginia)', jurisdiction: 'US Federal & CCPA' },
                { id: 'eu-central', name: 'European Union (Frankfurt, Germany)', jurisdiction: 'GDPR Sovereign' },
                { id: 'in-south', name: 'India (Mumbai / Hyderabad)', jurisdiction: 'DPDP Act Sovereign' },
                { id: 'ap-southeast', name: 'Asia Pacific (Singapore)', jurisdiction: 'PDPA Compliant' },
              ].map((r) => (
                <label
                  key={r.id}
                  className={cn(
                    'flex items-center justify-between p-3 rounded-xl border cursor-pointer transition',
                    selectedRegion === r.id ? 'border-brand-500 bg-brand-500/10' : 'border-ink-800 bg-ink-900/60'
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="region"
                      value={r.id}
                      checked={selectedRegion === r.id}
                      onChange={() => setSelectedRegion(r.id)}
                      className="text-brand-500 focus:ring-0"
                    />
                    <div>
                      <div className="font-bold text-white">{r.name}</div>
                      <div className="text-[11px] text-mist-500">{r.jurisdiction}</div>
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <div>
              <label className="font-semibold text-white block mb-1">Migration Justification (Audit Log)</label>
              <textarea
                rows={2}
                value={migrationNotes}
                onChange={(e) => setMigrationNotes(e.target.value)}
                placeholder="Reason for migration request..."
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRegionModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updateRegionMutation.isPending}
                onClick={() => updateRegionMutation.mutate({ region: selectedRegion, notes: migrationNotes })}
                className="px-4 py-1.5 rounded-lg bg-brand-500 font-semibold text-white hover:bg-brand-600 transition"
              >
                {updateRegionMutation.isPending ? <Spinner /> : 'Apply Region Change'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* CREATE PRIVACY REQUEST MODAL */}
      {requestModalOpen && (
        <Modal
          open={requestModalOpen}
          onClose={() => setRequestModalOpen(false)}
          title="Submit GDPR Privacy Request (DSAR)"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div>
              <label className="font-semibold text-white block mb-1">Select Right to Exercise</label>
              <select
                value={newRequestType}
                onChange={(e) => setNewRequestType(e.target.value as any)}
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              >
                <option value="access_export">Right of Access (Article 15) - Full Data Archive</option>
                <option value="portability">Right to Data Portability (Article 20) - Structured JSON</option>
                <option value="erasure_deletion">Right to Erasure (Article 17) - Account & Asset Deletion</option>
                <option value="rectification">Right to Rectification (Article 16) - Accuracy Correction</option>
              </select>
            </div>

            <p className="text-mist-400 leading-relaxed">
              Upon submission, your request is cryptographically timestamped and assigned a strict 30-day fulfillment deadline under GDPR Article 12(3).
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRequestModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createRequestMutation.isPending}
                onClick={() => createRequestMutation.mutate({ requestType: newRequestType })}
                className="px-4 py-1.5 rounded-lg bg-brand-500 font-semibold text-white hover:bg-brand-600 transition"
              >
                {createRequestMutation.isPending ? <Spinner /> : 'Submit Request'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* REJECT REQUEST MODAL */}
      {rejectModalItem && (
        <Modal
          open={Boolean(rejectModalItem)}
          onClose={() => setRejectModalItem(null)}
          title="Reject Privacy Request"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300">
              Under GDPR Article 12(4), rejections must contain explicit legal or technical grounds (e.g. active legal hold, fraudulent identity claim).
            </div>

            <div>
              <label className="font-semibold text-white block mb-1">Mandatory Rejection Grounds</label>
              <textarea
                rows={3}
                required
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="State specific legal exception..."
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalItem(null)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!rejectionReason || rejectRequestMutation.isPending}
                onClick={() => rejectRequestMutation.mutate({ id: rejectModalItem.id, reason: rejectionReason })}
                className="px-4 py-1.5 rounded-lg bg-rose-600 font-semibold text-white hover:bg-rose-500 disabled:opacity-40 transition"
              >
                {rejectRequestMutation.isPending ? <Spinner /> : 'Execute Rejection'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
