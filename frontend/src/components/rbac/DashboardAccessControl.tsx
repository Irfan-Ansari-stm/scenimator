'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, LayoutDashboard, Film, Sparkles, FolderKanban,
  ImageIcon, Palette, Video, Building2, Users, Shield, CreditCard,
  Terminal, ShieldAlert, Check, X, Save, Undo2, Lock, Eye,
  ChevronDown, ChevronRight, CheckSquare, Square
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { PageLoader, errMsg } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { RbacDashboardAccessData, RbacRoleItem } from '@/lib/types';

const SECTION_ICON_MAP: Record<string, any> = {
  LayoutDashboard,
  Film,
  Sparkles,
  FolderKanban,
  ImageIcon,
  Palette,
  Video,
  Building2,
  Users,
  ShieldCheck,
  CreditCard,
  Terminal,
  Shield,
};

export function DashboardAccessControl() {
  const qc = useQueryClient();

  // Selected Role State
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [previewMode, setPreviewMode] = useState(false);

  // Local Sections State: array of { key, label, icon, isEnabled, allowedPages: string[], allPages }
  const [localSections, setLocalSections] = useState<any[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  // Queries
  const rolesQuery = useQuery({
    queryKey: ['rbac', 'roles', 'picker'],
    queryFn: () => api.rbac.listRoles({ limit: 100 }),
  });

  const roles = rolesQuery.data?.roles || [];

  // Default to first non-superadmin or first role
  useEffect(() => {
    if (!selectedRoleId && roles.length > 0) {
      const defaultRole = roles.find((r) => r.slug === 'editor') || roles[0];
      setSelectedRoleId(defaultRole.id);
    }
  }, [roles, selectedRoleId]);

  const accessQuery = useQuery<RbacDashboardAccessData>({
    queryKey: ['rbac', 'dashboardAccess', selectedRoleId],
    queryFn: () => api.rbac.getRoleDashboardAccess(selectedRoleId),
    enabled: Boolean(selectedRoleId),
  });

  const accessData = accessQuery.data;

  // Sync server data to local state
  useEffect(() => {
    if (accessData?.sections) {
      setLocalSections(
        accessData.sections.map((sec) => {
          const pages = Array.isArray(sec.allPages) ? sec.allPages : Array.isArray(sec.pages) ? sec.pages : [];
          return {
            ...sec,
            allPages: pages,
            pages,
            allowedPages: Array.isArray(sec.allowedPages) ? [...sec.allowedPages] : [],
          };
        })
      );
      setIsDirty(false);
    }
  }, [accessData]);

  // Mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedRoleId) return;
      const payload = localSections.map((s) => ({
        key: s.key,
        isEnabled: Boolean(s.isEnabled),
        allowedPages: s.allowedPages || [],
      }));
      return api.rbac.updateRoleDashboardAccess(selectedRoleId, payload);
    },
    onSuccess: (res) => {
      toast.success(res?.message || 'Dashboard access rules saved successfully');
      setIsDirty(false);
      qc.invalidateQueries({ queryKey: ['rbac', 'dashboardAccess', selectedRoleId] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const selectedRole = roles.find((r) => r.id === selectedRoleId);
  const isSuperAdminRole = selectedRole?.slug === 'super_admin';

  // Toggle Entire Section
  const toggleSectionEnabled = (key: string) => {
    if (isSuperAdminRole) {
      toast.info('Super Administrator possesses immutable access to all sections.');
      return;
    }

    setLocalSections((prev) =>
      prev.map((s) => {
        if (s.key !== key) return s;
        const newEnabled = !s.isEnabled;
        const pages = Array.isArray(s.allPages) ? s.allPages : Array.isArray(s.pages) ? s.pages : [];
        // If enabling and no pages selected, enable all pages by default
        const allowedPages = newEnabled && (!s.allowedPages || s.allowedPages.length === 0)
          ? pages.map((p: any) => p.id)
          : s.allowedPages;
        return { ...s, isEnabled: newEnabled, allowedPages };
      })
    );
    setIsDirty(true);
  };

  // Toggle Individual Page
  const togglePageAllowed = (sectionKey: string, pageId: string) => {
    if (isSuperAdminRole) return;

    setLocalSections((prev) =>
      prev.map((s) => {
        if (s.key !== sectionKey) return s;
        const currentPages = new Set(s.allowedPages || []);
        if (currentPages.has(pageId)) {
          currentPages.delete(pageId);
        } else {
          currentPages.add(pageId);
        }
        const updatedList = Array.from(currentPages);
        // If enabling a page, ensure section is also marked enabled
        const isEnabled = updatedList.length > 0 ? true : s.isEnabled;
        return { ...s, allowedPages: updatedList, isEnabled };
      })
    );
    setIsDirty(true);
  };

  const selectAllPagesInSection = (sectionKey: string) => {
    if (isSuperAdminRole) return;
    setLocalSections((prev) =>
      prev.map((s) => {
        if (s.key !== sectionKey) return s;
        const pages = Array.isArray(s.allPages) ? s.allPages : Array.isArray(s.pages) ? s.pages : [];
        return {
          ...s,
          isEnabled: true,
          allowedPages: pages.map((p: any) => p.id),
        };
      })
    );
    setIsDirty(true);
  };

  const deselectAllPagesInSection = (sectionKey: string) => {
    if (isSuperAdminRole) return;
    setLocalSections((prev) =>
      prev.map((s) => {
        if (s.key !== sectionKey) return s;
        return { ...s, allowedPages: [] };
      })
    );
    setIsDirty(true);
  };

  const handleReset = () => {
    if (accessData?.sections) {
      setLocalSections(
        accessData.sections.map((sec) => {
          const pages = Array.isArray(sec.allPages) ? sec.allPages : Array.isArray(sec.pages) ? sec.pages : [];
          return {
            ...sec,
            allPages: pages,
            pages,
            allowedPages: Array.isArray(sec.allowedPages) ? [...sec.allowedPages] : [],
          };
        })
      );
      setIsDirty(false);
      toast.info('Discarded changes.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Title */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-mist-100 flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-brand-400" />
            Dashboard Access Control
          </h1>
          <p className="text-xs text-mist-400 mt-1">
            Configure visible dashboard sections, sidebar menus, and child views on a per-role basis.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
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
                {saveMutation.isPending ? 'Saving...' : 'Save Configuration'}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className={cn(
              'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition',
              previewMode
                ? 'border-brand-500/50 bg-brand-500/20 text-brand-300'
                : 'border-ink-800 bg-ink-900/60 text-mist-300 hover:bg-ink-800'
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            {previewMode ? 'Hide Sidebar Preview' : 'Preview as Role'}
          </button>
        </div>
      </div>

      {/* Role Picker Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-900/50 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-mist-300 shrink-0">
            Configure Role:
          </label>
          <select
            value={selectedRoleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
            className="rounded-lg border border-ink-800 bg-ink-950 px-3 py-1.5 text-xs font-medium text-mist-100 focus:border-brand-500 focus:outline-none min-w-[220px]"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.slug}) {r.is_system ? '• System' : '• Custom'}
              </option>
            ))}
          </select>
        </div>

        {selectedRole && (
          <div className="flex items-center gap-2 text-xs text-mist-400">
            <span>Scope: <strong className="text-mist-200 uppercase">{selectedRole.scope}</strong></span>
            <span>•</span>
            <span>Assigned: <strong className="text-mist-200">{selectedRole.user_count} users</strong></span>
          </div>
        )}
      </div>

      {/* Super Admin Lock Notice */}
      {isSuperAdminRole && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-300">
          <Lock className="h-5 w-5 text-amber-400 shrink-0" />
          <div>
            <span className="font-bold">Super Administrator Role Protection:</span>
            <p className="mt-0.5 text-amber-400/90 text-[11px]">
              The Super Administrator has hard-locked access to all 14 dashboard sections and every child page to prevent accidental administration lockout.
            </p>
          </div>
        </div>
      )}

      {/* Main Content: Sections Grid + Sidebar Preview */}
      {accessQuery.isLoading ? (
        <div className="p-12"><PageLoader /></div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* SECTIONS CONFIGURATION (2 Cols) */}
          <div className={cn('space-y-4', previewMode ? 'lg:col-span-2' : 'lg:col-span-3')}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {localSections.map((sec) => {
                const Icon = SECTION_ICON_MAP[sec.icon] || LayoutDashboard;
                const pages = Array.isArray(sec.allPages) ? sec.allPages : Array.isArray(sec.pages) ? sec.pages : [];
                const enabledCount = sec.allowedPages?.length || 0;
                const totalCount = pages.length;

                return (
                  <div
                    key={sec.key}
                    className={cn(
                      'rounded-xl border transition-all p-4 flex flex-col justify-between',
                      sec.isEnabled
                        ? 'border-ink-800 bg-ink-950 shadow-sm'
                        : 'border-ink-850/60 bg-ink-950/40 opacity-70'
                    )}
                  >
                    <div>
                      {/* Section Card Header */}
                      <div className="flex items-start justify-between pb-3 border-b border-ink-850">
                        <div className="flex items-center gap-2.5">
                          <div className={cn(
                            'flex h-8 w-8 items-center justify-center rounded-lg border',
                            sec.isEnabled
                              ? 'border-brand-500/30 bg-brand-500/10 text-brand-300'
                              : 'border-ink-800 bg-ink-900 text-mist-500'
                          )}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <h3 className="font-bold text-xs text-mist-100">{sec.label}</h3>
                            <div className="text-[10px] text-mist-400 font-mono">{sec.key}</div>
                          </div>
                        </div>

                        {/* Whole-Section Master Toggle */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isSuperAdminRole}
                            onClick={() => toggleSectionEnabled(sec.key)}
                            className={cn(
                              'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50',
                              sec.isEnabled ? 'bg-brand-500' : 'bg-ink-800'
                            )}
                          >
                            <span
                              className={cn(
                                'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                                sec.isEnabled ? 'translate-x-4' : 'translate-x-0'
                              )}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Quick Bulk Sub-action bar */}
                      {sec.isEnabled && (
                        <div className="flex items-center justify-between pt-2.5 pb-1 text-[11px] text-mist-400">
                          <span>
                            Allowed Views: <strong className="text-mist-200">{enabledCount} / {totalCount}</strong>
                          </span>
                          {!isSuperAdminRole && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => selectAllPagesInSection(sec.key)}
                                className="text-brand-400 hover:underline text-[10px]"
                              >
                                All
                              </button>
                              <span>•</span>
                              <button
                                type="button"
                                onClick={() => deselectAllPagesInSection(sec.key)}
                                className="text-mist-400 hover:underline text-[10px]"
                              >
                                None
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Child Pages Checkboxes */}
                      {sec.isEnabled && (
                        <div className="mt-2 space-y-1 divide-y divide-ink-900">
                          {pages.map((page: any) => {
                            const isAllowed = isSuperAdminRole || sec.allowedPages?.includes(page.id);
                            return (
                              <label
                                key={page.id}
                                className={cn(
                                  'flex items-center justify-between py-1.5 px-2 rounded cursor-pointer transition text-xs',
                                  isAllowed ? 'hover:bg-ink-900/60 text-mist-200' : 'hover:bg-ink-900/30 text-mist-500',
                                  isSuperAdminRole && 'cursor-default'
                                )}
                              >
                                <div className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={isAllowed}
                                    disabled={isSuperAdminRole}
                                    onChange={() => togglePageAllowed(sec.key, page.id)}
                                    className="h-3.5 w-3.5 rounded border-ink-800 bg-ink-900 text-brand-500 focus:ring-0"
                                  />
                                  <span className="font-medium truncate">{page.label}</span>
                                </div>
                                <span className="text-[10px] text-mist-400 font-mono truncate max-w-[120px]">
                                  {page.href}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SIMULATED SIDEBAR PREVIEW (1 Col) */}
          {previewMode && (
            <div className="rounded-xl border border-ink-800 bg-ink-950 p-4 shadow-lg h-fit sticky top-6">
              <div className="flex items-center justify-between pb-3 border-b border-ink-800 mb-3">
                <div className="flex items-center gap-2 text-xs font-bold text-mist-100">
                  <Eye className="h-4 w-4 text-brand-400" />
                  <span>Preview as '{selectedRole?.name}'</span>
                </div>
                <span className="rounded bg-brand-500/20 px-2 py-0.5 text-[10px] font-semibold text-brand-300">
                  Live View
                </span>
              </div>

              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {localSections.filter((s) => s && s.isEnabled && (isSuperAdminRole || (Array.isArray(s.allowedPages) && s.allowedPages.length > 0))).map((s) => {
                  const Icon = SECTION_ICON_MAP[s.icon] || LayoutDashboard;
                  const pages = Array.isArray(s.allPages) ? s.allPages : Array.isArray(s.pages) ? s.pages : [];
                  const visiblePages = isSuperAdminRole 
                    ? pages 
                    : pages.filter((p: any) => Array.isArray(s.allowedPages) && s.allowedPages.includes(p.id));

                  return (
                    <div key={s.key} className="rounded-lg border border-ink-850 bg-ink-900/40 p-2 text-xs">
                      <div className="flex items-center justify-between font-semibold text-mist-200 mb-1">
                        <div className="flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5 text-brand-400" />
                          <span>{s.label}</span>
                        </div>
                        <span className="text-[10px] text-mist-400">{visiblePages.length}</span>
                      </div>
                      <div className="pl-5 space-y-1 mt-1 border-l border-ink-800">
                        {visiblePages.map((p: any) => (
                          <div key={p.id} className="text-[11px] text-mist-400 py-0.5 truncate">
                            {p.label}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
