'use client';

import React, { useState } from 'react';
import { 
  Key, ShieldCheck, Monitor, Smartphone, Tablet, Globe, 
  RefreshCw, Search, Filter, Trash2, AlertCircle, Clock, 
  CheckCircle2, AlertTriangle, Users, Lock, X
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, Spinner, PageLoader, Badge, Empty } from '@/components/ui';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import type { UserSessionItem, SessionStats } from '@/lib/types';

export function ActiveSessions() {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked' | 'expired'>('active');
  const [page, setPage] = useState(1);
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [revokeAllUserId, setRevokeAllUserId] = useState<{ id: string; name: string } | null>(null);

  // Queries
  const statsQuery = useQuery<SessionStats>({
    queryKey: ['sessions', 'stats'],
    queryFn: () => api.users.sessionStats(),
  });

  const sessionsQuery = useQuery({
    queryKey: ['sessions', 'list', { search, status: statusFilter, page }],
    queryFn: () => api.users.listSessions({
      search: search.trim() || undefined,
      status: statusFilter,
      page,
      limit: 20,
    }),
  });

  const stats = statsQuery.data;
  const sessionData = sessionsQuery.data;
  const sessions = sessionData?.sessions || [];

  // Mutations
  const revokeSingleMutation = useMutation({
    mutationFn: (id: string) => api.users.revokeSession(id),
    onSuccess: (data) => {
      toast.success(data.message || 'Session revoked.');
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to revoke session.'),
  });

  const revokeAllMutation = useMutation({
    mutationFn: (userId: string) => api.users.revokeAllSessions(userId),
    onSuccess: (data: any) => {
      toast.success(data?.message || `Revoked ${data?.count ?? ''} sessions`);
      setRevokeAllUserId(null);
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to revoke user sessions.'),
  });

  const bulkRevokeMutation = useMutation({
    mutationFn: () => api.users.bulkRevokeSessions(selectedSessionIds),
    onSuccess: (res) => {
      toast.success(`Successfully revoked ${res.revokedCount} sessions.`);
      setSelectedSessionIds([]);
      qc.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Bulk revocation failed.'),
  });

  const toggleSelectAll = () => {
    if (selectedSessionIds.length === sessions.length) {
      setSelectedSessionIds([]);
    } else {
      setSelectedSessionIds(sessions.filter((s) => s.isActive).map((s) => s.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedSessionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const getDeviceIcon = (device: string) => {
    if (device === 'Mobile') return <Smartphone className="h-4 w-4 text-brand-400" />;
    if (device === 'Tablet') return <Tablet className="h-4 w-4 text-purple-400" />;
    return <Monitor className="h-4 w-4 text-mist-400" />;
  };

  return (
    <div className="space-y-6">
      {/* 1. SESSION METRIC CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Total Active Sessions</span>
            <Lock className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400">
            {stats?.totalActive ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">Live authenticated JWT tokens</p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Unique Active Users</span>
            <Users className="h-4 w-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-brand-400">
            {stats?.uniqueActiveUsers ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">Distinct user accounts online</p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">New Sessions (24h)</span>
            <Clock className="h-4 w-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {stats?.recentlyCreated ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">Logins in past 24 hours</p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Expiring Soon</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-400">
            {stats?.expiringSoon ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">Expiring within 24 hours</p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Revoked Sessions</span>
            <Trash2 className="h-4 w-4 text-mist-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-mist-400">
            {stats?.revokedSessions ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">Explicitly terminated</p>
        </div>
      </div>

      {/* 2. TOOLBAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-ink-800 bg-ink-900/60 p-4">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-mist-500" />
          <input
            type="text"
            placeholder="Search by user email, name, or IP address..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="field !pl-10 !py-2 text-xs w-full bg-ink-950/80"
          />
        </div>

        {/* Filter & Actions */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-mist-400">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as any);
                setPage(1);
              }}
              className="rounded-lg border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-mist-200 outline-none"
            >
              <option value="active">Active Sessions Only</option>
              <option value="revoked">Revoked Sessions</option>
              <option value="expired">Expired Sessions</option>
              <option value="all">All Sessions History</option>
            </select>
          </div>

          <button
            onClick={() => sessionsQuery.refetch()}
            disabled={sessionsQuery.isRefetching}
            className="btn-ghost !px-3 !py-2 text-xs flex items-center gap-1.5"
            title="Refresh sessions"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', sessionsQuery.isRefetching && 'animate-spin')} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 3. BULK REVOKE BAR */}
      {selectedSessionIds.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          <span className="font-semibold">{selectedSessionIds.length} session(s) selected</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (confirm(`Revoke ${selectedSessionIds.length} selected sessions immediately?`)) {
                  bulkRevokeMutation.mutate();
                }
              }}
              disabled={bulkRevokeMutation.isPending}
              className="btn-danger !py-1 !px-3 text-xs"
            >
              {bulkRevokeMutation.isPending && <Spinner />}
              Revoke Selected Sessions
            </button>
            <button
              onClick={() => setSelectedSessionIds([])}
              className="btn-ghost !py-1 !px-2.5 text-xs"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* 4. SESSIONS TABLE */}
      {sessionsQuery.isLoading ? (
        <PageLoader />
      ) : sessions.length === 0 ? (
        <Empty
          title="No active sessions found"
          body="There are currently no active user sessions matching your search or filter."
        />
      ) : (
        <div className="panel overflow-hidden border border-ink-800 bg-ink-900/60 rounded-2xl shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-ink-800 bg-ink-950/80 text-mist-400 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-4 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={selectedSessionIds.length > 0 && selectedSessionIds.length === sessions.filter((s) => s.isActive).length}
                      onChange={toggleSelectAll}
                      className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                    />
                  </th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Session Reference</th>
                  <th className="py-3 px-4">Device / Client</th>
                  <th className="py-3 px-4">IP Address</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Login Timestamp</th>
                  <th className="py-3 px-4">Last Activity</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 text-mist-300">
                {sessions.map((s) => {
                  const isSelected = selectedSessionIds.includes(s.id);
                  return (
                    <tr
                      key={s.id}
                      className={cn(
                        'hover:bg-ink-800/40 transition-colors',
                        isSelected && 'bg-rose-500/5'
                      )}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!s.isActive}
                          onChange={() => toggleSelect(s.id)}
                          className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0 disabled:opacity-20"
                        />
                      </td>

                      {/* User details */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink-800 font-bold text-xs uppercase text-mist-200">
                            {s.userAvatar ? (
                              <img src={s.userAvatar} alt="" className="h-full w-full rounded-full object-cover" />
                            ) : (
                              s.userName.charAt(0) || s.userEmail.charAt(0)
                            )}
                          </div>
                          <div>
                            <span className="font-semibold text-white block">{s.userName}</span>
                            <span className="text-[11px] text-mist-500 font-mono">{s.userEmail}</span>
                          </div>
                        </div>
                      </td>

                      {/* Safe Session ID */}
                      <td className="py-3 px-4 font-mono text-[11px] text-brand-300">
                        {s.safeSessionRef}
                      </td>

                      {/* Device / Client */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {getDeviceIcon(s.deviceType)}
                          <div>
                            <span className="text-white font-medium">{s.browser}</span>
                            <span className="text-[11px] text-mist-500 block">{s.os} · {s.deviceType}</span>
                          </div>
                        </div>
                      </td>

                      {/* IP Address */}
                      <td className="py-3 px-4 font-mono text-[11px] text-mist-300">
                        {s.ipAddress}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <Badge
                          tone={
                            s.status === 'active'
                              ? 'ok'
                              : s.status === 'revoked'
                              ? 'bad'
                              : 'neutral'
                          }
                          className="capitalize text-[10px]"
                        >
                          {s.status}
                        </Badge>
                      </td>

                      {/* Login Timestamp */}
                      <td className="py-3 px-4 font-mono text-[11px] text-mist-400">
                        {fmtDateTime(s.createdAt)}
                      </td>

                      {/* Last Activity */}
                      <td className="py-3 px-4 font-mono text-[11px] text-mist-400">
                        {fmtDateTime(s.lastUsedAt)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {s.isActive ? (
                            <>
                              <button
                                onClick={() => {
                                  if (confirm(`Revoke this session (${s.safeSessionRef}) immediately?`)) {
                                    revokeSingleMutation.mutate(s.id);
                                  }
                                }}
                                disabled={revokeSingleMutation.isPending}
                                className="btn-ghost !py-1 !px-2 text-[11px] text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                                title="Terminate this session"
                              >
                                Revoke
                              </button>

                              <button
                                onClick={() => setRevokeAllUserId({ id: s.userId, name: s.userName })}
                                className="btn-ghost !py-1 !px-2 text-[11px] text-amber-400 hover:bg-amber-500/10 hover:text-amber-300"
                                title="Revoke all sessions for this user"
                              >
                                Revoke All
                              </button>
                            </>
                          ) : (
                            <span className="text-mist-600 text-[11px] italic">Terminated</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination bar */}
          <div className="flex items-center justify-between border-t border-ink-800/80 bg-ink-950/60 px-4 py-3 text-xs text-mist-400">
            <span>
              Showing {(page - 1) * 20 + 1}–{Math.min(page * 20, sessionData?.total || 0)} of {sessionData?.total || 0} sessions
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="btn-ghost !py-1 !px-2.5 text-xs disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono text-mist-300 px-2">Page {page} of {sessionData?.totalPages || 1}</span>
              <button
                onClick={() => setPage((p) => Math.min(sessionData?.totalPages || 1, p + 1))}
                disabled={page >= (sessionData?.totalPages || 1)}
                className="btn-ghost !py-1 !px-2.5 text-xs disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM REVOKE ALL FOR USER MODAL */}
      {revokeAllUserId && (
        <Modal
          open
          onClose={() => setRevokeAllUserId(null)}
          title={`Revoke All Sessions for ${revokeAllUserId.name}`}
        >
          <div className="space-y-4 text-xs text-mist-300">
            <p>
              This will immediately revoke <strong>all active sessions and refresh tokens</strong> for{' '}
              <span className="text-white font-semibold">{revokeAllUserId.name}</span>. The user will be required to authenticate again.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setRevokeAllUserId(null)} className="btn-ghost text-xs">
                Cancel
              </button>
              <button
                onClick={() => revokeAllMutation.mutate(revokeAllUserId.id)}
                disabled={revokeAllMutation.isPending}
                className="btn-danger text-xs flex items-center gap-1.5"
              >
                {revokeAllMutation.isPending && <Spinner />}
                Revoke All Sessions
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

