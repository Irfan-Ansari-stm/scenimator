'use client';

import React, { useState } from 'react';
import {
  ShieldAlert, ShieldCheck, Download, Search, Filter, RefreshCw,
  Clock, AlertTriangle, Key, Lock, Eye, CheckCircle2, XCircle, FileText, Calendar
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, PageLoader, Spinner, errMsg } from '@/components/ui';
import { fmtDateTime, cn } from '@/lib/utils';
import type { SecurityAuditLogItem, SecurityAuditSummary } from '@/lib/types';

export function SecurityAuditTrail() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [resultFilter, setResultFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedLog, setSelectedLog] = useState<SecurityAuditLogItem | null>(null);
  const [exporting, setExporting] = useState(false);

  // Queries
  const summaryQuery = useQuery<SecurityAuditSummary>({
    queryKey: ['security', 'auditSummary'],
    queryFn: () => api.security.auditSummary(),
    refetchInterval: 30_000,
  });

  const logsQuery = useQuery({
    queryKey: ['security', 'auditLogs', { page, search, category, severity, resultFilter, startDate, endDate }],
    queryFn: () =>
      api.security.listAuditLogs({
        page,
        limit: 25,
        search: search.trim() || undefined,
        category: category !== 'all' ? category : undefined,
        severity: severity !== 'all' ? severity : undefined,
        result: resultFilter !== 'all' ? resultFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
  });

  const summary = summaryQuery.data;
  const logs = logsQuery.data?.logs || [];
  const total = logsQuery.data?.total || 0;
  const totalPages = logsQuery.data?.totalPages || 1;

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const url = `/api/security/audit-logs/export?${new URLSearchParams({
        category: category !== 'all' ? category : '',
        severity: severity !== 'all' ? severity : '',
        startDate: startDate || '',
        endDate: endDate || '',
      }).toString()}`;
      window.open(url, '_blank');
      toast.success('Security audit log CSV export started.');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. REAL-TIME METRICS DASHBOARD */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Events</span>
            <ShieldCheck className="h-4 w-4 text-brand-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white font-mono">{summary?.totalEvents ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Append-only audit trail</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Events Today</span>
            <Calendar className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sky-300 font-mono">{summary?.eventsToday ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Recorded since 00:00 UTC</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Failed Logins</span>
            <Lock className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-400 font-mono">{summary?.loginFailed ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Anomalies & invalid creds</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Alerts</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-300 font-mono">{summary?.activeAlerts ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">Security anomalies</p>
        </div>

        <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4">
          <div className="flex items-center justify-between text-mist-400">
            <span className="text-xs font-semibold uppercase tracking-wider">MFA / Key Events</span>
            <Key className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400 font-mono">{summary?.mfaChanges ?? '...'}</div>
          <p className="mt-1 text-[11px] text-mist-500">MFA & password changes</p>
        </div>
      </div>

      {/* 2. SEARCH & FILTER CONTROLS */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {/* Search Bar */}
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by action, email, IP..."
              className="w-full rounded-lg border border-ink-800 bg-ink-900/60 pl-8 pr-3 py-1.5 text-xs text-white placeholder-mist-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          {/* Category Filter */}
          <select
            value={category}
            onChange={(e) => { setCategory(e.target.value); setPage(1); }}
            className="rounded-lg border border-ink-800 bg-ink-900/60 px-2.5 py-1.5 text-xs text-mist-300 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="authentication">Authentication</option>
            <option value="session">Session Management</option>
            <option value="mfa">Multi-Factor (MFA)</option>
            <option value="authorization">Authorization (RBAC)</option>
            <option value="administration">Administration</option>
            <option value="developer">Developer & APIs</option>
            <option value="data_governance">Data Governance</option>
          </select>

          {/* Severity Filter */}
          <select
            value={severity}
            onChange={(e) => { setSeverity(e.target.value); setPage(1); }}
            className="rounded-lg border border-ink-800 bg-ink-900/60 px-2.5 py-1.5 text-xs text-mist-300 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="info">Informational</option>
          </select>

          {/* Result Filter */}
          <select
            value={resultFilter}
            onChange={(e) => { setResultFilter(e.target.value); setPage(1); }}
            className="rounded-lg border border-ink-800 bg-ink-900/60 px-2.5 py-1.5 text-xs text-mist-300 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Outcomes</option>
            <option value="success">Success</option>
            <option value="failure">Failure / Denied</option>
          </select>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => logsQuery.refetch()}
            className="flex items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-1.5 text-xs text-mist-300 hover:text-white transition"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', logsQuery.isFetching && 'animate-spin')} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleExportCsv}
            disabled={exporting}
            className="flex items-center gap-1.5 rounded-lg bg-brand-500/15 border border-brand-500/30 px-3 py-1.5 text-xs font-semibold text-brand-300 hover:bg-brand-500/25 transition shadow-sm"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 3. AUDIT LOGS DATA TABLE */}
      <div className="rounded-xl border border-ink-800 bg-ink-950 overflow-hidden shadow-sm">
        {logsQuery.isLoading ? (
          <div className="p-12"><PageLoader /></div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-mist-500 mb-2" />
            <h3 className="text-sm font-semibold text-white">No audit records found</h3>
            <p className="text-xs text-mist-500 mt-1">Try resetting the category or search filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-mist-300">
              <thead className="border-b border-ink-800 bg-ink-900/50 text-[11px] font-semibold uppercase text-mist-400">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-3 py-3">Actor</th>
                  <th className="px-3 py-3">Action / Event</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Target</th>
                  <th className="px-3 py-3">IP Address</th>
                  <th className="px-3 py-3">Outcome</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-850">
                {logs.map((log) => {
                  const isFail = log.result === 'failure';
                  return (
                    <tr key={log.id} className="hover:bg-ink-900/40 transition">
                      <td className="px-4 py-3 font-mono text-[11px] text-mist-400 whitespace-nowrap">
                        {fmtDateTime(log.created_at)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="truncate max-w-[150px]">
                          <span className="font-semibold text-white block truncate">{log.actor_email || 'System Operation'}</span>
                          {log.actor_name && <span className="text-[10px] text-mist-500 block truncate">{log.actor_name}</span>}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="font-mono text-brand-300 font-semibold">{log.action}</span>
                      </td>
                      <td className="px-3 py-3 capitalize text-mist-400">
                        {log.category.replace('_', ' ')}
                      </td>
                      <td className="px-3 py-3">
                        {log.target_type ? (
                          <span className="rounded bg-ink-800 px-1.5 py-0.5 text-[10px] font-mono text-mist-300">
                            {log.target_type}
                          </span>
                        ) : (
                          <span className="text-mist-600">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-mist-400">
                        {log.ip_address || '—'}
                      </td>
                      <td className="px-3 py-3">
                        <span className={cn(
                          'inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                          isFail ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'
                        )}>
                          {isFail ? <XCircle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                          {log.result}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="rounded p-1 text-mist-400 hover:text-brand-300 hover:bg-ink-800 transition"
                          title="Inspect Event Payload"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-ink-800 px-4 py-3 text-xs text-mist-400">
            <span>Showing page {page} of {totalPages} ({total} total records)</span>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-ink-800 bg-ink-900 px-2.5 py-1 text-mist-300 hover:bg-ink-800 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-ink-800 bg-ink-900 px-2.5 py-1 text-mist-300 hover:bg-ink-800 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. EVENT DETAILS MODAL */}
      {selectedLog && (
        <Modal
          open={Boolean(selectedLog)}
          onClose={() => setSelectedLog(null)}
          title={`Audit Event: ${selectedLog.action}`}
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-ink-900/60 border border-ink-800">
              <div>
                <span className="text-mist-500 text-[11px] block">Event ID</span>
                <span className="font-mono text-white text-[11px] break-all">{selectedLog.id}</span>
              </div>
              <div>
                <span className="text-mist-500 text-[11px] block">Timestamp</span>
                <span className="font-mono text-white text-[11px]">{fmtDateTime(selectedLog.created_at)}</span>
              </div>
              <div>
                <span className="text-mist-500 text-[11px] block">Actor</span>
                <span className="font-semibold text-white">{selectedLog.actor_email || 'System User'}</span>
              </div>
              <div>
                <span className="text-mist-500 text-[11px] block">Source IP</span>
                <span className="font-mono text-white">{selectedLog.ip_address || 'Internal loopback'}</span>
              </div>
            </div>

            <div>
              <span className="text-mist-400 font-semibold mb-1 block">Contextual Payload & Metadata</span>
              <pre className="max-h-60 overflow-y-auto rounded-lg border border-ink-800 bg-ink-950 p-3 font-mono text-[11px] text-brand-300">
                {JSON.stringify(selectedLog.metadata || {}, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-1.5 rounded-lg bg-brand-500 text-white font-semibold hover:bg-brand-600 transition"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
