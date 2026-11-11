'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Grid, Shield, ShieldCheck, Check, X, Search, RefreshCw,
  Save, Undo2, Lock, Filter, CheckSquare, Square, Layers,
  AlertTriangle, HelpCircle, ArrowRight
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Spinner, PageLoader, errMsg } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { RbacMatrixData } from '@/lib/types';

export function RbacPermissionMatrix() {
  const qc = useQueryClient();

  // Search & Filters
  const [search, setSearch] = useState('');
  const [selectedModule, setSelectedModule] = useState('all');
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});

  // Local grid edits state: roleId -> Set of granted permissionIds
  const [localGrants, setLocalGrants] = useState<Record<string, Set<string>>>({});
  const [dirtyRoles, setDirtyRoles] = useState<Set<string>>(new Set());

  // Query
  const matrixQuery = useQuery<RbacMatrixData>({
    queryKey: ['rbac', 'matrix'],
    queryFn: () => api.rbac.getMatrix(),
  });

  const matrixData = matrixQuery.data;

  // Initialize localGrants from server data
  useEffect(() => {
    if (matrixData?.matrix) {
      const initial: Record<string, Set<string>> = {};
      for (const [roleId, permMap] of Object.entries(matrixData.matrix)) {
        initial[roleId] = new Set<string>();
        for (const [permId, status] of Object.entries(permMap)) {
          if (status === 'allow') {
            initial[roleId].add(permId);
          }
        }
      }
      setLocalGrants(initial);
      setDirtyRoles(new Set());
    }
  }, [matrixData]);

  // Mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      const updates = Array.from(dirtyRoles).map((roleId) => ({
        roleId,
        permissionIds: Array.from(localGrants[roleId] || []),
      }));
      return api.rbac.bulkUpdateMatrix(updates);
    },
    onSuccess: (res) => {
      toast.success(res.message || 'Permission matrix changes saved successfully');
      setDirtyRoles(new Set());
      qc.invalidateQueries({ queryKey: ['rbac'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Filtered Roles
  const roles = useMemo(() => {
    if (!matrixData?.roles) return [];
    if (selectedRoleIds.length === 0) return matrixData.roles;
    return matrixData.roles.filter((r) => selectedRoleIds.includes(r.id));
  }, [matrixData?.roles, selectedRoleIds]);

  // Filtered Modules and Permissions
  const filteredModules = useMemo(() => {
    if (!matrixData?.modules) return {};
    const result: Record<string, any[]> = {};
    const query = search.toLowerCase().trim();

    for (const [modName, perms] of Object.entries(matrixData.modules)) {
      if (selectedModule !== 'all' && selectedModule !== modName) continue;

      const matching = perms.filter((p) =>
        p.name.toLowerCase().includes(query) ||
        p.slug.toLowerCase().includes(query) ||
        p.resource.toLowerCase().includes(query) ||
        p.action.toLowerCase().includes(query)
      );

      if (matching.length > 0) {
        result[modName] = matching;
      }
    }
    return result;
  }, [matrixData?.modules, selectedModule, search]);

  const togglePermission = (roleId: string, permId: string, isSuperAdmin: boolean) => {
    if (isSuperAdmin) {
      toast.info('Super Administrator possesses immutable universal access.');
      return;
    }

    setLocalGrants((prev) => {
      const roleSet = new Set(prev[roleId] || []);
      if (roleSet.has(permId)) {
        roleSet.delete(permId);
      } else {
        roleSet.add(permId);
      }
      return { ...prev, [roleId]: roleSet };
    });

    setDirtyRoles((prev) => {
      const next = new Set(prev);
      next.add(roleId);
      return next;
    });
  };

  const handleGrantModule = (roleId: string, modulePerms: any[], isSuperAdmin: boolean) => {
    if (isSuperAdmin) return;
    setLocalGrants((prev) => {
      const roleSet = new Set(prev[roleId] || []);
      modulePerms.forEach((p) => roleSet.add(p.id));
      return { ...prev, [roleId]: roleSet };
    });
    setDirtyRoles((prev) => new Set(prev).add(roleId));
  };

  const handleRevokeModule = (roleId: string, modulePerms: any[], isSuperAdmin: boolean) => {
    if (isSuperAdmin) return;
    setLocalGrants((prev) => {
      const roleSet = new Set(prev[roleId] || []);
      modulePerms.forEach((p) => roleSet.delete(p.id));
      return { ...prev, [roleId]: roleSet };
    });
    setDirtyRoles((prev) => new Set(prev).add(roleId));
  };

  const handleReset = () => {
    if (matrixData?.matrix) {
      const initial: Record<string, Set<string>> = {};
      for (const [roleId, permMap] of Object.entries(matrixData.matrix)) {
        initial[roleId] = new Set<string>();
        for (const [permId, status] of Object.entries(permMap)) {
          if (status === 'allow') {
            initial[roleId].add(permId);
          }
        }
      }
      setLocalGrants(initial);
      setDirtyRoles(new Set());
      toast.info('Discarded pending matrix edits');
    }
  };

  const toggleModuleAccordion = (mod: string) => {
    setCollapsedModules((prev) => ({
      ...prev,
      [mod]: !prev[mod],
    }));
  };

  const totalModifications = dirtyRoles.size;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
            <Grid className="h-6 w-6 text-brand-400" />
            RBAC Permission Matrix
          </h1>
          <p className="text-xs text-mist-400 mt-1">
            Visual 2D authorization grid mapping system roles against granular permission scopes. Click any cell to toggle access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {totalModifications > 0 && (
            <>
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-1.5 text-xs font-medium text-mist-300 hover:bg-ink-800 transition"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Discard
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate()}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-ink-950 shadow hover:bg-emerald-400 transition disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? 'Saving...' : `Save Changes (${totalModifications})`}
              </button>
            </>
          )}

          <button
            onClick={() => {
              qc.invalidateQueries({ queryKey: ['rbac', 'matrix'] });
              toast.info('Refreshed permission matrix');
            }}
            className="flex items-center gap-1.5 rounded-lg border border-ink-800 bg-ink-900/60 px-3 py-1.5 text-xs font-medium text-mist-300 hover:bg-ink-800 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Floating Pending Changes Bar */}
      {totalModifications > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-amber-300 text-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span>Unsaved Matrix Changes: {totalModifications} role(s) modified locally.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="text-amber-200 hover:underline text-[11px]"
            >
              Reset to Database
            </button>
            <button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="rounded bg-amber-500 px-3 py-1 text-ink-950 font-bold text-[11px] hover:bg-amber-400 transition"
            >
              {saveMutation.isPending ? 'Applying...' : 'Commit to Database'}
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-900/50 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter permissions by name, slug, or action..."
            className="w-full rounded-lg border border-ink-800 bg-ink-950 pl-9 pr-3 py-1.5 text-xs text-mist-100 placeholder-mist-400 focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedModule}
            onChange={(e) => setSelectedModule(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-2.5 py-1.5 text-xs text-mist-200 focus:border-brand-500 focus:outline-none"
          >
            <option value="all">All Modules ({matrixData?.modules ? Object.keys(matrixData.modules).length : 0})</option>
            {matrixData?.modules && Object.keys(matrixData.modules).map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 2D Interactive Matrix Table */}
      {matrixQuery.isLoading ? (
        <div className="p-12"><PageLoader /></div>
      ) : !matrixData ? (
        <div className="p-8 text-center text-mist-400">Failed to load permission matrix.</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-950 shadow-sm max-h-[750px] relative">
          <table className="w-full border-collapse text-left text-xs text-mist-300">
            {/* STICKY TABLE HEADER: ROLES AS COLUMNS */}
            <thead className="sticky top-0 z-20 border-b border-ink-800 bg-ink-900 shadow-md">
              <tr>
                <th className="sticky left-0 z-30 min-w-[280px] bg-ink-900 px-4 py-3 text-[11px] font-bold uppercase text-mist-300 border-r border-ink-800">
                  Subsystem & Permission
                </th>
                {roles.map((role) => {
                  const isSuper = role.slug === 'super_admin';
                  const isDirty = dirtyRoles.has(role.id);
                  return (
                    <th
                      key={role.id}
                      className={cn(
                        'min-w-[130px] px-3 py-3 text-center border-r border-ink-800/80 transition',
                        isSuper && 'bg-amber-500/5',
                        isDirty && 'bg-brand-500/10'
                      )}
                    >
                      <div className="flex flex-col items-center gap-0.5">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-mist-100 truncate max-w-[120px]">{role.name}</span>
                          {isSuper && <Lock className="h-3 w-3 text-amber-400" />}
                        </div>
                        <div className="text-[10px] font-mono text-mist-400">{role.slug}</div>
                        {isDirty && (
                          <span className="mt-1 rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-semibold text-amber-300">
                            Unsaved
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            {/* MATRIX BODY GROUPED BY MODULE */}
            <tbody className="divide-y divide-ink-850">
              {Object.entries(filteredModules).map(([moduleName, modulePerms]) => {
                const isCollapsed = collapsedModules[moduleName];
                return (
                  <React.Fragment key={moduleName}>
                    {/* MODULE SECTION HEADER */}
                    <tr className="bg-ink-900/90 font-semibold border-t-2 border-ink-800">
                      <td
                        colSpan={roles.length + 1}
                        className="px-4 py-2 text-xs text-mist-200"
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => toggleModuleAccordion(moduleName)}
                            className="flex items-center gap-2 font-bold text-mist-100 hover:text-brand-300 transition"
                          >
                            <Layers className="h-4 w-4 text-brand-400" />
                            <span>{moduleName}</span>
                            <span className="rounded bg-ink-800 px-2 py-0.2 text-[10px] text-mist-400 font-mono">
                              {modulePerms.length} permissions
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* PERMISSION ROWS */}
                    {!isCollapsed && modulePerms.map((perm) => (
                      <tr key={perm.id} className="hover:bg-ink-900/40 transition">
                        {/* STICKY ROW HEADER: PERMISSION INFO */}
                        <td className="sticky left-0 z-10 bg-ink-950 px-4 py-2.5 border-r border-ink-800">
                          <div className="flex flex-col">
                            <span className="font-semibold text-mist-200">{perm.name}</span>
                            <span className="text-[10px] font-mono text-mist-400">{perm.slug}</span>
                          </div>
                        </td>

                        {/* ROLE PERMISSION CHECKBOX CELLS */}
                        {roles.map((role) => {
                          const isSuper = role.slug === 'super_admin';
                          const isAllowed = isSuper || (localGrants[role.id]?.has(perm.id) ?? false);

                          return (
                            <td
                              key={role.id}
                              onClick={() => togglePermission(role.id, perm.id, isSuper)}
                              className={cn(
                                'px-3 py-2 text-center border-r border-ink-850 cursor-pointer select-none transition group',
                                isAllowed ? 'hover:bg-emerald-500/10' : 'hover:bg-ink-800/60',
                                isSuper && 'cursor-not-allowed bg-amber-500/5'
                              )}
                            >
                              <div className="flex justify-center items-center">
                                {isAllowed ? (
                                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 group-hover:scale-110 transition-transform">
                                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                                  </div>
                                ) : (
                                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-ink-900/60 text-ink-600 border border-ink-800 group-hover:border-mist-500 group-hover:text-mist-400 transition">
                                    <X className="h-3.5 w-3.5" />
                                  </div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
