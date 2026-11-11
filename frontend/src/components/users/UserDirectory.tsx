'use client';

import React, { useState, useMemo } from 'react';
import { 
  Users, UserCheck, UserX, ShieldAlert, ShieldCheck, Mail, 
  Search, Plus, Filter, Download, MoreVertical, RefreshCw, 
  Key, Shield, Building2, Layers, CheckCircle2, AlertTriangle, 
  Clock, ExternalLink, Trash2, Edit3, Lock, Check, X, ChevronRight, UserPlus
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, Field, Spinner, PageLoader, Badge, errMsg, Empty } from '@/components/ui';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import type { UserDirectoryItem, UserStats, UserDetails, AccountStatus } from '@/lib/types';

export function UserDirectory() {
  const qc = useQueryClient();
  const { user: currentUser } = useAuth();

  // Search, filter, pagination states
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [verificationFilter, setVerificationFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  // Modals & Drawers
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailsDrawerUserId, setDetailsDrawerUserId] = useState<string | null>(null);
  const [editProfileUser, setEditProfileUser] = useState<UserDirectoryItem | null>(null);
  const [statusModalUser, setStatusModalUser] = useState<UserDirectoryItem | null>(null);
  const [rolesModalUser, setRolesModalUser] = useState<UserDirectoryItem | null>(null);
  const [membershipModalUser, setMembershipModalUser] = useState<UserDirectoryItem | null>(null);

  // Queries
  const statsQuery = useQuery<UserStats>({
    queryKey: ['users', 'stats'],
    queryFn: () => api.users.stats(),
  });

  const usersQuery = useQuery({
    queryKey: ['users', 'directory', { search, role: roleFilter, status: statusFilter, verification: verificationFilter, page }],
    queryFn: () => api.users.directory({
      search: search.trim() || undefined,
      role: roleFilter !== 'all' ? roleFilter : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      verification: verificationFilter !== 'all' ? verificationFilter : undefined,
      page,
      limit: 15,
    }),
  });

  const rolesQuery = useQuery({
    queryKey: ['roles', 'list'],
    queryFn: () => api.roles.list(),
  });

  const orgsQuery = useQuery({
    queryKey: ['orgs', 'list'],
    queryFn: () => api.orgs.list(),
  });

  const stats = statsQuery.data;
  const directoryData = usersQuery.data;
  const users = directoryData?.users || [];
  const roles = rolesQuery.data || [];
  const orgs = orgsQuery.data || [];

  // Toggle row selection for bulk actions
  const toggleSelectAll = () => {
    if (selectedUserIds.length === users.length) {
      setSelectedUserIds([]);
    } else {
      setSelectedUserIds(users.map((u) => u.id));
    }
  };

  const toggleSelectUser = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Bulk actions mutation
  const bulkMutation = useMutation({
    mutationFn: (action: string) =>
      api.users.bulkAction({
        userIds: selectedUserIds,
        action,
      }),
    onSuccess: (res) => {
      toast.success(`Successfully updated ${res.modified} users.`);
      setSelectedUserIds([]);
      qc.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: any) => toast.error(err?.message || 'Bulk operation failed.'),
  });

  // Delete user mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.users.remove(id),
    onSuccess: () => {
      toast.success('User account deactivated and marked for retention.');
      qc.invalidateQueries({ queryKey: ['users'] });
      setDetailsDrawerUserId(null);
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to delete user.'),
  });

  // Export users to CSV
  const handleExportCSV = () => {
    if (!users || users.length === 0) {
      toast.error('No user records to export.');
      return;
    }
    const headers = ['ID', 'Email', 'DisplayName', 'Status', 'Verified', 'Roles', 'Workspaces', 'CreatedAt', 'LastLoginAt'];
    const rows = users.map((u) => [
      u.id,
      u.email,
      `"${u.displayName}"`,
      u.status,
      u.emailVerified ? 'YES' : 'NO',
      `"${u.roles.map((r) => r.name).join(', ')}"`,
      `"${u.workspaces.map((w) => w.name).join(', ')}"`,
      u.createdAt,
      u.lastLoginAt || 'Never'
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `animatepro_users_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('User directory exported to CSV.');
  };

  return (
    <div className="space-y-6">
      {/* 1. DYNAMIC METRIC CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Total Users</span>
            <Users className="h-4 w-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white">
            {stats?.totalUsers ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">
            {stats?.recentlyRegistered ?? 0} registered in last 7 days
          </p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Active Accounts</span>
            <UserCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400">
            {stats?.activeUsers ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">
            {stats?.verifiedUsers ?? 0} email verified
          </p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Inactive / Pending</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-400">
            {(stats?.inactiveUsers ?? 0) + (stats?.unverifiedUsers ?? 0)}
          </div>
          <p className="text-[11px] text-mist-500">
            {stats?.unverifiedUsers ?? 0} pending verification
          </p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Suspended Users</span>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-rose-400">
            {stats?.suspendedUsers ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">
            Under administrative review
          </p>
        </div>

        <div className="panel p-4 bg-ink-900/60 border border-ink-800 rounded-xl space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase text-mist-400">Administrators</span>
            <ShieldCheck className="h-4 w-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-purple-400">
            {stats?.administrators ?? '—'}
          </div>
          <p className="text-[11px] text-mist-500">
            Platform & Super Admin privileges
          </p>
        </div>
      </div>

      {/* 2. FILTER & ACTION TOOLBAR */}
      <div className="flex flex-col gap-3 rounded-2xl border border-ink-800 bg-ink-900/60 p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search by name, email, or user ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="field !pl-10 !py-2 text-xs w-full bg-ink-950/80"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => usersQuery.refetch()}
              disabled={usersQuery.isRefetching}
              className="btn-ghost !px-3 !py-2 text-xs flex items-center gap-1.5"
              title="Refresh users"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', usersQuery.isRefetching && 'animate-spin')} />
              <span>Refresh</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="btn-ghost !px-3 !py-2 text-xs flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={() => setCreateModalOpen(true)}
              className="btn-primary !px-3.5 !py-2 text-xs flex items-center gap-1.5"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add New User</span>
            </button>
          </div>
        </div>

        {/* Filter dropdowns */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-ink-800/80 text-xs">
          <div className="flex items-center gap-1.5 text-mist-400">
            <Filter className="h-3.5 w-3.5" />
            <span>Filters:</span>
          </div>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-mist-200 outline-none"
          >
            <option value="all">All Account Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
            <option value="suspended">Suspended Only</option>
            <option value="pending_verification">Pending Verification</option>
            <option value="deactivated">Deactivated</option>
          </select>

          {/* Role filter */}
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-mist-200 outline-none"
          >
            <option value="all">All Roles</option>
            {roles.map((r) => (
              <option key={r.id} value={r.slug}>{r.name}</option>
            ))}
          </select>

          {/* Email verification filter */}
          <select
            value={verificationFilter}
            onChange={(e) => {
              setVerificationFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-ink-700 bg-ink-950 px-2.5 py-1 text-xs text-mist-200 outline-none"
          >
            <option value="all">All Verification</option>
            <option value="verified">Verified Emails</option>
            <option value="unverified">Unverified Emails</option>
          </select>

          {(search || statusFilter !== 'all' || roleFilter !== 'all' || verificationFilter !== 'all') && (
            <button
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setRoleFilter('all');
                setVerificationFilter('all');
                setPage(1);
              }}
              className="text-xs text-brand-400 hover:text-brand-300 underline underline-offset-2 ml-auto"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* 3. BULK ACTIONS BAR (When selected) */}
      {selectedUserIds.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-brand-500/40 bg-brand-500/10 px-4 py-2.5 text-xs text-brand-300">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{selectedUserIds.length} user(s) selected</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => bulkMutation.mutate('activate')}
              disabled={bulkMutation.isPending}
              className="btn-ghost !py-1 !px-2.5 text-[11px] bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
            >
              Activate
            </button>
            <button
              onClick={() => bulkMutation.mutate('deactivate')}
              disabled={bulkMutation.isPending}
              className="btn-ghost !py-1 !px-2.5 text-[11px] bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
            >
              Deactivate
            </button>
            <button
              onClick={() => {
                const reason = prompt('Please enter reason for bulk suspension:');
                if (reason) bulkMutation.mutate('suspend');
              }}
              disabled={bulkMutation.isPending}
              className="btn-ghost !py-1 !px-2.5 text-[11px] bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
            >
              Suspend
            </button>
            <button
              onClick={() => setSelectedUserIds([])}
              className="btn-ghost !py-1 !px-2.5 text-[11px]"
            >
              Deselect All
            </button>
          </div>
        </div>
      )}

      {/* 4. USER DIRECTORY TABLE */}
      {usersQuery.isLoading ? (
        <PageLoader />
      ) : users.length === 0 ? (
        <Empty
          title="No users match your criteria"
          body="Try adjusting search terms or status filters, or invite new team members to join."
          action={
            <button className="btn-primary text-xs" onClick={() => setCreateModalOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              Add User
            </button>
          }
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
                      checked={selectedUserIds.length === users.length && users.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                    />
                  </th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-4">Roles</th>
                  <th className="py-3 px-4">Workspaces & Teams</th>
                  <th className="py-3 px-4">Sessions</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 text-mist-300">
                {users.map((u) => {
                  const isSelected = selectedUserIds.includes(u.id);
                  return (
                    <tr
                      key={u.id}
                      className={cn(
                        'hover:bg-ink-800/40 transition-colors',
                        isSelected && 'bg-brand-500/5'
                      )}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectUser(u.id)}
                          className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                        />
                      </td>

                      {/* User Info */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-brand-600 to-indigo-500 text-xs font-bold text-white uppercase shadow-sm">
                            {u.avatarUrl ? (
                              <img src={u.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
                            ) : (
                              u.displayName.charAt(0) || u.email.charAt(0)
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => setDetailsDrawerUserId(u.id)}
                                className="font-semibold text-white hover:text-brand-300 transition-colors text-left"
                              >
                                {u.displayName}
                              </button>
                              {u.isPlatformAdmin && (
                                <Badge tone="brand" className="text-[9px] py-0">Platform Admin</Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-mist-500 text-[11px] font-mono">
                              <span>{u.email}</span>
                              {u.emailVerified ? (
                                <span title="Email Verified">
                                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                                </span>
                              ) : (
                                <span className="text-[10px] text-amber-400" title="Unverified">(Unverified)</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <Badge
                          tone={
                            u.status === 'active'
                              ? 'ok'
                              : u.status === 'suspended'
                              ? 'bad'
                              : u.status === 'pending_verification'
                              ? 'key'
                              : 'neutral'
                          }
                          className="capitalize text-[10px]"
                        >
                          {u.status.replace('_', ' ')}
                        </Badge>
                      </td>

                      {/* Roles */}
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {u.roles.length > 0 ? (
                            u.roles.map((r) => (
                              <Badge key={r.id} tone={r.slug === 'super_admin' ? 'brand' : 'neutral'} className="text-[10px]">
                                {r.name}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-mist-600">—</span>
                          )}
                        </div>
                      </td>

                      {/* Workspaces & Teams */}
                      <td className="py-3 px-4">
                        <div className="space-y-1 text-[11px]">
                          {u.workspaces.length > 0 && (
                            <div className="flex items-center gap-1 text-mist-300">
                              <Building2 className="h-3 w-3 text-mist-500 shrink-0" />
                              <span className="truncate max-w-[130px]">
                                {u.workspaces.map((w) => w.name).join(', ')}
                              </span>
                            </div>
                          )}
                          {u.teams.length > 0 && (
                            <div className="flex items-center gap-1 text-mist-400">
                              <Layers className="h-3 w-3 text-mist-500 shrink-0" />
                              <span className="truncate max-w-[130px]">
                                {u.teams.map((t) => t.name).join(', ')}
                              </span>
                            </div>
                          )}
                          {u.workspaces.length === 0 && u.teams.length === 0 && (
                            <span className="text-mist-600">—</span>
                          )}
                        </div>
                      </td>

                      {/* Sessions */}
                      <td className="py-3 px-4">
                        <span className="font-mono text-xs text-mist-300">
                          {u.activeSessionsCount > 0 ? (
                            <span className="text-emerald-400 font-semibold">{u.activeSessionsCount} active</span>
                          ) : (
                            <span className="text-mist-500">0</span>
                          )}
                        </span>
                      </td>

                      {/* Registered Date */}
                      <td className="py-3 px-4 font-mono text-[11px] text-mist-400">
                        {fmtDate(u.createdAt)}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setDetailsDrawerUserId(u.id)}
                            className="btn-ghost !p-1.5 text-mist-400 hover:text-white"
                            title="View Full Profile"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>

                          <button
                            onClick={() => setEditProfileUser(u)}
                            className="btn-ghost !p-1.5 text-mist-400 hover:text-brand-300"
                            title="Edit Profile"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>

                          <button
                            onClick={() => setStatusModalUser(u)}
                            className="btn-ghost !p-1.5 text-mist-400 hover:text-amber-300"
                            title="Change Account Status"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                          </button>

                          <button
                            onClick={() => setRolesModalUser(u)}
                            className="btn-ghost !p-1.5 text-mist-400 hover:text-purple-300"
                            title="Assign Roles"
                          >
                            <Shield className="h-3.5 w-3.5" />
                          </button>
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
              Showing {(page - 1) * 15 + 1}–{Math.min(page * 15, directoryData?.total || 0)} of {directoryData?.total || 0} users
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="btn-ghost !py-1 !px-2.5 text-xs disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono text-mist-300 px-2">Page {page} of {directoryData?.totalPages || 1}</span>
              <button
                onClick={() => setPage((p) => Math.min(directoryData?.totalPages || 1, p + 1))}
                disabled={page >= (directoryData?.totalPages || 1)}
                className="btn-ghost !py-1 !px-2.5 text-xs disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. CREATE NEW USER MODAL */}
      <CreateUserModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        roles={roles}
        orgs={orgs}
      />

      {/* 6. EDIT PROFILE MODAL */}
      {editProfileUser && (
        <EditProfileModal
          user={editProfileUser}
          onClose={() => setEditProfileUser(null)}
        />
      )}

      {/* 7. CHANGE STATUS / SUSPEND MODAL */}
      {statusModalUser && (
        <ChangeStatusModal
          user={statusModalUser}
          onClose={() => setStatusModalUser(null)}
        />
      )}

      {/* 8. ASSIGN ROLES MODAL */}
      {rolesModalUser && (
        <AssignRolesModal
          user={rolesModalUser}
          roles={roles}
          onClose={() => setRolesModalUser(null)}
        />
      )}

      {/* 9. USER DETAIL DRAWER / MODAL */}
      {detailsDrawerUserId && (
        <UserDetailsDrawer
          userId={detailsDrawerUserId}
          onClose={() => setDetailsDrawerUserId(null)}
          onEdit={() => {
            const u = users.find((x) => x.id === detailsDrawerUserId);
            if (u) setEditProfileUser(u);
          }}
          onDelete={() => {
            if (confirm('Are you sure you want to delete this user? All active sessions will be revoked.')) {
              deleteMutation.mutate(detailsDrawerUserId);
            }
          }}
        />
      )}
    </div>
  );
}

// ============================================================================
// SUB-MODALS & PROFILE DRAWER
// ============================================================================

function CreateUserModal({ open, onClose, roles, orgs }: { open: boolean; onClose: () => void; roles: any[]; orgs: any[] }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState(roles[0]?.id || '');
  const [orgId, setOrgId] = useState(orgs[0]?.id || '');

  const createMutation = useMutation({
    mutationFn: () =>
      api.users.createUser({
        email,
        displayName,
        password,
        roleIds: roleId ? [roleId] : [],
        orgId: orgId || undefined,
        isActive: true,
      }),
    onSuccess: (u) => {
      toast.success(`User "${u.displayName}" created successfully.`);
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
      setEmail('');
      setDisplayName('');
      setPassword('');
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to create user.'),
  });

  return (
    <Modal open={open} onClose={onClose} title="Add New User Account">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createMutation.mutate();
        }}
        className="space-y-4"
      >
        <Field label="Full Name">
          <input
            className="field"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Alex Vance"
          />
        </Field>

        <Field label="Email Address">
          <input
            className="field"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="alex.vance@studio.com"
          />
        </Field>

        <Field label="Temporary Password">
          <input
            className="field"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min. 8 characters"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Initial Role">
            <select
              className="field"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </Field>

          <Field label="Primary Workspace">
            <select
              className="field"
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
            >
              <option value="">(None)</option>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button type="submit" disabled={createMutation.isPending} className="btn-primary text-xs">
            {createMutation.isPending && <Spinner />}
            Create Account
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditProfileModal({ user, onClose }: { user: UserDirectoryItem; onClose: () => void }) {
  const qc = useQueryClient();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');

  const updateMutation = useMutation({
    mutationFn: () =>
      api.users.updateProfile(user.id, {
        displayName,
        avatarUrl: avatarUrl.trim() || null,
      }),
    onSuccess: () => {
      toast.success('User profile updated.');
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to update profile.'),
  });

  return (
    <Modal open onClose={onClose} title={`Edit Profile — ${user.displayName}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateMutation.mutate();
        }}
        className="space-y-4"
      >
        <Field label="Full Name">
          <input
            className="field"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </Field>

        <Field label="Avatar URL">
          <input
            className="field"
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button type="submit" disabled={updateMutation.isPending} className="btn-primary text-xs">
            {updateMutation.isPending && <Spinner />}
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ChangeStatusModal({ user, onClose }: { user: UserDirectoryItem; onClose: () => void }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AccountStatus>(user.status);
  const [reason, setReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  const statusMutation = useMutation({
    mutationFn: () =>
      api.users.updateStatusFull(user.id, {
        status,
        reason: reason || undefined,
        adminNotes: adminNotes || undefined,
      }),
    onSuccess: () => {
      toast.success(`Account status transitioned to "${status}".`);
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    },
    onError: (err: any) => toast.error(err?.message || 'Status transition failed.'),
  });

  return (
    <Modal open onClose={onClose} title={`Account Status Management — ${user.displayName}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          statusMutation.mutate();
        }}
        className="space-y-4"
      >
        <Field label="Target Account Status">
          <select
            className="field"
            value={status}
            onChange={(e) => setStatus(e.target.value as AccountStatus)}
          >
            <option value="active">Active (Normal access)</option>
            <option value="inactive">Inactive (Access paused)</option>
            <option value="suspended">Suspended (Immediate token/session block)</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </Field>

        {status === 'suspended' && (
          <>
            <Field label="Suspension Reason (Required for audit)">
              <input
                className="field"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Terms violation or credential compromise investigation"
              />
            </Field>

            <Field label="Internal Administrator Notes">
              <textarea
                className="field h-20"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Confidential notes regarding review conditions..."
              />
            </Field>
          </>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button type="submit" disabled={statusMutation.isPending} className="btn-primary text-xs">
            {statusMutation.isPending && <Spinner />}
            Confirm Status Change
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AssignRolesModal({ user, roles, onClose }: { user: UserDirectoryItem; roles: any[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(
    user.roles.map((r) => r.id)
  );

  const rolesMutation = useMutation({
    mutationFn: () => api.users.setRoles(user.id, selectedRoleIds),
    onSuccess: () => {
      toast.success('Assigned roles updated.');
      qc.invalidateQueries({ queryKey: ['users'] });
      onClose();
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to update roles.'),
  });

  const toggleRole = (rid: string) => {
    setSelectedRoleIds((prev) =>
      prev.includes(rid) ? prev.filter((id) => id !== rid) : [...prev, rid]
    );
  };

  return (
    <Modal open onClose={onClose} title={`Assign Roles — ${user.displayName}`}>
      <div className="space-y-4">
        <p className="text-xs text-mist-400">
          Select role assignments for this user. Roles grant cumulative RBAC capabilities.
        </p>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {roles.map((r) => {
            const isChecked = selectedRoleIds.includes(r.id);
            return (
              <label
                key={r.id}
                className={cn(
                  'flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all',
                  isChecked
                    ? 'border-brand-500/60 bg-brand-500/10'
                    : 'border-ink-800 bg-ink-950/60 hover:border-ink-700'
                )}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-white">{r.name}</span>
                    <Badge tone={r.slug === 'super_admin' ? 'brand' : 'neutral'} className="text-[9px]">
                      {r.slug}
                    </Badge>
                  </div>
                  {r.description && <p className="text-[11px] text-mist-500 mt-0.5">{r.description}</p>}
                </div>
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleRole(r.id)}
                  className="rounded border-ink-700 bg-ink-900 text-brand-500"
                />
              </label>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="btn-ghost text-xs">
            Cancel
          </button>
          <button
            onClick={() => rolesMutation.mutate()}
            disabled={rolesMutation.isPending}
            className="btn-primary text-xs"
          >
            {rolesMutation.isPending && <Spinner />}
            Save Role Assignments
          </button>
        </div>
      </div>
    </Modal>
  );
}

function UserDetailsDrawer({ userId, onClose, onEdit, onDelete }: { userId: string; onClose: () => void; onEdit: () => void; onDelete: () => void }) {
  const qc = useQueryClient();
  const { data: user, isLoading } = useQuery<UserDetails>({
    queryKey: ['user', 'details', userId],
    queryFn: () => api.users.details(userId),
  });

  const resetMutation = useMutation({
    mutationFn: () => api.users.initiatePasswordReset(userId),
    onSuccess: (data) => {
      toast.success(data.message);
      prompt('Copy generated password reset link:', `${window.location.origin}${data.resetUrl}`);
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to initiate reset.'),
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: () => api.users.revokeAllSessions(userId),
    onSuccess: (data) => {
      toast.success((data as any)?.message || 'Sessions revoked successfully');
      qc.invalidateQueries({ queryKey: ['user', 'details', userId] });
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to revoke sessions.'),
  });

  if (isLoading || !user) {
    return (
      <Modal open onClose={onClose} title="User Profile">
        <PageLoader />
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title={`User Profile — ${user.displayName}`} wide>
      <div className="space-y-6 max-h-[75vh] overflow-y-auto pr-1">
        {/* Header summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-ink-950/80 border border-ink-800">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-lg font-bold text-white uppercase">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
              ) : (
                user.displayName.charAt(0) || user.email.charAt(0)
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-white">{user.displayName}</h3>
                <Badge
                  tone={
                    user.status === 'active'
                      ? 'ok'
                      : user.status === 'suspended'
                      ? 'bad'
                      : 'neutral'
                  }
                  className="capitalize text-[10px]"
                >
                  {user.status}
                </Badge>
              </div>
              <p className="text-xs text-mist-400 font-mono">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => resetMutation.mutate()}
              disabled={resetMutation.isPending}
              className="btn-ghost !px-3 !py-1.5 text-xs flex items-center gap-1.5"
            >
              <Key className="h-3.5 w-3.5 text-brand-400" />
              <span>Reset Password</span>
            </button>
            <button
              onClick={() => revokeSessionsMutation.mutate()}
              disabled={revokeSessionsMutation.isPending}
              className="btn-ghost !px-3 !py-1.5 text-xs flex items-center gap-1.5 text-amber-400"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Revoke Sessions</span>
            </button>
          </div>
        </div>

        {/* Suspension alert if suspended */}
        {user.activeSuspension && (
          <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 space-y-1 text-xs">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4" />
              <span>Account Suspended by {user.activeSuspension.suspended_by_name || 'Admin'}</span>
            </div>
            <p className="text-mist-300"><strong>Reason:</strong> {user.activeSuspension.reason}</p>
            {user.activeSuspension.admin_notes && (
              <p className="text-mist-400"><strong>Admin Notes:</strong> {user.activeSuspension.admin_notes}</p>
            )}
          </div>
        )}

        {/* Roles & Permissions */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase text-mist-400">Assigned Roles</h4>
          <div className="flex flex-wrap gap-2">
            {user.roles.map((r) => (
              <Badge key={r.id} tone="brand">
                {r.name}
              </Badge>
            ))}
          </div>
        </div>

        {/* Memberships */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="panel p-4 bg-ink-950/60 border border-ink-800 rounded-xl space-y-2">
            <span className="text-xs font-semibold uppercase text-mist-400 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-brand-400" />
              Organizations & Workspaces
            </span>
            <div className="space-y-1.5 text-xs">
              {user.workspaces.map((w) => (
                <div key={w.id} className="flex justify-between items-center text-mist-300">
                  <span>{w.name}</span>
                  <Badge tone="neutral" className="text-[9px] capitalize">{w.role}</Badge>
                </div>
              ))}
              {user.workspaces.length === 0 && <span className="text-mist-500 text-xs">No workspaces assigned</span>}
            </div>
          </div>

          <div className="panel p-4 bg-ink-950/60 border border-ink-800 rounded-xl space-y-2">
            <span className="text-xs font-semibold uppercase text-mist-400 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-purple-400" />
              Teams & Departments
            </span>
            <div className="space-y-1.5 text-xs">
              {user.teams.map((t) => (
                <div key={t.id} className="flex justify-between items-center text-mist-300">
                  <span>{t.name} {t.departmentName && `(${t.departmentName})`}</span>
                  <Badge tone="neutral" className="text-[9px] capitalize">{t.role}</Badge>
                </div>
              ))}
              {user.teams.length === 0 && <span className="text-mist-500 text-xs">No teams assigned</span>}
            </div>
          </div>
        </div>

        {/* Recent Active Sessions */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase text-mist-400">Active Sessions</h4>
          <div className="divide-y divide-ink-800 rounded-xl border border-ink-800 bg-ink-950/60 text-xs">
            {user.recentSessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between p-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{s.device} · {s.browser}</span>
                    <Badge tone={s.isActive ? 'ok' : 'neutral'} className="text-[9px]">
                      {s.isActive ? 'Active' : 'Revoked'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-mist-500 font-mono">
                    IP: {s.ip_address || '127.0.0.1'} · Created {fmtDateTime(s.createdAt)}
                  </p>
                </div>
                <span className="text-[11px] text-mist-400">
                  Expires {fmtDate(s.expires_at)}
                </span>
              </div>
            ))}
            {user.recentSessions.length === 0 && (
              <p className="p-3 text-mist-500 text-xs">No recorded sessions.</p>
            )}
          </div>
        </div>

        {/* Audit history */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase text-mist-400">Recent Audit Activity</h4>
          <div className="divide-y divide-ink-800 rounded-xl border border-ink-800 bg-ink-950/60 text-xs">
            {user.recentAuditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between p-2.5">
                <span className="font-mono text-mist-300">{log.action}</span>
                <span className="text-[11px] text-mist-500 font-mono">{fmtDateTime(log.created_at)}</span>
              </div>
            ))}
            {user.recentAuditLogs.length === 0 && (
              <p className="p-3 text-mist-500 text-xs">No recent audit logs.</p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-ink-800">
          <button
            onClick={onDelete}
            className="btn-ghost text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 flex items-center gap-1.5"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete User</span>
          </button>
          <button onClick={onClose} className="btn-ghost text-xs">
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

