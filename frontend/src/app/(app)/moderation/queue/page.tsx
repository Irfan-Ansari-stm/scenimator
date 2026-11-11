'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  ShieldAlert, ShieldCheck, AlertTriangle, Clock, 
  CheckCircle2, XCircle, UserCheck, Search, Filter, 
  Eye, MessageSquare, ArrowUpRight, Flame, Layers, 
  Plus, RefreshCw, ChevronRight, FileText, ExternalLink
} from 'lucide-react';
import { ModerationHeader } from '@/components/moderation/ModerationHeader';
import { Badge, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { ModerationCase, ModerationCaseDetails, ModerationStats } from '@/lib/types';

export default function ModerationQueuePage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Filters & State
  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  
  // Active Case Detail Drawer
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  // Decision Modal
  const [decisionModal, setDecisionModal] = useState<{
    open: boolean;
    caseId?: string;
    action?: 'approve' | 'reject' | 'quarantine' | 'escalate' | 'restore';
    title?: string;
  }>({ open: false });
  const [decisionReason, setDecisionReason] = useState('');

  // Add Note State
  const [newNote, setNewNote] = useState('');

  // New Report Modal
  const [reportModal, setReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({
    contentTitle: '',
    targetType: 'asset',
    targetId: '',
    contentType: 'character',
    violationCategory: 'copyright_ip',
    riskSeverity: 'medium',
    thumbnailUrl: '',
    reason: '',
  });

  // 1. Fetch Stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['moderation', 'stats'],
    queryFn: () => api.moderation.stats(),
    refetchInterval: 30000,
  });

  // 2. Fetch Cases
  const { data: casesData, isLoading: casesLoading, refetch } = useQuery({
    queryKey: ['moderation', 'cases', { status: statusFilter, riskSeverity: severityFilter, contentType: typeFilter, search }],
    queryFn: () => api.moderation.cases({
      status: statusFilter !== 'all' ? statusFilter : undefined,
      riskSeverity: severityFilter !== 'all' ? severityFilter : undefined,
      contentType: typeFilter !== 'all' ? typeFilter : undefined,
      search: search || undefined,
    }),
  });

  // 3. Fetch Case Details if drawer open
  const { data: activeCase, isLoading: detailLoading } = useQuery({
    queryKey: ['moderation', 'case', selectedCaseId],
    queryFn: () => (selectedCaseId ? api.moderation.getCase(selectedCaseId) : null),
    enabled: Boolean(selectedCaseId),
  });

  // Mutations
  const resolveMutation = useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: string; reason: string }) => {
      if (action === 'approve') return api.moderation.approveCase(id, reason);
      if (action === 'reject') return api.moderation.rejectCase(id, reason);
      if (action === 'quarantine') return api.moderation.quarantineCase(id, reason);
      if (action === 'escalate') return api.moderation.escalateCase(id, reason);
      if (action === 'restore') return api.moderation.restoreCase(id, reason);
      throw new Error('Unsupported action');
    },
    onSuccess: (_, vars) => {
      toast.success(`Case updated: action '${vars.action}' recorded successfully.`);
      setDecisionModal({ open: false });
      setDecisionReason('');
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, moderatorId }: { id: string; moderatorId: string }) =>
      api.moderation.assignCase(id, moderatorId),
    onSuccess: () => {
      toast.success('Moderator assigned to case');
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const addNoteMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) => api.moderation.addNote(id, note),
    onSuccess: () => {
      toast.success('Internal note added');
      setNewNote('');
      queryClient.invalidateQueries({ queryKey: ['moderation', 'case', selectedCaseId] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const createReportMutation = useMutation({
    mutationFn: (b: typeof reportForm) =>
      api.moderation.createCase({
        contentTitle: b.contentTitle,
        targetType: b.targetType,
        targetId: b.targetId || '00000000-0000-0000-0000-000000000001',
        contentType: b.contentType,
        violationCategory: b.violationCategory,
        riskSeverity: b.riskSeverity,
        thumbnailUrl: b.thumbnailUrl || undefined,
        previewData: { reportedReason: b.reason },
      }),
    onSuccess: (data) => {
      toast.success(`Moderation case ${data.case_number} created.`);
      setReportModal(false);
      setReportForm({
        contentTitle: '',
        targetType: 'asset',
        targetId: '',
        contentType: 'character',
        violationCategory: 'copyright_ip',
        riskSeverity: 'medium',
        thumbnailUrl: '',
        reason: '',
      });
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'critical':
        return <Badge tone="bad" className="gap-1 font-semibold uppercase"><Flame className="h-3 w-3" />Critical</Badge>;
      case 'high':
        return <Badge tone="warn" className="gap-1 font-semibold uppercase"><AlertTriangle className="h-3 w-3" />High</Badge>;
      case 'medium':
        return <Badge tone="key" className="gap-1 font-semibold">Medium</Badge>;
      case 'low':
        return <Badge tone="neutral" className="gap-1 font-medium">Low</Badge>;
      default:
        return <Badge tone="neutral">{sev}</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge tone="ok" className="gap-1"><CheckCircle2 className="h-3 w-3" />Approved</Badge>;
      case 'rejected':
      case 'removed':
        return <Badge tone="bad" className="gap-1"><XCircle className="h-3 w-3" />Rejected</Badge>;
      case 'escalated':
        return <Badge tone="bad" className="gap-1 font-semibold"><ArrowUpRight className="h-3 w-3" />Escalated</Badge>;
      case 'under_review':
        return <Badge tone="brand" className="gap-1"><Clock className="h-3 w-3" />Under Review</Badge>;
      case 'pending':
        return <Badge tone="key" className="gap-1"><Clock className="h-3 w-3" />Pending</Badge>;
      case 'restored':
        return <Badge tone="ok" className="gap-1">Restored</Badge>;
      default:
        return <Badge tone="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      {/* Universal Moderation Header */}
      <ModerationHeader
        title="Moderation Queue & Safety Governance"
        description="Review reported content, triaged AI violations, asset flags, and copyright disputes."
        badgeText="Real-Time Centralized Queue"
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
              onClick={() => setReportModal(true)}
              className="btn-primary flex items-center gap-1.5 text-xs shadow-md"
            >
              <Plus className="h-4 w-4" />
              Submit Report
            </button>
          </div>
        }
      />

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-mist-400">Total Cases</p>
          <p className="mt-1 font-display text-2xl font-bold text-mist-100">
            {statsLoading ? <Spinner /> : stats?.totalCases ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">All registered incidents</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-amber-400">Pending Reviews</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-300">
            {statsLoading ? <Spinner /> : stats?.pendingReviews ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Awaiting initial triage</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-rose-400">Critical & High Priority</p>
          <p className="mt-1 font-display text-2xl font-bold text-rose-300">
            {statsLoading ? <Spinner /> : (stats?.criticalViolations ?? 0) + (stats?.highPriority ?? 0)}
          </p>
          <span className="text-[11px] text-mist-500">Violations requiring urgent SLA</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-emerald-400">Resolved Today</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {statsLoading ? <Spinner /> : stats?.resolvedToday ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Avg time: {Math.round((stats?.avgResolutionTime ?? 1200) / 60)} min</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-violet-400">Escalated Cases</p>
          <p className="mt-1 font-display text-2xl font-bold text-violet-300">
            {statsLoading ? <Spinner /> : stats?.escalatedCases ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Legal or senior oversight</span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search case #, title, or category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-ink-700 bg-ink-900 py-2 pl-9 pr-4 text-xs text-mist-100 placeholder:text-mist-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200 focus:border-brand-500"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="under_review">Under Review</option>
            <option value="escalated">Escalated</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200 focus:border-brand-500"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="hidden sm:inline-block rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200 focus:border-brand-500"
          >
            <option value="all">All Content Types</option>
            <option value="character">Characters</option>
            <option value="animation">Animations</option>
            <option value="audio">Audio Tracks</option>
            <option value="graphic_element">Graphic Elements</option>
            <option value="template">Templates</option>
            <option value="prompt">AI Prompts</option>
          </select>
        </div>

        <div className="text-xs text-mist-400">
          Showing <span className="font-semibold text-mist-100">{casesData?.items?.length ?? 0}</span> cases
        </div>
      </div>

      {/* Main Moderation Table */}
      <div className="rounded-xl border border-ink-800 bg-ink-950/80 overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 bg-ink-900/90 text-mist-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Case ID</th>
                <th className="py-3 px-4 font-semibold">Content</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold">Violation Category</th>
                <th className="py-3 px-4 font-semibold">Severity</th>
                <th className="py-3 px-4 font-semibold">Detection Source</th>
                <th className="py-3 px-4 font-semibold">Assigned</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-mist-300">
              {casesLoading ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-mist-500">
                    <Spinner className="h-6 w-6 mx-auto mb-2" />
                    Loading enterprise moderation records...
                  </td>
                </tr>
              ) : casesData?.items?.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-mist-500">
                    No moderation cases matching current filters.
                  </td>
                </tr>
              ) : (
                casesData?.items?.map((item) => (
                  <tr key={item.id} className="hover:bg-ink-900/60 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-brand-300">
                      {item.case_number}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {item.thumbnail_url ? (
                          <img
                            src={item.thumbnail_url}
                            alt=""
                            className="h-9 w-9 rounded-md object-cover border border-ink-700"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-md bg-ink-800 border border-ink-700 flex items-center justify-center text-mist-400">
                            <Layers className="h-4 w-4" />
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-mist-100 max-w-[180px] truncate">{item.content_title}</p>
                          <p className="text-[11px] text-mist-500 truncate">{item.organization_name || 'Standard Workspace'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 capitalize text-mist-400">
                      {item.content_type.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-[11px] text-mist-300">
                        {item.violation_category.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {getSeverityBadge(item.risk_severity)}
                    </td>
                    <td className="py-3 px-4 capitalize text-mist-400">
                      {item.detection_source.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-4 text-mist-400">
                      {item.moderator_name ? (
                        <span className="inline-flex items-center gap-1 font-medium text-mist-200">
                          <UserCheck className="h-3.5 w-3.5 text-brand-400" />
                          {item.moderator_name}
                        </span>
                      ) : (
                        <span className="text-mist-500 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {getStatusBadge(item.status)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedCaseId(item.id)}
                          className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
                          title="Review Case"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {item.status !== 'approved' && (
                          <button
                            onClick={() => setDecisionModal({ open: true, caseId: item.id, action: 'approve', title: `Approve Case ${item.case_number}` })}
                            className="rounded p-1.5 text-emerald-400 hover:bg-emerald-500/10"
                            title="Approve Content"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                        {item.status !== 'rejected' && (
                          <button
                            onClick={() => setDecisionModal({ open: true, caseId: item.id, action: 'reject', title: `Reject & Restrict Case ${item.case_number}` })}
                            className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10"
                            title="Reject Content"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case Details Drawer / Modal */}
      {selectedCaseId && (
        <Modal
          open={Boolean(selectedCaseId)}
          onClose={() => setSelectedCaseId(null)}
          title={`Review Case — ${activeCase?.case_number || 'Details'}`}
          wide
        >
          {detailLoading || !activeCase ? (
            <div className="py-12 text-center"><Spinner className="h-6 w-6 mx-auto" /></div>
          ) : (
            <div className="space-y-6">
              {/* Top Banner Info */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl border border-ink-800 bg-ink-950 p-4">
                <div className="md:col-span-1">
                  {activeCase.thumbnail_url ? (
                    <img
                      src={activeCase.thumbnail_url}
                      alt=""
                      className="w-full h-36 rounded-lg object-cover border border-ink-700"
                    />
                  ) : (
                    <div className="w-full h-36 rounded-lg bg-ink-900 border border-ink-800 flex items-center justify-center text-mist-500">
                      <Layers className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <div className="md:col-span-2 space-y-2">
                  <div className="flex items-center gap-2">
                    {getStatusBadge(activeCase.status)}
                    {getSeverityBadge(activeCase.risk_severity)}
                  </div>
                  <h3 className="font-display text-lg font-bold text-mist-100">{activeCase.content_title}</h3>
                  <p className="text-xs text-mist-400">
                    Target Type: <span className="font-semibold text-mist-200 capitalize">{activeCase.target_type}</span> · Category: <span className="font-semibold text-mist-200 capitalize">{activeCase.content_type}</span>
                  </p>
                  <p className="text-xs text-mist-400">
                    Violation Category: <span className="font-mono text-amber-400">{activeCase.violation_category}</span>
                  </p>
                  <p className="text-xs text-mist-400">
                    Detection Source: <span className="capitalize text-mist-200">{activeCase.detection_source.replace(/_/g, ' ')}</span>
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 border-y border-ink-800 py-3">
                <button
                  onClick={() => assignMutation.mutate({ id: activeCase.id, moderatorId: user?.id || '' })}
                  disabled={assignMutation.isPending}
                  className="btn-ghost flex items-center gap-1.5 text-xs text-mist-200 border border-ink-700 hover:bg-ink-800"
                >
                  <UserCheck className="h-3.5 w-3.5 text-brand-400" />
                  Assign to Me
                </button>
                <button
                  onClick={() => setDecisionModal({ open: true, caseId: activeCase.id, action: 'approve', title: `Approve Content — ${activeCase.case_number}` })}
                  className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve Content
                </button>
                <button
                  onClick={() => setDecisionModal({ open: true, caseId: activeCase.id, action: 'reject', title: `Reject Content — ${activeCase.case_number}` })}
                  className="rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Reject & Remove
                </button>
                <button
                  onClick={() => setDecisionModal({ open: true, caseId: activeCase.id, action: 'quarantine', title: `Quarantine Content — ${activeCase.case_number}` })}
                  className="rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Quarantine Asset
                </button>
                <button
                  onClick={() => setDecisionModal({ open: true, caseId: activeCase.id, action: 'escalate', title: `Escalate Case — ${activeCase.case_number}` })}
                  className="btn-ghost text-xs text-mist-300 border border-ink-700 flex items-center gap-1.5"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  Escalate to Legal
                </button>
              </div>

              {/* Internal Notes & History */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Notes Column */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-mist-400 flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5" />
                    Internal Moderator Notes
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {activeCase.notes?.length === 0 ? (
                      <p className="text-xs text-mist-500 italic">No internal notes yet.</p>
                    ) : (
                      activeCase.notes?.map((n) => (
                        <div key={n.id} className="rounded-lg border border-ink-800 bg-ink-950 p-2.5 text-xs">
                          <p className="text-mist-200">{n.note}</p>
                          <p className="mt-1 text-[10px] text-mist-500 font-medium">
                            {n.author_name || 'Moderator'} · {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add an internal note..."
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      className="flex-1 rounded-lg border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs text-mist-100 placeholder:text-mist-500"
                    />
                    <button
                      onClick={() => addNoteMutation.mutate({ id: activeCase.id, note: newNote })}
                      disabled={!newNote.trim() || addNoteMutation.isPending}
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      Post Note
                    </button>
                  </div>
                </div>

                {/* Audit & Decisions History */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-mist-400 flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    Decisions & Action History
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {activeCase.decisions?.length === 0 ? (
                      <p className="text-xs text-mist-500 italic">No consequential decisions made yet.</p>
                    ) : (
                      activeCase.decisions?.map((d) => (
                        <div key={d.id} className="rounded-lg border border-ink-800 bg-ink-950 p-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-brand-300 uppercase">{d.action}</span>
                            <span className="text-[10px] text-mist-500">{new Date(d.created_at).toLocaleDateString()}</span>
                          </div>
                          <p className="mt-1 text-mist-300">Reason: {d.reason}</p>
                          <p className="mt-0.5 text-[10px] text-mist-500">Moderator: {d.moderator_name || 'Admin'}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Decision Modal */}
      {decisionModal.open && (
        <Modal
          open={decisionModal.open}
          onClose={() => setDecisionModal({ open: false })}
          title={decisionModal.title || 'Record Moderation Decision'}
          footer={
            <div className="flex gap-2">
              <button
                onClick={() => setDecisionModal({ open: false })}
                className="btn-ghost text-xs text-mist-400"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (decisionModal.caseId && decisionModal.action) {
                    resolveMutation.mutate({
                      id: decisionModal.caseId,
                      action: decisionModal.action,
                      reason: decisionReason,
                    });
                  }
                }}
                disabled={resolveMutation.isPending || !decisionReason.trim()}
                className="btn-primary text-xs"
              >
                {resolveMutation.isPending ? <Spinner /> : 'Confirm Decision'}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-300">
              Consequential moderation decisions require a recorded audit reason for transparency and appeal traceability.
            </p>
            <Field label="Decision Justification / Reason" required>
              <textarea
                rows={3}
                required
                placeholder="State the policy rationale, violation evidence, or justification..."
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                className="w-full rounded-lg border border-ink-700 bg-ink-950 p-2.5 text-xs text-mist-100 placeholder:text-mist-500 focus:border-brand-500"
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* Submit Report Modal */}
      {reportModal && (
        <Modal
          open={reportModal}
          onClose={() => setReportModal(false)}
          title="Submit Content for Moderation Review"
          footer={
            <div className="flex gap-2">
              <button onClick={() => setReportModal(false)} className="btn-ghost text-xs text-mist-400">Cancel</button>
              <button
                onClick={() => createReportMutation.mutate(reportForm)}
                disabled={!reportForm.contentTitle || createReportMutation.isPending}
                className="btn-primary text-xs"
              >
                {createReportMutation.isPending ? <Spinner /> : 'Submit Flag'}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <Field label="Content Title" required>
              <input
                type="text"
                placeholder="Title or identifier of reported content"
                value={reportForm.contentTitle}
                onChange={(e) => setReportForm({ ...reportForm, contentTitle: e.target.value })}
                className="field"
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Content Type">
                <select
                  value={reportForm.contentType}
                  onChange={(e) => setReportForm({ ...reportForm, contentType: e.target.value })}
                  className="field"
                >
                  <option value="character">Character</option>
                  <option value="animation">Animation</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio</option>
                  <option value="template">Template</option>
                  <option value="graphic_element">Graphic Element</option>
                </select>
              </Field>
              <Field label="Target Type">
                <select
                  value={reportForm.targetType}
                  onChange={(e) => setReportForm({ ...reportForm, targetType: e.target.value })}
                  className="field"
                >
                  <option value="asset">Asset</option>
                  <option value="template">Template</option>
                  <option value="project">Project</option>
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Violation Category">
                <select
                  value={reportForm.violationCategory}
                  onChange={(e) => setReportForm({ ...reportForm, violationCategory: e.target.value })}
                  className="field"
                >
                  <option value="copyright_ip">Copyright & IP</option>
                  <option value="violence_gore">Violence & Gore</option>
                  <option value="sexual_content">Sexual Content</option>
                  <option value="harassment_hate">Harassment / Hate</option>
                  <option value="illegal_acts">Illegal Activity</option>
                  <option value="privacy_violation">Privacy Violation</option>
                </select>
              </Field>
              <Field label="Risk Severity">
                <select
                  value={reportForm.riskSeverity}
                  onChange={(e) => setReportForm({ ...reportForm, riskSeverity: e.target.value })}
                  className="field"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </Field>
            </div>
            <Field label="Report Reason / Evidence">
              <textarea
                rows={2}
                placeholder="Explain the perceived violation..."
                value={reportForm.reason}
                onChange={(e) => setReportForm({ ...reportForm, reason: e.target.value })}
                className="field"
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
