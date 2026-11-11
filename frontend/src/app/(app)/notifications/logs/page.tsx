'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Mail, Radio, RefreshCw, Search, Filter, AlertTriangle,
  CheckCircle2, XCircle, Clock, RotateCcw, Eye, ShieldCheck,
  Activity, ArrowUpRight, Check, Send, AlertOctagon, Terminal
} from 'lucide-react';
import { PageHeader, Badge, Empty, PageLoader, Modal, Field, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtDateTime, timeAgo } from '@/lib/utils';
import { toast } from 'sonner';
import type { EmailDeliveryLog, WebhookDeliveryLog } from '@/lib/types';

export default function DeliveryLogsPage() {
  const qc = useQueryClient();

  // Active top-level subtab: 'email' or 'webhook'
  const [activeTab, setActiveTab] = useState<'email' | 'webhook'>('email');

  // Email filters
  const [emailStatus, setEmailStatus] = useState('all');
  const [emailSearch, setEmailSearch] = useState('');
  const [emailCategory, setEmailCategory] = useState('all');
  const [emailPage, setEmailPage] = useState(0);

  // Webhook filters
  const [webhookStatus, setWebhookStatus] = useState('all');
  const [webhookSearch, setWebhookSearch] = useState('');
  const [webhookEvent, setWebhookEvent] = useState('all');
  const [webhookPage, setWebhookPage] = useState(0);

  const pageSize = 20;

  // Detail modals
  const [emailDetail, setEmailDetail] = useState<EmailDeliveryLog | null>(null);
  const [webhookDetail, setWebhookDetail] = useState<WebhookDeliveryLog | null>(null);

  // 1. Queries for Email Logs
  const { data: emailData, isLoading: emailLoading, refetch: refetchEmail } = useQuery({
    queryKey: ['emailLogs', emailStatus, emailCategory, emailSearch, emailPage],
    queryFn: () =>
      api.deliveryLogs.emailLogs({
        status: emailStatus !== 'all' ? emailStatus : undefined,
        category: emailCategory !== 'all' ? emailCategory : undefined,
        search: emailSearch.trim() || undefined,
        limit: pageSize,
        offset: emailPage * pageSize,
      }),
    enabled: activeTab === 'email',
  });

  const { data: emailStats } = useQuery({
    queryKey: ['emailStats'],
    queryFn: () => api.deliveryLogs.emailStats(),
    enabled: activeTab === 'email',
  });

  // 2. Queries for Webhook Logs
  const { data: webhookData, isLoading: webhookLoading, refetch: refetchWebhook } = useQuery({
    queryKey: ['webhookLogs', webhookStatus, webhookEvent, webhookSearch, webhookPage],
    queryFn: () =>
      api.deliveryLogs.webhookLogs({
        status: webhookStatus !== 'all' ? webhookStatus : undefined,
        eventType: webhookEvent !== 'all' ? webhookEvent : undefined,
        search: webhookSearch.trim() || undefined,
        limit: pageSize,
        offset: webhookPage * pageSize,
      }),
    enabled: activeTab === 'webhook',
  });

  const { data: webhookStats } = useQuery({
    queryKey: ['webhookStats'],
    queryFn: () => api.deliveryLogs.webhookStats(),
    enabled: activeTab === 'webhook',
  });

  // Mutations
  const retryEmailMut = useMutation({
    mutationFn: (id: string) => api.deliveryLogs.retryEmail(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['emailLogs'] });
      qc.invalidateQueries({ queryKey: ['emailStats'] });
      toast.success('Email redelivery triggered successfully');
      if (emailDetail) setEmailDetail(null);
    },
    onError: (err: any) => toast.error(err.message || 'Retry failed'),
  });

  const retryWebhookMut = useMutation({
    mutationFn: (id: string) => api.deliveryLogs.retryWebhook(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['webhookLogs'] });
      qc.invalidateQueries({ queryKey: ['webhookStats'] });
      toast.success('Webhook delivery retried successfully');
      if (webhookDetail) setWebhookDetail(null);
    },
    onError: (err: any) => toast.error(err.message || 'Webhook retry failed'),
  });

  const emailLogs = emailData?.logs || [];
  const emailTotal = emailData?.total || 0;

  const webhookLogs = webhookData?.logs || [];
  const webhookTotal = webhookData?.total || 0;

  const getEmailStatusBadge = (st: string) => {
    switch (st) {
      case 'delivered':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Delivered</span>;
      case 'sent':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">Sent</span>;
      case 'bounced':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">Bounced</span>;
      case 'failed':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">Failed</span>;
      case 'opened':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-brand-500/20 text-brand-300 border border-brand-500/30">Opened</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-ink-800 text-mist-400 capitalize">{st}</span>;
    }
  };

  const getWebhookStatusBadge = (st: string) => {
    switch (st) {
      case 'delivered':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">200 OK</span>;
      case 'retrying':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">Retrying</span>;
      case 'failed':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">Failed</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-ink-800 text-mist-400 capitalize">{st}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Email & Webhook Logs"
        sub="Monitor outgoing notification delivery, inspect transmission headers, audit provider events, and retry failures."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (activeTab === 'email') refetchEmail();
                else refetchWebhook();
              }}
              className="btn-ghost p-2 text-mist-400 hover:text-mist-100"
              title="Refresh logs"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {/* Primary Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-ink-800 pb-2">
        <button
          onClick={() => setActiveTab('email')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
            activeTab === 'email'
              ? 'bg-brand-500 text-white shadow'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-850'
          }`}
        >
          <Mail className="h-4 w-4" />
          <span>Email Deliveries</span>
          {emailStats?.total_emails !== undefined && (
            <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-ink-950/40 text-[10px]">
              {emailStats.total_emails}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('webhook')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition ${
            activeTab === 'webhook'
              ? 'bg-brand-500 text-white shadow'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-850'
          }`}
        >
          <Radio className="h-4 w-4" />
          <span>Webhook Dispatcher</span>
          {webhookStats?.total_deliveries !== undefined && (
            <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-ink-950/40 text-[10px]">
              {webhookStats.total_deliveries}
            </span>
          )}
        </button>
      </div>

      {/* =====================================================================
          EMAIL LOGS SECTION
         ===================================================================== */}
      {activeTab === 'email' && (
        <div className="space-y-4">
          {/* Email KPI Analytics Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <div className="panel p-3">
              <span className="text-[11px] font-medium text-mist-400 uppercase tracking-wider">Total Sent</span>
              <p className="mt-1 text-2xl font-bold text-mist-100">{emailStats?.total_emails ?? 0}</p>
            </div>
            <div className="panel p-3 border-l-2 border-l-emerald-500">
              <span className="text-[11px] font-medium text-emerald-400 uppercase tracking-wider">Delivered</span>
              <p className="mt-1 text-2xl font-bold text-emerald-400">{emailStats?.delivered ?? 0}</p>
            </div>
            <div className="panel p-3 border-l-2 border-l-brand-500">
              <span className="text-[11px] font-medium text-brand-300 uppercase tracking-wider">Opened</span>
              <p className="mt-1 text-2xl font-bold text-mist-100">{emailStats?.opened ?? 0}</p>
            </div>
            <div className="panel p-3 border-l-2 border-l-amber-500">
              <span className="text-[11px] font-medium text-amber-400 uppercase tracking-wider">Bounced</span>
              <p className="mt-1 text-2xl font-bold text-amber-400">{emailStats?.bounced ?? 0}</p>
            </div>
            <div className="panel p-3 border-l-2 border-l-rose-500">
              <span className="text-[11px] font-medium text-rose-400 uppercase tracking-wider">Failed</span>
              <p className="mt-1 text-2xl font-bold text-rose-400">{emailStats?.failed ?? 0}</p>
            </div>
            <div className="panel p-3 bg-gradient-to-br from-brand-950/30 to-ink-900">
              <span className="text-[11px] font-medium text-brand-300 uppercase tracking-wider">Delivery Rate</span>
              <p className="mt-1 text-2xl font-bold text-brand-300">{emailStats?.delivery_rate_pct ?? 100}%</p>
            </div>
          </div>

          {/* Email Filter Toolbar */}
          <div className="panel p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={emailStatus}
                onChange={(e) => {
                  setEmailStatus(e.target.value);
                  setEmailPage(0);
                }}
                className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
              >
                <option value="all">All Delivery Statuses</option>
                <option value="delivered">Delivered</option>
                <option value="sent">Sent</option>
                <option value="bounced">Bounced</option>
                <option value="failed">Failed</option>
                <option value="opened">Opened</option>
              </select>

              <select
                value={emailCategory}
                onChange={(e) => {
                  setEmailCategory(e.target.value);
                  setEmailPage(0);
                }}
                className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
              >
                <option value="all">All Categories</option>
                <option value="render">Render</option>
                <option value="security">Security</option>
                <option value="billing">Billing</option>
                <option value="marketing">Digest / Marketing</option>
              </select>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
              <input
                type="text"
                placeholder="Search recipient or subject..."
                value={emailSearch}
                onChange={(e) => {
                  setEmailSearch(e.target.value);
                  setEmailPage(0);
                }}
                className="field pl-8 py-1.5 text-xs w-full"
              />
            </div>
          </div>

          {/* Email Deliveries Table */}
          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="border-b border-ink-800 bg-ink-950/60 font-semibold text-mist-400">
                  <tr>
                    <th className="px-4 py-3">Recipient & Subject</th>
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Dispatched</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/80">
                  {emailLoading ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center">
                        <Spinner className="mx-auto" />
                      </td>
                    </tr>
                  ) : emailLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-mist-500">
                        No email delivery logs found matching the filter criteria.
                      </td>
                    </tr>
                  ) : (
                    emailLogs.map((log: EmailDeliveryLog) => (
                      <tr key={log.id} className="hover:bg-ink-850/40 transition">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-mist-100">{log.recipient_email}</p>
                          <p className="text-[11px] text-mist-400 truncate max-w-sm">{log.subject}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] uppercase">
                          <span className="px-1.5 py-0.5 rounded bg-ink-950 border border-ink-800">
                            {log.provider}
                          </span>
                        </td>
                        <td className="px-4 py-3 capitalize">{log.category}</td>
                        <td className="px-4 py-3">{getEmailStatusBadge(log.status)}</td>
                        <td className="px-4 py-3 text-mist-400 whitespace-nowrap">
                          {timeAgo(log.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => setEmailDetail(log)}
                              className="btn-ghost p-1.5 text-mist-400 hover:text-mist-100"
                              title="Inspect details"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {(log.status === 'failed' || log.status === 'bounced') && (
                              <button
                                onClick={() => retryEmailMut.mutate(log.id)}
                                disabled={retryEmailMut.isPending}
                                className="btn-ghost p-1.5 text-amber-400 hover:text-amber-300"
                                title="Retry delivery"
                              >
                                <RotateCcw className="h-4 w-4" />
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

            {/* Pagination */}
            {emailTotal > pageSize && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-ink-800 bg-ink-950/40 text-xs text-mist-400">
                <span>
                  Showing {emailPage * pageSize + 1} - {Math.min((emailPage + 1) * pageSize, emailTotal)} of {emailTotal}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={emailPage === 0}
                    onClick={() => setEmailPage((p) => Math.max(0, p - 1))}
                    className="btn-ghost text-xs px-2.5 py-1 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    disabled={(emailPage + 1) * pageSize >= emailTotal}
                    onClick={() => setEmailPage((p) => p + 1)}
                    className="btn-ghost text-xs px-2.5 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          WEBHOOK LOGS SECTION
         ===================================================================== */}
      {activeTab === 'webhook' && (
        <div className="space-y-4">
          {/* Webhook KPI Analytics Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="panel p-3">
              <span className="text-[11px] font-medium text-mist-400 uppercase tracking-wider">Total Dispatches</span>
              <p className="mt-1 text-2xl font-bold text-mist-100">{webhookStats?.total_deliveries ?? 0}</p>
            </div>
            <div className="panel p-3 border-l-2 border-l-emerald-500">
              <span className="text-[11px] font-medium text-emerald-400 uppercase tracking-wider">200 OK</span>
              <p className="mt-1 text-2xl font-bold text-emerald-400">{webhookStats?.delivered ?? 0}</p>
            </div>
            <div className="panel p-3 border-l-2 border-l-rose-500">
              <span className="text-[11px] font-medium text-rose-400 uppercase tracking-wider">Failed (4xx/5xx)</span>
              <p className="mt-1 text-2xl font-bold text-rose-400">{webhookStats?.failed ?? 0}</p>
            </div>
            <div className="panel p-3 border-l-2 border-l-cyan-500">
              <span className="text-[11px] font-medium text-cyan-400 uppercase tracking-wider">Avg Latency</span>
              <p className="mt-1 text-2xl font-bold text-mist-100">{webhookStats?.avg_duration_ms ?? 0} ms</p>
            </div>
            <div className="panel p-3 bg-gradient-to-br from-brand-950/30 to-ink-900">
              <span className="text-[11px] font-medium text-brand-300 uppercase tracking-wider">Success Rate</span>
              <p className="mt-1 text-2xl font-bold text-brand-300">{webhookStats?.success_rate_pct ?? 100}%</p>
            </div>
          </div>

          {/* Webhook Filter Toolbar */}
          <div className="panel p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={webhookStatus}
                onChange={(e) => {
                  setWebhookStatus(e.target.value);
                  setWebhookPage(0);
                }}
                className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
              >
                <option value="all">All Webhook Statuses</option>
                <option value="delivered">Delivered (200 OK)</option>
                <option value="failed">Failed</option>
                <option value="retrying">Retrying</option>
              </select>

              <select
                value={webhookEvent}
                onChange={(e) => {
                  setWebhookEvent(e.target.value);
                  setWebhookPage(0);
                }}
                className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
              >
                <option value="all">All Event Types</option>
                <option value="render.completed">render.completed</option>
                <option value="ai.generation.completed">ai.generation.completed</option>
                <option value="project.shared">project.shared</option>
                <option value="security.suspicious_login">security.suspicious_login</option>
              </select>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
              <input
                type="text"
                placeholder="Search endpoint URL or event..."
                value={webhookSearch}
                onChange={(e) => {
                  setWebhookSearch(e.target.value);
                  setWebhookPage(0);
                }}
                className="field pl-8 py-1.5 text-xs w-full"
              />
            </div>
          </div>

          {/* Webhook Deliveries Table */}
          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-mist-300">
                <thead className="border-b border-ink-800 bg-ink-950/60 font-semibold text-mist-400">
                  <tr>
                    <th className="px-4 py-3">Event & Destination Endpoint</th>
                    <th className="px-4 py-3">HTTP Status</th>
                    <th className="px-4 py-3">Latency</th>
                    <th className="px-4 py-3">Attempt</th>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-800/80">
                  {webhookLoading ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center">
                        <Spinner className="mx-auto" />
                      </td>
                    </tr>
                  ) : webhookLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-mist-500">
                        No webhook deliveries found matching the filter criteria.
                      </td>
                    </tr>
                  ) : (
                    webhookLogs.map((log: WebhookDeliveryLog) => (
                      <tr key={log.id} className="hover:bg-ink-850/40 transition">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-mist-100 font-mono text-[11px] text-brand-300">
                            {log.event_type}
                          </p>
                          <p className="text-[11px] text-mist-400 truncate max-w-md font-mono mt-0.5">
                            {log.endpoint_url}
                          </p>
                        </td>
                        <td className="px-4 py-3">{getWebhookStatusBadge(log.status)}</td>
                        <td className="px-4 py-3 text-mist-300 font-mono">
                          {log.duration_ms !== null ? `${log.duration_ms}ms` : '—'}
                        </td>
                        <td className="px-4 py-3 text-mist-400">#{log.delivery_attempt || 1}</td>
                        <td className="px-4 py-3 text-mist-400 whitespace-nowrap">
                          {timeAgo(log.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => setWebhookDetail(log)}
                              className="btn-ghost p-1.5 text-mist-400 hover:text-mist-100"
                              title="Inspect payload & headers"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {(log.status === 'failed' || log.status === 'retrying') && (
                              <button
                                onClick={() => retryWebhookMut.mutate(log.id)}
                                disabled={retryWebhookMut.isPending}
                                className="btn-ghost p-1.5 text-amber-400 hover:text-amber-300"
                                title="Retry delivery"
                              >
                                <RotateCcw className="h-4 w-4" />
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

            {/* Pagination */}
            {webhookTotal > pageSize && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-ink-800 bg-ink-950/40 text-xs text-mist-400">
                <span>
                  Showing {webhookPage * pageSize + 1} - {Math.min((webhookPage + 1) * pageSize, webhookTotal)} of {webhookTotal}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={webhookPage === 0}
                    onClick={() => setWebhookPage((p) => Math.max(0, p - 1))}
                    className="btn-ghost text-xs px-2.5 py-1 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    disabled={(webhookPage + 1) * pageSize >= webhookTotal}
                    onClick={() => setWebhookPage((p) => p + 1)}
                    className="btn-ghost text-xs px-2.5 py-1 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          EMAIL DETAIL INSPECTION MODAL
         ===================================================================== */}
      {emailDetail && (
        <Modal
          open={Boolean(emailDetail)}
          onClose={() => setEmailDetail(null)}
          title="Email Delivery Log Inspection"
          wide
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg bg-ink-950 border border-ink-800">
              <div>
                <span className="text-[10px] font-mono text-mist-500 uppercase">{emailDetail.id}</span>
                <h4 className="text-sm font-semibold text-mist-100">{emailDetail.subject}</h4>
                <p className="text-xs text-mist-400 mt-0.5">Recipient: {emailDetail.recipient_email}</p>
              </div>
              <div>{getEmailStatusBadge(emailDetail.status)}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">Provider</span>
                <span className="font-mono font-semibold uppercase text-mist-200">{emailDetail.provider}</span>
              </div>
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">Message ID</span>
                <span className="font-mono text-[11px] text-mist-300 truncate block">
                  {emailDetail.provider_message_id || 'N/A'}
                </span>
              </div>
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">Retry Count</span>
                <span className="font-semibold text-mist-200">
                  {emailDetail.retry_count} / {emailDetail.max_retries}
                </span>
              </div>
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">Dispatched At</span>
                <span className="text-[11px] text-mist-300">{fmtDateTime(emailDetail.sent_at)}</span>
              </div>
            </div>

            {emailDetail.failure_reason && (
              <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-500/30 text-xs">
                <span className="font-semibold text-rose-300 block mb-0.5">Failure Reason:</span>
                <p className="text-rose-200 font-mono text-[11px]">{emailDetail.failure_reason}</p>
              </div>
            )}

            {emailDetail.provider_response && (
              <Field label="Provider Response Payload">
                <pre className="text-[11px] font-mono text-mist-300 p-3 rounded-lg bg-ink-950 border border-ink-800 overflow-x-auto max-h-40">
                  {JSON.stringify(emailDetail.provider_response, null, 2)}
                </pre>
              </Field>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-ink-800">
              {(emailDetail.status === 'failed' || emailDetail.status === 'bounced') && (
                <button
                  onClick={() => retryEmailMut.mutate(emailDetail.id)}
                  disabled={retryEmailMut.isPending}
                  className="btn-primary text-xs gap-1.5"
                >
                  {retryEmailMut.isPending && <Spinner />}
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry Email Transmission
                </button>
              )}
              <button onClick={() => setEmailDetail(null)} className="btn-ghost text-xs ml-auto">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* =====================================================================
          WEBHOOK DETAIL INSPECTION MODAL
         ===================================================================== */}
      {webhookDetail && (
        <Modal
          open={Boolean(webhookDetail)}
          onClose={() => setWebhookDetail(null)}
          title="Webhook Dispatch Inspection"
          wide
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg bg-ink-950 border border-ink-800">
              <div>
                <span className="text-[10px] font-mono text-mist-500 uppercase">{webhookDetail.id}</span>
                <h4 className="text-sm font-mono font-semibold text-brand-300">{webhookDetail.event_type}</h4>
                <p className="text-xs font-mono text-mist-400 mt-0.5">{webhookDetail.endpoint_url}</p>
              </div>
              <div>{getWebhookStatusBadge(webhookDetail.status)}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">HTTP Status Code</span>
                <span className="font-mono font-semibold text-mist-200">
                  {webhookDetail.http_status_code || 'None'}
                </span>
              </div>
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">Latency</span>
                <span className="font-mono text-mist-200">
                  {webhookDetail.duration_ms !== null ? `${webhookDetail.duration_ms}ms` : '—'}
                </span>
              </div>
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">Delivery Attempt</span>
                <span className="font-semibold text-mist-200">#{webhookDetail.delivery_attempt || 1}</span>
              </div>
              <div className="p-2.5 rounded bg-ink-950 border border-ink-800">
                <span className="text-mist-500 text-[11px] block">Dispatched At</span>
                <span className="text-[11px] text-mist-300">{fmtDateTime(webhookDetail.created_at)}</span>
              </div>
            </div>

            {/* Request Headers (Redacted) */}
            <Field label="Request Headers (Authorization Redacted)">
              <pre className="text-[11px] font-mono text-mist-300 p-2.5 rounded-lg bg-ink-950 border border-ink-800 overflow-x-auto">
                {JSON.stringify(webhookDetail.request_headers || {}, null, 2)}
              </pre>
            </Field>

            {/* Request Payload */}
            <Field label="Request Payload Sent">
              <pre className="text-[11px] font-mono text-cyan-300 p-2.5 rounded-lg bg-ink-950 border border-ink-800 overflow-x-auto max-h-40">
                {JSON.stringify(webhookDetail.request_payload || {}, null, 2)}
              </pre>
            </Field>

            {/* Response Body */}
            {webhookDetail.response_body && (
              <Field label="Endpoint Response Body">
                <pre className="text-[11px] font-mono text-mist-300 p-2.5 rounded-lg bg-ink-950 border border-ink-800 overflow-x-auto max-h-36">
                  {webhookDetail.response_body}
                </pre>
              </Field>
            )}

            {/* Failure Details */}
            {webhookDetail.failure_details && (
              <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-500/30 text-xs">
                <span className="font-semibold text-rose-300 block mb-0.5">Failure Details:</span>
                <p className="text-rose-200 font-mono text-[11px]">{webhookDetail.failure_details}</p>
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-ink-800">
              {(webhookDetail.status === 'failed' || webhookDetail.status === 'retrying') && (
                <button
                  onClick={() => retryWebhookMut.mutate(webhookDetail.id)}
                  disabled={retryWebhookMut.isPending}
                  className="btn-primary text-xs gap-1.5"
                >
                  {retryWebhookMut.isPending && <Spinner />}
                  <RotateCcw className="h-3.5 w-3.5" />
                  Retry Webhook Dispatch
                </button>
              )}
              <button onClick={() => setWebhookDetail(null)} className="btn-ghost text-xs ml-auto">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
