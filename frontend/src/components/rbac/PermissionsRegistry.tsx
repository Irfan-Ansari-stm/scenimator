'use client';

import React, { useState, useMemo } from 'react';
import {
  Key, Shield, ShieldCheck, ShieldAlert, Plus, Search,
  Edit3, Trash2, CheckCircle2, XCircle, Filter, RefreshCw,
  Layers, Lock, Unlock, AlertTriangle, ChevronDown, ChevronRight
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Modal, Field, Spinner, PageLoader, errMsg } from '@/components/ui';
import { fmtDate, cn } from '@/lib/utils';
import type { RbacPermissionItem, RbacPermissionStats } from '@/lib/types';

export function PermissionsRegistry() {
  const qc = useQueryClient();

  // Search & Filters
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all'); // all, system, custom
  const [statusFilter, setStatusFilter] = useState('all'); // all, active, inactive
  const [groupByModule, setGroupByModule] = useState(true);

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editPermission, setEditPermission] = useState<RbacPermissionItem | null>(null);
  const [deleteConfirmPermission, setDeleteConfirmPermission] = useState<RbacPermissionItem | null>(null);
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});

  // Queries
  const statsQuery = useQuery<RbacPermissionStats>({
    queryKey: ['rbac', 'permissionStats'],
    queryFn: () => api.rbac.permissionStats(),
  });

  const permissionsQuery = useQuery({
    queryKey: ['rbac', 'permissions', { search, module: moduleFilter, type: typeFilter, status: statusFilter }],
    queryFn: () => api.rbac.listPermissions({
      search: search.trim() || undefined,
      module: moduleFilter !== 'all' ? moduleFilter : undefined,
      isSystem: typeFilter === 'system' ? true : typeFilter === 'custom' ? false : undefined,
      isActive: statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : undefined,
      limit: 250,
    }),
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data: { name: string; slug: string; resource: string; action: string; module?: string; description?: string }) =>
      api.rbac.createPermission(data),
    onSuccess: (p) => {
      toast.success(`Permission '${p.name}' created successfully`);
      setCreateModalOpen(false);
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: string; name?: string; description?: string; module?: string; isActive?: boolean }) =>
      api.rbac.updatePermission(data.id, data),
    onSuccess: () => {
      toast.success('Permission updated successfully');
      setEditPermission(null);
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.rbac.deletePermission(id),
    onSuccess: (res) => {
      toast.success(res.message || 'Permission deleted');
      setDeleteConfirmPermission(null);
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const stats = statsQuery.data;
  const permissions = Array.isArray(permissionsQuery.data?.permissions) ? permissionsQuery.data.permissions : [];

  // Safe client-side grouping of permissions by module
  const modulesGrouped = useMemo(() => {
    const rawModules = permissionsQuery.data?.modules;
    if (rawModules && typeof rawModules === 'object' && !Array.isArray(rawModules)) {
      const valid: Record<string, RbacPermissionItem[]> = {};
      let hasValid = false;
      for (const [k, v] of Object.entries(rawModules)) {
        if (Array.isArray(v)) {
          valid[k] = v;
          hasValid = true;
        }
      }
      if (hasValid) return valid;
    }
    const fallback: Record<string, RbacPermissionItem[]> = {};
    for (const p of permissions) {
      const mod = p.module || 'General';
      if (!fallback[mod]) fallback[mod] = [];
      fallback[mod].push(p);
    }
    return fallback;
  }, [permissionsQuery.data?.modules, permissions]);

  // Unique modules list for filter dropdown
  const allModuleNames = useMemo(() => {
    if (stats?.modulesBreakdown) {
      return stats.modulesBreakdown.map((m) => m.module);
    }
    const names = new Set<string>();
    permissions.forEach((p) => names.add(p.module || 'General'));
    return Array.from(names).sort();
  }, [stats, permissions]);

  const toggleModuleAccordion = (mod: string) => {
    setExpandedModules((prev) => ({
      ...prev,
      [mod]: prev[mod] === undefined ? false : !prev[mod],
    }));
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Title */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
            <Key className="h-6 w-6 text-brand-400" />
            Permissions Registry
          </h1>
          <p className="text-xs text-mist-400 mt-1">
            Examine, audit, and register fine-grained authorization privileges across all system capabilities and API resources.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              qc.invalidateQueries({ queryKey: ['rbac'] });
              toast.info('Refreshed permissions registry');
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
            Register Permission
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-mist-400 uppercase tracking-wider">Total Privileges</div>
          <div className="mt-1 text-2xl font-bold text-mist-100">{stats?.totalPermissions ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Granular system operations</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-emerald-400 uppercase tracking-wider">Active Status</div>
          <div className="mt-1 text-2xl font-bold text-emerald-300">{stats?.activePermissions ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">{stats?.inactivePermissions || 0} disabled</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-indigo-400 uppercase tracking-wider">System Built-In</div>
          <div className="mt-1 text-2xl font-bold text-indigo-300">{stats?.systemPermissions ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Core engine safeguards</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-cyan-400 uppercase tracking-wider">Custom Privileges</div>
          <div className="mt-1 text-2xl font-bold text-cyan-300">{stats?.customPermissions ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Tenant-defined extensions</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-brand-400 uppercase tracking-wider">Active Modules</div>
          <div className="mt-1 text-2xl font-bold text-brand-300">{stats?.modulesCount ?? '—'}</div>
          <div className="mt-1 text-[10px] text-mist-400">Guarded subsystems</div>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-900/40 p-3.5">
          <div className="text-[11px] font-medium text-amber-400 uppercase tracking-wider">Assigned Ratio</div>
          <div className="mt-1 text-2xl font-bold text-amber-300">
            {stats ? Math.round((stats.assignedPermissions / (stats.totalPermissions || 1)) * 100) : 0}%
          </div>
          <div className="mt-1 text-[10px] text-mist-400">{stats?.unassignedPermissions || 0} unassigned</div>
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
            placeholder="Search permissions by name, slug (e.g. editor.render.create), or resource..."
            className="w-full rounded-lg border border-ink-800 bg-ink-950 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Modules ({allModuleNames.length})</option>
            {allModuleNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Types</option>
            <option value="system">System Core Only</option>
            <option value="custom">Custom Permissions Only</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <button
            type="button"
            onClick={() => setGroupByModule(!groupByModule)}
            className={cn(
              'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
              groupByModule
                ? 'border-brand-500/40 bg-brand-500/15 text-brand-300'
                : 'border-ink-800 bg-ink-950 text-mist-400 hover:text-mist-200'
            )}
          >
            Group by Module
          </button>
        </div>
      </div>

      {/* Permissions Content */}
      {permissionsQuery.isLoading ? (
        <div className="p-8"><PageLoader /></div>
      ) : permissions.length === 0 ? (
        <div className="rounded-xl border border-ink-800 bg-ink-900/30 p-8 text-center">
          <Key className="mx-auto h-8 w-8 text-mist-400 mb-2" />
          <h3 className="text-sm font-semibold text-mist-200">No permissions found</h3>
          <p className="text-xs text-mist-400 mt-1">Try relaxing your search query or module filter.</p>
        </div>
      ) : groupByModule ? (
        <div className="space-y-4">
          {Object.entries(modulesGrouped).map(([moduleName, modulePerms]) => {
            const isCollapsed = expandedModules[moduleName] === false;
            return (
              <div key={moduleName} className="rounded-xl border border-ink-800 bg-ink-950 overflow-hidden shadow-sm">
                {/* Module Header Bar */}
                <button
                  type="button"
                  onClick={() => toggleModuleAccordion(moduleName)}
                  className="flex w-full items-center justify-between border-b border-ink-800 bg-ink-900/60 px-4 py-3 text-left hover:bg-ink-900 transition"
                >
                  <div className="flex items-center gap-2.5">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-mist-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-mist-400" />
                    )}
                    <span className="font-bold text-mist-100 text-xs tracking-wide">
                      {moduleName}
                    </span>
                    <span className="rounded bg-ink-800 px-2 py-0.5 text-[10px] text-mist-400 font-mono">
                      {Array.isArray(modulePerms) ? modulePerms.length : 0} privileges
                    </span>
                  </div>
                </button>

                {!isCollapsed && (
                  <PermissionsTable
                    items={Array.isArray(modulePerms) ? modulePerms : []}
                    onEdit={(p) => setEditPermission(p)}
                    onDelete={(p) => setDeleteConfirmPermission(p)}
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-ink-800 bg-ink-950 overflow-hidden shadow-sm">
          <PermissionsTable
            items={Array.isArray(permissions) ? permissions : []}
            onEdit={(p) => setEditPermission(p)}
            onDelete={(p) => setDeleteConfirmPermission(p)}
          />
        </div>
      )}

      {/* CREATE MODAL */}
      <CreatePermissionModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={(data) => createMutation.mutate(data)}
        isPending={createMutation.isPending}
        existingModules={allModuleNames}
      />

      {/* EDIT MODAL */}
      {editPermission && (
        <EditPermissionModal
          permission={editPermission}
          open={Boolean(editPermission)}
          onClose={() => setEditPermission(null)}
          onSubmit={(data) => updateMutation.mutate({ id: editPermission.id, ...data })}
          isPending={updateMutation.isPending}
        />
      )}

      {/* DELETE CONFIRM */}
      {deleteConfirmPermission && (
        <Modal
          open={Boolean(deleteConfirmPermission)}
          onClose={() => setDeleteConfirmPermission(null)}
          title="Delete Custom Permission"
        >
          <div className="space-y-4 text-xs text-mist-300">
            <div className="flex items-center gap-3 p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <div>
                Are you sure you want to permanently delete permission <strong className="text-white">{deleteConfirmPermission.name}</strong>?
              </div>
            </div>
            {deleteConfirmPermission.assigned_roles_count > 0 && (
              <p className="text-amber-400">
                Warning: This permission is currently granted to {deleteConfirmPermission.assigned_roles_count} role(s).
                Deleting it will automatically revoke it from those roles.
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmPermission(null)}
                className="px-3 py-1.5 rounded-lg border border-ink-800 text-mist-300 hover:bg-ink-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteConfirmPermission.id)}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-500 disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete Permission'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function PermissionsTable({
  items,
  onEdit,
  onDelete,
}: {
  items: RbacPermissionItem[];
  onEdit: (p: RbacPermissionItem) => void;
  onDelete: (p: RbacPermissionItem) => void;
}) {
  const safeItems = Array.isArray(items) ? items : [];

  return (
    <table className="w-full text-left text-xs text-mist-300">
      <thead className="border-b border-ink-800 bg-ink-900/40 text-[11px] font-semibold uppercase text-mist-400">
        <tr>
          <th className="px-4 py-3">Permission Name & Slug</th>
          <th className="px-3 py-3">Resource Target</th>
          <th className="px-3 py-3">Operation / Action</th>
          <th className="px-3 py-3">Assigned Roles</th>
          <th className="px-3 py-3">Status</th>
          <th className="px-4 py-3 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-ink-850">
        {safeItems.map((perm) => (
          <tr key={perm.id} className="hover:bg-ink-900/40 transition">
            <td className="px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded border text-xs',
                  perm.is_system 
                    ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400' 
                    : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400'
                )}>
                  <Key className="h-3.5 w-3.5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-mist-100">{perm.name}</span>
                    {perm.is_system ? (
                      <span className="rounded bg-indigo-500/15 px-1 py-0.2 text-[9px] font-medium text-indigo-300">
                        System
                      </span>
                    ) : (
                      <span className="rounded bg-cyan-500/15 px-1 py-0.2 text-[9px] font-medium text-cyan-300">
                        Custom
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-mist-400 mt-0.5">
                    {perm.slug}
                  </div>
                  {perm.description && (
                    <div className="text-[11px] text-mist-400 mt-0.5 max-w-sm truncate">
                      {perm.description}
                    </div>
                  )}
                </div>
              </div>
            </td>

            <td className="px-3 py-3">
              <span className="rounded bg-ink-900 px-2 py-0.5 text-[10px] font-mono text-mist-300 border border-ink-800">
                {perm.resource}
              </span>
            </td>

            <td className="px-3 py-3">
              <span className={cn(
                'inline-flex items-center rounded px-2 py-0.5 text-[10px] font-semibold uppercase',
                perm.action === 'read' && 'bg-blue-500/15 text-blue-300',
                perm.action === 'create' && 'bg-emerald-500/15 text-emerald-300',
                perm.action === 'update' && 'bg-amber-500/15 text-amber-300',
                perm.action === 'delete' && 'bg-rose-500/15 text-rose-300',
                !['read', 'create', 'update', 'delete'].includes(perm.action) && 'bg-purple-500/15 text-purple-300'
              )}>
                {perm.action}
              </span>
            </td>

            <td className="px-3 py-3">
              <div className="flex flex-wrap items-center gap-1">
                {perm.assigned_roles && perm.assigned_roles.length > 0 ? (
                  perm.assigned_roles.slice(0, 3).map((r) => (
                    <span
                      key={r.id}
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[10px]',
                        r.is_system ? 'bg-indigo-500/10 text-indigo-300' : 'bg-cyan-500/10 text-cyan-300'
                      )}
                    >
                      {r.name}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-mist-400 italic">Unassigned</span>
                )}
                {perm.assigned_roles && perm.assigned_roles.length > 3 && (
                  <span className="rounded bg-ink-850 px-1.5 py-0.5 text-[10px] text-mist-400">
                    +{perm.assigned_roles.length - 3} more
                  </span>
                )}
              </div>
            </td>

            <td className="px-3 py-3">
              {perm.is_active ? (
                <span className="inline-flex items-center gap-1 text-emerald-400 text-[11px] font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-mist-400 text-[11px] font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-mist-500" />
                  Disabled
                </span>
              )}
            </td>

            <td className="px-4 py-3 text-right">
              <div className="flex items-center justify-end gap-1.5">
                <button
                  onClick={() => onEdit(perm)}
                  className="rounded p-1 text-mist-400 hover:bg-ink-800 hover:text-amber-300 transition"
                  title="Edit Permission"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                {!perm.is_system && (
                  <button
                    onClick={() => onDelete(perm)}
                    className="rounded p-1 text-mist-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
                    title="Delete Permission"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CreatePermissionModal({
  open,
  onClose,
  onSubmit,
  isPending,
  existingModules,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; slug: string; resource: string; action: string; module?: string; description?: string }) => void;
  isPending: boolean;
  existingModules: string[];
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [module, setModule] = useState(existingModules[0] || 'General');
  const [resource, setResource] = useState('');
  const [action, setAction] = useState('read');
  const [description, setDescription] = useState('');

  const autoGenerateSlug = (res: string, act: string) => {
    if (res && act) {
      setSlug(`${res.toLowerCase().replace(/[^a-z0-9_-]/g, '')}.${act.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Permission name is required.');
    if (!slug.trim()) return toast.error('Permission slug is required.');
    if (!resource.trim()) return toast.error('Resource target is required.');
    onSubmit({
      name: name.trim(),
      slug: slug.trim(),
      module: module.trim() || 'General',
      resource: resource.trim(),
      action: action.trim(),
      description: description.trim() || undefined,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Register Fine-Grained Permission">
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <Field label="Permission Display Name" required>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Render 4K Animation Stream"
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Subsystem / Module">
            <input
              type="text"
              list="modules-list"
              value={module}
              onChange={(e) => setModule(e.target.value)}
              placeholder="Module category"
              className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
            />
            <datalist id="modules-list">
              {existingModules.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Field>

          <Field label="Operation / Action">
            <select
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                autoGenerateSlug(resource, e.target.value);
              }}
              className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
            >
              <option value="read">read (View/Query)</option>
              <option value="create">create (Insert/Publish)</option>
              <option value="update">update (Modify/Edit)</option>
              <option value="delete">delete (Remove/Purge)</option>
              <option value="execute">execute (Run/Trigger)</option>
              <option value="manage">manage (Full Admin)</option>
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Resource Target" required>
            <input
              type="text"
              required
              value={resource}
              onChange={(e) => {
                setResource(e.target.value);
                autoGenerateSlug(e.target.value, action);
              }}
              placeholder="e.g. render_job or keyframes"
              className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 font-mono focus:border-brand-500 focus:outline-none"
            />
          </Field>

          <Field label="Permission Slug" description="resource.action format" required>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_.-]/g, ''))}
              placeholder="e.g. render_job.execute"
              className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 font-mono focus:border-brand-500 focus:outline-none"
            />
          </Field>
        </div>

        <Field label="Description">
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what access this permission governs..."
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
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
            {isPending ? 'Registering...' : 'Register Permission'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditPermissionModal({
  permission,
  open,
  onClose,
  onSubmit,
  isPending,
}: {
  permission: RbacPermissionItem;
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name?: string; description?: string; module?: string; isActive?: boolean }) => void;
  isPending: boolean;
}) {
  const [name, setName] = useState(permission.name);
  const [description, setDescription] = useState(permission.description || '');
  const [module, setModule] = useState(permission.module || 'General');
  const [isActive, setIsActive] = useState(permission.is_active);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Permission name is required.');
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      module: module.trim(),
      isActive,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title={`Edit Permission: ${permission.slug}`}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <Field label="Display Name" required>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Permission Identifier">
            <input
              type="text"
              disabled
              value={permission.slug}
              className="w-full rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-2 text-mist-400 font-mono cursor-not-allowed"
            />
          </Field>

          <Field label="Module Category">
            <input
              type="text"
              value={module}
              onChange={(e) => setModule(e.target.value)}
              className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
            />
          </Field>
        </div>

        <Field label="Description">
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-ink-800 bg-ink-950 px-3 py-2 text-mist-100 focus:border-brand-500 focus:outline-none"
          />
        </Field>

        <Field label="Status">
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="edit-perm-active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-ink-800 bg-ink-950 text-brand-500"
            />
            <label htmlFor="edit-perm-active" className="text-mist-200 cursor-pointer">
              Permission is active
            </label>
          </div>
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
            {isPending ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
