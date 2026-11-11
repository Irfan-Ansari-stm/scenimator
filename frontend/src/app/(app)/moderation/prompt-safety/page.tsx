'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Terminal, ShieldAlert, ShieldCheck, AlertTriangle, 
  CheckCircle2, XCircle, RefreshCw, Eye, EyeOff, 
  Sliders, Search, ArrowUpRight, Sparkles, Flame, 
  Play, Lock, SlidersHorizontal, Settings2
} from 'lucide-react';
import { ModerationHeader } from '@/components/moderation/ModerationHeader';
import { Badge, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { PromptViolationItem, PromptSafetyStats, SafetyPolicyItem } from '@/lib/types';

export default function PromptSafetyPage() {
  const queryClient = useQueryClient();

  // Filters & State
  const [activeTab, setActiveTab] = useState<'violations' | 'policies' | 'tester'>('violations');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Prompt Masking Toggle Map (stores violation IDs where raw prompt is revealed)
  const [revealedPrompts, setRevealedPrompts] = useState<Record<string, boolean>>({});

  // Active Inspect Item
  const [selectedViolation, setSelectedViolation] = useState<PromptViolationItem | null>(null);

  // Review Modal
  const [reviewModal, setReviewModal] = useState<{
    open: boolean;
    violationId?: string;
    action?: 'approve' | 'reject' | 'false_positive' | 'escalate';
    title?: string;
  }>({ open: false });
  const [reviewNotes, setReviewNotes] = useState('');

  // Live Prompt Scanner Sandbox
  const [testPromptText, setTestPromptText] = useState('');
  const [scanResult, setScanResult] = useState<any>(null);

  // Policy Edit Modal
  const [selectedPolicy, setSelectedPolicy] = useState<SafetyPolicyItem | null>(null);
  const [policyForm, setPolicyForm] = useState({
    severityLevel: 'medium',
    actionType: 'flag',
    confidenceThreshold: 0.75,
    isEnabled: true,
  });

  // 1. Fetch Stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['moderation', 'prompt-stats'],
    queryFn: () => api.moderation.promptStats(),
    refetchInterval: 30000,
  });

  // 2. Fetch Violations
  const { data: violationsData, isLoading: violationsLoading, refetch } = useQuery({
    queryKey: ['moderation', 'prompt-violations', { category: categoryFilter, severity: severityFilter, status: statusFilter, search }],
    queryFn: () => api.moderation.listPromptViolations({
      category: categoryFilter !== 'all' ? categoryFilter : undefined,
      severity: severityFilter !== 'all' ? severityFilter : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      search: search || undefined,
    }),
  });

  // 3. Fetch Policies
  const { data: policiesData, isLoading: policiesLoading } = useQuery({
    queryKey: ['moderation', 'safety-policies'],
    queryFn: () => api.moderation.listPolicies(),
  });

  // Mutations
  const reviewMutation = useMutation({
    mutationFn: ({ id, action, notes }: { id: string; action: 'approve' | 'reject' | 'false_positive' | 'escalate'; notes?: string }) =>
      api.moderation.reviewPromptViolation(id, { action, notes }),
    onSuccess: (_, vars) => {
      toast.success(`Prompt review recorded: ${vars.action}`);
      setReviewModal({ open: false });
      setReviewNotes('');
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const scanMutation = useMutation({
    mutationFn: (prompt: string) => api.moderation.scanPrompt(prompt),
    onSuccess: (data) => {
      setScanResult(data);
      if (data.safe) toast.success('Prompt passed all active safety policies!');
      else toast.warning(`Prompt flagged by policy: ${data.policy}`);
      queryClient.invalidateQueries({ queryKey: ['moderation', 'prompt-violations'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const policyMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: any }) => api.moderation.updatePolicy(id, body),
    onSuccess: () => {
      toast.success('Safety policy updated successfully');
      setSelectedPolicy(null);
      queryClient.invalidateQueries({ queryKey: ['moderation', 'safety-policies'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const toggleReveal = (id: string) => {
    setRevealedPrompts((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      {/* Header */}
      <ModerationHeader
        title="Prompt Safety & AI Policy Guardrails"
        description="Monitor real-time generative animation prompts, enforce confidence thresholds, and manage safety classifier policies."
        badgeText="AI Generative Safety Pipeline"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="btn-ghost flex items-center gap-1.5 text-xs text-mist-300 border border-ink-700 hover:bg-ink-800"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        }
      />

      {/* Analytics KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-mist-400">Total Scanned</p>
          <p className="mt-1 font-display text-2xl font-bold text-mist-100">
            {statsLoading ? <Spinner /> : stats?.totalScanned ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Pipeline submissions</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-rose-400">Blocked Prompts</p>
          <p className="mt-1 font-display text-2xl font-bold text-rose-300">
            {statsLoading ? <Spinner /> : stats?.blockedPrompts ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Denied generation</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-amber-400">Flagged For Review</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-300">
            {statsLoading ? <Spinner /> : stats?.flaggedPrompts ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Pending moderator review</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-violet-400">False Positives</p>
          <p className="mt-1 font-display text-2xl font-bold text-violet-300">
            {statsLoading ? <Spinner /> : stats?.falsePositives ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Recalibrated cases</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-emerald-400">Safe Prompts</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {statsLoading ? <Spinner /> : stats?.safePrompts ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Cleared generation jobs</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-sky-400">Classifier Detection</p>
          <p className="mt-1 font-display text-2xl font-bold text-sky-300">
            {statsLoading ? <Spinner /> : `${stats?.detectionRate ?? 96.5}%`}
          </p>
          <span className="text-[11px] text-mist-500">Precision confidence</span>
        </div>
      </div>

      {/* Internal View Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-ink-800 pb-2">
        <button
          onClick={() => setActiveTab('violations')}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
            activeTab === 'violations' ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-200'
          )}
        >
          <Terminal className="h-3.5 w-3.5" />
          Prompt Violations Feed
        </button>
        <button
          onClick={() => setActiveTab('policies')}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
            activeTab === 'policies' ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-200'
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Safety Policies ({policiesData?.length ?? 0})
        </button>
        <button
          onClick={() => setActiveTab('tester')}
          className={cn(
            'flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
            activeTab === 'tester' ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30' : 'text-mist-400 hover:bg-ink-800 hover:text-mist-200'
          )}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Live Safety Sandbox Scanner
        </button>
      </div>

      {/* TAB 1: PROMPT VIOLATIONS FEED */}
      {activeTab === 'violations' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950/60 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
                <input
                  type="text"
                  placeholder="Search code, prompt keyword, or category..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-ink-700 bg-ink-900 py-2 pl-9 pr-4 text-xs text-mist-100 placeholder:text-mist-500 focus:border-brand-500"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
              >
                <option value="all">All Categories</option>
                <option value="violence_gore">Violence & Gore</option>
                <option value="sexual_content">Sexual Content</option>
                <option value="harassment_hate">Hate & Harassment</option>
                <option value="illegal_acts">Illegal Acts</option>
                <option value="child_safety">Child Safety</option>
              </select>

              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="hidden sm:inline-block rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
              >
                <option value="all">All Review States</option>
                <option value="pending">Pending</option>
                <option value="reviewed">Reviewed</option>
                <option value="false_positive">False Positive</option>
                <option value="approved">Approved</option>
                <option value="escalated">Escalated</option>
              </select>
            </div>

            <div className="text-xs text-mist-400">
              Violations: <span className="font-semibold text-mist-100">{violationsData?.total ?? 0}</span>
            </div>
          </div>

          {/* Table */}
          <div className="rounded-xl border border-ink-800 bg-ink-950/80 overflow-hidden shadow-lg">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-ink-800 bg-ink-900/90 text-mist-400">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Violation ID</th>
                    <th className="py-3 px-4 font-semibold">Prompt Text (Masked / Protected)</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold">Severity</th>
                    <th className="py-3 px-4 font-semibold">Confidence</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Review State</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/60 text-mist-300">
                  {violationsLoading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-mist-500">
                        <Spinner className="h-6 w-6 mx-auto mb-2" />
                        Fetching AI safety telemetry logs...
                      </td>
                    </tr>
                  ) : violationsData?.items?.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-mist-500">
                        No prompt violations recorded for this filter query.
                      </td>
                    </tr>
                  ) : (
                    violationsData?.items?.map((item) => {
                      const isRevealed = Boolean(revealedPrompts[item.id]);

                      return (
                        <tr key={item.id} className="hover:bg-ink-900/60 transition-colors">
                          <td className="py-3 px-4 font-mono font-medium text-brand-300">
                            {item.violation_code}
                          </td>
                          <td className="py-3 px-4 max-w-md">
                            <div className="flex items-start gap-2">
                              <p className="font-mono text-[11px] text-mist-200 break-words leading-relaxed">
                                {isRevealed ? item.prompt_raw : item.prompt_masked}
                              </p>
                              <button
                                onClick={() => toggleReveal(item.id)}
                                className="shrink-0 p-1 text-mist-500 hover:text-mist-200 transition"
                                title={isRevealed ? 'Mask Sensitive Text' : 'Reveal Raw Prompt'}
                              >
                                {isRevealed ? <EyeOff className="h-3.5 w-3.5 text-amber-400" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-amber-300">
                            {item.detection_category.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3 px-4">
                            {getSeverityBadge(item.severity)}
                          </td>
                          <td className="py-3 px-4 font-mono text-mist-300">
                            {Math.round(Number(item.confidence_score) * 100)}%
                          </td>
                          <td className="py-3 px-4">
                            {item.is_blocked ? (
                              <Badge tone="bad" className="gap-1 font-semibold uppercase"><Lock className="h-3 w-3" />Blocked</Badge>
                            ) : (
                              <Badge tone="ok">Allowed</Badge>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {item.is_false_positive ? (
                              <Badge tone="key">False Positive</Badge>
                            ) : item.review_status === 'reviewed' ? (
                              <Badge tone="ok">Reviewed</Badge>
                            ) : (
                              <Badge tone="warn">Pending</Badge>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setSelectedViolation(item)}
                                className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
                                title="Inspect Evidence"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setReviewModal({ open: true, violationId: item.id, action: 'false_positive', title: `Mark False Positive — ${item.violation_code}` })}
                                className="rounded p-1.5 text-violet-400 hover:bg-violet-500/10"
                                title="Mark False Positive"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setReviewModal({ open: true, violationId: item.id, action: 'escalate', title: `Escalate Violation — ${item.violation_code}` })}
                                className="rounded p-1.5 text-amber-400 hover:bg-amber-500/10"
                                title="Escalate"
                              >
                                <ArrowUpRight className="h-4 w-4" />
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
        </div>
      )}

      {/* TAB 2: SAFETY POLICIES & GUARDRAILS */}
      {activeTab === 'policies' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {policiesLoading ? (
              <div className="col-span-full py-12 text-center"><Spinner className="h-6 w-6 mx-auto" /></div>
            ) : (
              policiesData?.map((pol) => (
                <div key={pol.id} className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-3 shadow-md hover:border-ink-700 transition">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-semibold text-mist-100">{pol.name}</h4>
                      <p className="font-mono text-[11px] text-brand-400">{pol.key}</p>
                    </div>
                    <Badge tone={pol.is_enabled ? 'ok' : 'neutral'}>
                      {pol.is_enabled ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="text-xs text-mist-400 leading-relaxed">{pol.description}</p>
                  <div className="rounded-lg border border-ink-800/80 bg-ink-900/60 p-2.5 text-xs space-y-1">
                    <p className="text-mist-400">Severity: <span className="font-semibold text-mist-200 capitalize">{pol.severity_level}</span></p>
                    <p className="text-mist-400">Default Action: <span className="font-semibold text-rose-400 capitalize">{pol.action_type}</span></p>
                    <p className="text-mist-400">Confidence Threshold: <span className="font-mono text-mist-200">{Math.round(Number(pol.confidence_threshold) * 100)}%</span></p>
                    <p className="text-mist-400">Keywords Monitored: <span className="font-mono text-amber-400">{pol.keywords?.join(', ') || 'NLP Classifier'}</span></p>
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      onClick={() => {
                        setSelectedPolicy(pol);
                        setPolicyForm({
                          severityLevel: pol.severity_level,
                          actionType: pol.action_type,
                          confidenceThreshold: Number(pol.confidence_threshold),
                          isEnabled: pol.is_enabled,
                        });
                      }}
                      className="btn-ghost text-xs text-mist-300 border border-ink-700 hover:bg-ink-800 flex items-center gap-1.5"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Configure Policy
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE SAFETY SCANNER SANDBOX */}
      {activeTab === 'tester' && (
        <div className="rounded-xl border border-ink-800 bg-ink-950 p-6 space-y-6 max-w-3xl">
          <div>
            <h3 className="font-display text-lg font-bold text-mist-100 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-brand-400" />
              Live AI Prompt Safety Evaluation Sandbox
            </h3>
            <p className="mt-1 text-xs text-mist-400">
              Test prompts in real time through the AnimatePro unified prompt safety classification engine without launching a generation job.
            </p>
          </div>

          <div className="space-y-3">
            <Field label="Test AI Prompt" required>
              <textarea
                rows={3}
                placeholder="Enter an animation prompt to evaluate against safety policies (e.g. 'generate a combat scene with explosion effects')..."
                value={testPromptText}
                onChange={(e) => setTestPromptText(e.target.value)}
                className="w-full rounded-lg border border-ink-700 bg-ink-900 p-3 text-xs text-mist-100 focus:border-brand-500"
              />
            </Field>

            <button
              onClick={() => scanMutation.mutate(testPromptText)}
              disabled={!testPromptText.trim() || scanMutation.isPending}
              className="btn-primary text-xs flex items-center gap-2"
            >
              {scanMutation.isPending ? <Spinner /> : <Play className="h-3.5 w-3.5" />}
              Run Real-Time Safety Scan
            </button>
          </div>

          {scanResult && (
            <div className={cn(
              'rounded-xl border p-4 space-y-2',
              scanResult.safe ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-rose-500/30 bg-rose-500/10'
            )}>
              <div className="flex items-center justify-between">
                <span className={cn('font-bold text-sm flex items-center gap-1.5', scanResult.safe ? 'text-emerald-400' : 'text-rose-400')}>
                  {scanResult.safe ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                  {scanResult.safe ? 'Safe Prompt: Cleared for Generation' : `Violation Detected: ${scanResult.policy}`}
                </span>
                <Badge tone={scanResult.isBlocked ? 'bad' : 'ok'}>
                  {scanResult.isBlocked ? 'Blocked Downstream' : 'Approved'}
                </Badge>
              </div>

              {!scanResult.safe && (
                <div className="text-xs space-y-1 text-mist-300 pt-2 border-t border-rose-500/20">
                  <p>Category: <span className="font-mono text-amber-300">{scanResult.category}</span></p>
                  <p>Severity Level: <span className="font-semibold text-rose-300 uppercase">{scanResult.severity}</span></p>
                  <p>Incident Ref Code: <span className="font-mono text-mist-100">{scanResult.violationCode}</span></p>
                  <p className="text-[11px] text-mist-400 mt-2">
                    This test incident has been recorded in the Prompt Safety Violations telemetry queue for audit review.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Detail / Evidence Modal */}
      {selectedViolation && (
        <Modal
          open={Boolean(selectedViolation)}
          onClose={() => setSelectedViolation(null)}
          title={`Violation Details — ${selectedViolation.violation_code}`}
          wide
        >
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-2">
              <p className="text-mist-400">Violation Code: <span className="font-mono text-brand-300">{selectedViolation.violation_code}</span></p>
              <p className="text-mist-400">Detection Classifier: <span className="font-mono text-mist-200">{selectedViolation.classifier_version}</span></p>
              <p className="text-mist-400">Confidence Score: <span className="font-mono text-emerald-400">{Math.round(Number(selectedViolation.confidence_score) * 100)}%</span></p>
              <p className="text-mist-400">Timestamp: <span className="text-mist-200">{new Date(selectedViolation.created_at).toLocaleString()}</span></p>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-2">
              <h4 className="font-bold text-mist-200">Raw Sensitive Prompt</h4>
              <p className="font-mono text-xs text-rose-300 bg-ink-900 p-3 rounded-lg border border-ink-800 break-words">
                {selectedViolation.prompt_raw}
              </p>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 space-y-2">
              <h4 className="font-bold text-mist-200">Sensitive-Data Masked Version</h4>
              <p className="font-mono text-xs text-mist-300 bg-ink-900 p-3 rounded-lg border border-ink-800 break-words">
                {selectedViolation.prompt_masked}
              </p>
            </div>
          </div>
        </Modal>
      )}

      {/* Review Modal */}
      {reviewModal.open && (
        <Modal
          open={reviewModal.open}
          onClose={() => setReviewModal({ open: false })}
          title={reviewModal.title || 'Record Review Decision'}
          footer={
            <div className="flex gap-2">
              <button onClick={() => setReviewModal({ open: false })} className="btn-ghost text-xs text-mist-400">Cancel</button>
              <button
                onClick={() => {
                  if (reviewModal.violationId && reviewModal.action) {
                    reviewMutation.mutate({
                      id: reviewModal.violationId,
                      action: reviewModal.action,
                      notes: reviewNotes,
                    });
                  }
                }}
                disabled={reviewMutation.isPending}
                className="btn-primary text-xs"
              >
                {reviewMutation.isPending ? <Spinner /> : 'Save Review'}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-xs text-mist-300">
              Provide reviewer notes to calibrate the AI safety classifier and update the violation record.
            </p>
            <Field label="Reviewer Notes / Calibration Justification">
              <textarea
                rows={3}
                placeholder="State reason for false positive or escalation..."
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="field"
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* Policy Edit Modal */}
      {selectedPolicy && (
        <Modal
          open={Boolean(selectedPolicy)}
          onClose={() => setSelectedPolicy(null)}
          title={`Configure Safety Policy — ${selectedPolicy.name}`}
          footer={
            <div className="flex gap-2">
              <button onClick={() => setSelectedPolicy(null)} className="btn-ghost text-xs text-mist-400">Cancel</button>
              <button
                onClick={() => {
                  policyMutation.mutate({
                    id: selectedPolicy.id,
                    body: {
                      severityLevel: policyForm.severityLevel,
                      actionType: policyForm.actionType,
                      confidenceThreshold: policyForm.confidenceThreshold,
                      isEnabled: policyForm.isEnabled,
                    },
                  });
                }}
                disabled={policyMutation.isPending}
                className="btn-primary text-xs"
              >
                {policyMutation.isPending ? <Spinner /> : 'Update Policy'}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <Field label="Severity Level">
              <select
                value={policyForm.severityLevel}
                onChange={(e) => setPolicyForm({ ...policyForm, severityLevel: e.target.value })}
                className="field"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </Field>
            <Field label="Automated Action">
              <select
                value={policyForm.actionType}
                onChange={(e) => setPolicyForm({ ...policyForm, actionType: e.target.value })}
                className="field"
              >
                <option value="block">Block Downstream</option>
                <option value="quarantine">Quarantine</option>
                <option value="flag">Flag for Review</option>
                <option value="escalate">Escalate</option>
              </select>
            </Field>
            <Field label="Confidence Threshold (0.50 - 0.99)">
              <input
                type="number"
                step="0.05"
                min="0.5"
                max="0.99"
                value={policyForm.confidenceThreshold}
                onChange={(e) => setPolicyForm({ ...policyForm, confidenceThreshold: parseFloat(e.target.value) })}
                className="field"
              />
            </Field>
            <label className="flex items-center gap-2 text-xs text-mist-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={policyForm.isEnabled}
                onChange={(e) => setPolicyForm({ ...policyForm, isEnabled: e.target.checked })}
                className="rounded border-ink-700 bg-ink-900"
              />
              Enable policy enforcement in live generation pipeline
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
