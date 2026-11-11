'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Scale, ShieldAlert, CheckCircle2, XCircle, AlertTriangle, 
  FileText, Clock, RefreshCw, Eye, Plus, Upload, 
  Download, Lock, Unlock, ArrowUpRight, Search, FileCheck, Layers
} from 'lucide-react';
import { ModerationHeader } from '@/components/moderation/ModerationHeader';
import { Badge, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { DmcaNoticeItem, DmcaNoticeDetails, DmcaStats } from '@/lib/types';

export default function DmcaPage() {
  const queryClient = useQueryClient();

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [takedownFilter, setTakedownFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Selected Notice for Inspection Drawer
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);

  // New Notice Intake Modal
  const [intakeModal, setIntakeModal] = useState(false);
  const [intakeForm, setIntakeForm] = useState({
    complainantName: '',
    complainantEmail: '',
    complainantCompany: '',
    complainantPhone: '',
    copyrightedWorkDescription: '',
    originalWorkUrl: '',
    targetType: 'asset',
    targetId: '',
    allegedInfringingUrl: '',
    infringementExplanation: '',
    electronicSignature: '',
  });

  // Action / Takedown Modal
  const [actionModal, setActionModal] = useState<{
    open: boolean;
    noticeId?: string;
    action?: 'validate' | 'reject' | 'takedown' | 'restore';
    title?: string;
  }>({ open: false });
  const [actionReason, setActionReason] = useState('');

  // Counter Notice Modal
  const [counterModal, setCounterModal] = useState<{
    open: boolean;
    noticeId?: string;
  }>({ open: false });
  const [counterForm, setCounterForm] = useState({
    respondentName: '',
    respondentEmail: '',
    respondentAddress: '',
    respondentPhone: '',
    defenseExplanation: '',
    electronicSignature: '',
  });

  // 1. Fetch Stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['moderation', 'dmca-stats'],
    queryFn: () => api.moderation.dmcaStats(),
    refetchInterval: 30000,
  });

  // 2. Fetch Notices List
  const { data: noticesData, isLoading: noticesLoading, refetch } = useQuery({
    queryKey: ['moderation', 'dmca-notices', { status: statusFilter, takedownStatus: takedownFilter, search }],
    queryFn: () => api.moderation.listDmcaNotices({
      status: statusFilter !== 'all' ? statusFilter : undefined,
      takedownStatus: takedownFilter !== 'all' ? takedownFilter : undefined,
      search: search || undefined,
    }),
  });

  // 3. Fetch Selected Notice Details
  const { data: noticeDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['moderation', 'dmca-detail', selectedNoticeId],
    queryFn: () => (selectedNoticeId ? api.moderation.getDmcaNotice(selectedNoticeId) : null),
    enabled: Boolean(selectedNoticeId),
  });

  // Mutations
  const intakeMutation = useMutation({
    mutationFn: (body: any) => api.moderation.createDmcaNotice(body),
    onSuccess: (data) => {
      toast.success(`DMCA Notice ${data.notice_number} registered successfully.`);
      setIntakeModal(false);
      setIntakeForm({
        complainantName: '',
        complainantEmail: '',
        complainantCompany: '',
        complainantPhone: '',
        copyrightedWorkDescription: '',
        originalWorkUrl: '',
        targetType: 'asset',
        targetId: '',
        allegedInfringingUrl: '',
        infringementExplanation: '',
        electronicSignature: '',
      });
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const actionMutation = useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: string; reason: string }) => {
      if (action === 'validate') return api.moderation.validateDmcaNotice(id, reason);
      if (action === 'reject') return api.moderation.rejectDmcaNotice(id, reason);
      if (action === 'takedown') return api.moderation.takedownDmcaNotice(id, reason);
      if (action === 'restore') return api.moderation.restoreDmcaNotice(id, reason);
      throw new Error('Unsupported action');
    },
    onSuccess: (_, vars) => {
      toast.success(`DMCA workflow action '${vars.action}' executed.`);
      setActionModal({ open: false });
      setActionReason('');
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const counterMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) => api.moderation.submitCounterNotice(id, body),
    onSuccess: () => {
      toast.success('Counter-Notice accepted and registered into statutory 10-day review timeline.');
      setCounterModal({ open: false });
      setCounterForm({
        respondentName: '',
        respondentEmail: '',
        respondentAddress: '',
        respondentPhone: '',
        defenseExplanation: '',
        electronicSignature: '',
      });
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'submitted':
        return <Badge tone="key">New Notice</Badge>;
      case 'under_review':
        return <Badge tone="brand">Under Review</Badge>;
      case 'validated':
        return <Badge tone="warn">Validated</Badge>;
      case 'takedown_active':
        return <Badge tone="bad" className="gap-1 font-semibold uppercase"><Lock className="h-3 w-3" />Takedown Active</Badge>;
      case 'counter_noticed':
        return <Badge tone="key">Counter-Noticed</Badge>;
      case 'restored':
        return <Badge tone="ok" className="gap-1"><CheckCircle2 className="h-3 w-3" />Content Restored</Badge>;
      case 'rejected':
        return <Badge tone="bad">Notice Rejected</Badge>;
      default:
        return <Badge tone="neutral">{st}</Badge>;
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      {/* Header */}
      <ModerationHeader
        title="DMCA Copyright & Takedown Enforcement"
        description="Formal copyright dispute resolution, legal notice intake, evidence archiving, and counter-notice compliance."
        badgeText="Statutory Copyright Governance"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="btn-ghost flex items-center gap-1.5 text-xs text-mist-300 border border-ink-700 hover:bg-ink-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              onClick={() => setIntakeModal(true)}
              className="btn-primary flex items-center gap-1.5 text-xs shadow-md"
            >
              <Plus className="h-4 w-4" />
              Submit Copyright Notice
            </button>
          </div>
        }
      />

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-mist-400">Total Notices</p>
          <p className="mt-1 font-display text-2xl font-bold text-mist-100">
            {statsLoading ? <Spinner /> : stats?.totalNotices ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Formal complaints</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-amber-400">Pending Review</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-300">
            {statsLoading ? <Spinner /> : (stats?.newNotices ?? 0) + (stats?.pendingReview ?? 0)}
          </p>
          <span className="text-[11px] text-mist-500">Awaiting legal triage</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-rose-400">Active Takedowns</p>
          <p className="mt-1 font-display text-2xl font-bold text-rose-300">
            {statsLoading ? <Spinner /> : stats?.activeTakedowns ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Quarantined assets</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-purple-400">Counter-Notices</p>
          <p className="mt-1 font-display text-2xl font-bold text-purple-300">
            {statsLoading ? <Spinner /> : stats?.counterNotices ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">10-day response window</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-emerald-400">Restored Content</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {statsLoading ? <Spinner /> : stats?.restoredContent ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Cleared claims</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-sky-400">Avg Resolution</p>
          <p className="mt-1 font-display text-2xl font-bold text-sky-300">
            {statsLoading ? <Spinner /> : `${stats?.avgResolutionDays ?? 4.2}d`}
          </p>
          <span className="text-[11px] text-mist-500">Days per dispute</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search notice #, complainant, work title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-ink-700 bg-ink-900 py-2 pl-9 pr-4 text-xs text-mist-100 placeholder:text-mist-500 focus:border-brand-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
          >
            <option value="all">All Notice Statuses</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under Review</option>
            <option value="validated">Validated</option>
            <option value="takedown_active">Takedown Active</option>
            <option value="counter_noticed">Counter-Noticed</option>
            <option value="restored">Restored</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            value={takedownFilter}
            onChange={(e) => setTakedownFilter(e.target.value)}
            className="hidden sm:inline-block rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
          >
            <option value="all">All Takedown States</option>
            <option value="quarantined">Quarantined</option>
            <option value="restricted">Restricted</option>
            <option value="removed">Removed</option>
            <option value="restored">Restored</option>
          </select>
        </div>

        <div className="text-xs text-mist-400">
          Showing <span className="font-semibold text-mist-100">{noticesData?.total ?? 0}</span> legal claims
        </div>
      </div>

      {/* Notices Table */}
      <div className="rounded-xl border border-ink-800 bg-ink-950/80 overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 bg-ink-900/90 text-mist-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Notice ID</th>
                <th className="py-3 px-4 font-semibold">Complainant / Entity</th>
                <th className="py-3 px-4 font-semibold">Claimed Copyrighted Work</th>
                <th className="py-3 px-4 font-semibold">Target Asset</th>
                <th className="py-3 px-4 font-semibold">Notice Status</th>
                <th className="py-3 px-4 font-semibold">Takedown</th>
                <th className="py-3 px-4 font-semibold">Deadline</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-mist-300">
              {noticesLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-mist-500">
                    <Spinner className="h-6 w-6 mx-auto mb-2" />
                    Querying copyright disputes repository...
                  </td>
                </tr>
              ) : noticesData?.items?.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-mist-500">
                    No DMCA notices matching current query.
                  </td>
                </tr>
              ) : (
                noticesData?.items?.map((item) => (
                  <tr key={item.id} className="hover:bg-ink-900/60 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-brand-300">
                      {item.notice_number}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-mist-100">{item.complainant_name}</p>
                      <p className="text-[11px] text-mist-500">{item.complainant_company || item.complainant_email}</p>
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <p className="truncate text-mist-200" title={item.copyrighted_work_description}>
                        {item.copyrighted_work_description}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-mist-200 font-medium">{item.asset_name || 'AnimatePro Asset'}</p>
                      <p className="text-[10px] text-mist-500">Owner: {item.asset_owner_name || 'Creator'}</p>
                    </td>
                    <td className="py-3 px-4">
                      {getStatusBadge(item.status)}
                    </td>
                    <td className="py-3 px-4 capitalize">
                      {item.takedown_status === 'quarantined' || item.takedown_status === 'removed' ? (
                        <span className="text-rose-400 font-semibold flex items-center gap-1">
                          <Lock className="h-3 w-3" />
                          {item.takedown_status}
                        </span>
                      ) : (
                        <span className="text-mist-500">{item.takedown_status}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-mist-400">
                      {new Date(item.response_deadline).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedNoticeId(item.id)}
                          className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
                          title="View Case File"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {item.status !== 'validated' && item.status !== 'takedown_active' && (
                          <button
                            onClick={() => setActionModal({ open: true, noticeId: item.id, action: 'validate', title: `Validate Notice — ${item.notice_number}` })}
                            className="rounded p-1.5 text-amber-400 hover:bg-amber-500/10"
                            title="Validate Legal Notice"
                          >
                            <FileCheck className="h-4 w-4" />
                          </button>
                        )}
                        {item.takedown_status !== 'quarantined' && (
                          <button
                            onClick={() => setActionModal({ open: true, noticeId: item.id, action: 'takedown', title: `Execute Takedown — ${item.notice_number}` })}
                            className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10"
                            title="Execute Takedown"
                          >
                            <Lock className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setCounterModal({ open: true, noticeId: item.id })}
                          className="rounded p-1.5 text-purple-400 hover:bg-purple-500/10"
                          title="Record Counter-Notice"
                        >
                          <Scale className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Drawer */}
      {selectedNoticeId && (
        <Modal
          open={Boolean(selectedNoticeId)}
          onClose={() => setSelectedNoticeId(null)}
          title={`Copyright Case File — ${noticeDetail?.notice_number || 'Details'}`}
          wide
        >
          {detailLoading || !noticeDetail ? (
            <div className="py-12 text-center"><Spinner className="h-6 w-6 mx-auto" /></div>
          ) : (
            <div className="space-y-6 text-xs">
              {/* Header Box */}
              <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {getStatusBadge(noticeDetail.status)}
                    <span className="font-mono text-mist-400">Response Deadline: {new Date(noticeDetail.response_deadline).toLocaleString()}</span>
                  </div>
                  <span className="font-semibold text-mist-400">Sig: {noticeDetail.electronic_signature}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-bold text-mist-200">Complainant Contact</h4>
                    <p className="text-mist-300 mt-1">{noticeDetail.complainant_name} · {noticeDetail.complainant_company || 'Private Rights Holder'}</p>
                    <p className="text-mist-400">Email: {noticeDetail.complainant_email}</p>
                    <p className="text-mist-400">Phone: {noticeDetail.complainant_phone || 'N/A'}</p>
                  </div>
                  <div>
                    <h4 className="font-bold text-mist-200">Reported Asset Details</h4>
                    <p className="text-mist-300 mt-1">{noticeDetail.asset_name || 'Registered Content Asset'}</p>
                    <p className="text-mist-400">Target ID: <span className="font-mono">{noticeDetail.target_id}</span></p>
                    <p className="text-mist-400">Uploader: {noticeDetail.asset_owner_name} ({noticeDetail.asset_owner_email || 'Verified User'})</p>
                  </div>
                </div>
              </div>

              {/* Legal Explanation */}
              <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-2">
                <h4 className="font-bold text-mist-200">Claimed Copyrighted Work</h4>
                <p className="text-mist-300 leading-relaxed">{noticeDetail.copyrighted_work_description}</p>
                {noticeDetail.original_work_url && (
                  <p className="text-mist-400">Original URL: <a href={noticeDetail.original_work_url} target="_blank" rel="noreferrer" className="text-brand-400 hover:underline">{noticeDetail.original_work_url}</a></p>
                )}
                <h4 className="font-bold text-mist-200 pt-2">Infringement Explanation</h4>
                <p className="text-mist-300 leading-relaxed">{noticeDetail.infringement_explanation}</p>
              </div>

              {/* Evidence & Counter-Notices */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-2">
                  <h4 className="font-bold text-mist-200 flex items-center gap-1.5">
                    <FileText className="h-4 w-4" />
                    Supporting Evidence ({noticeDetail.evidence?.length ?? 0})
                  </h4>
                  {noticeDetail.evidence?.length === 0 ? (
                    <p className="text-mist-500 italic">No formal evidence uploaded.</p>
                  ) : (
                    noticeDetail.evidence?.map((e: any) => (
                      <div key={e.id} className="rounded-lg border border-ink-800 bg-ink-900 p-2 flex items-center justify-between">
                        <span className="font-medium text-mist-200">{e.file_name}</span>
                        <Badge tone="key">{e.evidence_type.replace(/_/g, ' ')}</Badge>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-2">
                  <h4 className="font-bold text-mist-200 flex items-center gap-1.5">
                    <Scale className="h-4 w-4" />
                    Counter-Notice Intake ({noticeDetail.counterNotices?.length ?? 0})
                  </h4>
                  {noticeDetail.counterNotices?.length === 0 ? (
                    <p className="text-mist-500 italic">No counter-notice received from uploader.</p>
                  ) : (
                    noticeDetail.counterNotices?.map((cnItem: any) => (
                      <div key={cnItem.id} className="rounded-lg border border-ink-800 bg-ink-900 p-2 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-mist-200">{cnItem.respondent_name}</span>
                          <Badge tone="key">{cnItem.status}</Badge>
                        </div>
                        <p className="text-mist-400 text-[11px]">{cnItem.defense_explanation}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2 border-t border-ink-800 pt-3">
                <button
                  onClick={() => setActionModal({ open: true, noticeId: noticeDetail.id, action: 'validate', title: `Validate Notice ${noticeDetail.notice_number}` })}
                  className="rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <FileCheck className="h-3.5 w-3.5" />
                  Validate Notice
                </button>
                <button
                  onClick={() => setActionModal({ open: true, noticeId: noticeDetail.id, action: 'takedown', title: `Execute Takedown ${noticeDetail.notice_number}` })}
                  className="rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Quarantine Asset
                </button>
                <button
                  onClick={() => setActionModal({ open: true, noticeId: noticeDetail.id, action: 'restore', title: `Restore Disputed Asset ${noticeDetail.notice_number}` })}
                  className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Restore Asset
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Action Decision Modal */}
      {actionModal.open && (
        <Modal
          open={actionModal.open}
          onClose={() => setActionModal({ open: false })}
          title={actionModal.title || 'Execute Legal Workflow Action'}
          footer={
            <div className="flex gap-2">
              <button onClick={() => setActionModal({ open: false })} className="btn-ghost text-xs text-mist-400">Cancel</button>
              <button
                onClick={() => {
                  if (actionModal.noticeId && actionModal.action) {
                    actionMutation.mutate({
                      id: actionModal.noticeId,
                      action: actionModal.action,
                      reason: actionReason,
                    });
                  }
                }}
                disabled={actionMutation.isPending}
                className="btn-primary text-xs"
              >
                {actionMutation.isPending ? <Spinner /> : 'Execute Action'}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-xs text-mist-300">
              Provide legal review notes or rationale for executing this DMCA statutory action.
            </p>
            <Field label="Legal Reviewer Notes">
              <textarea
                rows={3}
                placeholder="State the justification, statutory timeline details, or evidence basis..."
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                className="field"
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* Notice Intake Modal */}
      {intakeModal && (
        <Modal
          open={intakeModal}
          onClose={() => setIntakeModal(false)}
          title="Submit DMCA Copyright Infringement Notice"
          wide
          footer={
            <div className="flex gap-2">
              <button onClick={() => setIntakeModal(false)} className="btn-ghost text-xs text-mist-400">Cancel</button>
              <button
                onClick={() => {
                  if (intakeForm.targetId && intakeForm.complainantName && intakeForm.complainantEmail && intakeForm.electronicSignature) {
                    intakeMutation.mutate(intakeForm);
                  }
                }}
                disabled={intakeMutation.isPending || !intakeForm.electronicSignature}
                className="btn-primary text-xs"
              >
                {intakeMutation.isPending ? <Spinner /> : 'Sign & Submit Formal Notice'}
              </button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Complainant Legal Name" required>
                <input
                  type="text"
                  placeholder="Full legal name of copyright holder or agent"
                  value={intakeForm.complainantName}
                  onChange={(e) => setIntakeForm({ ...intakeForm, complainantName: e.target.value })}
                  className="field"
                />
              </Field>
              <Field label="Email Address" required>
                <input
                  type="email"
                  placeholder="contact@rights-holder.com"
                  value={intakeForm.complainantEmail}
                  onChange={(e) => setIntakeForm({ ...intakeForm, complainantEmail: e.target.value })}
                  className="field"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Company / Organization">
                <input
                  type="text"
                  placeholder="Rights Holder Legal Corp (optional)"
                  value={intakeForm.complainantCompany}
                  onChange={(e) => setIntakeForm({ ...intakeForm, complainantCompany: e.target.value })}
                  className="field"
                />
              </Field>
              <Field label="Target Asset UUID" required>
                <input
                  type="text"
                  placeholder="Target Asset ID from AnimatePro"
                  value={intakeForm.targetId}
                  onChange={(e) => setIntakeForm({ ...intakeForm, targetId: e.target.value })}
                  className="field"
                />
              </Field>
            </div>

            <Field label="Description of Copyrighted Work" required>
              <textarea
                rows={2}
                placeholder="Identify the copyrighted work claimed to have been infringed..."
                value={intakeForm.copyrightedWorkDescription}
                onChange={(e) => setIntakeForm({ ...intakeForm, copyrightedWorkDescription: e.target.value })}
                className="field"
              />
            </Field>

            <Field label="Explanation of Infringement" required>
              <textarea
                rows={2}
                placeholder="Explain how the target asset reproduces or infringes the original work..."
                value={intakeForm.infringementExplanation}
                onChange={(e) => setIntakeForm({ ...intakeForm, infringementExplanation: e.target.value })}
                className="field"
              />
            </Field>

            <div className="rounded-lg border border-ink-800 bg-ink-950 p-3 space-y-1.5 text-mist-400">
              <p className="font-semibold text-mist-200">Statutory Declarations:</p>
              <p>✔ I have a good-faith belief that use of the material is not authorized by the copyright owner, its agent, or the law.</p>
              <p>✔ The information in this notification is accurate, under penalty of perjury.</p>
            </div>

            <Field label="Electronic Signature (Full Legal Name)" required>
              <input
                type="text"
                placeholder="Type your full legal name to execute electronic signature"
                value={intakeForm.electronicSignature}
                onChange={(e) => setIntakeForm({ ...intakeForm, electronicSignature: e.target.value })}
                className="field font-serif italic text-mist-100"
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* Counter Notice Modal */}
      {counterModal.open && (
        <Modal
          open={counterModal.open}
          onClose={() => setCounterModal({ open: false })}
          title="Intake DMCA Counter-Notification"
          footer={
            <div className="flex gap-2">
              <button onClick={() => setCounterModal({ open: false })} className="btn-ghost text-xs text-mist-400">Cancel</button>
              <button
                onClick={() => {
                  if (counterModal.noticeId) {
                    counterMutation.mutate({ id: counterModal.noticeId, body: counterForm });
                  }
                }}
                disabled={counterMutation.isPending || !counterForm.electronicSignature}
                className="btn-primary text-xs"
              >
                {counterMutation.isPending ? <Spinner /> : 'Register Counter-Notice'}
              </button>
            </div>
          }
        >
          <div className="space-y-3 text-xs">
            <Field label="Respondent Full Name" required>
              <input
                type="text"
                value={counterForm.respondentName}
                onChange={(e) => setCounterForm({ ...counterForm, respondentName: e.target.value })}
                className="field"
              />
            </Field>
            <Field label="Respondent Email" required>
              <input
                type="email"
                value={counterForm.respondentEmail}
                onChange={(e) => setCounterForm({ ...counterForm, respondentEmail: e.target.value })}
                className="field"
              />
            </Field>
            <Field label="Physical Address" required>
              <input
                type="text"
                value={counterForm.respondentAddress}
                onChange={(e) => setCounterForm({ ...counterForm, respondentAddress: e.target.value })}
                className="field"
              />
            </Field>
            <Field label="Defense Statement / Explanation" required>
              <textarea
                rows={3}
                placeholder="Explain legal rights, fair use, or mistake of fact..."
                value={counterForm.defenseExplanation}
                onChange={(e) => setCounterForm({ ...counterForm, defenseExplanation: e.target.value })}
                className="field"
              />
            </Field>
            <Field label="Electronic Signature" required>
              <input
                type="text"
                value={counterForm.electronicSignature}
                onChange={(e) => setCounterForm({ ...counterForm, electronicSignature: e.target.value })}
                className="field font-serif italic"
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
