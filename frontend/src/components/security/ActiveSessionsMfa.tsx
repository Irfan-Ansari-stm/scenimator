'use client';

import React, { useState } from 'react';
import {
  ShieldCheck, ShieldAlert, Key, Lock, RefreshCw, XCircle, AlertTriangle,
  Laptop, Smartphone, Globe, CheckCircle2, Copy, Check, LogOut, ShieldOff, UserX, Search
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, PageLoader, Spinner, errMsg } from '@/components/ui';
import { fmtDateTime, cn } from '@/lib/utils';
import type { SecuritySessionItem, SecuritySessionStats } from '@/lib/types';

export function ActiveSessionsMfa() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin'));

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');

  // MFA Setup State
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [mfaData, setMfaData] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = useState(false);

  // Admin Reset MFA State
  const [adminResetModalOpen, setAdminResetModalOpen] = useState(false);
  const [adminResetTargetId, setAdminResetTargetId] = useState('');
  const [adminResetReason, setAdminResetReason] = useState('');

  // Queries
  const statsQuery = useQuery<SecuritySessionStats>({
    queryKey: ['security', 'sessionStats'],
    queryFn: () => api.security.sessionStats(),
    refetchInterval: 30_000,
  });

  const sessionsQuery = useQuery({
    queryKey: ['security', 'sessions', { page, search, statusFilter }],
    queryFn: () =>
      api.security.listSessions({
        page,
        limit: 20,
        search: search.trim() || undefined,
        status: statusFilter,
      }),
  });

  // Mutations
  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => api.security.revokeSession(id),
    onSuccess: () => {
      toast.success('Session terminated successfully.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeOtherMutation = useMutation({
    mutationFn: () => api.security.revokeOtherSessions(),
    onSuccess: (res) => {
      toast.success(res.message || 'All other browser sessions revoked.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const terminateSuspiciousMutation = useMutation({
    mutationFn: () => api.security.terminateSuspiciousSessions(),
    onSuccess: (res) => {
      toast.success(res.message || 'Suspicious sessions terminated.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const mfaStartMutation = useMutation({
    mutationFn: () => api.security.enrollMfaStart(),
    onSuccess: (data) => {
      setMfaData(data);
      setMfaModalOpen(true);
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const mfaVerifyMutation = useMutation({
    mutationFn: (code: string) => api.security.enrollMfaVerify(code),
    onSuccess: (res) => {
      toast.success('Multi-Factor Authentication enabled successfully.');
      setMfaModalOpen(false);
      setRecoveryCodes(res.recoveryCodes || []);
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const mfaDisableMutation = useMutation({
    mutationFn: () => api.security.disableMfa(),
    onSuccess: () => {
      toast.success('MFA disabled on this account.');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const regenRecoveryMutation = useMutation({
    mutationFn: () => api.security.regenerateRecoveryCodes(),
    onSuccess: (res) => {
      setRecoveryCodes(res.recoveryCodes);
      toast.success('New backup recovery codes generated.');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const adminResetMutation = useMutation({
    mutationFn: () => api.security.adminResetMfa(adminResetTargetId, adminResetReason),
    onSuccess: (res) => {
      toast.success(res.message || 'MFA successfully reset for target account.');
      setAdminResetModalOpen(false);
      setAdminResetTargetId('');
      setAdminResetReason('');
      qc.invalidateQueries({ queryKey: ['security'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const sessions = sessionsQuery.data?.sessions || [];
  const total = sessionsQuery.data?.total || 0;
  const totalPages = sessionsQuery.data?.totalPages || 1;

  const handleCopyCodes = () => {
    if (!recoveryCodes) return;
    navigator.clipboard.writeText(recoveryCodes.join('\n'));
    setCopiedCodes(true);
    setTimeout(() => setCopiedCodes(false), 2000);
    toast.success('Recovery codes copied to clipboard.');
  };

  return (
    <div className="space-y-6">
      {/* 1. SESSION & MFA OVERVIEW METRICS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Sessions</span>
            <Laptop className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white font-mono">{stats?.totalActiveSessions ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Across all authenticated nodes</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Online Identities</span>
            <Globe className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-brand-300 font-mono">{stats?.activeUsers ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Unique user accounts</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">MFA Enrollment</span>
            <ShieldCheck className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sky-400 font-mono">{stats?.mfaEnrollmentRate ?? 0}%</div>
          <p className="mt-1 text-[11px] text-mist-500">{stats?.mfaEnabledUsers ?? 0} users enrolled</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">MFA Challenges Failed</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300 font-mono">{stats?.failedMfaChallenges ?? 0}</div>
          <p className="mt-1 text-[11px] text-mist-500">Last 7 days verification blocks</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Revoked (24h)</span>
            <LogOut className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-400 font-mono">{stats?.recentlyRevoked ?? 0}</div>
          <p className="mt-1 text-[11px] text-mist-500">Explicitly terminated</p>
        </div>
      </div>

      {/* 2. MFA ENROLLMENT & RECOVERY BANNER */}
      <div className="rounded-xl border border-ink-800 bg-gradient-to-r from-ink-950 via-ink-900 to-ink-950 p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-500/10 text-brand-300">
              <Key className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                Hardware & Software TOTP Multi-Factor Authentication
                <span className="rounded bg-brand-500/15 border border-brand-500/30 px-2 py-0.5 text-[10px] font-semibold text-brand-300">
                  RFC 6238 Standard
                </span>
              </h3>
              <p className="text-xs text-mist-400 mt-0.5">
                Protect administrative operations with Google Authenticator, 1Password, or YubiKey authenticator apps.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => mfaStartMutation.mutate()}
              disabled={mfaStartMutation.isPending}
              className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow hover:bg-brand-600 transition"
            >
              {mfaStartMutation.isPending ? <Spinner /> : <Key className="h-3.5 w-3.5" />}
              <span>Setup / Re-enroll TOTP</span>
            </button>

            <button
              onClick={() => regenRecoveryMutation.mutate()}
              disabled={regenRecoveryMutation.isPending}
              className="flex items-center gap-1.5 rounded-lg border border-ink-750 bg-ink-900 px-3 py-1.5 text-xs text-mist-300 hover:text-white transition"
            >
              <span>Regenerate Backup Codes</span>
            </button>

            {isSuperAdmin && (
              <button
                onClick={() => setAdminResetModalOpen(true)}
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition"
              >
                <UserX className="h-3.5 w-3.5" />
                <span>Admin Reset MFA</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. ACTIVE SESSIONS TABLE & ACTIONS */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search user, IP, user-agent..."
                className="w-full rounded-lg border border-ink-800 bg-ink-900/60 pl-8 pr-3 py-1.5 text-xs text-white placeholder-mist-500 focus:border-brand-500 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="rounded-lg border border-ink-800 bg-ink-900/60 px-2.5 py-1.5 text-xs text-mist-300 focus:border-brand-500 focus:outline-none"
            >
              <option value="active">Active Sessions</option>
              <option value="revoked">Revoked Sessions</option>
              <option value="expired">Expired Sessions</option>
              <option value="all">All Records</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => revokeOtherMutation.mutate()}
              disabled={revokeOtherMutation.isPending}
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Revoke Other Sessions</span>
            </button>

            <button
              onClick={() => terminateSuspiciousMutation.mutate()}
              disabled={terminateSuspiciousMutation.isPending}
              className="flex items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-1.5 text-xs text-mist-300 hover:text-white transition"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
              <span>Clean Suspicious</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-950 overflow-hidden shadow-sm">
          {sessionsQuery.isLoading ? (
            <div className="p-12"><PageLoader /></div>
          ) : sessions.length === 0 ? (
            <div className="p-12 text-center text-mist-500 text-xs">
              No sessions match the current query criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="border-b border-ink-800 bg-ink-900/50 text-[11px] font-semibold uppercase text-mist-400">
                  <tr>
                    <th className="px-4 py-3">Identity / User</th>
                    <th className="px-3 py-3">Session Identifier</th>
                    <th className="px-3 py-3">Client / OS / Device</th>
                    <th className="px-3 py-3">IP Address</th>
                    <th className="px-3 py-3">MFA Status</th>
                    <th className="px-3 py-3">Last Activity</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-850">
                  {sessions.map((s) => {
                    const isRevoked = s.status === 'revoked';
                    const isExpired = s.status === 'expired';
                    return (
                      <tr key={s.id} className="hover:bg-ink-900/40 transition">
                        <td className="px-4 py-3">
                          <div className="truncate max-w-[170px]">
                            <span className="font-semibold text-white block truncate">{s.displayName || s.email}</span>
                            <span className="text-[11px] text-mist-500 block truncate">{s.email}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-mist-400">
                          {s.maskedId}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            {s.device === 'Mobile Device' ? (
                              <Smartphone className="h-3.5 w-3.5 text-mist-400 shrink-0" />
                            ) : (
                              <Laptop className="h-3.5 w-3.5 text-mist-400 shrink-0" />
                            )}
                            <span className="text-white font-medium truncate max-w-[140px]">{s.browser} on {s.os}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-[11px] text-mist-400">
                          {s.ipAddress || '127.0.0.1'}
                        </td>
                        <td className="px-3 py-3">
                          {s.mfaVerified ? (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              <ShieldCheck className="h-3 w-3" /> MFA Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-ink-850 px-2 py-0.5 text-[10px] text-mist-400">
                              Password Only
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-[11px] text-mist-400 whitespace-nowrap">
                          {fmtDateTime(s.lastUsedAt)}
                        </td>
                        <td className="px-3 py-3">
                          <span className={cn(
                            'rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                            isRevoked && 'bg-rose-500/15 text-rose-400',
                            isExpired && 'bg-ink-850 text-mist-500',
                            !isRevoked && !isExpired && 'bg-emerald-500/15 text-emerald-300'
                          )}>
                            {s.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {!isRevoked && !isExpired && (
                            <button
                              onClick={() => revokeSessionMutation.mutate(s.id)}
                              disabled={revokeSessionMutation.isPending}
                              className="rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 transition"
                            >
                              Revoke
                            </button>
                          )}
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

      {/* 4. MFA SETUP MODAL */}
      {mfaModalOpen && mfaData && (
        <Modal
          open={mfaModalOpen}
          onClose={() => setMfaModalOpen(false)}
          title="Configure Two-Factor Authentication"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <p>
              1. Scan this standard OTP QR or copy the manual entry key into your authenticator app (Google Authenticator, Authy, 1Password):
            </p>

            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 text-center">
              <div className="text-[11px] text-mist-500 mb-1 font-mono">Manual Base32 Secret Key:</div>
              <div className="font-mono text-sm font-bold text-brand-300 tracking-wider bg-ink-900 py-2 px-3 rounded select-all break-all">
                {mfaData.secret}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white block">
                2. Enter 6-digit verification code from your device:
              </label>
              <input
                type="text"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-full text-center font-mono text-lg tracking-widest rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMfaModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={verifyCode.length !== 6 || mfaVerifyMutation.isPending}
                onClick={() => mfaVerifyMutation.mutate(verifyCode)}
                className="px-4 py-1.5 rounded-lg bg-brand-500 font-semibold text-white hover:bg-brand-600 disabled:opacity-40 transition"
              >
                {mfaVerifyMutation.isPending ? <Spinner /> : 'Verify & Activate MFA'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 5. RECOVERY CODES DISPLAY MODAL */}
      {recoveryCodes && (
        <Modal
          open={Boolean(recoveryCodes)}
          onClose={() => setRecoveryCodes(null)}
          title="Backup Recovery Codes"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-300 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                Save these emergency recovery codes in a secure password manager. Each code can only be used once if you lose access to your primary authenticator device.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl border border-ink-800 bg-ink-950 p-4 font-mono text-xs text-white">
              {recoveryCodes.map((c, i) => (
                <div key={i} className="p-1.5 bg-ink-900 rounded text-center tracking-wider font-semibold">
                  {c}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleCopyCodes}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:text-white hover:bg-ink-900 transition"
              >
                {copiedCodes ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCodes ? 'Copied!' : 'Copy All Codes'}</span>
              </button>

              <button
                type="button"
                onClick={() => setRecoveryCodes(null)}
                className="px-4 py-1.5 rounded-lg bg-brand-500 font-semibold text-white hover:bg-brand-600 transition"
              >
                I Have Saved My Codes
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 6. ADMIN RESET MFA MODAL */}
      {adminResetModalOpen && (
        <Modal
          open={adminResetModalOpen}
          onClose={() => setAdminResetModalOpen(false)}
          title="Administrative MFA Reset"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-300 flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                Warning: Resetting MFA will instantly remove all authenticator keys and one-time backup recovery codes for the target account. This action is permanently audited.
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-white block">Target User ID (UUID)</label>
              <input
                type="text"
                value={adminResetTargetId}
                onChange={(e) => setAdminResetTargetId(e.target.value)}
                placeholder="e.g. 00000000-0000-0000-0000-000000000000"
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white font-mono text-xs focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-white block">Audit Justification / Incident Ticket</label>
              <textarea
                rows={2}
                value={adminResetReason}
                onChange={(e) => setAdminResetReason(e.target.value)}
                placeholder="e.g. User lost authenticator device; verified identity via phone call (Ticket #SEC-891)."
                className="w-full rounded-lg border border-ink-800 bg-ink-900 px-3 py-2 text-white text-xs focus:border-brand-500 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdminResetModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!adminResetTargetId || !adminResetReason || adminResetMutation.isPending}
                onClick={() => adminResetMutation.mutate()}
                className="px-4 py-1.5 rounded-lg bg-rose-600 font-semibold text-white hover:bg-rose-500 disabled:opacity-40 transition"
              >
                {adminResetMutation.isPending ? <Spinner /> : 'Execute Admin Reset'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
