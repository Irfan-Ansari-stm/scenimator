'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell, Check, Trash2, Search, Filter, AlertTriangle, Shield,
  Video, Sparkles, FolderKanban, CreditCard, Building2, RefreshCw,
  ExternalLink, Eye, ChevronRight, CheckCircle2, Clock, Send
} from 'lucide-react';
import { PageHeader, Badge, Empty, PageLoader, Modal, Field, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { timeAgo, fmtDateTime } from '@/lib/utils';
import { toast } from 'sonner';
import type { Notification } from '@/lib/types';

const CATEGORIES = [
  { id: 'all', label: 'All Categories' },
  { id: 'security', label: 'Security & Access' },
  { id: 'render', label: 'Render & Export' },
  { id: 'ai', label: 'AI Creative' },
  { id: 'projects', label: 'Projects & Studio' },
  { id: 'billing', label: 'Billing & Subscriptions' },
  { id: 'organization', label: 'Organization' },
  { id: 'assets', label: 'Asset Management' },
];

const PRIORITIES = [
  { id: 'all', label: 'All Priorities' },
  { id: 'urgent', label: 'Urgent' },
  { id: 'high', label: 'High' },
  { id: 'normal', label: 'Normal' },
  { id: 'low', label: 'Low' },
];

const DATE_RANGES = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Last 7 Days' },
  { id: 'month', label: 'Last 30 Days' },
];

