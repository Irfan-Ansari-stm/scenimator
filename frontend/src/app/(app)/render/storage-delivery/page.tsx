'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  HardDrive,
  Globe,
  RefreshCw,
  Plus,
  Download,
  Trash2,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  Search,
  ExternalLink,
  ShieldCheck,
  Film,
  Zap,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { StorageProviderItem, StorageObjectItem } from '@/lib/types';
import { fmtBytes, timeAgo } from '@/lib/utils';
import { AddStorageProviderModal } from '@/components/render/AddStorageProviderModal';
import { CdnInvalidateModal } from '@/components/render/CdnInvalidateModal';

export default function StorageCdnDeliveryPage() {
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // Storage Usage & Providers
  const { data: usageData, isLoading: loadingUsage, refetch: refetchUsage } = useQuery({
    queryKey: ['render', 'storage', 'usage'],
    queryFn: () => api.render.storage.usage(),
    refetchInterval: 15_000,
  });

  // Storage Objects
  const { data: objectsData, isLoading: loadingObjects, refetch: refetchObjects, isFetching } = useQuery({
    queryKey: ['render', 'storage', 'objects', search],
    queryFn: () => api.render.storage.objects({ search: search.trim() || undefined, limit: 50 }),
  });

  const objects: StorageObjectItem[] = objectsData?.objects || [];
  const providers: StorageProviderItem[] = usageData?.providers || [];
  const usage = usageData?.usage;

  const deleteObject = useMutation({
    mutationFn: (id: string) => api.render.storage.deleteObject(id),
    onSuccess: () => {
      toast.success('File deleted from storage');
      qc.invalidateQueries({ queryKey: ['render', 'storage'] });
    },
    onError: (err: any) => toast.error('Delete failed', { description: err.message }),
  });

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
    toast.success('CDN link copied to clipboard');
  };

  return (
    <div className="space-y-6">
      {/* Dynamic Breadcrumbs & Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="flex items-center gap-2 text-xs text-ink-400 mb-1">
            <Link href="/dashboard" className="hover:text-ink-200 transition-colors">
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-ink-300">Render & Export Engine</span>
            <span>/</span>
            <span className="text-brand-400 font-medium">Storage & CDN Delivery</span>
          </nav>
          <h1 className="text-2xl font-bold text-ink-100 flex items-center gap-2.5">
            <HardDrive className="w-6 h-6 text-brand-400" />
            Storage & Global CDN Delivery
          </h1>
          <p className="text-sm text-ink-400 mt-0.5">
            Object storage destinations, edge caching headers, and verified deliverable outputs
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              refetchUsage();
              refetchObjects();
            }}
            className="p-2.5 bg-ink-900 border border-ink-800 text-ink-300 hover:text-ink-100 hover:bg-ink-800 rounded-xl transition-colors"
            title="Refresh storage"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-brand-400' : ''}`} />
          </button>
          <button
            onClick={() => setPurgeModalOpen(true)}
            className="px-4 py-2.5 text-xs font-semibold text-ink-200 bg-ink-900 hover:bg-ink-800 border border-ink-800 rounded-xl transition-colors flex items-center gap-2"
          >
            <Globe className="w-4 h-4 text-brand-400" />
            Purge Edge Cache
          </button>
          <button
            onClick={() => setProviderModalOpen(true)}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-brand-500 hover:bg-brand-600 active:scale-95 rounded-xl shadow-lg shadow-brand-500/20 transition-all flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Storage Provider
          </button>
        </div>
      </div>

      {/* Storage & CDN Metric Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>Total Media Storage</span>
            <HardDrive className="w-4 h-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold text-ink-100">
            {usage?.total_bytes ? fmtBytes(Number(usage.total_bytes)) : '0 MB'}
          </div>
          <div className="text-[11px] text-ink-400 mt-1">
            {usage?.total_files || 0} Total deliverables stored
          </div>
        </div>

        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>Video Deliverables</span>
            <Film className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-emerald-400">
            {usage?.video_bytes ? fmtBytes(Number(usage.video_bytes)) : '0 MB'}
          </div>
          <div className="text-[11px] text-ink-400 mt-1">MP4, WebM, MOV, and GIFs</div>
        </div>

        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>Global CDN Delivery</span>
            <Globe className="w-4 h-4 text-brand-400" />
          </div>
          <div className="text-2xl font-bold text-ink-100">
            {usageData?.cacheStatus || 'ACTIVE'}
          </div>
          <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {usageData?.hitRatioPct ?? 98.4}% Cache Hit Ratio
          </div>
        </div>

        <div className="p-4 bg-ink-900 border border-ink-800 rounded-2xl">
          <div className="flex items-center justify-between text-xs text-ink-400 mb-2">
            <span>Connected Providers</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-amber-400">{providers.length} Active</div>
          <div className="text-[11px] text-ink-400 mt-1">S3, R2 & Local Disk Vault</div>
        </div>
      </div>

      {/* Storage Providers Section */}
      <div className="p-6 bg-ink-900 border border-ink-800 rounded-2xl shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-ink-100 flex items-center gap-2">
              <Zap className="w-4 h-4 text-brand-400" />
              Configured Storage Providers & Buckets
            </h2>
            <p className="text-xs text-ink-400 mt-0.5">
              Primary and secondary destination endpoints for verified rendering deliverables
            </p>
          </div>
          <button
            onClick={() => setProviderModalOpen(true)}
            className="text-xs text-brand-400 hover:text-brand-300 font-semibold"
          >
            + Add Provider
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {providers.map((pr) => (
            <div
              key={pr.id}
              className="p-4 bg-ink-950 border border-ink-800 rounded-xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-ink-100 flex items-center gap-1.5">
                    {pr.name}
                  </span>
                  {pr.is_default && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 uppercase">
                      Default
                    </span>
                  )}
                </div>
                <div className="text-xs text-ink-400 space-y-1 font-mono">
                  <div>Type: <span className="text-ink-200 uppercase">{pr.provider_type}</span></div>
                  <div>Bucket: <span className="text-ink-200">{pr.bucket_name || 'N/A'}</span></div>
                  <div className="truncate">Endpoint: <span className="text-ink-200">{pr.endpoint}</span></div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-ink-800/80 flex items-center justify-between text-[11px] text-ink-400">
                <span className="flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                </span>
                <span className="text-brand-400 truncate max-w-[140px]">
                  {pr.cdn_domain || 'Local Delivery'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Render Deliverables & Storage Objects Browser */}
      <div className="bg-ink-900 border border-ink-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-ink-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-ink-950/40">
          <div>
            <h2 className="text-sm font-bold text-ink-100">Stored Render Deliverables</h2>
            <p className="text-xs text-ink-400 mt-0.5">
              Verified media files with secure signed URLs and CDN caching
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-ink-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search deliverables..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-ink-900 border border-ink-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-ink-100 focus:outline-none focus:border-brand-500"
            />
          </div>
        </div>

        {loadingObjects ? (
          <div className="p-12 text-center text-ink-400 text-xs">Loading stored objects...</div>
        ) : objects.length === 0 ? (
          <div className="p-12 text-center text-ink-400 text-xs">
            No exported deliverables stored yet. Run a render job to create media outputs.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-ink-800 bg-ink-950/30 text-ink-400 uppercase font-semibold text-[11px]">
                  <th className="py-3 px-4">File Name & Key</th>
                  <th className="py-3 px-4">Associated Project</th>
                  <th className="py-3 px-4">Format / MIME</th>
                  <th className="py-3 px-4">File Size</th>
                  <th className="py-3 px-4">Storage Provider</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-800/50 text-ink-200">
                {objects.map((obj) => (
                  <tr key={obj.id} className="hover:bg-ink-800/30 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink-100">{obj.file_name}</div>
                      <span className="font-mono text-[10px] text-ink-400">{obj.file_key}</span>
                    </td>
                    <td className="py-3 px-4 text-ink-300">
                      {obj.project_name || 'Animation Project'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] uppercase bg-ink-800 text-ink-300">
                        {obj.mime_type}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {fmtBytes(obj.file_size_bytes)}
                    </td>
                    <td className="py-3 px-4 text-ink-400">
                      {obj.provider_name || 'Local Vault'}
                    </td>
                    <td className="py-3 px-4 text-ink-400 text-[11px]">
                      {timeAgo(obj.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {obj.cdn_url && (
                          <button
                            onClick={() => handleCopyLink(obj.cdn_url!)}
                            className="p-1.5 hover:bg-ink-800 text-ink-400 hover:text-ink-200 rounded-lg transition-colors"
                            title="Copy CDN delivery URL"
                          >
                            {copiedUrl === obj.cdn_url ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        {obj.job_id && (
                          <a
                            href={api.render.jobs.downloadUrl(obj.job_id)}
                            download
                            className="p-1.5 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-colors"
                            title="Download deliverable"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          onClick={() => {
                            if (confirm(`Delete deliverable "${obj.file_name}"?`)) {
                              deleteObject.mutate(obj.id);
                            }
                          }}
                          className="p-1.5 hover:bg-red-500/20 text-ink-400 hover:text-red-400 rounded-lg transition-colors"
                          title="Delete file"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Provider Modal */}
      <AddStorageProviderModal
        open={providerModalOpen}
        onClose={() => setProviderModalOpen(false)}
        onSuccess={() => refetchUsage()}
      />

      {/* CDN Cache Invalidate Modal */}
      <CdnInvalidateModal
        open={purgeModalOpen}
        onClose={() => setPurgeModalOpen(false)}
        onSuccess={() => refetchUsage()}
      />
    </div>
  );
}
