'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Search, Globe, Sparkles, CheckCircle2, AlertCircle, 
  Download, ExternalLink, RefreshCw, Layers, ShieldCheck, 
  Video, Image as ImageIcon, Key, Radio, Check
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader, PageLoader, Empty, Badge, Spinner, Modal, Field, errMsg } from '@/components/ui';
import { AssetCard } from '@/components/assets/AssetCard';
import { AssetPreviewModal } from '@/components/assets/AssetPreviewModal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';
import type { CreativeAsset, AssetProviderItem, StockProviderTestResult } from '@/lib/types';

export default function StockProvidersPage() {
  const { user, orgId } = useAuth();
  const qc = useQueryClient();

  const [activeProvider, setActiveProvider] = useState<'pexels' | 'lottie' | 'unsplash' | 'pixabay'>('pexels');
  const [search, setSearch] = useState('nature');
  const [mediaType, setMediaType] = useState<'photo' | 'video'>('photo');
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<StockProviderTestResult | null>(null);
  const [previewAsset, setPreviewAsset] = useState<CreativeAsset | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);

  // 1. Providers Query
  const { data: providers = [], isLoading: providersLoading } = useQuery({
    queryKey: ['stockProviders'],
    queryFn: () => api.stock.providers(),
    enabled: Boolean(user),
  });

  // 2. Search Query based on active provider
  const { data: searchResults, isLoading: searchLoading, error, refetch } = useQuery({
    queryKey: ['stockSearch', activeProvider, search, mediaType],
    queryFn: () => {
      if (activeProvider === 'pexels') {
        return api.stock.searchPexels({ search, category: mediaType, limit: 18 });
      } else if (activeProvider === 'lottie') {
        return api.stock.searchLottie({ search, limit: 18 });
      } else {
        return api.assets.search({ provider: activeProvider, search, limit: 18 });
      }
    },
    enabled: Boolean(user),
  });

  const items = searchResults?.items || [];

  // Provider Test Mutation
  const testMutation = useMutation({
    mutationFn: (key: string) => api.stock.testProvider(key),
    onSuccess: (res) => {
      setTestResult(res);
      toast.success(res.message);
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: () => setTestingKey(null),
  });

  // Import Media Mutation
  const importMutation = useMutation({
    mutationFn: (asset: CreativeAsset) =>
      api.stock.import({
        id: asset.id,
        name: asset.name,
        category: asset.category,
        provider: asset.provider || activeProvider,
        thumbnailUrl: asset.thumbnailUrl || asset.previewUrl,
        previewUrl: asset.previewUrl || asset.thumbnailUrl,
        downloadUrl: asset.downloadUrl || asset.previewUrl,
        width: asset.width,
        height: asset.height,
        durationMs: asset.durationMs,
        mimeType: asset.mimeType,
        tags: asset.tags,
        authorName: asset.authorName,
        authorUrl: asset.authorUrl,
        license: asset.license,
        attribution: asset.attribution,
        svgData: asset.svgData,
      }),
    onSuccess: (res) => {
      toast.success(`Imported "${res.asset.name}" into Asset Library!`);
      qc.invalidateQueries({ queryKey: ['assets'] });
      qc.invalidateQueries({ queryKey: ['assetStats'] });
    },
    onError: (e) => toast.error(errMsg(e)),
    onSettled: () => setImportingId(null),
  });

  const handleTestConnection = (key: string) => {
    setTestingKey(key);
    testMutation.mutate(key);
  };

  const handleImportAsset = (asset: CreativeAsset) => {
    setImportingId(asset.id);
    importMutation.mutate(asset);
  };

  return (
    <>
      <PageHeader
        title="Stock Providers (Pexels / Lottie)"
        sub="Discover, test, and import licensed creative media from official external content networks directly into your AnimatePro library."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/assets"
              className="btn-ghost gap-1.5 text-xs text-brand-300 hover:text-brand-200 border border-brand-500/30 bg-brand-500/10"
            >
              <Layers className="h-4 w-4 text-brand-400" />
              View Asset Library
            </Link>
          </div>
        }
      />

      {/* Provider Connectivity & Status Panel */}
      <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {providers.map((p) => {
          const isActive = activeProvider === p.key;
          const isTesting = testingKey === p.key;
          return (
            <div
              key={p.key}
              onClick={() => setActiveProvider(p.key as any)}
              className={cn(
                'flex flex-col justify-between rounded-xl border p-4 cursor-pointer transition',
                isActive
                  ? 'border-brand-500/80 bg-brand-500/10 shadow-lg ring-1 ring-brand-500/50'
                  : 'border-ink-800 bg-ink-900/60 hover:border-ink-700 hover:bg-ink-850/50'
              )}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-mist-100 text-sm">{p.name}</span>
                  <span className="flex h-2 w-2 rounded-full bg-ok" title="Service Ready" />
                </div>
                <p className="mt-1 text-xs text-mist-400 line-clamp-2">
                  {p.description || 'Verified stock media provider integration.'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-ink-800/80 flex items-center justify-between">
                <span className="text-[11px] text-brand-300 font-mono">
                  {p.supported_types.slice(0, 2).join(' • ')}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTestConnection(p.key);
                  }}
                  disabled={isTesting}
                  className="rounded bg-ink-800 px-2 py-1 text-[11px] font-medium text-mist-300 hover:bg-ink-700 hover:text-mist-100 transition flex items-center gap-1"
                >
                  {isTesting ? <Spinner className="h-3 w-3" /> : <Radio className="h-3 w-3 text-brand-400" />}
                  Test API
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Connection Test Diagnostics Alert (if triggered) */}
      {testResult && (
        <div className="mb-6 rounded-xl border border-ok/30 bg-ok/10 p-3.5 flex items-center justify-between text-xs text-ok">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              <strong>{testResult.provider.toUpperCase()} Diagnostics:</strong> {testResult.message}
            </span>
          </div>
          <button
            onClick={() => setTestResult(null)}
            className="rounded p-1 hover:bg-ok/20 transition text-mist-300"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Search & Provider Filter Toolbar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-800 bg-ink-900/60 p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder={`Search ${activeProvider} stock assets (e.g. city, abstract, neon)...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="field pl-9 py-1.5 text-xs w-full"
            />
          </div>

          {activeProvider === 'pexels' && (
            <div className="flex items-center rounded-lg border border-ink-700 bg-ink-850 p-1">
              <button
                onClick={() => setMediaType('photo')}
                className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                  mediaType === 'photo' ? 'bg-brand-500 text-white' : 'text-mist-400 hover:text-mist-100'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Photos
              </button>
              <button
                onClick={() => setMediaType('video')}
                className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition ${
                  mediaType === 'video' ? 'bg-brand-500 text-white' : 'text-mist-400 hover:text-mist-100'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                Videos
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-mist-400 font-mono">
            Provider: <strong className="text-brand-300 capitalize">{activeProvider}</strong>
          </span>
        </div>
      </div>

      {/* Stock Media Results Gallery */}
      {searchLoading ? (
        <PageLoader />
      ) : error ? (
        <p className="text-bad">{errMsg(error)}</p>
      ) : items.length === 0 ? (
        <Empty
          title="No stock media found"
          body={`Try searching for different keywords on ${activeProvider}.`}
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((asset) => {
            const isImporting = importingId === asset.id;
            return (
              <div
                key={asset.id}
                className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-ink-800 bg-ink-900/70 hover:border-ink-600 hover:shadow-xl transition-all"
              >
                <div
                  onClick={() => setPreviewAsset(asset)}
                  className="relative aspect-square w-full cursor-pointer overflow-hidden bg-ink-950 p-2"
                >
                  <img
                    src={asset.thumbnailUrl || asset.previewUrl || ''}
                    alt={asset.name}
                    className="h-full w-full object-cover rounded-lg group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute top-2 left-2">
                    <span className="rounded bg-black/70 backdrop-blur-sm px-1.5 py-0.5 text-[9px] font-mono text-mist-200">
                      {asset.provider?.toUpperCase() || activeProvider.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="p-3">
                  <p className="font-medium text-mist-100 text-xs truncate" title={asset.name}>
                    {asset.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-mist-400 truncate">
                    {asset.authorName ? `By ${asset.authorName}` : 'Creative Commons'}
                  </p>

                  <div className="mt-3 pt-2 border-t border-ink-800/80 flex items-center justify-between">
                    <button
                      onClick={() => setPreviewAsset(asset)}
                      className="text-[11px] text-mist-400 hover:text-mist-200 transition"
                    >
                      Preview
                    </button>
                    <button
                      onClick={() => handleImportAsset(asset)}
                      disabled={isImporting}
                      className="btn-primary py-1 px-2.5 text-[11px] gap-1"
                    >
                      {isImporting ? <Spinner className="h-3 w-3" /> : <Download className="h-3 w-3" />}
                      Import
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Asset Preview Modal */}
      <AssetPreviewModal
        asset={previewAsset}
        onClose={() => setPreviewAsset(null)}
        onDuplicate={() => {
          if (previewAsset) handleImportAsset(previewAsset);
        }}
      />
    </>
  );
}
