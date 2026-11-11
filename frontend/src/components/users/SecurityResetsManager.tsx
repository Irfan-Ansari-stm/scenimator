'use client';

import React, { useState } from 'react';
import { 
  Key, Search, RefreshCw, XCircle, ShieldCheck, ShieldAlert, 
  Lock, Copy, Check, Clock, CheckCircle2, User, Smartphone, Send
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import { Badge, Modal, Spinner, errMsg } from '@/components/ui';
import type { SecurityResetStats, PasswordResetRequestItem } from '@/lib/types';

export function SecurityResetsManager() {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const limit = 15;

  // Modals state
  const [resetLinkModalOpen, setResetLinkModalOpen] = useState(false);
  const [forceChangeModalOpen, setForceChangeModalOpen] = useState(false);
  const [mfaResetModalOpen, setMfaResetModalOpen] = useState(false);

  // Form inputs
  const [targetEmail, setTargetEmail] = useState('');
  const [forceTargetUserId, setForceTargetUserId] = useState('');
  const [mfaTargetUserId, setMfaTargetUserId] = useState('');
  const [mfaReason, setMfaReason] = useState('');
  const [generatedLinkData, setGeneratedLinkData] = useState<{ email: string; token: string; link: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // 1. Fetch Security Stats
  const { data: stats } = useQuery<SecurityResetStats>({
    queryKey: ['users', 'security-resets', 'stats'],
    queryFn: () => api.users.securityStats(),
  });

  // 2. Fetch Reset Requests List
  const { data: resetsData, isLoading: listLoading } = useQuery<{ requests: PasswordResetRequestItem[]; total: number; page: number; totalPages: number }>({
    queryKey: ['users', 'security-resets', 'list', search, statusFilter, page],
    queryFn: () => api.users.listSecurityResets({
      search: search || undefined,
      status: statusFilter === 'all' ? undefined : statusFilter,
      page,
      limit,
    }),
  });

  // 3. Initiate Reset Mutation
  const initiateMutation = useMutation({
    mutationFn: () => {
      if (!targetEmail.trim()) throw new Error('Please enter a user email address.');
      return api.users.initiatePasswordReset(targetEmail.trim());
    },
    onSuccess: (res: any) => {
      qc.invalidateQueries({ queryKey: ['users', 'security-resets'] });
      setResetLinkModalOpen(false);
      setTargetEmail('');
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setGeneratedLinkData({
        email: res.email,
        token: res.rawToken,
        link: `${origin}/reset-password?token=${res.rawToken}`,
      });
      toast.success('Password reset link generated successfully.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // 4. Revoke Reset Token Mutation
  const revokeTokenMutation = useMutation({
    mutationFn: (id: string) => api.users.revokeResetToken(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users', 'security-resets'] });
      toast.success('Reset token revoked successfully.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // 5. Force Password Change Mutation
  const forceChangeMutation = useMutation({
    mutationFn: (userId: string) => api.users.forcePasswordChange(userId, true),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users', 'security-resets'] });
      qc.invalidateQueries({ queryKey: ['users', 'directory'] });
      setForceChangeModalOpen(false);
      setForceTargetUserId('');
      toast.success('User will be required to choose a new password on their next sign-in.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // 6. Reset MFA Mutation
  const resetMfaMutation = useMutation({
    mutationFn: () => {
      if (!mfaTargetUserId.trim()) throw new Error('Please enter a User ID.');
      return api.users.adminResetMfa(mfaTargetUserId.trim(), mfaReason.trim() || undefined);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users', 'security-resets'] });
      qc.invalidateQueries({ queryKey: ['users', 'directory'] });
      setMfaResetModalOpen(false);
      setMfaTargetUserId('');
      setMfaReason('');
      toast.success('MFA factor has been reset and recovery codes cleared.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    toast.success('Reset link copied to clipboard');
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* 1. METRICS ROW */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400 text-xs font-medium">
            <span>Reset Requests</span>
            <Key className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.totalRequests ?? stats?.totalResetRequests ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">All-time credential resets</div>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between text-amber-300 text-xs font-medium">
            <span>Pending Tokens</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300 tracking-tight">
            {stats?.pendingRequests ?? stats?.pendingResets ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-amber-400/70">Active 24-hour links</div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between text-emerald-300 text-xs font-medium">
            <span>Completed Resets</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-300 tracking-tight">
            {stats?.completedRequests ?? stats?.completedResets ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-emerald-400/70">Successfully updated credentials</div>
        </div>

        <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
          <div className="flex items-center justify-between text-sky-300 text-xs font-medium">
            <span>MFA Protected</span>
            <Smartphone className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sky-300 tracking-tight">
            {stats?.mfaEnrolledUsers ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-sky-400/70">{stats?.forcedPasswordChanges ?? stats?.recentPasswordChanges ?? 0} recent password changes</div>
        </div>
      </div>

      {/* 2. ACTIONS & FILTER BAR */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              placeholder="Search by email or IP..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-ink-700 bg-ink-900/90 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-ink-800 bg-ink-900/90 p-0.5 text-xs">
            {(['all', 'pending', 'completed', 'expired', 'revoked'] as const).map((s) => (
              <button
                key={s}
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                className={cn(
                  'rounded px-2.5 py-1 capitalize transition',
                  statusFilter === s
                    ? 'bg-brand-500/20 text-brand-300 font-semibold'
                    : 'text-mist-400 hover:text-mist-200'
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setMfaResetModalOpen(true)}
            className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs font-medium text-mist-200 hover:bg-ink-800 transition flex items-center gap-1.5"
          >
            <Smartphone className="h-3.5 w-3.5 text-sky-400" />
            Reset 2FA
          </button>
          <button
            onClick={() => setResetLinkModalOpen(true)}
            className="btn-primary inline-flex items-center justify-center gap-1.5 text-xs py-1.5 px-3"
          >
            <Key className="h-3.5 w-3.5" />
            Issue Reset Link
          </button>
        </div>
      </div>

      {/* 3. RESET REQUESTS TABLE */}
      <div className="overflow-hidden rounded-xl border border-ink-800 bg-ink-900/40">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 bg-ink-900/80 text-mist-400 font-medium">
              <tr>
                <th className="px-4 py-3">User Account</th>
                <th className="px-4 py-3">Initiated By</th>
                <th className="px-4 py-3">Origin IP</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Requested / Expires</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-mist-200">
              {listLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-mist-400">
                    <Spinner className="mx-auto mb-2" />
                    Loading reset requests...
                  </td>
                </tr>
              ) : !resetsData?.requests || resetsData.requests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-mist-400">
                    <Key className="mx-auto mb-2 h-7 w-7 text-ink-600" />
                    <p className="font-medium text-mist-300">No password reset requests</p>
                    <p className="text-[11px] text-mist-500 mt-0.5">
                      {search || statusFilter !== 'all' ? 'Try adjusting your filters' : 'Issue a reset link using the button above'}
                    </p>
                  </td>
                </tr>
              ) : (
                resetsData.requests.map((req) => {
                  const expDateStr = req.expires_at || req.expiresAt;
                  const isPending = req.status === 'pending';
                  const isCompleted = req.status === 'completed';
                  const isRevoked = req.status === 'revoked';
                  const isExpired = req.status === 'expired' || (isPending && Boolean(expDateStr) && new Date(expDateStr) < new Date());

                  return (
                    <tr key={req.id} className="hover:bg-ink-850/40 transition">
                      {/* User Account */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-ink-800 flex items-center justify-center font-medium text-mist-300">
                            {req.email.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-semibold text-white block">{req.displayName || req.email}</span>
                            <span className="text-[10px] text-mist-500 block truncate max-w-[180px]">{req.email}</span>
                          </div>
                        </div>
                      </td>

                      {/* Initiated By */}
                      <td className="px-4 py-3 text-mist-300">
                        <span>{req.requested_by_name || 'Self-Service Request'}</span>
                      </td>

                      {/* Origin IP */}
                      <td className="px-4 py-3 font-mono text-[11px] text-mist-400">
                        {req.ip_address || '127.0.0.1'}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        {isCompleted ? (
                          <Badge tone="good">Completed</Badge>
                        ) : isRevoked ? (
                          <Badge tone="bad">Revoked</Badge>
                        ) : isExpired ? (
                          <Badge tone="warn">Expired</Badge>
                        ) : (
                          <Badge tone="brand">Active Link</Badge>
                        )}
                      </td>

                      {/* Timestamps */}
                      <td className="px-4 py-3 text-[11px] text-mist-400">
                        <div>Created: {fmtDateTime(req.created_at || req.createdAt)}</div>
                        <div className="text-[10px] text-mist-500">Expires: {expDateStr ? fmtDateTime(expDateStr) : 'N/A'}</div>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        {isPending && !isExpired && (
                          <button
                            onClick={() => revokeTokenMutation.mutate(req.id)}
                            disabled={revokeTokenMutation.isPending}
                            title="Invalidate reset token immediately"
                            className="inline-flex items-center gap-1 rounded bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 px-2 py-1 text-[11px] transition"
                          >
                            <XCircle className="h-3 w-3" />
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {resetsData && resetsData.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-ink-800 px-4 py-2.5 text-xs text-mist-400 bg-ink-900/60">
            <span>
              Showing {(page - 1) * limit + 1} to {Math.min(page * limit, resetsData.total)} of {resetsData.total}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded px-2.5 py-1 text-xs hover:bg-ink-800 disabled:opacity-30"
              >
                Previous
              </button>
              <span className="px-2 font-mono text-mist-200">{page} / {resetsData.totalPages}</span>
              <button
                disabled={page >= resetsData.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded px-2.5 py-1 text-xs hover:bg-ink-800 disabled:opacity-30"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. ISSUE RESET LINK MODAL */}
      <Modal open={resetLinkModalOpen} onClose={() => setResetLinkModalOpen(false)} title="Issue Password Reset Link">
        <div className="space-y-4">
          <p className="text-xs text-mist-400">
            Generate an administrative one-time password reset URL valid for 24 hours. The user can use this link to establish new credentials.
          </p>

          <div>
            <label className="block text-xs font-medium text-mist-200 mb-1">Target User Email</label>
            <input
              type="email"
              required
              value={targetEmail}
              onChange={(e) => setTargetEmail(e.target.value)}
              placeholder="e.g. animator@studio.com"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setResetLinkModalOpen(false)}
              className="btn-ghost text-xs"
            >
              Cancel
            </button>
            <button
              onClick={() => initiateMutation.mutate()}
              disabled={initiateMutation.isPending || !targetEmail.trim()}
              className="btn-primary text-xs flex items-center gap-1.5"
            >
              {initiateMutation.isPending ? <Spinner className="h-3 w-3" /> : <Key className="h-3.5 w-3.5" />}
              Generate Reset Link
            </button>
          </div>
        </div>
      </Modal>

      {/* 5. GENERATED LINK MODAL */}
      <Modal open={Boolean(generatedLinkData)} onClose={() => setGeneratedLinkData(null)} title="Password Reset Link Ready">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Cryptographically secure 24-hour reset link generated for {generatedLinkData?.email}:</span>
          </div>

          <div className="rounded-lg border border-ink-800 bg-ink-950 p-3 text-xs">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={generatedLinkData?.link || ''}
                className="w-full rounded bg-ink-900 px-2.5 py-1.5 font-mono text-[11px] text-brand-300 border border-ink-800"
              />
              <button
                onClick={() => generatedLinkData && copyToClipboard(generatedLinkData.link)}
                className="btn-primary text-xs py-1.5 px-3 shrink-0 flex items-center gap-1"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                Copy Link
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-ink-800">
            <button
              onClick={() => setGeneratedLinkData(null)}
              className="btn-ghost text-xs"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      {/* 6. RESET MFA MODAL */}
      <Modal open={mfaResetModalOpen} onClose={() => setMfaResetModalOpen(false)} title="Reset User 2FA / MFA Factor">
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Emergency MFA Factor Invalidation</p>
              <p className="text-[11px] text-amber-400/80 mt-0.5">
                Use this when a user loses their authenticator device or backup codes. The user will be required to configure 2FA again upon next login.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-200 mb-1">User ID or Email</label>
            <input
              type="text"
              required
              value={mfaTargetUserId}
              onChange={(e) => setMfaTargetUserId(e.target.value)}
              placeholder="User UUID or registered email"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-200 mb-1">Reason for Admin Reset</label>
            <input
              type="text"
              value={mfaReason}
              onChange={(e) => setMfaReason(e.target.value)}
              placeholder="e.g. Employee changed mobile device without transferring Google Authenticator"
              className="w-full rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setMfaResetModalOpen(false)}
              className="btn-ghost text-xs"
            >
              Cancel
            </button>
            <button
              onClick={() => resetMfaMutation.mutate()}
              disabled={resetMfaMutation.isPending || !mfaTargetUserId.trim()}
              className="btn-primary text-xs flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500"
            >
              {resetMfaMutation.isPending ? <Spinner className="h-3 w-3" /> : <Smartphone className="h-3.5 w-3.5" />}
              Reset 2FA Authentication
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
