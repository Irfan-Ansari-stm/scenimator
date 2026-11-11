'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bell, Mail, Send, Radio, Volume2, Moon, Clock, Globe,
  Shield, CheckCircle2, RotateCcw, Save, AlertCircle, Sparkles,
  Video, FolderKanban, CreditCard, Building2, Sliders
} from 'lucide-react';
import { PageHeader, Badge, PageLoader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import type { NotificationPreferencesResponse, NotificationUserSettings, NotificationCategoryPref } from '@/lib/types';

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Kolkata',
  'Australia/Sydney',
];

export default function AlertPreferencesPage() {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: () => api.notifications.getPreferences(),
  });

  const [settings, setSettings] = useState<NotificationUserSettings | null>(null);
  const [categories, setCategories] = useState<NotificationCategoryPref[]>([]);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (data) {
      setSettings(data.settings);
      setCategories(data.categories);
      setHasChanges(false);
    }
  }, [data]);

  const saveMut = useMutation({
    mutationFn: (payload: { settings: NotificationUserSettings; categories: NotificationCategoryPref[] }) =>
      api.notifications.updatePreferences(payload),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['notifications', 'preferences'] });
      setSettings(updated.settings);
      setCategories(updated.categories);
      setHasChanges(false);
      toast.success('Alert preferences saved successfully');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save preferences');
    },
  });

  const resetMut = useMutation({
    mutationFn: () => api.notifications.resetPreferences(),
    onSuccess: (reset) => {
      qc.invalidateQueries({ queryKey: ['notifications', 'preferences'] });
      setSettings(reset.settings);
      setCategories(reset.categories);
      setHasChanges(false);
      toast.success('Preferences restored to enterprise defaults');
    },
  });

  const updateGeneralSetting = <K extends keyof NotificationUserSettings>(
    key: K,
    val: NotificationUserSettings[K]
  ) => {
    if (!settings) return;
    setSettings({ ...settings, [key]: val });
    setHasChanges(true);
  };

  const updateCategoryToggle = (
    catId: string,
    field: 'inApp' | 'email' | 'push' | 'webhook',
    val: boolean
  ) => {
    setCategories((prev) =>
      prev.map((c) => (c.categoryId === catId ? { ...c, [field]: val } : c))
    );
    setHasChanges(true);
  };

  const updateCategoryPriority = (catId: string, priority: 'low' | 'normal' | 'high' | 'urgent') => {
    setCategories((prev) =>
      prev.map((c) => (c.categoryId === catId ? { ...c, priorityThreshold: priority } : c))
    );
    setHasChanges(true);
  };

  const getCategoryDetails = (catId: string) => {
    switch (catId) {
      case 'security':
        return {
          icon: <Shield className="h-5 w-5 text-rose-400" />,
          desc: 'New logins, password updates, MFA changes, and suspicious login detections.',
        };
      case 'projects':
        return {
          icon: <FolderKanban className="h-5 w-5 text-indigo-400" />,
          desc: 'Invitations, project sharing, collaborative timeline comments, and version releases.',
        };
      case 'ai':
        return {
          icon: <Sparkles className="h-5 w-5 text-brand-400" />,
          desc: 'Prompt-to-Animation completion, keyframe baking, generation failures, and AI credit quota limits.',
        };
      case 'render':
        return {
          icon: <Video className="h-5 w-5 text-cyan-400" />,
          desc: 'Render cluster jobs started, completed, failed, and cloud CDN export delivery.',
        };
      case 'billing':
        return {
          icon: <CreditCard className="h-5 w-5 text-emerald-400" />,
          desc: 'Invoices generated, successful renewals, failed card charges, and plan quota limits.',
        };
      case 'organization':
        return {
          icon: <Building2 className="h-5 w-5 text-amber-400" />,
          desc: 'Workspace invitations, department roles, member provisioning, and SCIM alerts.',
        };
      default:
        return {
          icon: <Sliders className="h-5 w-5 text-mist-400" />,
          desc: 'Maintenance announcements, service incidents, product updates, and platform notices.',
        };
    }
  };

  if (isLoading || !settings) {
    return <PageLoader />;
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <PageHeader
        title="Alert Preferences"
        sub="Configure delivery channels, quiet hours, sound alerts, and category notification thresholds."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => resetMut.mutate()}
              disabled={resetMut.isPending}
              className="btn-ghost text-xs gap-1.5 border border-ink-700 hover:border-amber-500/40 text-mist-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Defaults
            </button>
            <button
              onClick={() => {
                if (settings) {
                  saveMut.mutate({ settings, categories });
                }
              }}
              disabled={saveMut.isPending || !hasChanges}
              className="btn-primary text-xs gap-1.5 disabled:opacity-50"
            >
              {saveMut.isPending ? <Spinner /> : <Save className="h-3.5 w-3.5" />}
              Save Changes
            </button>
          </div>
        }
      />

      {/* Critical Security Alert Guarantee Notice */}
      <div className="panel p-4 bg-gradient-to-r from-rose-950/30 to-ink-900 border-l-4 border-l-rose-500 flex items-start gap-3">
        <Shield className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
        <div className="text-xs">
          <p className="font-semibold text-rose-200">Security-Critical Notification Policy</p>
          <p className="text-mist-400 mt-0.5">
            Per AnimatePro Enterprise Security Standards, critical account security alerts (unauthorized logins, MFA alterations, credential changes) are guaranteed delivery and will never be suppressed by quiet hours or category toggles.
          </p>
        </div>
      </div>

      {/* 1. Global Channels & Delivery Controls */}
      <div className="panel p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-ink-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-mist-100">Global Notification Channels</h3>
            <p className="text-xs text-mist-400">Enable or disable primary delivery channels across your account.</p>
          </div>
          <Badge tone="brand">Multi-Channel Engine</Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
          {/* In-App Notifications Toggle */}
          <div className="rounded-lg p-3 bg-ink-950 border border-ink-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded bg-ink-900 text-brand-400">
                <Bell className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-mist-100">In-App Feed</p>
                <p className="text-[11px] text-mist-500">Live dashboard feed</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                aria-label="Toggle In-App feed"
                checked={settings.inAppEnabled}
                onChange={(e) => updateGeneralSetting('inAppEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-ink-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ink-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-500"></div>
            </label>
          </div>

          {/* Email Notifications Toggle */}
          <div className="rounded-lg p-3 bg-ink-950 border border-ink-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded bg-ink-900 text-cyan-400">
                <Mail className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-mist-100">Email Alerts</p>
                <p className="text-[11px] text-mist-500">Transactional dispatch</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                aria-label="Toggle Email alerts"
                checked={settings.emailEnabled}
                onChange={(e) => updateGeneralSetting('emailEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-ink-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ink-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-500"></div>
            </label>
          </div>

          {/* Browser Push Toggle */}
          <div className="rounded-lg p-3 bg-ink-950 border border-ink-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded bg-ink-900 text-amber-400">
                <Send className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-mist-100">Browser Push</p>
                <p className="text-[11px] text-mist-500">Desktop notifications</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                aria-label="Toggle Browser Push"
                checked={settings.pushEnabled}
                onChange={(e) => updateGeneralSetting('pushEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-ink-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ink-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-500"></div>
            </label>
          </div>

          {/* Webhooks Toggle */}
          <div className="rounded-lg p-3 bg-ink-950 border border-ink-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded bg-ink-900 text-emerald-400">
                <Radio className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-mist-100">Webhooks</p>
                <p className="text-[11px] text-mist-500">Endpoint dispatch</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                aria-label="Toggle Webhooks dispatch"
                checked={settings.webhookEnabled}
                onChange={(e) => updateGeneralSetting('webhookEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-ink-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ink-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-500"></div>
            </label>
          </div>
        </div>

        {/* Frequency & Audio Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-ink-800/80">
          <div>
            <label className="text-xs font-medium text-mist-300 block mb-1">Email Delivery Frequency</label>
            <select
              value={settings.emailFrequency}
              onChange={(e) => updateGeneralSetting('emailFrequency', e.target.value as any)}
              className="field text-xs w-full"
            >
              <option value="instant">Instant (Deliver immediately on trigger)</option>
              <option value="daily_digest">Daily Digest Summary</option>
              <option value="weekly_digest">Weekly Digest Summary</option>
              <option value="never">Do Not Send Emails</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-mist-300 block mb-1">Digest Schedule</label>
            <select
              value={settings.digestFrequency}
              onChange={(e) => updateGeneralSetting('digestFrequency', e.target.value as any)}
              className="field text-xs w-full"
            >
              <option value="daily">Daily at 08:00 AM</option>
              <option value="weekly">Weekly on Monday morning</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-medium text-mist-300 block mb-1">Audio Sound Effects</label>
            <button
              type="button"
              onClick={() => updateGeneralSetting('notificationSound', !settings.notificationSound)}
              className={`field text-xs w-full flex items-center justify-between ${
                settings.notificationSound ? 'border-brand-500/50 text-mist-100' : 'text-mist-400'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Volume2 className="h-4 w-4 text-brand-400" />
                {settings.notificationSound ? 'Sound alerts enabled' : 'Muted'}
              </span>
              <span className="text-[10px] uppercase font-mono">
                {settings.notificationSound ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Quiet Hours Configuration */}
      <div className="panel p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-ink-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-ink-950 text-indigo-400 border border-ink-800">
              <Moon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-mist-100">Quiet Hours & Do Not Disturb</h3>
              <p className="text-xs text-mist-400">
                Suppress non-critical notifications and sounds during resting or focus hours.
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              aria-label="Toggle Quiet Hours"
              checked={settings.quietHoursEnabled}
              onChange={(e) => updateGeneralSetting('quietHoursEnabled', e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-ink-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-ink-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-500"></div>
          </label>
        </div>

        {settings.quietHoursEnabled && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="text-xs font-medium text-mist-300 block mb-1">Start Time</label>
              <div className="relative">
                <Clock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
                <input
                  type="time"
                  value={settings.quietHoursStart}
                  onChange={(e) => updateGeneralSetting('quietHoursStart', e.target.value)}
                  className="field pl-9 text-xs w-full font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-mist-300 block mb-1">End Time</label>
              <div className="relative">
                <Clock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
                <input
                  type="time"
                  value={settings.quietHoursEnd}
                  onChange={(e) => updateGeneralSetting('quietHoursEnd', e.target.value)}
                  className="field pl-9 text-xs w-full font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-mist-300 block mb-1">Time Zone</label>
              <div className="relative">
                <Globe className="absolute left-3 top-2.5 h-3.5 w-3.5 text-mist-500" />
                <select
                  value={settings.quietHoursTimezone}
                  onChange={(e) => updateGeneralSetting('quietHoursTimezone', e.target.value)}
                  className="field pl-9 text-xs w-full"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Category Channel Matrix */}
      <div className="panel p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-ink-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-mist-100">Category Delivery Rules</h3>
            <p className="text-xs text-mist-400">
              Customize which channels fire for each application domain.
            </p>
          </div>
          <span className="text-xs text-mist-400">Priority Threshold</span>
        </div>

        <div className="space-y-3">
          {categories.map((cat) => {
            const details = getCategoryDetails(cat.categoryId);

            return (
              <div
                key={cat.categoryId}
                className="p-4 rounded-lg bg-ink-950 border border-ink-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* Category Info */}
                <div className="flex items-start gap-3 min-w-0 max-w-md">
                  <div className="p-2 rounded bg-ink-900 border border-ink-800 shrink-0 mt-0.5">
                    {details.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-mist-100">{cat.label}</span>
                      {cat.isCritical && (
                        <span className="text-[10px] font-bold uppercase rounded px-1.5 py-0.2 bg-rose-500/20 text-rose-400 border border-rose-500/30">
                          Critical
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-mist-400 mt-0.5 leading-relaxed">{details.desc}</p>
                  </div>
                </div>

                {/* Channel Toggles & Priority Dropdown */}
                <div className="flex items-center gap-5 shrink-0 justify-between md:justify-end">
                  {/* In-App Toggle */}
                  <label className="flex items-center gap-1.5 text-xs text-mist-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cat.inApp}
                      onChange={(e) => updateCategoryToggle(cat.categoryId, 'inApp', e.target.checked)}
                      className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                    />
                    <span className="text-[11px]">In-App</span>
                  </label>

                  {/* Email Toggle */}
                  <label className="flex items-center gap-1.5 text-xs text-mist-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cat.email}
                      onChange={(e) => updateCategoryToggle(cat.categoryId, 'email', e.target.checked)}
                      className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                    />
                    <span className="text-[11px]">Email</span>
                  </label>

                  {/* Push Toggle */}
                  <label className="flex items-center gap-1.5 text-xs text-mist-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cat.push}
                      onChange={(e) => updateCategoryToggle(cat.categoryId, 'push', e.target.checked)}
                      className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                    />
                    <span className="text-[11px]">Push</span>
                  </label>

                  {/* Webhook Toggle */}
                  <label className="flex items-center gap-1.5 text-xs text-mist-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cat.webhook}
                      onChange={(e) => updateCategoryToggle(cat.categoryId, 'webhook', e.target.checked)}
                      className="rounded border-ink-700 bg-ink-900 text-brand-500 focus:ring-0"
                    />
                    <span className="text-[11px]">Webhook</span>
                  </label>

                  {/* Priority Threshold Selector */}
                  <select
                    value={cat.priorityThreshold}
                    onChange={(e) =>
                      updateCategoryPriority(
                        cat.categoryId,
                        e.target.value as 'low' | 'normal' | 'high' | 'urgent'
                      )
                    }
                    className="field py-1 px-2 text-[11px] bg-ink-900 border-ink-700"
                    title="Minimum priority required to notify"
                  >
                    <option value="low">Min: Low</option>
                    <option value="normal">Min: Normal</option>
                    <option value="high">Min: High</option>
                    <option value="urgent">Min: Urgent Only</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating Save Bar when modifications exist */}
      {hasChanges && (
        <div className="sticky bottom-4 z-20 flex items-center justify-between p-3.5 rounded-xl bg-ink-950 border border-brand-500/40 shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-2 text-xs text-mist-200">
            <AlertCircle className="h-4 w-4 text-brand-400" />
            <span>You have unsaved alert preference modifications.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (data) {
                  setSettings(data.settings);
                  setCategories(data.categories);
                  setHasChanges(false);
                }
              }}
              className="btn-ghost text-xs"
            >
              Discard
            </button>
            <button
              onClick={() => {
                if (settings) {
                  saveMut.mutate({ settings, categories });
                }
              }}
              disabled={saveMut.isPending}
              className="btn-primary text-xs gap-1.5"
            >
              {saveMut.isPending && <Spinner />}
              Save All Preferences
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
