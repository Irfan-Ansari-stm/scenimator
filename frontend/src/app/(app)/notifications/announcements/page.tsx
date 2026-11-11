'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Megaphone, Plus, Pin, Clock, CheckCircle2, Archive, Trash2,
  Calendar, Eye, Edit3, Send, AlertTriangle, ShieldAlert,
  Sparkles, Sliders, Filter, Search, Check, RefreshCw, X, Radio,
  Shield, Info, CheckCheck
} from 'lucide-react';
import { PageHeader, Badge, Empty, PageLoader, Modal, Field, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, timeAgo } from '@/lib/utils';
import { toast } from 'sonner';
import type { SystemAnnouncement } from '@/lib/types';

const CATEGORIES = [
  { id: 'all', label: 'All Categories' },
  { id: 'product_update', label: 'Product Update' },
  { id: 'maintenance', label: 'Scheduled Maintenance' },
  { id: 'security_advisory', label: 'Security Advisory' },
  { id: 'new_feature', label: 'New Feature' },
  { id: 'service_disruption', label: 'Service Disruption' },
  { id: 'policy_update', label: 'Policy Update' },
  { id: 'general', label: 'General' },
];

export default function SystemAnnouncementsPage() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin'));
  const isAdmin = isSuperAdmin || user?.roles?.includes('admin') || user?.roles?.includes('org_admin');

  // Filters
  const [category, setCategory] = useState('all');
  const [filterArchived, setFilterArchived] = useState<'active' | 'archived' | 'all'>('active');
  const [search, setSearch] = useState('');

  // Modals
  const [createModal, setCreateModal] = useState(false);
  const [editItem, setEditItem] = useState<SystemAnnouncement | null>(null);
  const [viewItem, setViewItem] = useState<SystemAnnouncement | null>(null);

  // Form state
  const [formData, setFormData] = useState<{
    title: string;
    description: string;
    content: string;
    category: any;
    priority: any;
    targetAudience: any;
    status: any;
    isPinned: boolean;
    scheduledAt: string;
    expiresAt: string;
  }>({
    title: '',
    description: '',
    content: '',
    category: 'product_update',
    priority: 'normal',
    targetAudience: 'all_users',
    status: 'draft',
    isPinned: false,
    scheduledAt: '',
    expiresAt: '',
  });

  // Query announcements list
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['announcements', category, filterArchived, search],
    queryFn: () =>
      api.announcements.list({
        category: category !== 'all' ? category : undefined,
        isArchived: filterArchived === 'archived' ? 'true' : filterArchived === 'active' ? 'false' : undefined,
        search: search.trim() || undefined,
      }),
  });

  // Query announcement stats
  const { data: stats } = useQuery({
    queryKey: ['announcements', 'stats'],
    queryFn: () => api.announcements.stats(),
  });

  // Mutations
  const createMut = useMutation({
    mutationFn: (data: any) => api.announcements.create(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      setCreateModal(false);
      resetForm();
      toast.success('Announcement created successfully');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to create announcement'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.announcements.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      setEditItem(null);
      resetForm();
      toast.success('Announcement updated');
    },
    onError: (err: any) => toast.error(err.message || 'Failed to update announcement'),
  });

  const publishMut = useMutation({
    mutationFn: (id: string) => api.announcements.publish(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      toast.success('Announcement published platform-wide');
    },
  });

  const archiveMut = useMutation({
    mutationFn: (id: string) => api.announcements.archive(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      toast.success('Announcement archived');
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.announcements.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      toast.success('Announcement deleted');
      if (viewItem) setViewItem(null);
    },
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => api.announcements.read(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      toast.success('Marked as read');
    },
  });

  const announcements = data?.announcements || [];

  const resetForm = () => {
    setFormData({
      title: '',
      description: '',
      content: '',
      category: 'product_update',
      priority: 'normal',
      targetAudience: 'all_users',
      status: 'draft',
      isPinned: false,
      scheduledAt: '',
      expiresAt: '',
    });
  };

  const openEdit = (ann: SystemAnnouncement) => {
    setEditItem(ann);
    setFormData({
      title: ann.title,
      description: ann.description || '',
      content: ann.content,
      category: ann.category,
      priority: ann.priority,
      targetAudience: ann.target_audience,
      status: ann.status,
      isPinned: ann.is_pinned,
      scheduledAt: ann.scheduled_at ? ann.scheduled_at.slice(0, 16) : '',
      expiresAt: ann.expires_at ? ann.expires_at.slice(0, 16) : '',
    });
  };

  const getCategoryBadge = (cat: string) => {
    switch (cat) {
      case 'security_advisory':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30">Security Advisory</span>;
      case 'maintenance':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">Maintenance</span>;
      case 'product_update':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-brand-500/20 text-brand-300 border border-brand-500/30">Product Update</span>;
      case 'new_feature':
        return <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">New Feature</span>;
      case 'service_disruption':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-red-600/20 text-red-400 border border-red-600/30">Service Incident</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-medium uppercase bg-ink-800 text-mist-300">General</span>;
    }
  };

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'published':
        return <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Published</span>;
      case 'scheduled':
        return <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">Scheduled</span>;
      case 'archived':
        return <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-ink-800 text-mist-500">Archived</span>;
      default:
        return <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">Draft</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="System Announcements"
        sub="Platform-wide product updates, scheduled maintenance windows, security advisories, and system notices."
        actions={
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                onClick={() => {
                  resetForm();
                  setCreateModal(true);
                }}
                className="btn-primary text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                New Announcement
              </button>
            )}
            <button
              onClick={() => refetch()}
              className="btn-ghost p-2 text-mist-400 hover:text-mist-100"
              title="Refresh announcements"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="panel p-3">
          <span className="text-[11px] font-medium text-mist-400 uppercase tracking-wider">Total Notices</span>
          <p className="mt-1 text-2xl font-bold text-mist-100">{stats?.total ?? announcements.length}</p>
        </div>
        <div className="panel p-3 border-l-2 border-l-emerald-500">
          <span className="text-[11px] font-medium text-emerald-400 uppercase tracking-wider">Published</span>
          <p className="mt-1 text-2xl font-bold text-emerald-400">{stats?.published ?? announcements.filter((a: any) => a.status === 'published').length}</p>
        </div>
        <div className="panel p-3 border-l-2 border-l-brand-500">
          <span className="text-[11px] font-medium text-brand-400 uppercase tracking-wider">Pinned Bulletins</span>
          <p className="mt-1 text-2xl font-bold text-brand-300">{stats?.pinned ?? announcements.filter((a: any) => a.is_pinned).length}</p>
        </div>
        <div className="panel p-3 border-l-2 border-l-indigo-500">
          <span className="text-[11px] font-medium text-indigo-400 uppercase tracking-wider">
            {isAdmin ? 'Scheduled' : 'Maintenance'}
          </span>
          <p className="mt-1 text-2xl font-bold text-indigo-400">
            {isAdmin ? (stats?.scheduled ?? 0) : announcements.filter((a: any) => a.category === 'maintenance').length}
          </p>
        </div>
        <div className="panel p-3 border-l-2 border-l-amber-500">
          <span className="text-[11px] font-medium text-amber-400 uppercase tracking-wider">
            {isAdmin ? 'Drafts' : 'Security Advisories'}
          </span>
          <p className="mt-1 text-2xl font-bold text-amber-400">
            {isAdmin ? (stats?.draft ?? 0) : announcements.filter((a: any) => a.category === 'security_advisory').length}
          </p>
        </div>
        <div className="panel p-3 bg-gradient-to-br from-brand-950/30 to-ink-900">
          <span className="text-[11px] font-medium text-brand-300 uppercase tracking-wider">Total Reads</span>
          <p className="mt-1 text-2xl font-bold text-mist-100">{stats?.totalReads ?? 0}</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="panel p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Active / Archived toggle */}
          <div className="flex items-center rounded-lg bg-ink-950 p-1 border border-ink-800">
            {(['active', 'archived', 'all'] as const).map((mode) => (
              <button
                key={mode}
                onClick={() => setFilterArchived(mode)}
                className={`px-3 py-1 text-xs font-semibold rounded capitalize transition ${
                  filterArchived === mode
                    ? 'bg-brand-500 text-white shadow'
                    : 'text-mist-400 hover:text-mist-200'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {/* Category Dropdown */}
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="field py-1 px-2.5 text-xs bg-ink-900 border-ink-700"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
          <input
            type="text"
            placeholder="Search announcements..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field pl-8 py-1.5 text-xs w-full"
          />
        </div>
      </div>

      {/* Announcements Feed */}
      {isLoading ? (
        <PageLoader />
      ) : announcements.length === 0 ? (
        <Empty
          icon={<Megaphone className="h-8 w-8 text-mist-600" />}
          title="No announcements found"
          body={
            search || category !== 'all'
              ? 'Try clearing your filters or search keywords.'
              : 'There are currently no active system announcements.'
          }
        />
      ) : (
        <div className="space-y-3">
          {announcements.map((ann: SystemAnnouncement) => {
            const isRead = ann.is_read;
            return (
              <div
                key={ann.id}
                className={`panel p-5 transition ${
                  ann.is_pinned
                    ? 'border-brand-500/50 bg-gradient-to-r from-brand-950/20 via-ink-900 to-ink-900 shadow-md'
                    : 'hover:border-ink-700'
                }`}
              >
                {/* Top Announcement Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-800/80 pb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    {ann.is_pinned && (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-brand-300 bg-brand-500/20 px-2 py-0.5 rounded border border-brand-500/30">
                        <Pin className="h-3 w-3" /> Pinned
                      </span>
                    )}
                    {getCategoryBadge(ann.category)}
                    {isAdmin && getStatusBadge(ann.status)}
                    <span className="text-xs text-mist-500">
                      {ann.published_at ? fmtDateTime(ann.published_at) : 'Draft'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {ann.read_count !== undefined && isAdmin && (
                      <span className="text-[11px] text-mist-400">
                        {ann.read_count} read{ann.read_count === 1 ? '' : 's'}
                      </span>
                    )}

                    {!isRead ? (
                      <button
                        onClick={() => markReadMut.mutate(ann.id)}
                        className="btn-ghost text-xs py-1 px-2 text-emerald-400 hover:bg-emerald-500/10 gap-1 border border-emerald-500/20"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Mark Read
                      </button>
                    ) : (
                      <span className="text-[11px] text-mist-500 flex items-center gap-1 px-2 py-0.5">
                        <CheckCheck className="h-3.5 w-3.5 text-emerald-500" />
                        Read
                      </span>
                    )}

                    {isAdmin && (
                      <div className="flex items-center gap-1 pl-2 border-l border-ink-800">
                        {ann.status === 'draft' && (
                          <button
                            onClick={() => publishMut.mutate(ann.id)}
                            className="btn-ghost text-xs p-1.5 text-emerald-400 hover:text-emerald-300"
                            title="Publish now"
                          >
                            <Send className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {ann.status === 'published' && (
                          <button
                            onClick={() => archiveMut.mutate(ann.id)}
                            className="btn-ghost text-xs p-1.5 text-mist-400 hover:text-mist-200"
                            title="Archive announcement"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => openEdit(ann)}
                          className="btn-ghost text-xs p-1.5 text-mist-400 hover:text-mist-200"
                          title="Edit announcement"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => deleteMut.mutate(ann.id)}
                          className="btn-ghost text-xs p-1.5 text-rose-400 hover:text-rose-300"
                          title="Delete announcement"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Announcement Content */}
                <div className="pt-3">
                  <h3
                    onClick={() => setViewItem(ann)}
                    className="text-base font-bold text-mist-100 hover:text-brand-300 transition cursor-pointer"
                  >
                    {ann.title}
                  </h3>

                  {ann.description && (
                    <p className="mt-1 text-xs text-mist-300 leading-relaxed font-medium">
                      {ann.description}
                    </p>
                  )}

                  <div className="mt-2 text-xs text-mist-400 line-clamp-3 leading-relaxed whitespace-pre-line">
                    {ann.content}
                  </div>

                  <div className="mt-3 flex items-center justify-between pt-2 border-t border-ink-800/60 text-[11px] text-mist-500">
                    <span>Published by {ann.author_name || 'AnimatePro Team'}</span>
                    <button
                      onClick={() => setViewItem(ann)}
                      className="text-brand-400 hover:underline font-semibold"
                    >
                      Read full announcement →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Full Announcement Modal */}
      {viewItem && (
        <Modal
          open={Boolean(viewItem)}
          onClose={() => setViewItem(null)}
          title="Announcement Details"
          wide
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-ink-800">
              {getCategoryBadge(viewItem.category)}
              {getStatusBadge(viewItem.status)}
              {viewItem.is_pinned && (
                <span className="text-[11px] px-2 py-0.5 rounded bg-brand-500/20 text-brand-300 font-semibold">
                  Pinned
                </span>
              )}
              <span className="text-xs text-mist-400 ml-auto">
                {viewItem.published_at ? fmtDateTime(viewItem.published_at) : 'Draft'}
              </span>
            </div>

            <div>
              <h2 className="text-lg font-bold text-mist-100">{viewItem.title}</h2>
              {viewItem.description && (
                <p className="text-xs text-mist-300 mt-1 font-medium">{viewItem.description}</p>
              )}
            </div>

            <div className="p-4 rounded-lg bg-ink-950 border border-ink-800 text-xs text-mist-200 leading-relaxed whitespace-pre-wrap max-h-96 overflow-y-auto">
              {viewItem.content}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-ink-800 text-xs">
              <span className="text-mist-500">Author: {viewItem.author_name || 'AnimatePro Team'}</span>
              <div className="flex items-center gap-2">
                {!viewItem.is_read && (
                  <button
                    onClick={() => {
                      markReadMut.mutate(viewItem.id);
                      setViewItem({ ...viewItem, is_read: true });
                    }}
                    className="btn-ghost text-xs text-emerald-400 border border-emerald-500/30 gap-1"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Mark Read
                  </button>
                )}
                <button onClick={() => setViewItem(null)} className="btn-primary text-xs">
                  Done
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Create / Edit Announcement Modal */}
      {(createModal || editItem) && (
        <Modal
          open={createModal || Boolean(editItem)}
          onClose={() => {
            setCreateModal(false);
            setEditItem(null);
            resetForm();
          }}
          title={editItem ? 'Edit Announcement' : 'Create System Announcement'}
          wide
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editItem) {
                updateMut.mutate({ id: editItem.id, data: formData });
              } else {
                createMut.mutate(formData);
              }
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Category" required>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="field text-xs w-full"
                >
                  <option value="product_update">Product Update</option>
                  <option value="maintenance">Scheduled Maintenance</option>
                  <option value="security_advisory">Security Advisory</option>
                  <option value="new_feature">New Feature</option>
                  <option value="service_disruption">Service Disruption</option>
                  <option value="policy_update">Important Policy Update</option>
                  <option value="general">General</option>
                </select>
              </Field>

              <Field label="Priority Level">
                <select
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                  className="field text-xs w-full"
                >
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                  <option value="low">Low</option>
                </select>
              </Field>
            </div>

            <Field label="Announcement Title" required>
              <input
                type="text"
                placeholder="e.g. AnimatePro 2.8 GPU Acceleration Engine Live"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                required
                className="field text-xs w-full font-medium"
              />
            </Field>

            <Field label="Short Summary / Subtitle">
              <input
                type="text"
                placeholder="Brief one-sentence preview..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="field text-xs w-full"
              />
            </Field>

            <Field label="Full Markdown Announcement Content" required>
              <textarea
                rows={6}
                placeholder="Write the full announcement text, markdown highlights, action instructions..."
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                required
                className="field text-xs w-full font-mono leading-relaxed"
              />
            </Field>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <Field label="Target Audience">
                <select
                  value={formData.targetAudience}
                  onChange={(e) => setFormData({ ...formData, targetAudience: e.target.value })}
                  className="field text-xs w-full"
                >
                  <option value="all_users">All Users</option>
                  <option value="all_admins">All Administrators</option>
                  <option value="org_admins">Organization Admins</option>
                </select>
              </Field>

              <Field label="Publication Status">
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="field text-xs w-full"
                >
                  <option value="draft">Save as Draft</option>
                  <option value="published">Publish Immediately</option>
                  <option value="scheduled">Schedule for Later</option>
                </select>
              </Field>

              <div className="flex items-center gap-2 pt-5">
                <input
                  type="checkbox"
                  id="pinnedToggle"
                  checked={formData.isPinned}
                  onChange={(e) => setFormData({ ...formData, isPinned: e.target.checked })}
                  className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                />
                <label htmlFor="pinnedToggle" className="text-xs text-mist-200 cursor-pointer">
                  Pin to top of feed
                </label>
              </div>
            </div>

            {formData.status === 'scheduled' && (
              <Field label="Schedule Time (ISO)">
                <input
                  type="datetime-local"
                  value={formData.scheduledAt}
                  onChange={(e) => setFormData({ ...formData, scheduledAt: e.target.value })}
                  required
                  className="field text-xs w-full font-mono"
                />
              </Field>
            )}

            <div className="flex justify-between items-center pt-3 border-t border-ink-800">
              <button
                type="button"
                onClick={() => {
                  setCreateModal(false);
                  setEditItem(null);
                  resetForm();
                }}
                className="btn-ghost text-xs"
              >
                Cancel
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={createMut.isPending || updateMut.isPending}
                  className="btn-primary text-xs gap-1.5"
                >
                  {(createMut.isPending || updateMut.isPending) && <Spinner />}
                  {editItem ? 'Save Updates' : formData.status === 'published' ? 'Publish Now' : 'Save Announcement'}
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