export default function NotificationCenterPage() {
  const qc = useQueryClient();

  // Filters state
  const [tab, setTab] = useState<'all' | 'unread' | 'read'>('all');
  const [category, setCategory] = useState('all');
  const [priority, setPriority] = useState('all');
  const [dateRange, setDateRange] = useState('all');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(0);
  const pageSize = 20;

  // Selected for bulk actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Detail modal state
  const [detailItem, setDetailItem] = useState<Notification | null>(null);
  // Test modal state
  const [testModal, setTestModal] = useState(false);
  const [testCategory, setTestCategory] = useState<'security' | 'render' | 'ai' | 'billing'>('render');
  const [testPriority, setTestPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [testTitle, setTestTitle] = useState('');

  // Calculate ISO dates for range
  const { startDate } = useMemo(() => {
    if (dateRange === 'today') {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return { startDate: d.toISOString() };
    }
    if (dateRange === 'week') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      return { startDate: d.toISOString() };
    }
    if (dateRange === 'month') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      return { startDate: d.toISOString() };
    }
    return { startDate: undefined };
  }, [dateRange]);

  // Query notifications list
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['notifications', 'center', tab, category, priority, startDate, search, sortOrder, page],
    queryFn: () =>
      api.notifications.query({
        readStatus: tab,
        category: category !== 'all' ? category : undefined,
        priority: priority !== 'all' ? priority : undefined,
        startDate,
        search: search.trim() || undefined,
        sortOrder,
        limit: pageSize,
        offset: page * pageSize,
      }),
  });

  // Query notification stats
  const { data: stats } = useQuery({
    queryKey: ['notifications', 'stats'],
    queryFn: () => api.notifications.stats(),
  });

  // Mutations
  const readMut = useMutation({
    mutationFn: (id: string) => api.notifications.read(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Notification marked as read');
    },
  });

  const unreadMut = useMutation({
    mutationFn: (id: string) => api.notifications.unread(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Notification marked as unread');
    },
  });

  const markAllMut = useMutation({
    mutationFn: () => api.notifications.readAll(),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      toast.success(`Marked all notifications as read (${res.updatedCount})`);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.notifications.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Notification deleted');
      if (detailItem) setDetailItem(null);
    },
  });

  const bulkDeleteMut = useMutation({
    mutationFn: (ids: string[]) => api.notifications.bulkDelete(ids),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      setSelectedIds([]);
      toast.success(`Deleted ${res.deletedCount} notifications`);
    },
  });

  const testEventMut = useMutation({
    mutationFn: (body: any) => api.notifications.testEvent(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      setTestModal(false);
      setTestTitle('');
      toast.success('Test alert generated and delivered via SSE');
    },
  });

  const notifications = (data as any)?.notifications || [];
  const total = (data as any)?.total || 0;

  const toggleSelectAll = () => {
    if (selectedIds.length === notifications.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(notifications.map((n: Notification) => n.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const getPriorityBadge = (p?: string) => {
    switch (p) {
      case 'urgent':
        return <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-rose-500/20 text-rose-400 border border-rose-500/30">Urgent</span>;
      case 'high':
        return <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">High</span>;
      case 'low':
        return <span className="px-2 py-0.5 text-[10px] font-medium uppercase rounded bg-ink-700 text-mist-400">Low</span>;
      default:
        return <span className="px-2 py-0.5 text-[10px] font-medium uppercase rounded bg-brand-500/10 text-brand-300">Normal</span>;
    }
  };

  const getCategoryIcon = (cat?: string) => {
    switch (cat) {
      case 'security':
        return <Shield className="h-4 w-4 text-rose-400" />;
      case 'render':
        return <Video className="h-4 w-4 text-cyan-400" />;
      case 'ai':
        return <Sparkles className="h-4 w-4 text-brand-400" />;
      case 'billing':
        return <CreditCard className="h-4 w-4 text-emerald-400" />;
      case 'organization':
        return <Building2 className="h-4 w-4 text-amber-400" />;
      default:
        return <FolderKanban className="h-4 w-4 text-indigo-400" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Notification Center"
        sub="Real-time alert feeds, enterprise event tracking, and notifications management."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setTestModal(true)}
              className="btn-ghost text-xs gap-1.5 border border-ink-700 hover:border-brand-500/40 text-mist-200"
            >
              <Send className="h-3.5 w-3.5 text-brand-400" />
              Trigger Test Alert
            </button>
            <button
              onClick={() => markAllMut.mutate()}
              disabled={markAllMut.isPending || !stats?.unread}
              className="btn-ghost text-xs gap-1.5 border border-ink-700 hover:border-emerald-500/40 text-mist-200 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Mark All Read
            </button>
            <button
              onClick={() => refetch()}
              className="btn-ghost p-2 text-mist-400 hover:text-mist-100"
              title="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {/* KPI Metrics Summary Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        <div className="panel p-3">
          <span className="text-[11px] font-medium text-mist-400 uppercase tracking-wider">Total</span>
          <p className="mt-1 text-2xl font-bold text-mist-100">{stats?.total ?? 0}</p>
        </div>
        <div className="panel p-3 border-l-2 border-l-key-500">
          <span className="text-[11px] font-medium text-key-400 uppercase tracking-wider">Unread</span>
          <p className="mt-1 text-2xl font-bold text-key-400">{stats?.unread ?? 0}</p>
        </div>
        <div className="panel p-3">
          <span className="text-[11px] font-medium text-mist-400 uppercase tracking-wider">Read</span>
          <p className="mt-1 text-2xl font-bold text-mist-300">{stats?.read ?? 0}</p>
        </div>
        <div className="panel p-3 border-l-2 border-l-rose-500">
          <span className="text-[11px] font-medium text-rose-400 uppercase tracking-wider">High / Urgent</span>
          <p className="mt-1 text-2xl font-bold text-rose-400">{stats?.high_priority ?? 0}</p>
        </div>
        <div className="panel p-3">
          <span className="text-[11px] font-medium text-rose-300 uppercase tracking-wider">Security</span>
          <p className="mt-1 text-xl font-bold text-mist-100">{stats?.security_alerts ?? 0}</p>
        </div>
        <div className="panel p-3">
          <span className="text-[11px] font-medium text-cyan-300 uppercase tracking-wider">Studio / Render</span>
          <p className="mt-1 text-xl font-bold text-mist-100">{stats?.studio_alerts ?? 0}</p>
        </div>
        <div className="panel p-3">
          <span className="text-[11px] font-medium text-emerald-300 uppercase tracking-wider">Billing</span>
          <p className="mt-1 text-xl font-bold text-mist-100">{stats?.billing_alerts ?? 0}</p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="panel p-4 space-y-4">
        {/* Top Filter Bar: Tabs & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Read / Unread Tabs */}
          <div className="flex items-center rounded-lg bg-ink-950 p-1 border border-ink-800">
            {(['all', 'unread', 'read'] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setTab(t);
                  setPage(0);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition capitalize ${
                  tab === t
                    ? 'bg-brand-500 text-white shadow'
                    : 'text-mist-400 hover:text-mist-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search notifications by title, details or event..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              className="field pl-9 py-1.5 text-xs w-full"
            />
          </div>
        </div>

        {/* Secondary Filters: Category, Priority, Date, Sort */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-ink-800/80">
          <div className="flex items-center gap-1.5 text-xs text-mist-400">
            <Filter className="h-3.5 w-3.5 text-brand-400" />
            <span className="font-medium">Filter by:</span>
          </div>

          {/* Category Dropdown */}
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(0);
            }}
            className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          {/* Priority Dropdown */}
          <select
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(0);
            }}
            className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
          >
            {PRIORITIES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          {/* Date Range Dropdown */}
          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value);
              setPage(0);
            }}
            className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
          >
            {DATE_RANGES.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>

          {/* Sort Order */}
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
            className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700 ml-auto"
          >
            <option value="desc">Newest First</option>
            <option value="asc">Oldest First</option>
          </select>
        </div>

        {/* Bulk Action Strip */}
        {selectedIds.length > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-ink-950 px-3 py-2 border border-brand-500/30">
            <span className="text-xs text-mist-200 font-medium">
              {selectedIds.length} notification{selectedIds.length > 1 ? 's' : ''} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => bulkDeleteMut.mutate(selectedIds)}
                disabled={bulkDeleteMut.isPending}
                className="btn-ghost text-xs py-1 text-rose-400 hover:bg-rose-500/10 gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Selected
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Notifications List Panel */}
      <div className="panel overflow-hidden">
        {/* Table Header Bar */}
        <div className="flex items-center justify-between border-b border-ink-800 bg-ink-950/60 px-4 py-2.5 text-xs font-semibold text-mist-400">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              aria-label="Select all notifications"
              checked={notifications.length > 0 && selectedIds.length === notifications.length}
              onChange={toggleSelectAll}
              className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
            />
            <span>Notification Item</span>
          </div>
          <div className="flex items-center gap-6">
            <span className="hidden md:inline">Category & Priority</span>
            <span>Date & Actions</span>
          </div>
        </div>

        {/* Notification Rows */}
        {isLoading ? (
          <PageLoader />
        ) : notifications.length === 0 ? (
          <Empty
            icon={<Bell className="h-8 w-8 text-mist-600" />}
            title="No notifications found"
            body={
              search || category !== 'all' || priority !== 'all'
                ? 'Try adjusting your filters or search keywords.'
                : 'All caught up! New notifications and system alerts will appear here.'
            }
          />
        ) : (
          <ul className="divide-y divide-ink-800/80">
            {notifications.map((n: Notification) => {
              const isSelected = selectedIds.includes(n.id);
              const isUnread = !n.read_at;

              return (
                <li
                  key={n.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 transition ${
                    isUnread
                      ? 'bg-ink-900/60 hover:bg-ink-850/70 border-l-2 border-l-key-500'
                      : 'hover:bg-ink-900/40 text-mist-300'
                  }`}
                >
                  {/* Left: Checkbox, Unread dot, Icon, Title & details */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      aria-label={`Select notification ${n.title || n.notification_type}`}
                      checked={isSelected}
                      onChange={() => toggleSelectOne(n.id)}
                      className="mt-1 rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                    />

                    <div className="p-2 rounded-lg bg-ink-950 border border-ink-800 shrink-0 mt-0.5">
                      {getCategoryIcon(n.category)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => setDetailItem(n)}
                          className={`text-left text-sm font-semibold truncate hover:text-brand-300 transition ${
                            isUnread ? 'text-mist-100' : 'text-mist-300'
                          }`}
                        >
                          {n.title || n.notification_type.replace(/_/g, ' ')}
                        </button>
                        {isUnread && (
                          <span className="h-2 w-2 rounded-full bg-key-500 shrink-0" title="Unread" />
                        )}
                      </div>

                      {n.description && (
                        <p className="mt-0.5 text-xs text-mist-400 line-clamp-1">
                          {n.description}
                        </p>
                      )}

                      <div className="flex items-center gap-2 mt-1 text-[11px] text-mist-500">
                        <span>{timeAgo(n.created_at)}</span>
                        {n.action_url && (
                          <>
                            <span>·</span>
                            <Link
                              href={n.action_url}
                              className="text-brand-400 hover:underline flex items-center gap-0.5"
                            >
                              <span>Open resource</span>
                              <ChevronRight className="h-3 w-3" />
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Badges & Action Buttons */}
                  <div className="flex items-center gap-3 shrink-0 sm:pl-4 justify-between sm:justify-end">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-ink-950 text-mist-400 border border-ink-800">
                        {n.category || 'general'}
                      </span>
                      {getPriorityBadge(n.priority)}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setDetailItem(n)}
                        className="btn-ghost p-1.5 text-mist-400 hover:text-mist-100"
                        title="View details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      {isUnread ? (
                        <button
                          onClick={() => readMut.mutate(n.id)}
                          className="btn-ghost p-1.5 text-mist-400 hover:text-emerald-400"
                          title="Mark as read"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          onClick={() => unreadMut.mutate(n.id)}
                          className="btn-ghost p-1.5 text-mist-400 hover:text-amber-400"
                          title="Mark as unread"
                        >
                          <Clock className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        onClick={() => deleteMut.mutate(n.id)}
                        className="btn-ghost p-1.5 text-mist-400 hover:text-rose-400"
                        title="Delete notification"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Pagination Bar */}
        {total > pageSize && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-ink-800 bg-ink-950/40 text-xs text-mist-400">
            <span>
              Showing {page * pageSize + 1} - {Math.min((page + 1) * pageSize, total)} of {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="btn-ghost text-xs px-2.5 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-medium text-mist-200">
                Page {page + 1} of {Math.ceil(total / pageSize)}
              </span>
              <button
                disabled={(page + 1) * pageSize >= total}
                onClick={() => setPage((p) => p + 1)}
                className="btn-ghost text-xs px-2.5 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Notification Detail Modal */}
      {detailItem && (
        <Modal
          open={Boolean(detailItem)}
          onClose={() => setDetailItem(null)}
          title="Notification Details"
          wide
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 p-4 rounded-lg bg-ink-950 border border-ink-800">
              <div>
                <span className="text-xs font-mono text-mist-500 uppercase">{detailItem.id}</span>
                <h3 className="text-base font-semibold text-mist-100 mt-0.5">
                  {detailItem.title || detailItem.notification_type}
                </h3>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[11px] px-2 py-0.5 rounded bg-ink-800 text-mist-300 font-medium capitalize">
                    {detailItem.category || 'general'}
                  </span>
                  {getPriorityBadge(detailItem.priority)}
                  <span className="text-xs text-mist-500">·</span>
                  <span className="text-xs text-mist-400">{fmtDateTime(detailItem.created_at)}</span>
                </div>
              </div>
              <div className="shrink-0">
                {!detailItem.read_at ? (
                  <button
                    onClick={() => {
                      readMut.mutate(detailItem.id);
                      setDetailItem({ ...detailItem, read_at: new Date().toISOString() });
                    }}
                    className="btn-ghost text-xs gap-1 text-emerald-400 border border-emerald-500/30"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Mark Read
                  </button>
                ) : (
                  <span className="text-xs text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="h-4 w-4" />
                    Read
                  </span>
                )}
              </div>
            </div>

            {detailItem.description && (
              <Field label="Description & Summary">
                <p className="text-xs text-mist-200 p-3 rounded-lg bg-ink-950 border border-ink-800 leading-relaxed">
                  {detailItem.description}
                </p>
              </Field>
            )}

            {detailItem.action_url && (
              <div className="flex items-center justify-between p-3 rounded-lg bg-brand-500/10 border border-brand-500/20">
                <span className="text-xs text-mist-300">Related Resource / Internal Dashboard Page:</span>
                <Link
                  href={detailItem.action_url}
                  className="btn-primary text-xs py-1 px-3 gap-1.5"
                  onClick={() => setDetailItem(null)}
                >
                  <span>Open Resource</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {detailItem.payload && Object.keys(detailItem.payload).length > 0 && (
              <Field label="Payload Metadata">
                <pre className="text-[11px] font-mono text-mist-300 p-3 rounded-lg bg-ink-950 border border-ink-800 overflow-x-auto max-h-48">
                  {JSON.stringify(detailItem.payload, null, 2)}
                </pre>
              </Field>
            )}

            <div className="flex justify-between items-center pt-3 border-t border-ink-800">
              <button
                onClick={() => deleteMut.mutate(detailItem.id)}
                className="btn-ghost text-xs text-rose-400 hover:bg-rose-500/10 gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Notification
              </button>
              <button onClick={() => setDetailItem(null)} className="btn-ghost text-xs">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Trigger Test Alert Modal */}
      <Modal
        open={testModal}
        onClose={() => setTestModal(false)}
        title="Trigger Enterprise Test Alert"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            testEventMut.mutate({
              category: testCategory,
              priority: testPriority,
              title: testTitle || `System test alert: ${testCategory.toUpperCase()}`,
              description: `Generated from AnimatePro notification test console at ${new Date().toLocaleTimeString()}.`,
            });
          }}
          className="space-y-4"
        >
          <p className="text-xs text-mist-400">
            This dispatches a real enterprise event through the event pipeline, preference engine, and pushes it via Server-Sent Events (SSE) immediately.
          </p>

          <Field label="Category">
            <select
              value={testCategory}
              onChange={(e) => setTestCategory(e.target.value as any)}
              className="field text-xs w-full"
            >
              <option value="render">Render & Export Engine</option>
              <option value="ai">AI Creative Suite</option>
              <option value="security">Security & Compliance</option>
              <option value="billing">Subscription & Billing</option>
            </select>
          </Field>

          <Field label="Priority Level">
            <select
              value={testPriority}
              onChange={(e) => setTestPriority(e.target.value as any)}
              className="field text-xs w-full"
            >
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </Field>

          <Field label="Custom Alert Title (Optional)">
            <input
              type="text"
              placeholder="e.g. Render completed: Cyberpunk Scene #02"
              value={testTitle}
              onChange={(e) => setTestTitle(e.target.value)}
              className="field text-xs w-full"
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTestModal(false)}
              className="btn-ghost text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={testEventMut.isPending}
              className="btn-primary text-xs gap-1.5"
            >
              {testEventMut.isPending && <Spinner />}
              <Send className="h-3.5 w-3.5" />
              Emit Real Event
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
