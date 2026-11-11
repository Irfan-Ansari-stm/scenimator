'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  FileWarning, ShieldAlert, CheckCircle2, XCircle, 
  AlertTriangle, RefreshCw, Eye, Search, Filter, 
  Layers, Lock, Unlock, Trash2, ArrowUpRight, Film, Image as ImageIcon, Music
} from 'lucide-react';
import { ModerationHeader } from '@/components/moderation/ModerationHeader';
import { Badge, Modal, Field, Spinner, errMsg } from '@/components/ui';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { FlaggedAssetItem, FlaggedAssetsStats } from '@/lib/types';

export default function FlaggedAssetsPage() {
  const queryClient = useQueryClient();

  // Filters
  const [assetType, setAssetType] = useState('all');
  const [violation, setViolation] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');

  // Active Inspect Asset
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  // Consequential Action Modal
  const [actionModal, setActionModal] = useState<{
    open: boolean;
    assetId?: string;
    assetName?: string;
    action?: 'approve' | 'quarantine' | 'remove' | 'restore';
  }>({ open: false });
  const [actionReason, setActionReason] = useState('');

  // 1. Fetch Stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['moderation', 'flagged-stats'],
    queryFn: () => api.moderation.flaggedStats(),
    refetchInterval: 30000,
  });

  // 2. Fetch Assets List
  const { data: assetsData, isLoading: assetsLoading, refetch } = useQuery({
    queryKey: ['moderation', 'flagged-assets', { assetType, violation, severity, status, search }],
    queryFn: () => api.moderation.listFlaggedAssets({
      assetType: assetType !== 'all' ? assetType : undefined,
      violation: violation !== 'all' ? violation : undefined,
      severity: severity !== 'all' ? severity : undefined,
      status: status !== 'all' ? status : undefined,
      search: search || undefined,
    }),
  });

  // 3. Fetch Selected Asset Details
  const { data: assetDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['moderation', 'flagged-asset-detail', selectedAssetId],
    queryFn: () => (selectedAssetId ? api.moderation.getFlaggedAsset(selectedAssetId) : null),
    enabled: Boolean(selectedAssetId),
  });

  // Action Mutation
  const actionMutation = useMutation({
    mutationFn: async ({ id, action, reason }: { id: string; action: string; reason: string }) => {
      if (action === 'approve') return api.moderation.approveFlaggedAsset(id, reason);
      if (action === 'quarantine') return api.moderation.quarantineFlaggedAsset(id, reason);
      if (action === 'remove') return api.moderation.removeFlaggedAsset(id, reason);
      if (action === 'restore') return api.moderation.restoreFlaggedAsset(id, reason);
      throw new Error('Unsupported action');
    },
    onSuccess: (_, vars) => {
      toast.success(`Asset updated: '${vars.action}' action recorded.`);
      setActionModal({ open: false });
      setActionReason('');
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const getStatusBadge = (st: string) => {
    switch (st) {
      case 'quarantined':
        return <Badge tone="bad" className="gap-1 font-semibold uppercase"><Lock className="h-3 w-3" />Quarantined</Badge>;
      case 'removed':
        return <Badge tone="bad" className="gap-1 font-semibold">Removed</Badge>;
      case 'approved':
      case 'restored':
        return <Badge tone="ok" className="gap-1"><CheckCircle2 className="h-3 w-3" />Clean / Restored</Badge>;
      case 'under_review':
        return <Badge tone="brand" className="gap-1">Under Review</Badge>;
      case 'pending':
        return <Badge tone="warn" className="gap-1">Flagged / Pending</Badge>;
      default:
        return <Badge tone="neutral">{st}</Badge>;
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8">
      {/* Header */}
      <ModerationHeader
        title="Flagged Assets & Template Governance"
        description="Inspect flagged animation assets, quarantine infringing media, and manage public template gallery compliance."
        badgeText="Asset Safety & Quarantine Center"
        actions={
          <button
            onClick={() => refetch()}
            className="btn-ghost flex items-center gap-1.5 text-xs text-mist-300 border border-ink-700 hover:bg-ink-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-mist-400">Total Flagged</p>
          <p className="mt-1 font-display text-2xl font-bold text-mist-100">
            {statsLoading ? <Spinner /> : stats?.totalFlagged ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Across all libraries</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-amber-400">Pending Reviews</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-300">
            {statsLoading ? <Spinner /> : stats?.pendingReviews ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Need inspection</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-rose-400">Flagged Characters</p>
          <p className="mt-1 font-display text-2xl font-bold text-rose-300">
            {statsLoading ? <Spinner /> : stats?.flaggedCharacters ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Rigged avatars & 3D</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-purple-400">Flagged Templates</p>
          <p className="mt-1 font-display text-2xl font-bold text-purple-300">
            {statsLoading ? <Spinner /> : stats?.flaggedTemplates ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Public gallery projects</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-sky-400">Removed / Quarantined</p>
          <p className="mt-1 font-display text-2xl font-bold text-sky-300">
            {statsLoading ? <Spinner /> : stats?.removedAssets ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Restricted visibility</span>
        </div>
        <div className="rounded-xl border border-ink-800 bg-ink-950/60 p-4">
          <p className="text-xs font-medium text-emerald-400">Restored Assets</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {statsLoading ? <Spinner /> : stats?.restoredAssets ?? 0}
          </p>
          <span className="text-[11px] text-mist-500">Cleared & published</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-ink-800 bg-ink-950/60 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search asset name, category, or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-ink-700 bg-ink-900 py-2 pl-9 pr-4 text-xs text-mist-100 placeholder:text-mist-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          <select
            value={assetType}
            onChange={(e) => setAssetType(e.target.value)}
            className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
          >
            <option value="all">All Media Types</option>
            <option value="character">Characters</option>
            <option value="template">Templates</option>
            <option value="audio">Audio</option>
            <option value="image">Images</option>
            <option value="video">Videos</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
          >
            <option value="all">All Review States</option>
            <option value="pending">Pending</option>
            <option value="quarantined">Quarantined</option>
            <option value="under_review">Under Review</option>
            <option value="approved">Approved</option>
            <option value="removed">Removed</option>
          </select>

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="hidden sm:inline-block rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-xs text-mist-200"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div className="text-xs text-mist-400">
          Total Flagged: <span className="font-semibold text-mist-100">{assetsData?.total ?? 0}</span>
        </div>
      </div>

      {/* Flagged Assets Table */}
      <div className="rounded-xl border border-ink-800 bg-ink-950/80 overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 bg-ink-900/90 text-mist-400">
              <tr>
                <th className="py-3 px-4 font-semibold">Asset Info</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold">Owner & Workspace</th>
                <th className="py-3 px-4 font-semibold">Violation Category</th>
                <th className="py-3 px-4 font-semibold">Severity</th>
                <th className="py-3 px-4 font-semibold">Review Status</th>
                <th className="py-3 px-4 font-semibold">Quarantine</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/60 text-mist-300">
              {assetsLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-mist-500">
                    <Spinner className="h-6 w-6 mx-auto mb-2" />
                    Querying flagged assets repository...
                  </td>
                </tr>
              ) : assetsData?.items?.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-mist-500">
                    No flagged assets matching current filters.
                  </td>
                </tr>
              ) : (
                assetsData?.items?.map((item) => (
                  <tr key={item.id} className="hover:bg-ink-900/60 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {item.thumbnail_url ? (
                          <img
                            src={item.thumbnail_url}
                            alt=""
                            className="h-10 w-10 rounded-md object-cover border border-ink-700 shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-md bg-ink-800 border border-ink-700 flex items-center justify-center text-mist-400 shrink-0">
                            <Layers className="h-5 w-5" />
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-mist-100 max-w-[200px] truncate">{item.asset_name}</p>
                          <p className="font-mono text-[10px] text-mist-500">ID: {item.asset_id.slice(0, 8)}...</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 capitalize text-mist-300 font-medium">
                      {item.asset_type}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-mist-200">{item.owner_name || 'System Creator'}</p>
                      <p className="text-[11px] text-mist-500">{item.organization_name || 'Studio Org'}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-amber-400">
                      {item.violation_category.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-4">
                      <span className={cn(
                        'font-semibold uppercase text-[11px]',
                        item.severity === 'critical' ? 'text-rose-400' : item.severity === 'high' ? 'text-amber-400' : 'text-sky-400'
                      )}>
                        {item.severity}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {getStatusBadge(item.review_status)}
                    </td>
                    <td className="py-3 px-4">
                      {item.is_quarantined ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400">
                          <Lock className="h-3 w-3" />
                          Restricted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                          <Unlock className="h-3 w-3" />
                          Public
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedAssetId(item.asset_id)}
                          className="rounded p-1.5 text-mist-400 hover:bg-ink-800 hover:text-mist-100"
                          title="Inspect Metadata & History"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {!item.is_quarantined && (
                          <button
                            onClick={() => setActionModal({ open: true, assetId: item.asset_id, assetName: item.asset_name, action: 'quarantine' })}
                            className="rounded p-1.5 text-amber-400 hover:bg-amber-500/10"
                            title="Quarantine Asset"
                          >
                            <Lock className="h-4 w-4" />
                          </button>
                        )}
                        {item.is_quarantined && (
                          <button
                            onClick={() => setActionModal({ open: true, assetId: item.asset_id, assetName: item.asset_name, action: 'restore' })}
                            className="rounded p-1.5 text-emerald-400 hover:bg-emerald-500/10"
                            title="Restore Visibility"
                          >
                            <Unlock className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          onClick={() => setActionModal({ open: true, assetId: item.asset_id, assetName: item.asset_name, action: 'remove' })}
                          className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10"
                          title="Remove from Gallery"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Asset Inspection Modal */}
      {selectedAssetId && (
        <Modal
          open={Boolean(selectedAssetId)}
          onClose={() => setSelectedAssetId(null)}
          title={`Inspect Flagged Asset — ${assetDetail?.real_asset_name || 'Metadata'}`}
          wide
        >
          {detailLoading || !assetDetail ? (
            <div className="py-12 text-center"><Spinner className="h-6 w-6 mx-auto" /></div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Media Preview Box */}
                <div className="rounded-xl border border-ink-800 bg-ink-950 p-3 flex flex-col items-center justify-center min-h-[220px]">
                  {assetDetail.thumbnail_url ? (
                    <img
                      src={assetDetail.thumbnail_url}
                      alt=""
                      className="max-h-56 max-w-full rounded-lg object-contain border border-ink-700"
                    />
                  ) : (
                    <div className="flex flex-col items-center text-mist-500">
                      <Film className="h-10 w-10 mb-2" />
                      <p className="text-xs">No visual thumbnail available</p>
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-mist-500">Secure sandboxed preview (private storage URL protected)</p>
                </div>

                {/* Metadata Details */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 mb-3">
                    {getStatusBadge(assetDetail.review_status)}
                    <Badge tone="key">{assetDetail.category || 'Asset'}</Badge>
                  </div>
                  <div className="rounded-lg border border-ink-800 bg-ink-950 p-3 space-y-1.5">
                    <p className="text-mist-400">Asset Name: <span className="font-semibold text-mist-100">{assetDetail.real_asset_name}</span></p>
                    <p className="text-mist-400">File Type: <span className="font-mono text-mist-200">{assetDetail.mime_type || 'application/octet-stream'}</span></p>
                    <p className="text-mist-400">File Size: <span className="font-mono text-mist-200">{assetDetail.file_size_bytes ? `${Math.round(assetDetail.file_size_bytes / 1024)} KB` : 'N/A'}</span></p>
                    <p className="text-mist-400">Dimensions: <span className="font-mono text-mist-200">{assetDetail.width ? `${assetDetail.width}x${assetDetail.height}` : 'Vector/Dynamic'}</span></p>
                    <p className="text-mist-400">Uploader: <span className="text-brand-300">{assetDetail.owner_name} ({assetDetail.owner_email})</span></p>
                    <p className="text-mist-400">Uploaded On: <span className="text-mist-200">{assetDetail.uploaded_at ? new Date(assetDetail.uploaded_at).toLocaleString() : 'N/A'}</span></p>
                    <p className="text-mist-400">Template Gallery Status: <span className="text-mist-200">{assetDetail.is_public_template_asset ? 'Published in Gallery' : 'Private'}</span></p>
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex justify-end gap-2 border-t border-ink-800 pt-3">
                <button
                  onClick={() => setActionModal({ open: true, assetId: assetDetail.asset_id, assetName: assetDetail.real_asset_name, action: 'approve' })}
                  className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve Asset
                </button>
                <button
                  onClick={() => setActionModal({ open: true, assetId: assetDetail.asset_id, assetName: assetDetail.real_asset_name, action: 'quarantine' })}
                  className="rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Quarantine Asset
                </button>
                <button
                  onClick={() => setActionModal({ open: true, assetId: assetDetail.asset_id, assetName: assetDetail.real_asset_name, action: 'remove' })}
                  className="rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove from Gallery
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Action Decision Modal */}
      {actionModal.open && (
        <Modal
          open={actionModal.open}
          onClose={() => setActionModal({ open: false })}
          title={`Confirm Action: ${actionModal.action?.toUpperCase()} — ${actionModal.assetName || ''}`}
          footer={
            <div className="flex gap-2">
              <button onClick={() => setActionModal({ open: false })} className="btn-ghost text-xs text-mist-400">Cancel</button>
              <button
                onClick={() => {
                  if (actionModal.assetId && actionModal.action) {
                    actionMutation.mutate({
                      id: actionModal.assetId,
                      action: actionModal.action,
                      reason: actionReason,
                    });
                  }
                }}
                disabled={actionMutation.isPending}
                className="btn-primary text-xs"
              >
                {actionMutation.isPending ? <Spinner /> : 'Execute Asset Action'}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <p className="text-xs text-mist-300">
              This action will update the Asset Library, Template Gallery visibility, and record a security audit event.
            </p>
            <Field label="Administrative Reason">
              <textarea
                rows={3}
                placeholder="Specify the policy reason or copyright justification..."
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                className="field"
              />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
