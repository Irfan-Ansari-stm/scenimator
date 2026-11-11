'use client';

import React, { useState } from 'react';
import {
  Shield, ShieldCheck, ShieldAlert, Users, Copy, Plus, Search,
  Edit3, Trash2, CheckCircle2, XCircle, ArrowUpRight, History,
  Key, RefreshCw, ChevronRight, UserPlus, Lock, Unlock, Filter, AlertTriangle
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Modal, Field, Spinner, PageLoader, Badge, errMsg, Empty } from '@/components/ui';
import { fmtDate, fmtDateTime, cn } from '@/lib/utils';
import type { RbacRoleItem, RbacRoleDetails, RbacRoleHistoryEntry, RbacRoleStats } from '@/lib/types';

export function RolesCatalog() {
  const qc = useQueryClient();
  const { user: currentUser } = useAuth();

  // Search & Filters
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all'); // all, system, custom
  const [statusFilter, setStatusFilter] = useState('all'); // all, active, inactive

  // Modals & Drawers
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailsRoleId, setDetailsRoleId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<RbacRoleItem | null>(null);
  const [duplicateRole, setDuplicateRole] = useState<RbacRoleItem | null>(null);
  const [assignRole, setAssignRole] = useState<RbacRoleItem | null>(null);
  const [historyRoleId, setHistoryRoleId] = useState<string | null>(null);
  const [deleteConfirmRole, setDeleteConfirmRole] = useState<RbacRoleItem | null>(null);

  // Queries
  const statsQuery = useQuery<RbacRoleStats>({
    queryKey: ['rbac', 'roleStats'],
    queryFn: () => api.rbac.roleStats(),
  });

  const rolesQuery = useQuery({
    queryKey: ['rbac', 'roles', { search, scope: scopeFilter, type: typeFilter, status: statusFilter }],
    queryFn: () => api.rbac.listRoles({
      search: search.trim() || undefined,
      scope: scopeFilter !== 'all' ? scopeFilter : undefined,
      isSystem: typeFilter === 'system' ? true : typeFilter === 'custom' ? false : undefined,
      isActive: statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : undefined,
      limit: 100,
    }),
  });

  const roleDetailsQuery = useQuery<RbacRoleDetails>({
    queryKey: ['rbac', 'roleDetails', detailsRoleId],
    queryFn: () => api.rbac.getRole(detailsRoleId!),
    enabled: Boolean(detailsRoleId),
  });

  const roleHistoryQuery = useQuery<RbacRoleHistoryEntry[]>({
    queryKey: ['rbac', 'roleHistory', historyRoleId],
    queryFn: () => api.rbac.getRoleHistory(historyRoleId!),
    enabled: Boolean(historyRoleId),
  });

  const usersListQuery = useQuery({
    queryKey: ['users', 'pickerList'],
    queryFn: () => api.users.directory({ limit: 100 }),
    enabled: Boolean(assignRole),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: { name: string; slug?: string; description?: string; scope?: string; isActive?: boolean }) =>
      api.rbac.createRole(data),
    onSuccess: (newRole) => {
      toast.success(`Role '${newRole.name}' created successfully`);
      setCreateModalOpen(false);
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: string; name?: string; description?: string; scope?: string; isActive?: boolean }) =>
      api.rbac.updateRole(data.id, data),
    onSuccess: () => {
      toast.success('Role updated successfully');
      setEditRole(null);
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const duplicateMutation = useMutation({
    mutationFn: (data: { id: string; name: string; slug?: string; description?: string }) =>
      api.rbac.duplicateRole(data.id, data),
    onSuccess: (dup) => {
      toast.success(`Role duplicated as '${dup.name}'`);
      setDuplicateRole(null);
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.rbac.deleteRole(id),
    onSuccess: (res) => {
      toast.success(res.message || 'Role deleted');
      setDeleteConfirmRole(null);
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const assignUserMutation = useMutation({
    mutationFn: (data: { roleId: string; userIds: string[] }) =>
      api.rbac.assignUsers(data.roleId, data.userIds),
    onSuccess: () => {
      toast.success('User assignments updated');
      qc.invalidateQueries({ queryKey: ['rbac'] });
      if (detailsRoleId) {
        qc.invalidateQueries({ queryKey: ['rbac', 'roleDetails', detailsRoleId] });
      }
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const removeUserMutation = useMutation({
    mutationFn: (data: { roleId: string; userId: string }) =>
      api.rbac.removeUser(data.roleId, data.userId),
    onSuccess: () => {
      toast.success('User removed from role');
      qc.invalidateQueries({ queryKey: ['rbac'] });
      if (detailsRoleId) {
        qc.invalidateQueries({ queryKey: ['rbac', 'roleDetails', detailsRoleId] });
      }
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const roles = rolesQuery.data?.roles || [];

  return (
    <div className="space-y-6">
      {/* Top Banner & Title */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
            <Shield className="h-6 w-6 text-brand-400" />
            Roles Catalog
          </h1>
          <p className="text-xs text-mist-400 mt-1">
            Centrally define, catalog, and configure enterprise role definitions across platform, organization, and workspace scopes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              qc.invalidateQueries({ queryKey: ['rbac'] });
              toast.info('Refreshed roles catalog');
            }}
            className="flex items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-1.5 text-xs font-medium text-mist-300 hover:bg-ink-800 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-ink-950 shadow hover:bg-brand-400 transition"
          >
            <Plus className="h-4 w-4" />
            Create Role
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-mist-400 uppercase tracking-wider">Total Roles</div>
          <div className="mt-1 text-2xl font-bold text-mist-100">{stats?.totalRoles ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">All registered roles</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-indigo-400 uppercase tracking-wider">System Roles</div>
          <div className="mt-1 text-2xl font-bold text-indigo-300">{stats?.systemRoles ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Core immutable presets</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-cyan-400 uppercase tracking-wider">Custom Roles</div>
          <div className="mt-1 text-2xl font-bold text-cyan-300">{stats?.customRoles ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Tenant-created definitions</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-emerald-400 uppercase tracking-wider">Active Status</div>
          <div className="mt-1 text-2xl font-bold text-emerald-300">{stats?.activeRoles ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">{stats?.inactiveRoles || 0} inactive</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-brand-400 uppercase tracking-wider">Assignments</div>
          <div className="mt-1 text-2xl font-bold text-brand-300">{stats?.totalAssignments ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Assigned user grants</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-amber-400 uppercase tracking-wider">Unassigned</div>
          <div className="mt-1 text-2xl font-bold text-amber-300">{stats?.unassignedRoles ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Roles with 0 members</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-900/50 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roles by name, slug, or description..."
            className="w-full rounded-lg border border-ink-800 bg-ink-950 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Scopes</option>
            <option value="platform">Platform Scope</option>
            <option value="organization">Organization Scope</option>
            <option value="workspace">Workspace Scope</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">System & Custom</option>
            <option value="system">System Roles Only</option>
            <option value="custom">Custom Roles Only</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Roles Catalog Table */}
      {rolesQuery.isLoading ? (
        <div className="p-8"><PageLoader /></div>
      ) : roles.length === 0 ? (
        <div className="rounded-xl border border-ink-800 bg-ink-900/30 p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-mist-400 mb-2" />
          <h3 className="text-sm font-semibold text-mist-200">No roles found</h3>
          <p className="text-xs text-mist-400 mt-1">Try adjusting your search criteria or create a custom role.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-ink-800 bg-ink-950 shadow-sm">
          <table className="w-full text-left text-xs text-mist-300">
            <thead className="border-b border-ink-800 bg-ink-900/60 text-[11px] font-semibold uppercase text-mist-400">
              <tr>
                <th className="px-4 py-3">Role Identity</th>
                <th className="px-3 py-3">Scope & Context</th>
                <th className="px-3 py-3">Assigned Users</th>
                <th className="px-3 py-3">Permissions Granted</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-850">
              {roles.map((role) => {
                const isSuperAdminRole = role.slug === 'super_admin';
                return (
                  <tr key={role.id} className="hover:bg-ink-900/40 transition">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-bold text-xs',
                          isSuperAdminRole 
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-400' 
                            : role.is_system 
                            ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                            : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
                        )}>
                          <Shield className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-mist-100">{role.name}</span>
                            {role.is_system ? (
                              <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium text-indigo-400 border border-indigo-500/30">
                                System
                              </span>
                            ) : (
                              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-400 border border-cyan-500/30">
                                Custom
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-mist-400 font-mono mt-0.5 flex items-center gap-1.5">
                            <span>{role.slug}</span>
                            {role.description && (
                              <span className="text-mist-400 truncate max-w-xs font-sans">
                                • {role.description}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-3.5">
                      <div className="flex flex-col gap-0.5">
                        <span className={cn(
                          'inline-flex items-center w-fit rounded px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider',
                          role.scope === 'platform' && 'bg-purple-500/15 text-purple-300 border border-purple-500/30',
                          role.scope === 'organization' && 'bg-blue-500/15 text-blue-300 border border-blue-500/30',
                          role.scope === 'workspace' && 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
                        )}>
                          {role.scope}
                        </span>
                        {role.organization_name && (
                          <span className="text-[10px] text-mist-400 truncate max-w-[140px]">
                            Org: {role.organization_name}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3.5">
                      <button
                        onClick={() => {
                          setDetailsRoleId(role.id);
                        }}
                        className="flex items-center gap-1.5 text-mist-200 hover:text-brand-300 transition"
                      >
                        <Users className="h-3.5 w-3.5 text-mist-400" />
                        <span className="font-semibold">{role.user_count}</span>
                        <span className="text-mist-400 text-[11px]">users</span>
                      </button>
                    </td>

                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-1.5 text-mist-200">
                        <Key className="h-3.5 w-3.5 text-brand-400" />
                        <span className="font-semibold">
                          {isSuperAdminRole ? 'All (100%)' : role.permission_count}
                        </span>
                        {!isSuperAdminRole && <span className="text-mist-400 text-[11px]">perms</span>}
                      </div>
                    </td>

                    <td className="px-3 py-3.5">
                      {role.is_active ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium text-[11px]">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-mist-400 font-medium text-[11px]">
                          <span className="h-1.5 w-1.5 rounded-full bg-mist-500" />
                          Inactive
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setDetailsRoleId(role.id)}
                          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-mist-100 transition"
                          title="View Details & Permissions"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setAssignRole(role)}
                          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-brand-300 transition"
                          title="Assign Users"
                        >
                          <UserPlus className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDuplicateRole(role)}
                          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-cyan-300 transition"
                          title="Duplicate Role"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setHistoryRoleId(role.id)}
                          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-mist-200 transition"
                          title="Audit History"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setEditRole(role)}
                          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-amber-300 transition"
                          title="Edit Role"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        {!role.is_system && (
                          <button
                            onClick={() => setDeleteConfirmRole(role)}
                            className="rounded p-1 text-mist-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
                            title="Delete Role"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* CREATE ROLE MODAL */}
      <CreateRoleModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={(data) => createMutation.mutate(data)}
        isPending={createMutation.isPending}
      />

      {/* EDIT ROLE MODAL */}
      {editRole && (
        <EditRoleModal
          role={editRole}
          open={Boolean(editRole)}
          onClose={() => setEditRole(null)}
          onSubmit={(data) => updateMutation.mutate({ id: editRole.id, ...data })}
          isPending={updateMutation.isPending}
        />
      )}

      {/* DUPLICATE ROLE MODAL */}
      {duplicateRole && (
        <DuplicateRoleModal
          role={duplicateRole}
          open={Boolean(duplicateRole)}
          onClose={() => setDuplicateRole(null)}
          onSubmit={(data) => duplicateMutation.mutate({ id: duplicateRole.id, ...data })}
          isPending={duplicateMutation.isPending}
        />
      )}

      {/* ASSIGN USERS MODAL */}
      {assignRole && (
        <AssignUsersModal
          role={assignRole}
          open={Boolean(assignRole)}
          onClose={() => setAssignRole(null)}
          users={usersListQuery.data?.users || []}
          isLoadingUsers={usersListQuery.isLoading}
          onAssign={(userIds) => assignUserMutation.mutate({ roleId: assignRole.id, userIds })}
          isPending={assignUserMutation.isPending}
        />
      )}

      {/* ROLE DETAILS DRAWER */}
      {detailsRoleId && (
        <RoleDetailsDrawer
          roleId={detailsRoleId}
          details={roleDetailsQuery.data}
          isLoading={roleDetailsQuery.isLoading}
          onClose={() => setDetailsRoleId(null)}
          onRemoveUser={(userId) => removeUserMutation.mutate({ roleId: detailsRoleId, userId })}
          onOpenAssign={() => {
            const role = roles.find((r) => r.id === detailsRoleId);
            if (role) setAssignRole(role);
          }}
        />
      )}

      {/* AUDIT HISTORY MODAL */}
      {historyRoleId && (
        <RoleHistoryModal
          roleId={historyRoleId}
          history={roleHistoryQuery.data || []}
          isLoading={roleHistoryQuery.isLoading}
          onClose={() => setHistoryRoleId(null)}
        />
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleteConfirmRole && (
        <Modal
          open={Boolean(deleteConfirmRole)}
          onClose={() => setDeleteConfirmRole(null)}
          title="Delete Custom Role"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div className="flex items-center gap-3 p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <div>
                Are you sure you want to permanently delete role <strong className="text-white">{deleteConfirmRole.name}</strong>?
                This action cannot be undone.
              </div>
            </div>
            {deleteConfirmRole.user_count > 0 && (
              <p className="text-amber-400">
                Warning: This role currently has {deleteConfirmRole.user_count} assigned user(s). The system requires removing assigned users before deletion.
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmRole(null)}
                className="px-3 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteConfirmRole.id)}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-500 disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Role'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

function CreateRoleModal({
  open,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; slug?: string; description?: string; scope: string; isActive: boolean }) => void;
  isPending: boolean;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState('platform');
  const [isActive, setIsActive] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Role name is required.');
    onSubmit({
      name: name.trim(),
      slug: slug.trim() || undefined,
      description: description.trim() || undefined,
      scope,
      isActive,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Enterprise Role">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <Field label="Role Display Name" required>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slug) {
                setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 50));
              }
            }}
            placeholder="e.g. Lead Animator or Compliance Auditor"
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <Field label="Role Identifier (Slug)" description="Lowercase letters, numbers, underscores and hyphens.">
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
            placeholder="e.g. lead_animator"
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 font-mono focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <Field label="Role Description">
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the duties, responsibilities, and permissions for this role..."
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="RBAC Scope">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
            >
              <option value="platform">Platform (Global SaaS)</option>
              <option value="organization">Organization Context</option>
              <option value="workspace">Workspace Specific</option>
            </select>
          </Field>

          <Field label="Initial Status">
            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="role-active-check"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-ink-800 bg-ink-950 text-brand-500 focus:ring-0"
              />
              <label htmlFor="role-active-check" className="text-mist-200 cursor-pointer">
                Active immediately
              </label>
            </div>
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="px-4 py-1.5 rounded-lg bg-brand-500 text-ink-950 font-semibold hover:bg-brand-400 disabled:opacity-50"
          >
            {isPending ? 'Creating...' : 'Create Role'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditRoleModal({
  role,
  open,
  onClose,
  onSubmit,
  isPending,
}: {
  role: RbacRoleItem;
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name?: string; description?: string; scope?: string; isActive?: boolean }) => void;
  isPending: boolean;
}) {
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description || '');
  const [scope, setScope] = useState(role.scope);
  const [isActive, setIsActive] = useState(role.is_active);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Role name is required.');
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      scope,
      isActive,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title={`Edit Role: ${role.name}`}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <Field label="Role Name" required>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <Field label="Role Identifier">
          <input
            type="text"
            disabled
            value={role.slug}
            className="w-full rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-2 text-mist-400 font-mono cursor-not-allowed"
          />
          <p className="text-[10px] text-mist-400 mt-1">Role slug cannot be modified after creation.</p>
        </Field>

        <Field label="Description">
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Scope">
            <select
              value={scope}
              disabled={role.is_system}
              onChange={(e) => setScope(e.target.value as any)}
              className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none disabled:opacity-50"
            >
              <option value="platform">Platform</option>
              <option value="organization">Organization</option>
              <option value="workspace">Workspace</option>
            </select>
          </Field>

          <Field label="Status">
            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="edit-role-active"
                checked={isActive}
                disabled={role.slug === 'super_admin'}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-ink-800 bg-ink-950 text-brand-500"
              />
              <label htmlFor="edit-role-active" className="text-mist-200 cursor-pointer">
                Role is active
              </label>
            </div>
            {role.slug === 'super_admin' && (
              <p className="text-[10px] text-amber-400 mt-1">Super Admin cannot be deactivated.</p>
            )}
          </Field>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="px-4 py-1.5 rounded-lg bg-brand-500 text-ink-950 font-semibold hover:bg-brand-400 disabled:opacity-50"
          >
            {isPending ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DuplicateRoleModal({
  role,
  open,
  onClose,
  onSubmit,
  isPending,
}: {
  role: RbacRoleItem;
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; slug?: string; description?: string }) => void;
  isPending: boolean;
}) {
  const [name, setName] = useState(`${role.name} (Copy)`);
  const [slug, setSlug] = useState(`${role.slug}_copy`);
  const [description, setDescription] = useState(role.description || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Role name is required.');
    onSubmit({
      name: name.trim(),
      slug: slug.trim() || undefined,
      description: description.trim() || undefined,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title={`Duplicate Role: ${role.name}`}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <p className="text-mist-400">
          This will duplicate all {role.permission_count} permissions from <strong>{role.name}</strong> into a brand new custom role.
        </p>

        <Field label="New Role Name" required>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <Field label="New Role Slug">
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 font-mono focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <Field label="Description">
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-3 border-t border-ink-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="px-4 py-1.5 rounded-lg bg-brand-500 text-ink-950 font-semibold hover:bg-brand-400 disabled:opacity-50"
          >
            {isPending ? 'Duplicating...' : 'Duplicate Role'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AssignUsersModal({
  role,
  open,
  onClose,
  users,
  isLoadingUsers,
  onAssign,
  isPending,
}: {
  role: RbacRoleItem;
  open: boolean;
  onClose: () => void;
  users: Array<{ id: string; email: string; displayName: string }>;
  isLoadingUsers: boolean;
  onAssign: (userIds: string[]) => void;
  isPending: boolean;
}) {
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');

  const filteredUsers = users.filter((u) =>
    u.displayName.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  const toggleUser = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = () => {
    if (selectedUserIds.length === 0) {
      return toast.error('Select at least one user to assign.');
    }
    onAssign(selectedUserIds);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={`Assign Users to '${role.name}'`} wide>
      <div className="space-y-4 text-xs">
        <p className="text-mist-400">
          Select users from the directory to grant them the <strong>{role.name}</strong> role.
        </p>

        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-400" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search users by name or email..."
            className="w-full rounded-lg border border-ink-800 bg-ink-950 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
          />
        </div>

        {isLoadingUsers ? (
          <div className="py-8"><Spinner /></div>
        ) : (
          <div className="max-h-60 overflow-y-auto divide-y divide-ink-850 rounded-lg border border-ink-800 bg-ink-950 p-1">
            {filteredUsers.length === 0 ? (
              <div className="p-4 text-center text-mist-400">No users found.</div>
            ) : (
              filteredUsers.map((u) => {
                const isSelected = selectedUserIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    className="flex items-center justify-between p-2.5 hover:bg-ink-900 rounded cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleUser(u.id)}
                        className="h-4 w-4 rounded border-ink-800 bg-ink-900 text-brand-500 focus:ring-0"
                      />
                      <div>
                        <div className="font-semibold text-mist-100">{u.displayName}</div>
                        <div className="text-[11px] text-mist-400">{u.email}</div>
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-ink-800">
          <span className="text-mist-400">
            {selectedUserIds.length} user(s) selected
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isPending || selectedUserIds.length === 0}
              onClick={handleSave}
              className="px-4 py-1.5 rounded-lg bg-brand-500 text-ink-950 font-semibold hover:bg-brand-400 disabled:opacity-50"
            >
              {isPending ? 'Assigning...' : 'Assign Selected Users'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function RoleDetailsDrawer({
  roleId,
  details,
  isLoading,
  onClose,
  onRemoveUser,
  onOpenAssign,
}: {
  roleId: string;
  details?: RbacRoleDetails;
  isLoading: boolean;
  onClose: () => void;
  onRemoveUser: (userId: string) => void;
  onOpenAssign: () => void;
}) {
  const [activeTab, setActiveTab] = useState<'permissions' | 'users'>('permissions');

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col border-l border-ink-800 bg-ink-950 shadow-2xl animate-in slide-in-from-right duration-200">
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-ink-800 p-4 bg-ink-900/60">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-brand-400" />
          <div>
            <h2 className="text-sm font-bold text-mist-100">
              {details?.name || 'Role Details'}
            </h2>
            <div className="text-[11px] text-mist-400 font-mono">
              {details?.slug}
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
        >
          <XCircle className="h-5 w-5" />
        </button>
      </div>

      {isLoading || !details ? (
        <div className="flex-1 p-8"><PageLoader /></div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Metadata Card */}
          <div className="rounded-lg border border-ink-800 bg-ink-900/40 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-mist-400">Scope:</span>
              <span className="font-semibold text-mist-200 uppercase">{details.scope}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-mist-400">Type:</span>
              <span className="font-semibold text-mist-200">
                {details.is_system ? 'System Preset' : 'Custom Definition'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-mist-400">Created:</span>
              <span className="text-mist-300">{fmtDate(details.created_at)}</span>
            </div>
            {details.description && (
              <div className="pt-2 border-t border-ink-800/60 text-mist-300">
                {details.description}
              </div>
            )}
          </div>

          {/* Tab Selector */}
          <div className="flex border-b border-ink-800">
            <button
              onClick={() => setActiveTab('permissions')}
              className={cn(
                'flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition',
                activeTab === 'permissions'
                  ? 'border-brand-500 text-brand-300'
                  : 'border-transparent text-mist-400 hover:text-mist-200'
              )}
            >
              <Key className="h-3.5 w-3.5" />
              Permissions ({details.permissions.length})
            </button>
            <button
              onClick={() => setActiveTab('users')}
              className={cn(
                'flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition',
                activeTab === 'users'
                  ? 'border-brand-500 text-brand-300'
                  : 'border-transparent text-mist-400 hover:text-mist-200'
              )}
            >
              <Users className="h-3.5 w-3.5" />
              Assigned Users ({details.users.length})
            </button>
          </div>

          {/* TAB 1: PERMISSIONS LIST */}
          {activeTab === 'permissions' && (
            <div className="space-y-2">
              {details.slug === 'super_admin' ? (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-300">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    Full Unrestricted Privileges
                  </div>
                  <p className="mt-1 text-[11px] text-amber-400/90">
                    The Super Administrator role possesses wild-card authorization across all platform modules, APIs, database actions, and workspace operations.
                  </p>
                </div>
              ) : details.permissions.length === 0 ? (
                <div className="p-6 text-center text-mist-400 border border-dashed border-ink-800 rounded-lg">
                  No permissions currently granted. Use the RBAC Permission Matrix to grant access.
                </div>
              ) : (
                <div className="divide-y divide-ink-850 rounded-lg border border-ink-800 bg-ink-900/30">
                  {details.permissions.map((p) => (
                    <div key={p.id} className="p-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-mist-200">{p.name}</div>
                        <div className="text-[11px] font-mono text-mist-400">{p.slug}</div>
                      </div>
                      <span className="rounded bg-ink-800 px-2 py-0.5 text-[10px] text-mist-300">
                        {p.module}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ASSIGNED USERS */}
          {activeTab === 'users' && (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-mist-400">Users with this role:</span>
                <button
                  onClick={onOpenAssign}
                  className="flex items-center gap-1 text-xs font-semibold text-brand-400 hover:text-brand-300"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Assign More
                </button>
              </div>

              {details.users.length === 0 ? (
                <div className="p-6 text-center text-mist-400 border border-dashed border-ink-800 rounded-lg">
                  No users currently assigned to this role.
                </div>
              ) : (
                <div className="divide-y divide-ink-850 rounded-lg border border-ink-800 bg-ink-900/30">
                  {details.users.map((u) => (
                    <div key={u.id} className="p-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-mist-100">{u.displayName}</div>
                        <div className="text-[11px] text-mist-400">{u.email}</div>
                      </div>
                      <button
                        onClick={() => onRemoveUser(u.id)}
                        disabled={details.slug === 'super_admin' && details.users.length <= 1}
                        className="rounded p-1 text-mist-400 hover:bg-rose-500/10 hover:text-rose-400 transition disabled:opacity-30"
                        title="Remove user from role"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RoleHistoryModal({
  roleId,
  history,
  isLoading,
  onClose,
}: {
  roleId: string;
  history: RbacRoleHistoryEntry[];
  isLoading: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={true} onClose={onClose} title="Role Change Audit Log" wide>
      <div className="space-y-4 text-xs">
        <p className="text-mist-400">
          Tamper-evident log of changes made to role attributes, permission grants, and user memberships.
        </p>

        {isLoading ? (
          <div className="py-8"><Spinner /></div>
        ) : history.length === 0 ? (
          <div className="p-6 text-center text-mist-400">No change history recorded yet.</div>
        ) : (
          <div className="max-h-72 overflow-y-auto divide-y divide-ink-850 rounded-lg border border-ink-800 bg-ink-950">
            {history.map((h) => (
              <div key={h.id} className="p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-mist-200 capitalize">
                    {h.changeType.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[10px] text-mist-400">{fmtDateTime(h.createdAt)}</span>
                </div>
                <div className="text-[11px] text-mist-400">
                  Actor: <span className="text-mist-200">{h.actorName || h.actorEmail || 'System'}</span>
                </div>
                {h.details && Object.keys(h.details).length > 0 && (
                  <pre className="rounded bg-ink-900/80 p-2 text-[10px] font-mono text-mist-300 overflow-x-auto">
                    {JSON.stringify(h.details, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
