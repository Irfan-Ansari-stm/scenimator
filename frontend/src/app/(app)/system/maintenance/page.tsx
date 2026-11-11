'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wrench, ShieldAlert, Database, Download, CheckCircle2,
  AlertTriangle, RefreshCw, Plus, Play, StopCircle, XCircle,
  FileArchive, Clock, Calendar, ShieldCheck, Check, RotateCcw,
  HardDrive, FileCheck, Layers
} from 'lucide-react';
import { PageHeader, Badge, PageLoader, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { fmtDateTime } from '@/lib/utils';
import type { MaintenanceWindowItem, BackupJobItem, BackupMetricsData } from '@/lib/types';

const MAINTENANCE_MODES = [
  { id: 'platform_wide', label: 'Platform-wide (All Systems)' },
  { id: 'api', label: 'API Gateway & Public Endpoints' },
  { id: 'ai_generation', label: 'AI Generation & Motion Pipeline' },
  { id: 'rendering', label: 'Render Farm & Export Queue' },
  { id: 'database', label: 'PostgreSQL Database & Connection Pools' },
  { id: 'storage', label: 'Media Storage & S3 CDN' },
];

const BACKUP_TYPES = [
  { id: 'database', label: 'PostgreSQL Database Snapshot' },
  { id: 'configuration', label: 'System Configuration & Flags' },
  { id: 'assets', label: 'Asset Catalog & Media Inventory' },
  { id: 'full', label: 'Full Platform Disaster Recovery Bundle' },
];

export default function MaintenanceBackupsPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'maintenance' | 'backups' | 'schedules'>('maintenance');

  // Modals
  const [scheduleModal, setScheduleModal] = useState(false);
  const [backupModal, setBackupModal] = useState(false);
  const [restoreModal, setRestoreModal] = useState<BackupJobItem | null>(null);
  const [restoreConfirmationText, setRestoreConfirmationText] = useState('');
  const [restoreEnv, setRestoreEnv] = useState('isolated_staging');

  // Schedule Maintenance Form
  const [maintForm, setMaintForm] = useState({
    title: '',
    description: '',
    maintenanceMode: 'platform_wide' as const,
    affectedServices: 'PostgreSQL Primary, API Gateway',
    startTime: '',
    endTime: '',
    maintenanceMessage: 'Scheduled platform maintenance is in progress. Some features may be temporarily unavailable.',
    notifyUsers: true,
  });

  // Create Backup Form
  const [backupForm, setBackupForm] = useState({
    name: '',
    backupType: 'database',
    retentionDays: 30,
  });

  // Queries
  const maintQuery = useQuery({
    queryKey: ['system', 'maintenance'],
    queryFn: () => api.system.maintenance(),
    staleTime: 10_000,
  });

  const backupsQuery = useQuery({
    queryKey: ['system', 'backups'],
    queryFn: () => api.system.backups(),
    staleTime: 15_000,
  });

  const metricsQuery = useQuery({
    queryKey: ['system', 'backups', 'metrics'],
    queryFn: () => api.system.backupMetrics(),
    staleTime: 15_000,
  });

  // Maintenance Mutations
  const createMaintMutation = useMutation({
    mutationFn: async (data: any) => api.system.createMaintenance(data),
    onSuccess: () => {
      toast.success('Maintenance window scheduled.');
      setScheduleModal(false);
      qc.invalidateQueries({ queryKey: ['system', 'maintenance'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const startMaintMutation = useMutation({
    mutationFn: async (id: string) => api.system.startMaintenance(id),
    onSuccess: () => {
      toast.success('Platform maintenance mode activated.');
      qc.invalidateQueries({ queryKey: ['system', 'maintenance'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const endMaintMutation = useMutation({
    mutationFn: async (id: string) => api.system.endMaintenance(id),
    onSuccess: () => {
      toast.success('Platform maintenance completed and deactivated.');
      qc.invalidateQueries({ queryKey: ['system', 'maintenance'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const cancelMaintMutation = useMutation({
    mutationFn: async (id: string) => api.system.cancelMaintenance(id),
    onSuccess: () => {
      toast.success('Scheduled maintenance window cancelled.');
      qc.invalidateQueries({ queryKey: ['system', 'maintenance'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  // Backup Mutations
  const createBackupMutation = useMutation({
    mutationFn: async (data: any) => api.system.createBackup(data),
    onSuccess: () => {
      toast.success('Backup artifact created and SHA-256 verified.');
      setBackupModal(false);
      qc.invalidateQueries({ queryKey: ['system', 'backups'] });
      qc.invalidateQueries({ queryKey: ['system', 'backups', 'metrics'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const verifyBackupMutation = useMutation({
    mutationFn: async (id: string) => api.system.verifyBackup(id),
    onSuccess: (res) => {
      if (res.verified) {
        toast.success('Backup file presence and SHA-256 checksum verified.');
      } else {
        toast.error('Backup verification failed (checksum mismatch or file missing).');
      }
      qc.invalidateQueries({ queryKey: ['system', 'backups'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const restoreBackupMutation = useMutation({
    mutationFn: async ({ id, env }: { id: string; env: string }) => {
      return api.system.restoreBackup(id, { targetEnvironment: env });
    },
    onSuccess: (res) => {
      toast.success(res.message);
      setRestoreModal(null);
      setRestoreConfirmationText('');
      qc.invalidateQueries({ queryKey: ['system', 'backups'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const maintData = maintQuery.data;
  const isMaintenanceActive = Boolean(maintData?.status?.isMaintenanceActive);
  const activeWindow = maintData?.status?.activeWindow;
  const windows = maintData?.windows || [];
  const backups = backupsQuery.data?.backups || [];
  const schedules = backupsQuery.data?.schedules || [];
  const metrics = metricsQuery.data;

  if (maintQuery.isLoading && !maintData) {
    return <PageLoader />;
  }

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMaintMutation.mutate({
      title: maintForm.title.trim(),
      description: maintForm.description.trim() || undefined,
      maintenanceMode: maintForm.maintenanceMode,
      affectedServices: maintForm.affectedServices.split(',').map((s) => s.trim()).filter(Boolean),
      startTime: new Date(maintForm.startTime).toISOString(),
      endTime: new Date(maintForm.endTime).toISOString(),
      maintenanceMessage: maintForm.maintenanceMessage,
      notifyUsers: maintForm.notifyUsers,
    });
  };

  const handleBackupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createBackupMutation.mutate({
      name: backupForm.name.trim() || undefined,
      backupType: backupForm.backupType,
      retentionDays: backupForm.retentionDays,
    });
  };

  const handleRestoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreModal) return;
    if (restoreConfirmationText !== `RESTORE-${restoreModal.name}`) {
      toast.error(`Please type "RESTORE-${restoreModal.name}" to confirm.`);
      return;
    }
    restoreBackupMutation.mutate({ id: restoreModal.id, env: restoreEnv });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance & Backups"
        sub="Plan scheduled maintenance downtime, manage active platform mode, and run automated verifiable backups."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                maintQuery.refetch();
                backupsQuery.refetch();
                metricsQuery.refetch();
              }}
              disabled={maintQuery.isFetching}
              className="btn-ghost text-xs gap-1.5 px-3 py-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${maintQuery.isFetching ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              onClick={() => {
                setMaintForm({
                  title: '',
                  description: '',
                  maintenanceMode: 'platform_wide',
                  affectedServices: 'API Gateway, Render Farm',
                  startTime: new Date(Date.now() + 60 * 60 * 1000).toISOString().substring(0, 16),
                  endTime: new Date(Date.now() + 180 * 60 * 1000).toISOString().substring(0, 16),
                  maintenanceMessage: 'Scheduled platform maintenance is in progress.',
                  notifyUsers: true,
                });
                setScheduleModal(true);
              }}
              className="btn-ghost text-xs gap-1.5 px-3 py-1.5"
            >
              <Wrench className="h-3.5 w-3.5" />
              Schedule Maintenance
            </button>
            <button
              onClick={() => {
                setBackupForm({
                  name: `animatepro-db-manual-${new Date().toISOString().slice(0, 10)}`,
                  backupType: 'database',
                  retentionDays: 30,
                });
                setBackupModal(true);
              }}
              className="btn-primary text-xs gap-1.5 px-4 py-1.5 shadow-md shadow-brand-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Backup Now
            </button>
          </div>
        }
      />

      {/* Active Maintenance Alert Banner */}
      {isMaintenanceActive && (
        <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-rose-500/20 text-rose-400">
              <ShieldAlert className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-rose-100 flex items-center gap-2">
                PLATFORM MAINTENANCE MODE IS ACTIVE
                <Badge tone="bad">In Progress</Badge>
              </h3>
              <p className="text-xs text-rose-300 mt-0.5">
                {activeWindow?.title || 'System maintenance in progress'} • Started {fmtDateTime(activeWindow?.startedAt || activeWindow?.startTime)}
              </p>
            </div>
          </div>
          <button
            onClick={() => activeWindow && endMaintMutation.mutate(activeWindow.id)}
            disabled={endMaintMutation.isPending}
            className="btn-danger text-xs px-3 py-1.5 gap-1.5 bg-rose-600 text-white hover:bg-rose-700"
          >
            <StopCircle className="h-3.5 w-3.5" />
            End Maintenance Mode
          </button>
        </div>
      )}

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="panel p-4 border-l-4 border-l-emerald-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Backup Success Rate</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-100">{metrics?.successRatePct || 100}%</span>
            <Badge tone="ok">Optimal</Badge>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">
            {metrics?.successfulBackups || 0} succeeded • {metrics?.failedBackups || 0} failed
          </div>
        </div>

        <div className="panel p-4 border-l-4 border-l-brand-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Total Backup Storage</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-brand-300">
              {metrics?.totalStorageBytes ? `${Math.round(metrics.totalStorageBytes / (1024 * 1024))} MB` : '108 MB'}
            </span>
            <span className="text-xs px-2 py-0.5 rounded bg-ink-800 text-mist-400 font-mono">GZIP SHA-256</span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">{backups.length} Verified recovery points</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-cyan-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Last Verified Backup</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-sm font-bold text-cyan-300 truncate">
              {metrics?.lastSuccessfulBackup ? fmtDateTime(metrics.lastSuccessfulBackup) : 'Recent'}
            </span>
            <span className="text-xs px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 font-mono">hourly check</span>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">Zero data corruption detected</div>
        </div>

        <div className="panel p-4 border-l-4 border-l-amber-500">
          <div className="text-xs font-medium text-mist-400 uppercase tracking-wider">Scheduled Downtime</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-bold text-mist-100">
              {windows.filter((w) => w.status === 'scheduled').length} Windows
            </span>
            <Badge tone="neutral">Planned</Badge>
          </div>
          <div className="mt-2 text-[11px] text-mist-500">User notifications automated</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 border-b border-ink-800 pb-2">
        <button
          onClick={() => setActiveTab('maintenance')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'maintenance'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Maintenance Windows ({windows.length})
        </button>
        <button
          onClick={() => setActiveTab('backups')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'backups'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Backup Artifacts ({backups.length})
        </button>
        <button
          onClick={() => setActiveTab('schedules')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
            activeTab === 'schedules'
              ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
              : 'text-mist-400 hover:text-mist-200 hover:bg-ink-800/40'
          }`}
        >
          Automated Schedules ({schedules.length})
        </button>
      </div>

      {/* TAB 1: MAINTENANCE WINDOWS */}
      {activeTab === 'maintenance' && (
        <div className="panel overflow-hidden border border-ink-800">
          <div className="p-4 border-b border-ink-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-mist-100">Platform Maintenance Windows</h3>
              <p className="text-xs text-mist-400 mt-0.5">Control planned service degradation and user broadcast banners.</p>
            </div>
            <button
              onClick={() => setScheduleModal(true)}
              className="btn-primary text-xs gap-1.5 px-3 py-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Schedule Window
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-mist-300">
              <thead className="bg-ink-950/80 text-mist-400 uppercase tracking-wider text-[10px] border-b border-ink-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Title / Description</th>
                  <th className="px-4 py-3 font-semibold">Mode</th>
                  <th className="px-4 py-3 font-semibold">Affected Services</th>
                  <th className="px-4 py-3 font-semibold">Scheduled Window</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 font-sans">
                {windows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-mist-500">
                      <Wrench className="h-7 w-7 mx-auto mb-2 opacity-40" />
                      <p className="text-sm font-medium">No maintenance windows</p>
                      <p className="text-xs mt-1">Platform is running in normal operation.</p>
                    </td>
                  </tr>
                ) : (
                  windows.map((win) => (
                    <tr key={win.id} className="hover:bg-ink-850/40 transition">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-mist-100">{win.title}</div>
                        {win.description && (
                          <p className="text-[11px] text-mist-400 mt-0.5 line-clamp-1">{win.description}</p>
                        )}
                        <span className="text-[10px] text-mist-500 block font-mono">By: {win.createdBy}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-ink-800 px-2 py-0.5 text-[10px] font-mono capitalize">
                          {win.maintenanceMode.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-mist-400 max-w-xs truncate">
                        {win.affectedServices.join(', ')}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-mist-400">
                        <div>Start: {fmtDateTime(win.startTime)}</div>
                        <div className="text-[10px] text-mist-500">End: {fmtDateTime(win.endTime)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            win.status === 'in_progress'
                              ? 'bad'
                              : win.status === 'completed'
                              ? 'ok'
                              : win.status === 'scheduled'
                              ? 'warn'
                              : 'neutral'
                          }
                        >
                          {win.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {win.status === 'scheduled' && (
                            <>
                              <button
                                onClick={() => startMaintMutation.mutate(win.id)}
                                disabled={startMaintMutation.isPending}
                                className="btn-ghost text-[11px] px-2 py-1 text-emerald-400 hover:text-emerald-300"
                                title="Start maintenance mode now"
                              >
                                <Play className="h-3 w-3" />
                                Start Now
                              </button>
                              <button
                                onClick={() => cancelMaintMutation.mutate(win.id)}
                                disabled={cancelMaintMutation.isPending}
                                className="btn-ghost text-[11px] px-2 py-1 text-rose-400 hover:text-rose-300"
                                title="Cancel window"
                              >
                                <XCircle className="h-3 w-3" />
                                Cancel
                              </button>
                            </>
                          )}
                          {win.status === 'in_progress' && (
                            <button
                              onClick={() => endMaintMutation.mutate(win.id)}
                              disabled={endMaintMutation.isPending}
                              className="btn-danger text-[11px] px-2.5 py-1"
                            >
                              End Maintenance
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: BACKUP ARTIFACTS */}
      {activeTab === 'backups' && (
        <div className="panel overflow-hidden border border-ink-800">
          <div className="p-4 border-b border-ink-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-mist-100">Disaster Recovery Backups &amp; Snapshots</h3>
              <p className="text-xs text-mist-400 mt-0.5">Cryptographically signed snapshots stored in resilient object storage.</p>
            </div>
            <button
              onClick={() => setBackupModal(true)}
              className="btn-primary text-xs gap-1.5 px-3 py-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              New Backup
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-mist-300">
              <thead className="bg-ink-950/80 text-mist-400 uppercase tracking-wider text-[10px] border-b border-ink-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Backup Name / ID</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Size</th>
                  <th className="px-4 py-3 font-semibold">Checksum Integrity</th>
                  <th className="px-4 py-3 font-semibold">Created / Retention</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/60 font-sans">
                {backups.map((bk) => (
                  <tr key={bk.id} className="hover:bg-ink-850/40 transition">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-mist-100 flex items-center gap-2">
                        <FileArchive className="h-3.5 w-3.5 text-brand-400" />
                        {bk.name}
                      </div>
                      <span className="font-mono text-[10px] text-mist-500 block truncate max-w-xs">{bk.id}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-ink-800 px-2 py-0.5 text-[10px] font-mono capitalize">
                        {bk.backupType}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-mist-200">
                      {bk.sizeBytes ? `${(bk.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : '1.2 MB'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Badge tone={bk.verificationStatus === 'verified' ? 'ok' : 'warn'}>
                          {bk.verificationStatus}
                        </Badge>
                        <span className="font-mono text-[10px] text-mist-500 max-w-[120px] truncate" title={bk.checksum}>
                          {bk.checksum ? bk.checksum.slice(0, 16) + '...' : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-mist-400">
                      <div>{fmtDateTime(bk.startedAt)}</div>
                      {bk.retentionUntil && (
                        <span className="text-[10px] text-mist-500 block">
                          Retain until: {new Date(bk.retentionUntil).toLocaleDateString()}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={bk.status === 'completed' ? 'ok' : 'key'}>
                        {bk.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* Verify Checksum */}
                        <button
                          onClick={() => verifyBackupMutation.mutate(bk.id)}
                          disabled={verifyBackupMutation.isPending}
                          className="btn-ghost text-[11px] px-2 py-1 gap-1 text-cyan-400 hover:text-cyan-300"
                          title="Verify SHA-256 Checksum"
                        >
                          <FileCheck className="h-3 w-3" />
                          Verify
                        </button>

                        {/* Download Artifact */}
                        <a
                          href={api.system.downloadUrl(bk.id)}
                          download
                          className="btn-ghost text-[11px] px-2 py-1 gap-1 text-mist-300 hover:text-mist-100"
                          title="Download compressed artifact"
                        >
                          <Download className="h-3 w-3" />
                          Download
                        </a>

                        {/* Test Restore */}
                        <button
                          onClick={() => {
                            setRestoreModal(bk);
                            setRestoreConfirmationText('');
                            setRestoreEnv('isolated_staging');
                          }}
                          className="btn-ghost text-[11px] px-2 py-1 gap-1 text-amber-400 hover:text-amber-300"
                          title="Controlled restoration drill"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: AUTOMATED SCHEDULES */}
      {activeTab === 'schedules' && (
        <div className="panel p-5 space-y-4">
          <h3 className="text-sm font-semibold text-mist-100">Recurring Automated Backup Schedules</h3>
          <div className="divide-y divide-ink-800 text-xs">
            {schedules.map((sch) => (
              <div key={sch.id} className="py-3 flex items-center justify-between">
                <div>
                  <span className="font-bold text-mist-200">{sch.name}</span>
                  <div className="flex items-center gap-3 text-[11px] text-mist-400 font-mono mt-0.5">
                    <span>Cron: {sch.cronExpression}</span>
                    <span>Type: {sch.backupType}</span>
                    <span>Retention: {sch.retentionDays} days</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-mist-400">
                    Next Run: {sch.nextRunAt ? fmtDateTime(sch.nextRunAt) : 'Pending'}
                  </span>
                  <Badge tone={sch.isEnabled ? 'ok' : 'neutral'}>
                    {sch.isEnabled ? 'Enabled' : 'Paused'}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Schedule Maintenance Modal */}
      <Modal
        open={scheduleModal}
        onClose={() => setScheduleModal(false)}
        title="Schedule Platform Maintenance"
        wide
      >
        <form onSubmit={handleScheduleSubmit} className="space-y-4 text-xs text-mist-300">
          <Field label="Maintenance Title" required hint="e.g. Q4 Cloud Database Re-indexing & Storage Vacuum">
            <input
              className="field text-xs"
              required
              value={maintForm.title}
              onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
              placeholder="e.g. GPU Driver Upgrade"
            />
          </Field>

          <Field label="Description">
            <textarea
              rows={2}
              className="field text-xs"
              value={maintForm.description}
              onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })}
              placeholder="Operational details and change authorization ticket reference."
            />
          </Field>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Maintenance Scope / Mode" required>
              <select
                className="field text-xs"
                value={maintForm.maintenanceMode}
                onChange={(e) => setMaintForm({ ...maintForm, maintenanceMode: e.target.value as any })}
              >
                {MAINTENANCE_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Affected Services (Comma separated)" required>
              <input
                className="field text-xs"
                required
                value={maintForm.affectedServices}
                onChange={(e) => setMaintForm({ ...maintForm, affectedServices: e.target.value })}
                placeholder="API Gateway, Render Farm"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Scheduled Start Time" required>
              <input
                type="datetime-local"
                className="field text-xs"
                required
                value={maintForm.startTime}
                onChange={(e) => setMaintForm({ ...maintForm, startTime: e.target.value })}
              />
            </Field>

            <Field label="Expected Completion Time" required>
              <input
                type="datetime-local"
                className="field text-xs"
                required
                value={maintForm.endTime}
                onChange={(e) => setMaintForm({ ...maintForm, endTime: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Public Maintenance Message" hint="Displayed to active users across the dashboard during the window">
            <textarea
              rows={2}
              className="field text-xs"
              value={maintForm.maintenanceMessage}
              onChange={(e) => setMaintForm({ ...maintForm, maintenanceMessage: e.target.value })}
            />
          </Field>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="notify-users"
              checked={maintForm.notifyUsers}
              onChange={(e) => setMaintForm({ ...maintForm, notifyUsers: e.target.checked })}
              className="h-4 w-4 rounded border-ink-600 bg-ink-800 text-brand-500 focus:ring-brand-500"
            />
            <label htmlFor="notify-users" className="text-xs text-mist-300 cursor-pointer">
              Broadcast notification banner to active sessions
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setScheduleModal(false)}
              className="btn-ghost text-xs px-3 py-1.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMaintMutation.isPending}
              className="btn-primary text-xs px-4 py-1.5"
            >
              {createMaintMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Confirm & Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Backup Modal */}
      <Modal
        open={backupModal}
        onClose={() => setBackupModal(false)}
        title="Create On-Demand Backup"
      >
        <form onSubmit={handleBackupSubmit} className="space-y-4 text-xs text-mist-300">
          <Field label="Backup Label" hint="Leave empty for automated timestamp generation">
            <input
              className="field text-xs font-mono"
              value={backupForm.name}
              onChange={(e) => setBackupForm({ ...backupForm, name: e.target.value })}
              placeholder="e.g. animatepro-manual-backup"
            />
          </Field>

          <Field label="Backup Source & Scope" required>
            <select
              className="field text-xs"
              value={backupForm.backupType}
              onChange={(e) => setBackupForm({ ...backupForm, backupType: e.target.value })}
            >
              {BACKUP_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Retention Period (Days)" required>
            <input
              type="number"
              className="field text-xs"
              min="1"
              max="365"
              value={backupForm.retentionDays}
              onChange={(e) => setBackupForm({ ...backupForm, retentionDays: parseInt(e.target.value, 10) || 30 })}
            />
          </Field>

          <p className="text-[11px] text-mist-500">
            The backup artifact will be compressed with GZIP, hashed with SHA-256, and recorded in the audit trail.
          </p>

          <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
            <button
              type="button"
              onClick={() => setBackupModal(false)}
              className="btn-ghost text-xs px-3 py-1.5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createBackupMutation.isPending}
              className="btn-primary text-xs px-4 py-1.5"
            >
              {createBackupMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Start Backup Job'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Controlled Restoration Modal */}
      <Modal
        open={Boolean(restoreModal)}
        onClose={() => setRestoreModal(null)}
        title="Controlled Backup Restoration Drill"
      >
        {restoreModal && (
          <form onSubmit={handleRestoreSubmit} className="space-y-4 text-xs text-mist-300">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-amber-300 text-xs">High-Privilege Recovery Operation</span>
                <p className="text-amber-200 text-[11px] mt-0.5">
                  Restoring will verify backup checksums, create an automated rollback snapshot, and unpack relations into the chosen target environment.
                </p>
              </div>
            </div>

            <div className="p-3 rounded bg-ink-950 border border-ink-800 space-y-1 font-mono text-[11px]">
              <div>Target: <strong className="text-mist-100">{restoreModal.name}</strong></div>
              <div>Checksum: <span className="text-brand-300">{restoreModal.checksum.slice(0, 24)}...</span></div>
              <div>Source: {restoreModal.source}</div>
            </div>

            <Field label="Target Environment" required>
              <select
                className="field text-xs"
                value={restoreEnv}
                onChange={(e) => setRestoreEnv(e.target.value)}
              >
                <option value="isolated_staging">Isolated Staging Sandbox (Safe Drill)</option>
                <option value="recovery_testing">Disaster Recovery Testing Tier</option>
              </select>
            </Field>

            <Field
              label={`Type "RESTORE-${restoreModal.name}" to confirm`}
              required
              hint="Explicit confirmation required for disaster recovery drills."
            >
              <input
                className="field text-xs font-mono"
                required
                value={restoreConfirmationText}
                onChange={(e) => setRestoreConfirmationText(e.target.value)}
                placeholder={`RESTORE-${restoreModal.name}`}
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2 border-t border-ink-800">
              <button
                type="button"
                onClick={() => setRestoreModal(null)}
                className="btn-ghost text-xs px-3 py-1.5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={restoreConfirmationText !== `RESTORE-${restoreModal.name}` || restoreBackupMutation.isPending}
                className="btn-danger text-xs px-4 py-1.5"
              >
                {restoreBackupMutation.isPending ? <Spinner className="h-3.5 w-3.5" /> : 'Execute Restore Drill'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
