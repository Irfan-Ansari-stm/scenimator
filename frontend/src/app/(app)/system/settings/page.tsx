'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Settings, Sliders, Shield, Mail, HardDrive, Sparkles, Video,
  RotateCcw, Save, Search, Check, AlertTriangle, Lock, Eye, EyeOff,
  Clock, Globe, Server, CheckCircle2, RefreshCw, Key
} from 'lucide-react';
import { PageHeader, Badge, PageLoader, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { fmtDateTime } from '@/lib/utils';
import type { SystemSettingItem } from '@/lib/types';

const CATEGORIES = [
  { id: 'general', label: 'General', icon: Globe, description: 'Branding, platform identity, localization & formats' },
  { id: 'application', label: 'Application', icon: Server, description: 'Environment URLs, session timeouts & gateway parameters' },
  { id: 'registration', label: 'Registration', icon: Key, description: 'User self-signup, invitation rules & onboarding defaults' },
  { id: 'security', label: 'Security & Auth', icon: Shield, description: 'Password policy, account lockouts, MFA & IP perimeter' },
  { id: 'email', label: 'Email & SMTP', icon: Mail, description: 'Outbound SMTP gateway, rate limits & notification channels' },
  { id: 'storage', label: 'Storage & CDN', icon: HardDrive, description: 'Media storage backend, MIME quotas & retention lifecycles' },
  { id: 'ai', label: 'AI Generation', icon: Sparkles, description: 'LLM providers, model checkpoints, quotas & fallback mesh' },
  { id: 'rendering', label: 'Render Farm', icon: Video, description: 'Distributed encoding priority, resolutions & concurrency' },
];

export default function SystemSettingsPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('general');
  const [search, setSearch] = useState('');
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(new Set());
  const [confirmModal, setConfirmModal] = useState<{ open: boolean; type: 'save' | 'reset' }>({ open: false, type: 'save' });

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['system', 'settings'],
    queryFn: async () => {
      const res = await api.system.settings();
      const initial: Record<string, any> = {};
      res.settings.forEach((s) => {
        initial[s.key] = s.value;
      });
      setFormValues(initial);
      setDirtyKeys(new Set());
      return res;
    },
    staleTime: 30_000,
  });

  const saveMutation = useMutation({
    mutationFn: async (settingsToSave: { key: string; value: any }[]) => {
      return api.system.updateSettings(settingsToSave);
    },
    onSuccess: () => {
      toast.success('System settings successfully saved and published.');
      setDirtyKeys(new Set());
      setConfirmModal({ open: false, type: 'save' });
      qc.invalidateQueries({ queryKey: ['system', 'settings'] });
    },
    onError: (err) => {
      toast.error(errMsg(err));
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      return api.system.resetSettings();
    },
    onSuccess: () => {
      toast.success('System settings reset to platform factory defaults.');
      setDirtyKeys(new Set());
      setConfirmModal({ open: false, type: 'reset' });
      qc.invalidateQueries({ queryKey: ['system', 'settings'] });
    },
    onError: (err) => {
      toast.error(errMsg(err));
    },
  });

  const handleChange = (key: string, val: any) => {
    setFormValues((prev) => ({ ...prev, [key]: val }));
    setDirtyKeys((prev) => new Set(prev).add(key));
  };

  const handleSave = () => {
    if (dirtyKeys.size === 0) {
      toast.info('No changes detected.');
      return;
    }
    setConfirmModal({ open: true, type: 'save' });
  };

  const executeSave = () => {
    const payload = Array.from(dirtyKeys).map((k) => ({
      key: k,
      value: formValues[k],
    }));
    saveMutation.mutate(payload);
  };

  const executeReset = () => {
    resetMutation.mutate();
  };

  // Filter settings by search or active category
  const filteredSettings = useMemo(() => {
    if (!data?.settings) return [];
    if (search.trim()) {
      const q = search.toLowerCase();
      return data.settings.filter(
        (s) =>
          s.key.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          (s.description && s.description.toLowerCase().includes(q))
      );
    }
    return data.settings.filter((s) => s.category === activeTab);
  }, [data, activeTab, search]);

  if (isLoading) return <PageLoader />;

  const lastUpdated = data?.settings?.[0]?.updatedAt ? fmtDateTime(data.settings[0].updatedAt) : 'Recently';

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings"
        sub="Platform-wide configuration management across security, AI generation, render clusters, storage and email."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="btn-ghost text-xs gap-1.5 px-3 py-1.5"
              title="Refresh settings"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => setConfirmModal({ open: true, type: 'reset' })}
              disabled={resetMutation.isPending}
              className="btn-ghost text-xs gap-1.5 px-3 py-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
            <button
              onClick={handleSave}
              disabled={dirtyKeys.size === 0 || saveMutation.isPending}
              className="btn-primary text-xs gap-1.5 px-4 py-1.5 shadow-md shadow-brand-500/20"
            >
              {saveMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              Save Changes {dirtyKeys.size > 0 && `(${dirtyKeys.size})`}
            </button>
          </div>
        }
      />

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="panel p-4 border-l-4 border-l-brand-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Platform Status</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-100">Enterprise Live</span>
            <Badge tone="ok">Operational</Badge>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Version 2.4.0 • Zero Downtime</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-cyan-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Active Environment</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-cyan-400 capitalize">{String(formValues['app.environment'] || 'Production')}</span>
            <span className="text-xs px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 font-mono">tier: prod</span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">AWS US-East Cluster • High Availability</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Unsaved Modifications</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-amber-400">{dirtyKeys.size} Parameters</span>
            {dirtyKeys.size > 0 ? (
              <Badge tone="warn">Unpublished</Badge>
            ) : (
              <Badge tone="neutral">In Sync</Badge>
            )}
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Last synchronized {lastUpdated}</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Configured Parameters</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-100">{data?.settings?.length || 0} Total</span>
            <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300">8 Categories</span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Full RBAC audit trail enabled</div>
        </div>
      </div>

      {/* Main Settings Navigation & Configuration Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
        {/* Category List Tabs */}
        <div className="panel p-2 space-y-1">
          <div className="p-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-mist-500" />
              <input
                className="field pl-8 text-xs py-1.5"
                placeholder="Search settings..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="border-t border-ink-800 my-1" />
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = activeTab === cat.id && !search.trim();
            const count = data?.categories?.[cat.id]?.length || 0;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  setActiveTab(cat.id);
                  setSearch('');
                }}
                className={`flex w-full items-center justify-between p-2.5 rounded-lg text-left transition ${
                  isSelected
                    ? 'bg-brand-500/20 text-brand-300 font-semibold'
                    : 'text-mist-400 hover:bg-ink-800/60 hover:text-mist-200'
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <Icon className={`h-4 w-4 shrink-0 ${isSelected ? 'text-brand-400' : 'text-mist-500'}`} />
                  <div className="truncate">
                    <div className="text-xs font-medium truncate">{cat.label}</div>
                  </div>
                </div>
                <span className="rounded bg-ink-800 px-1.5 py-0.5 text-[10px] text-mist-500 shrink-0 font-mono">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Configuration Forms Area */}
        <div className="panel p-6 space-y-6">
          <div className="border-b border-ink-800 pb-4">
            <h2 className="text-lg font-semibold text-mist-100 flex items-center gap-2">
              {search.trim() ? (
                <>Search Results for &quot;{search}&quot;</>
              ) : (
                <>
                  {CATEGORIES.find((c) => c.id === activeTab)?.label} Settings
                </>
              )}
            </h2>
            <p className="text-xs text-mist-400 mt-1">
              {search.trim()
                ? `Showing ${filteredSettings.length} matched parameters across all categories.`
                : CATEGORIES.find((c) => c.id === activeTab)?.description}
            </p>
          </div>

          {filteredSettings.length === 0 ? (
            <div className="text-center py-12 text-mist-500">
              <Settings className="h-8 w-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-medium">No settings found</p>
              <p className="text-xs mt-1">Try clearing your search query or selecting another category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredSettings.map((setting) => {
                const isDirty = dirtyKeys.has(setting.key);
                const currentVal = formValues[setting.key] !== undefined ? formValues[setting.key] : setting.value;

                return (
                  <div
                    key={setting.key}
                    className={`rounded-lg border p-4 transition ${
                      isDirty ? 'border-brand-500/50 bg-brand-500/5' : 'border-ink-800 bg-ink-950/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <div className="text-xs font-semibold text-mist-100 flex items-center gap-1.5">
                          <span>{setting.key.split('.').slice(1).join(' ').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}</span>
                          {isDirty && (
                            <span className="h-1.5 w-1.5 rounded-full bg-brand-400 animate-pulse" title="Unsaved change" />
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-mist-500 block">{setting.key}</span>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-ink-800 text-mist-400 uppercase font-mono">
                        {setting.category}
                      </span>
                    </div>

                    <p className="text-xs text-mist-400 mb-3 line-clamp-2 min-h-[32px]">
                      {setting.description || 'Configurable enterprise parameter.'}
                    </p>

                    {/* Dynamic Form Control by Value Type */}
                    <div>
                      {typeof setting.value === 'boolean' || typeof currentVal === 'boolean' ? (
                        <label className="flex items-center gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(currentVal)}
                            onChange={(e) => handleChange(setting.key, e.target.checked)}
                            className="h-4 w-4 rounded border-ink-600 bg-ink-800 text-brand-500 focus:ring-brand-500"
                          />
                          <span className="text-xs font-medium text-mist-200">
                            {currentVal ? 'Enabled' : 'Disabled'}
                          </span>
                        </label>
                      ) : typeof setting.value === 'number' || typeof currentVal === 'number' ? (
                        <input
                          type="number"
                          value={currentVal}
                          onChange={(e) => handleChange(setting.key, parseFloat(e.target.value) || 0)}
                          className="field text-xs py-1.5"
                        />
                      ) : Array.isArray(setting.value) || Array.isArray(currentVal) ? (
                        <input
                          type="text"
                          value={Array.isArray(currentVal) ? currentVal.join(', ') : String(currentVal)}
                          onChange={(e) =>
                            handleChange(
                              setting.key,
                              e.target.value.split(',').map((s) => s.trim()).filter(Boolean)
                            )
                          }
                          className="field text-xs py-1.5 font-mono"
                          placeholder="Comma separated values"
                        />
                      ) : typeof setting.value === 'object' && setting.value !== null ? (
                        <textarea
                          rows={2}
                          value={typeof currentVal === 'string' ? currentVal : JSON.stringify(currentVal, null, 2)}
                          onChange={(e) => {
                            try {
                              const parsed = JSON.parse(e.target.value);
                              handleChange(setting.key, parsed);
                            } catch {
                              handleChange(setting.key, e.target.value);
                            }
                          }}
                          className="field text-xs py-1 font-mono"
                        />
                      ) : (
                        <input
                          type="text"
                          value={String(currentVal || '')}
                          onChange={(e) => handleChange(setting.key, e.target.value)}
                          className="field text-xs py-1.5"
                        />
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[10px] text-mist-500 pt-2 border-t border-ink-900">
                      <span>Updated: {fmtDateTime(setting.updatedAt)}</span>
                      <span>By: {setting.updatedBy}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Save Bar when Dirty */}
          {dirtyKeys.size > 0 && (
            <div className="sticky bottom-0 z-10 flex items-center justify-between rounded-lg border border-brand-500/30 bg-ink-900/95 p-4 shadow-xl backdrop-blur-md">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <span className="text-xs text-mist-200">
                  You have <strong className="text-mist-100">{dirtyKeys.size}</strong> unsaved platform modifications.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    refetch();
                    setDirtyKeys(new Set());
                  }}
                  className="btn-ghost text-xs px-3 py-1.5"
                >
                  Discard
                </button>
                <button
                  onClick={handleSave}
                  disabled={saveMutation.isPending}
                  className="btn-primary text-xs px-4 py-1.5"
                >
                  {saveMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                  Save All
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      <Modal
        open={confirmModal.open}
        onClose={() => setConfirmModal({ open: false, type: 'save' })}
        title={confirmModal.type === 'save' ? 'Publish Platform Configuration' : 'Reset Factory Defaults'}
      >
        <div className="space-y-4 text-sm text-mist-300">
          {confirmModal.type === 'save' ? (
            <>
              <p>
                You are about to apply and publish <strong>{dirtyKeys.size}</strong> platform configuration changes.
              </p>
              <div className="max-h-40 overflow-y-auto space-y-1 rounded bg-ink-950 p-2.5 font-mono text-xs border border-ink-800">
                {Array.from(dirtyKeys).map((k) => (
                  <div key={k} className="flex justify-between items-center text-mist-300">
                    <span className="truncate pr-2">{k}</span>
                    <span className="text-brand-400 shrink-0">Updated</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-mist-500">
                This operation will take effect immediately across all nodes and be logged in the permanent audit trail.
              </p>
            </>
          ) : (
            <>
              <p className="text-rose-300 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-rose-400" />
                Warning: Factory Reset
              </p>
              <p>
                Are you sure you want to reset all platform system settings back to their original factory defaults?
              </p>
              <p className="text-xs text-mist-500">
                Custom environment URLs, quotas, and security timeouts will be reset to default enterprise baselines.
              </p>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setConfirmModal({ open: false, type: 'save' })}
              className="btn-ghost text-xs px-3 py-1.5"
            >
              Cancel
            </button>
            <button
              onClick={confirmModal.type === 'save' ? executeSave : executeReset}
              disabled={saveMutation.isPending || resetMutation.isPending}
              className={confirmModal.type === 'save' ? 'btn-primary text-xs px-4 py-1.5' : 'btn-danger text-xs px-4 py-1.5'}
            >
              {saveMutation.isPending || resetMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Confirm & Apply'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
