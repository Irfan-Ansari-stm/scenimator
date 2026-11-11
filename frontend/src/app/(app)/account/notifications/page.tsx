'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { 
  Bell, 
  Mail, 
  Smartphone, 
  Volume2, 
  Moon, 
  Clock, 
  Save, 
  RotateCcw, 
  CheckCircle2, 
  ShieldAlert, 
  Film, 
  Sparkles, 
  FolderKanban, 
  CreditCard, 
  Server,
  Send,
  Info
} from 'lucide-react';
import { api } from '@/lib/api';
import { Badge, Spinner, errMsg } from '@/components/ui';
import type { 
  NotificationPreferencesResponse, 
  NotificationPreferenceItem 
} from '@/lib/types';

export default function NotificationPreferencesPage() {
  const queryClient = useQueryClient();

  const { data: prefs, isLoading, refetch } = useQuery<NotificationPreferencesResponse>({
    queryKey: ['account-notification-preferences'],
    queryFn: () => api.account.getNotificationPreferences(),
  });

  // Local state for editing
  const [globalSettings, setGlobalSettings] = useState<any>({});
  const [categoryItems, setCategoryItems] = useState<NotificationPreferenceItem[]>([]);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (prefs) {
      setGlobalSettings(prefs.global);
      const items: NotificationPreferenceItem[] = [];
      Object.values(prefs.groups).forEach((g) => {
        items.push(...g.items);
      });
      setCategoryItems(items);
      setHasChanges(false);
    }
  }, [prefs]);

  const saveMutation = useMutation({
    mutationFn: () => api.account.updateNotificationPreferences({
      global: globalSettings,
      categories: categoryItems
    }),
    onSuccess: (data) => {
      queryClient.setQueryData(['account-notification-preferences'], data);
      setHasChanges(false);
      toast.success('Notification preferences saved successfully');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const resetMutation = useMutation({
    mutationFn: () => api.account.resetNotificationPreferences(),
    onSuccess: (data) => {
      queryClient.setQueryData(['account-notification-preferences'], data);
      setHasChanges(false);
      toast.success('Preferences reset to default enterprise configuration');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const testNotifMutation = useMutation({
    mutationFn: (channel: string) => api.account.sendTestNotification({ channel, categoryKey: 'studio.generation_completed' }),
    onSuccess: () => {
      toast.success('Test notification dispatched! Check your notification bell.');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  function updateCategory(key: string, updates: Partial<NotificationPreferenceItem>) {
    setCategoryItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...updates } : item))
    );
    setHasChanges(true);
  }

  function updateGlobal(updates: Record<string, any>) {
    setGlobalSettings((prev: any) => ({ ...prev, ...updates }));
    setHasChanges(true);
  }

  const groupIcons: Record<string, any> = {
    account: ShieldAlert,
    studio: Film,
    ai: Sparkles,
    project: FolderKanban,
    billing: CreditCard,
    platform: Server,
  };

  if (isLoading || !prefs) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl bg-ink-900/60 border border-ink-800" />
        <div className="h-96 animate-pulse rounded-2xl bg-ink-900/60 border border-ink-800" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Banner & Quick Actions */}
      <div className="panel border-ink-800 bg-gradient-to-r from-ink-900/90 via-ink-900/60 to-purple-950/20 p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
        <div>
          <h1 className="text-2xl font-display font-bold text-mist-50 tracking-tight flex items-center gap-2.5">
            <Bell className="h-6 w-6 text-brand-400" />
            Notification Preferences
          </h1>
          <p className="text-sm text-mist-400 mt-1">
            Choose where, when, and how frequently you receive animation production alerts, render updates, and billing notices.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => testNotifMutation.mutate('in-app')}
            disabled={testNotifMutation.isPending}
            className="btn-secondary text-xs flex items-center gap-1.5"
            title="Dispatch a live test notification"
          >
            <Send className="h-3.5 w-3.5" />
            Test Delivery
          </button>

          <button
            onClick={() => confirm('Reset all notification preferences to defaults?') && resetMutation.mutate()}
            disabled={resetMutation.isPending}
            className="btn-secondary text-xs flex items-center gap-1.5 border-ink-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>

          <button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || !hasChanges}
            className="btn-primary text-xs flex items-center gap-1.5"
          >
            {saveMutation.isPending ? <Spinner /> : <Save className="h-3.5 w-3.5" />}
            Save Preferences
          </button>
        </div>
      </div>

      {/* Global Channel Delivery & Quiet Hours Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Global Delivery Channels */}
        <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-5">
          <div className="border-b border-ink-800 pb-3">
            <h2 className="text-sm font-display font-semibold text-mist-100 flex items-center gap-2">
              <Mail className="h-4 w-4 text-brand-400" />
              Primary Delivery Channels
            </h2>
            <p className="text-xs text-mist-400 mt-0.5">Master channel switches across the platform.</p>
          </div>

          <div className="space-y-4 text-xs">
            <label className="flex items-center justify-between p-2.5 rounded-xl bg-ink-950/40 border border-ink-800/80 cursor-pointer">
              <div className="space-y-0.5">
                <span className="font-medium text-mist-200">Email Notifications</span>
                <p className="text-mist-400 text-[11px]">Deliver alerts directly to your registered email address</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(globalSettings.emailEnabled)}
                onChange={(e) => updateGlobal({ emailEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-ink-950/40 border border-ink-800/80 cursor-pointer">
              <div className="space-y-0.5">
                <span className="font-medium text-mist-200">In-App Notification Bell</span>
                <p className="text-mist-400 text-[11px]">Show badges and banners inside the AnimatePro studio interface</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(globalSettings.inAppEnabled)}
                onChange={(e) => updateGlobal({ inAppEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-ink-950/40 border border-ink-800/80 cursor-pointer">
              <div className="space-y-0.5">
                <span className="font-medium text-mist-200">Push Notifications</span>
                <p className="text-mist-400 text-[11px]">Browser web push alerts for long-running GPU render completions</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(globalSettings.pushEnabled)}
                onChange={(e) => updateGlobal({ pushEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-ink-950/40 border border-ink-800/80 cursor-pointer">
              <div className="space-y-0.5">
                <span className="font-medium text-mist-200">Notification Audio Chime</span>
                <p className="text-mist-400 text-[11px]">Play subtle studio sound chime when a render finishes</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(globalSettings.notificationSound)}
                onChange={(e) => updateGlobal({ notificationSound: e.target.checked })}
                className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500"
              />
            </label>
          </div>
        </div>

        {/* Quiet Hours & Digest Schedules */}
        <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-5">
          <div className="border-b border-ink-800 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-display font-semibold text-mist-100 flex items-center gap-2">
                <Moon className="h-4 w-4 text-purple-400" />
                Quiet Hours & Digest Frequency
              </h2>
              <p className="text-xs text-mist-400 mt-0.5">Suppress non-urgent notifications during off-work hours.</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(globalSettings.quietHoursEnabled)}
              onChange={(e) => updateGlobal({ quietHoursEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500"
            />
          </div>

          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-mist-300 font-medium block">Quiet Hours Start</label>
                <input
                  type="time"
                  disabled={!globalSettings.quietHoursEnabled}
                  value={globalSettings.quietHoursStart || '22:00'}
                  onChange={(e) => updateGlobal({ quietHoursStart: e.target.value })}
                  className="field w-full mt-1 disabled:opacity-50"
                />
              </div>

              <div>
                <label className="text-mist-300 font-medium block">Quiet Hours End</label>
                <input
                  type="time"
                  disabled={!globalSettings.quietHoursEnabled}
                  value={globalSettings.quietHoursEnd || '08:00'}
                  onChange={(e) => updateGlobal({ quietHoursEnd: e.target.value })}
                  className="field w-full mt-1 disabled:opacity-50"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-mist-300 font-medium block">Email Frequency</label>
                <select
                  value={globalSettings.emailFrequency || 'instant'}
                  onChange={(e) => updateGlobal({ emailFrequency: e.target.value })}
                  className="field w-full mt-1 appearance-none cursor-pointer"
                >
                  <option value="instant">Instant Real-Time</option>
                  <option value="daily_digest">Daily Digest Summary</option>
                  <option value="weekly_digest">Weekly Digest Summary</option>
                  <option value="never">Do Not Send Emails</option>
                </select>
              </div>

              <div>
                <label className="text-mist-300 font-medium block">Digest Schedule</label>
                <select
                  value={globalSettings.digestFrequency || 'daily'}
                  onChange={(e) => updateGlobal({ digestFrequency: e.target.value })}
                  className="field w-full mt-1 appearance-none cursor-pointer"
                >
                  <option value="daily">Daily at 09:00 AM</option>
                  <option value="weekly">Every Monday at 09:00 AM</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-3 flex items-start gap-2.5 text-[11px] text-mist-400">
              <Info className="h-4 w-4 text-brand-400 shrink-0 mt-0.5" />
              <span>
                Mandatory account security alerts (such as password changes, login attempts from new locations, and payment failures) bypass quiet hours to guarantee account safety.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Categorized Preferences List */}
      <div className="space-y-6">
        {Object.entries(prefs.groups).map(([grpKey, grp]) => {
          const GroupIcon = groupIcons[grpKey] || Bell;
          return (
            <div key={grpKey} className="panel border-ink-800 bg-ink-900/60 rounded-2xl overflow-hidden shadow-lg">
              <div className="p-5 border-b border-ink-800 bg-ink-950/40 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400">
                    <GroupIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-display font-semibold text-mist-100">{grp.label}</h3>
                    <p className="text-[11px] text-mist-400">Granular channel delivery & digest cadences</p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-ink-800/50">
                {grp.items.map((item) => {
                  const currentItem = categoryItems.find((c) => c.key === item.key) || item;
                  return (
                    <div key={item.key} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs hover:bg-ink-800/20 transition-colors">
                      <div className="space-y-0.5 md:max-w-md">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-mist-100">{item.label}</span>
                          {item.isMandatory && (
                            <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                              Required Security Notice
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-mist-400">{item.description}</p>
                      </div>

                      <div className="flex items-center gap-6 self-start md:self-auto">
                        {/* Email Toggle */}
                        <label className="flex items-center gap-2 cursor-pointer text-mist-300">
                          <input
                            type="checkbox"
                            disabled={item.isMandatory}
                            checked={currentItem.emailEnabled}
                            onChange={(e) => updateCategory(item.key, { emailEnabled: e.target.checked })}
                            className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500 disabled:opacity-50"
                          />
                          <span className="text-[11px]">Email</span>
                        </label>

                        {/* In-App Toggle */}
                        <label className="flex items-center gap-2 cursor-pointer text-mist-300">
                          <input
                            type="checkbox"
                            disabled={item.isMandatory}
                            checked={currentItem.inAppEnabled}
                            onChange={(e) => updateCategory(item.key, { inAppEnabled: e.target.checked })}
                            className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500 disabled:opacity-50"
                          />
                          <span className="text-[11px]">In-App</span>
                        </label>

                        {/* Push Toggle */}
                        <label className="flex items-center gap-2 cursor-pointer text-mist-300">
                          <input
                            type="checkbox"
                            checked={currentItem.pushEnabled}
                            onChange={(e) => updateCategory(item.key, { pushEnabled: e.target.checked })}
                            className="h-4 w-4 rounded border-ink-600 text-brand-600 focus:ring-brand-500"
                          />
                          <span className="text-[11px]">Push</span>
                        </label>

                        {/* Frequency Dropdown */}
                        <select
                          disabled={item.isMandatory}
                          value={currentItem.frequency}
                          onChange={(e) => updateCategory(item.key, { frequency: e.target.value as any })}
                          className="field text-xs py-1 px-2.5 rounded-lg appearance-none cursor-pointer disabled:opacity-50"
                        >
                          <option value="instant">Immediate</option>
                          <option value="daily_digest">Daily Digest</option>
                          <option value="weekly_digest">Weekly Digest</option>
                          <option value="disabled">Disabled</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Save Banner when dirty */}
      {hasChanges && (
        <div className="fixed bottom-6 right-6 z-40 bg-ink-900 border border-brand-500/40 p-4 rounded-2xl shadow-2xl flex items-center gap-4 animate-in slide-in-from-bottom-5">
          <span className="text-xs text-mist-200">You have unsaved preference changes.</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (prefs) {
                  setGlobalSettings(prefs.global);
                  const items: NotificationPreferenceItem[] = [];
                  Object.values(prefs.groups).forEach((g) => items.push(...g.items));
                  setCategoryItems(items);
                  setHasChanges(false);
                }
              }}
              className="btn-secondary text-xs"
            >
              Discard
            </button>
            <button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="btn-primary text-xs flex items-center gap-1.5"
            >
              {saveMutation.isPending && <Spinner />}
              Save All
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
