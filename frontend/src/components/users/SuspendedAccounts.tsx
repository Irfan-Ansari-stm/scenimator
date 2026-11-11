'use client';

import React, { useState } from 'react';
import { 
  UserX, Search, ShieldAlert, Clock, RefreshCw, CheckCircle2, 
  Calendar, AlertTriangle, FileText, Check, ArrowRight, UserCheck, Shield
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import { Badge, Modal, Spinner, errMsg } from '@/components/ui';
import type { SuspendedStats, SuspendedUserItem } from '@/lib/types';

export function SuspendedAccounts() {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const limit = 15;

  // Modals state
  const [selectedUser, setSelectedUser] = useState<SuspendedUserItem | null>(null);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [restorationNotes, setRestorationNotes] = useState('');

  // 1. Fetch Stats
  const { data: stats } = useQuery<SuspendedStats>({
    queryKey: ['users', 'suspended', 'stats'],
    queryFn: () => api.users.suspendedStats(),
  });

  // 2. Fetch Suspended Users List
  const { data: suspendedData, isLoading: listLoading } = useQuery<{ users: SuspendedUserItem[]; total: number; page: number; totalPages: number }>({
    queryKey: ['users', 'suspended', 'list', search, page],
    queryFn: () => api.users.listSuspended({
      search: search || undefined,
      page,
      limit,
    }),
  });

  // 3. Fetch History for Selected User
  const { data: userHistory, isLoading: historyLoading } = useQuery<any[]>({
    queryKey: ['users', 'suspended', 'history', selectedUser?.id],
    queryFn: () => (selectedUser ? api.users.suspensionHistory(selectedUser.id) : Promise.resolve([])),
    enabled: Boolean(selectedUser && historyModalOpen),
  });

  // Restore User Mutation
  const restoreMutation = useMutation({
    mutationFn: () => {
      if (!selectedUser) throw new Error('No user selected');
      return api.users.restore(selectedUser.id, restorationNotes.trim() ? { restorationNotes: restorationNotes.trim() } : undefined);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users', 'suspended'] });
      qc.invalidateQueries({ queryKey: ['users', 'directory'] });
      qc.invalidateQueries({ queryKey: ['users', 'stats'] });
      toast.success(`Account for ${selectedUser?.displayName || selectedUser?.email} has been restored to active status.`);
      setRestoreModalOpen(false);
      setSelectedUser(null);
      setRestorationNotes('');
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  return (
    <div className="space-y-6">
      {/* 1. METRICS ROW */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-4">
          <div className="flex items-center justify-between text-rose-300 text-xs font-medium">
            <span>Suspended Accounts</span>
            <UserX className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-300 tracking-tight">
            {stats?.totalSuspended ?? stats?.total_suspended ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-rose-400/70">Blocked from platform login</div>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <div className="flex items-center justify-between text-amber-300 text-xs font-medium">
            <span>Suspended (Last 30d)</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300 tracking-tight">
            {stats?.suspendedLast30Days ?? stats?.recent_30d ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-amber-400/70">Recent security enforcements</div>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400 text-xs font-medium">
            <span>Temporary Holds</span>
            <Calendar className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.temporarySuspensions ?? stats?.temporary_suspensions ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">With scheduled auto-expiration</div>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400 text-xs font-medium">
            <span>Indefinite / Permanent</span>
            <ShieldAlert className="h-4 w-4 text-mist-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white tracking-tight">
            {stats?.permanentBans ?? stats?.permanent_suspensions ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-mist-500">Requires manual admin restore</div>
        </div>
      </div>

      {/* 2. SEARCH BAR */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-mist-500" />
          <input
            type="text"
            placeholder="Search suspended users..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-ink-700 bg-ink-900/90 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
          />
        </div>
      </div>

      {/* 3. SUSPENDED USERS TABLE */}
      <div className="overflow-hidden rounded-xl border border-ink-800 bg-ink-900/40">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 bg-ink-900/80 text-mist-400 font-medium">
              <tr>
                <th className="px-4 py-3">Suspended User</th>
                <th className="px-4 py-3">Enforcement Reason</th>
                <th className="px-4 py-3">Suspended By</th>
                <th className="px-4 py-3">Date Suspended</th>
                <th className="px-4 py-3">Term / Expiration</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-mist-200">
              {listLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-mist-400">
                    <Spinner className="mx-auto mb-2" />
                    Loading suspended accounts...
                  </td>
                </tr>
              ) : !suspendedData?.users || suspendedData.users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-mist-400">
                    <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-emerald-400/60" />
                    <p className="font-medium text-mist-300">No suspended accounts</p>
                    <p className="text-[11px] text-mist-500 mt-0.5">
                      All platform user accounts are currently active with zero disciplinary locks.
                    </p>
                  </td>
                </tr>
              ) : (
                suspendedData.users.map((item) => {
                  const isPermanent = !item.suspension_expires_at;
                  return (
                    <tr key={item.id} className="hover:bg-ink-850/40 transition">
                      {/* User */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-rose-500/20 text-rose-300 flex items-center justify-center font-bold text-xs">
                            {item.displayName?.charAt(0).toUpperCase() || 'U'}
                          </div>
                          <div>
                            <span className="font-semibold text-white block">{item.displayName}</span>
                            <span className="text-[10px] text-mist-500 block truncate max-w-[180px]">{item.email}</span>
                          </div>
                        </div>
                      </td>

                      {/* Reason */}
                      <td className="px-4 py-3">
                        <div>
                          <span className="font-medium text-rose-300 block">{item.suspension_reason || 'Policy violation'}</span>
                          {item.suspension_admin_notes && (
                            <span className="text-[10px] text-mist-500 block truncate max-w-[200px]">
                              Note: {item.suspension_admin_notes}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Suspended By */}
                      <td className="px-4 py-3 text-mist-300">
                        <span>{item.suspended_by_name || 'Super Administrator'}</span>
                      </td>

                      {/* Date */}
                      <td className="px-4 py-3 text-mist-400">
                        {item.suspended_at ? fmtDateTime(item.suspended_at) : 'N/A'}
                      </td>

                      {/* Expiration */}
                      <td className="px-4 py-3">
                        {isPermanent ? (
                          <Badge tone="bad">Indefinite Ban</Badge>
                        ) : (
                          <div>
                            <Badge tone="warn">Temporary</Badge>
                            <span className="text-[10px] text-mist-500 block mt-0.5">
                              Until {fmtDate(item.suspension_expires_at!)}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setSelectedUser(item);
                              setHistoryModalOpen(true);
                            }}
                            title="View suspension history log"
                            className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-200 transition"
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedUser(item);
                              setRestoreModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 px-2 py-1 text-[11px] font-medium transition"
                          >
                            <UserCheck className="h-3 w-3" />
                            Restore Account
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

        {/* Pagination */}
        {suspendedData && suspendedData.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-ink-800 px-4 py-2.5 text-xs text-mist-400 bg-ink-900/60">
            <span>
              Showing {(page - 1) * limit + 1} to {Math.min(page * limit, suspendedData.total)} of {suspendedData.total}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded px-2.5 py-1 text-xs hover:bg-ink-800 disabled:opacity-30"
              >
                Previous
              </button>
              <span className="px-2 font-mono text-mist-200">{page} / {suspendedData.totalPages}</span>
              <button
                disabled={page >= suspendedData.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded px-2.5 py-1 text-xs hover:bg-ink-800 disabled:opacity-30"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. RESTORE ACCOUNT MODAL */}
      <Modal open={restoreModalOpen} onClose={() => setRestoreModalOpen(false)} title="Restore User Account">
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Reactivate {selectedUser?.displayName} ({selectedUser?.email})</p>
              <p className="text-[11px] text-emerald-400/80 mt-0.5">
                Restoring this account will set their status back to Active and permit signing in.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-mist-200 mb-1">
              Restoration Audit Notes (Optional)
            </label>
            <textarea
              rows={3}
              value={restorationNotes}
              onChange={(e) => setRestorationNotes(e.target.value)}
              placeholder="e.g. Cleared investigation; user agreed to updated terms of service."
              className="w-full rounded-lg border border-ink-700 bg-ink-900 p-2.5 text-xs text-mist-100 placeholder-mist-500 focus:border-brand-500 outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setRestoreModalOpen(false)}
              className="btn-ghost text-xs"
            >
              Cancel
            </button>
            <button
              onClick={() => restoreMutation.mutate()}
              disabled={restoreMutation.isPending}
              className="btn-primary text-xs flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500"
            >
              {restoreMutation.isPending ? <Spinner className="h-3 w-3" /> : <UserCheck className="h-3.5 w-3.5" />}
              Confirm Account Reactivation
            </button>
          </div>
        </div>
      </Modal>

      {/* 5. SUSPENSION HISTORY MODAL */}
      <Modal open={historyModalOpen} onClose={() => setHistoryModalOpen(false)} title="Account Suspension Audit History">
        <div className="space-y-4">
          <div className="text-xs text-mist-400">
            Historical disciplinary enforcements for <span className="font-semibold text-mist-200">{selectedUser?.email}</span>.
          </div>

          <div className="max-h-72 overflow-y-auto space-y-2">
            {historyLoading ? (
              <div className="py-8 text-center text-xs text-mist-400">
                <Spinner className="mx-auto mb-2" />
                Loading audit trail...
              </div>
            ) : (!userHistory || (Array.isArray(userHistory) ? userHistory.length === 0 : (userHistory as any).history?.length === 0)) ? (
              <div className="py-6 text-center text-xs text-mist-500">
                No past suspension records found for this account.
              </div>
            ) : (
              (Array.isArray(userHistory) ? userHistory : (userHistory as any).history || []).map((h: any) => (
                <div key={h.id} className="rounded-lg border border-ink-800 bg-ink-950 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-rose-300">{h.reason}</span>
                    <Badge tone={h.is_active ? 'bad' : 'neutral'}>
                      {h.is_active ? 'Active Suspension' : 'Restored'}
                    </Badge>
                  </div>
                  {h.admin_notes && (
                    <div className="text-[11px] text-mist-400 italic">"{h.admin_notes}"</div>
                  )}
                  <div className="flex items-center justify-between text-[10px] text-mist-500 pt-1 border-t border-ink-850">
                    <span>Enforced: {fmtDateTime(h.created_at)}</span>
                    {h.restored_at && (
                      <span className="text-emerald-400">Restored: {fmtDateTime(h.restored_at)}</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex justify-end pt-2 border-t border-ink-800">
            <button
              onClick={() => setHistoryModalOpen(false)}
              className="btn-ghost text-xs"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
