'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Search, Upload, Filter, LayoutGrid, List, Table as TableIcon, 
  FolderPlus, RefreshCw, Sparkles, Folder, Heart, CheckSquare
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader, PageLoader, Empty, Spinner, errMsg } from '@/components/ui';
import { AssetStatsCards } from '@/components/assets/AssetStatsCards';
import { AssetCard } from '@/components/assets/AssetCard';
import { AssetPreviewModal } from '@/components/assets/AssetPreviewModal';
import { AssetEditModal } from '@/components/assets/AssetEditModal';
import { BulkActionBar } from '@/components/assets/BulkActionBar';
import { 
  ApplyBackgroundModal, 
  InsertCanvasObjectModal, 
  AddAudioTimelineModal 
} from '@/components/assets/StudioIntegrationModals';
import { CharacterRigModal } from '@/components/assets/CharacterRigModal';
import { UploadModal } from '@/components/UploadModal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { CreativeAsset, AssetFolder } from '@/lib/types';

export default function AssetLibraryPage() {
  const { user, orgId } = useAuth();
  const qc = useQueryClient();

  // Search & Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('');
  const [provider, setProvider] = useState<string>('all');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [sort, setSort] = useState<'newest' | 'popular' | 'name' | 'size'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'table'>('grid');
  const [page, setPage] = useState(1);
  const limit = 24;

  // Modals & Selection
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<CreativeAsset | null>(null);
  const [editAsset, setEditAsset] = useState<CreativeAsset | null>(null);
  const [rigModalAsset, setRigModalAsset] = useState<CreativeAsset | null>(null);
  const [applySceneAsset, setApplySceneAsset] = useState<CreativeAsset | null>(null);
  const [insertCanvasAsset, setInsertCanvasAsset] = useState<CreativeAsset | null>(null);
  const [addAudioTimelineAsset, setAddAudioTimelineAsset] = useState<CreativeAsset | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // 1. Live Stats Query
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['assetStats', orgId],
    queryFn: () => api.assets.stats(),
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  // 2. Folders Query
  const { data: folders = [] } = useQuery({
    queryKey: ['assetFolders', orgId],
    queryFn: () => api.assets.folders(),
    enabled: Boolean(user),
  });

  // 3. User Favorites Query
  const { data: favorites = [] } = useQuery({
    queryKey: ['assetFavorites', user?.id],
    queryFn: () => api.assets.favorites(),
    enabled: Boolean(user),
  });

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  // 4. Main Assets Catalog Query
  const { data: searchResult, isLoading, error, refetch } = useQuery({
    queryKey: ['assets', 'catalog', orgId, category, provider, search, sort, page, selectedFolderId],
    queryFn: () =>
      api.assets.search({
        search: search.trim() || undefined,
        category: category || undefined,
        provider: provider !== 'all' ? provider : undefined,
        sort,
        page,
        limit,
      }),
    enabled: Boolean(user),
  });

  const assets = searchResult?.items || [];
  const totalAssets = searchResult?.total || 0;
  const totalPages = searchResult?.pages || 1;

  // Mutations
  const delMutation = useMutation({
    mutationFn: (id: string) => api.assets.remove(id),
    onSuccess: () => {
      toast.success('Asset deleted successfully');
      qc.invalidateQueries({ queryKey: ['assets'] });
      qc.invalidateQueries({ queryKey: ['assetStats'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const dupMutation = useMutation({
    mutationFn: (id: string) => api.assets.duplicate(id),
    onSuccess: (copy) => {
      toast.success(`Created duplicate "${copy.name}"`);
      qc.invalidateQueries({ queryKey: ['assets'] });
      qc.invalidateQueries({ queryKey: ['assetStats'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const favMutation = useMutation({
    mutationFn: (id: string) => api.assets.toggleFavorite(id),
    onSuccess: (res, id) => {
      toast.success(res.isFavorited ? 'Added to favorites' : 'Removed from favorites');
      qc.invalidateQueries({ queryKey: ['assetFavorites'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    setSelectedIds(assets.map((a) => a.id));
  };

  return (
    <>
      <PageHeader
        title="Asset Library"
        sub="Centralized digital asset management system for AnimatePro — explore, manage, and deploy vector graphics, characters, scenery, props, sound FX, and animations."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="btn-ghost p-2 text-mist-400 hover:text-mist-100"
              title="Refresh Catalog"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button onClick={() => setUploadOpen(true)} className="btn-primary gap-2">
              <Upload className="h-4 w-4" />
              Upload Assets
            </button>
          </div>
        }
      />

      {/* Real Dynamic Stats Dashboard */}
      <AssetStatsCards
        stats={stats}
        isLoading={statsLoading}
        activeCategory={category}
        onSelectCategory={(c) => {
          setCategory(c);
          setPage(1);
        }}
      />

      {/* Search, Filters, Folders, and View Switcher Toolbar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-800 bg-ink-900/60 p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search assets, tags, keywords..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="field pl-9 py-1.5 text-xs w-full"
            />
          </div>

          {/* Category Filter */}
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-36"
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            <option value="character">Characters</option>
            <option value="background">Backgrounds</option>
            <option value="prop">Props & Objects</option>
            <option value="audio">Sound FX & Audio</option>
            <option value="animation">Lottie Animations</option>
            <option value="photo">Photos</option>
            <option value="video">Videos</option>
            <option value="illustration">Illustrations</option>
          </select>

          {/* Provider Filter */}
          <select
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-32"
            aria-label="Filter by provider"
          >
            <option value="all">All Sources</option>
            <option value="studio">Studio Library</option>
            <option value="unsplash">Unsplash</option>
            <option value="pixabay">Pixabay</option>
            <option value="pexels">Pexels</option>
            <option value="lottie">Lottie / Vectors</option>
          </select>

          {/* Sort Menu */}
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as any);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-32"
            aria-label="Sort assets"
          >
            <option value="newest">Newest First</option>
            <option value="popular">Most Frequently Used</option>
            <option value="name">Alphabetical (A-Z)</option>
            <option value="size">Largest File Size</option>
          </select>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-850 p-1">
          <button
            onClick={() => setViewMode('grid')}
            className={`rounded p-1.5 transition ${
              viewMode === 'grid' ? 'bg-brand-500 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`rounded p-1.5 transition ${
              viewMode === 'list' ? 'bg-brand-500 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="List View"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`rounded p-1.5 transition ${
              viewMode === 'table' ? 'bg-brand-500 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="Table View"
          >
            <TableIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Folders Bar */}
      {folders.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <span className="text-xs text-mist-500 font-medium">Folders:</span>
          <button
            onClick={() => setSelectedFolderId('')}
            className={`rounded-lg px-2.5 py-1 text-xs transition ${
              !selectedFolderId
                ? 'bg-ink-800 text-mist-100 font-semibold'
                : 'text-mist-400 hover:bg-ink-850 hover:text-mist-200'
            }`}
          >
            All Files
          </button>
          {folders.map((f) => (
            <button
              key={f.id}
              onClick={() => setSelectedFolderId(f.id === selectedFolderId ? '' : f.id)}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                selectedFolderId === f.id
                  ? 'border-brand-500 bg-brand-500/10 text-brand-300 font-semibold'
                  : 'border-ink-800 bg-ink-900 text-mist-400 hover:border-ink-700 hover:text-mist-200'
              }`}
            >
              <Folder className="h-3.5 w-3.5 text-brand-400" />
              <span>{f.name}</span>
              {f.asset_count !== undefined && (
                <span className="text-[10px] text-mist-500">({f.asset_count})</span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Asset Content Presentation */}
      {isLoading ? (
        <PageLoader />
      ) : error ? (
        <p className="text-bad">{errMsg(error)}</p>
      ) : assets.length === 0 ? (
        <Empty
          title="No assets match your search"
          body="Try broadening your filter criteria, switching providers, or upload new assets into your library."
          action={
            <button onClick={() => setUploadOpen(true)} className="btn-primary">
              <Upload className="h-4 w-4" />
              Upload Assets Now
            </button>
          }
        />
      ) : (
        <>
          {viewMode === 'table' ? (
            <div className="overflow-x-auto rounded-xl border border-ink-800 bg-ink-900/60 shadow-md">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-ink-800 bg-ink-850/80 text-[11px] font-semibold text-mist-400 uppercase tracking-wider">
                    <th className="py-3 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === assets.length && assets.length > 0}
                        onChange={(e) =>
                          e.target.checked ? handleSelectAll() : setSelectedIds([])
                        }
                        className="rounded border-ink-700 bg-ink-800 text-brand-500 focus:ring-brand-500/30"
                      />
                    </th>
                    <th className="py-3 px-3">Asset</th>
                    <th className="py-3 px-3">Format</th>
                    <th className="py-3 px-3">Dimensions / Duration</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Usage</th>
                    <th className="py-3 pr-4 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((asset) => (
                    <AssetCard
                      key={asset.id}
                      asset={asset}
                      viewMode="table"
                      isSelected={selectedIds.includes(asset.id)}
                      onToggleSelect={handleToggleSelect}
                      onPreview={(a) => setPreviewAsset(a)}
                      onEdit={(a) => setEditAsset(a)}
                      onDuplicate={(a) => dupMutation.mutate(a.id)}
                      onDelete={(a) =>
                        confirm(`Delete asset "${a.name}"?`) && delMutation.mutate(a.id)
                      }
                      onToggleFavorite={(a) => favMutation.mutate(a.id)}
                      isFavorited={favoriteIds.has(asset.id)}
                      onApplyScene={(a) => setApplySceneAsset(a)}
                      onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                      onAddTimeline={(a) => setAddAudioTimelineAsset(a)}
                      onOpenRigging={(a) => setRigModalAsset(a)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-2">
              {assets.map((asset) => (
                <AssetCard
                  key={asset.id}
                  asset={asset}
                  viewMode="list"
                  isSelected={selectedIds.includes(asset.id)}
                  onToggleSelect={handleToggleSelect}
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete asset "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(asset.id)}
                  onApplyScene={(a) => setApplySceneAsset(a)}
                  onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                  onAddTimeline={(a) => setAddAudioTimelineAsset(a)}
                  onOpenRigging={(a) => setRigModalAsset(a)}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {assets.map((asset) => (
                <AssetCard
                  key={asset.id}
                  asset={asset}
                  viewMode="grid"
                  isSelected={selectedIds.includes(asset.id)}
                  onToggleSelect={handleToggleSelect}
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete asset "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(asset.id)}
                  onApplyScene={(a) => setApplySceneAsset(a)}
                  onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                  onAddTimeline={(a) => setAddAudioTimelineAsset(a)}
                  onOpenRigging={(a) => setRigModalAsset(a)}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-ink-800 pt-4 text-xs text-mist-400">
            <div>
              Showing <strong className="text-mist-200">{assets.length}</strong> of{' '}
              <strong className="text-mist-200">{totalAssets}</strong> assets
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-ghost py-1 px-3 text-xs"
              >
                Previous
              </button>
              <span className="font-mono text-mist-300">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="btn-ghost py-1 px-3 text-xs"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {/* Bulk Action Bar */}
      <BulkActionBar
        selectedIds={selectedIds}
        totalCount={totalAssets}
        onClearSelection={() => setSelectedIds([])}
        onSelectAll={handleSelectAll}
        folders={folders}
      />

      {/* Standard Upload Modal */}
      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />

      {/* Asset Preview Modal */}
      <AssetPreviewModal
        asset={previewAsset}
        onClose={() => setPreviewAsset(null)}
        onEdit={(a) => {
          setPreviewAsset(null);
          setEditAsset(a);
        }}
        onDuplicate={(a) => dupMutation.mutate(a.id)}
        onDelete={(a) => {
          if (confirm(`Delete "${a.name}"?`)) {
            delMutation.mutate(a.id);
            setPreviewAsset(null);
          }
        }}
        onToggleFavorite={(a) => favMutation.mutate(a.id)}
        isFavorited={previewAsset ? favoriteIds.has(previewAsset.id) : false}
        onApplyScene={(a) => {
          setPreviewAsset(null);
          setApplySceneAsset(a);
        }}
        onInsertCanvas={(a) => {
          setPreviewAsset(null);
          setInsertCanvasAsset(a);
        }}
        onAddTimeline={(a) => {
          setPreviewAsset(null);
          setAddAudioTimelineAsset(a);
        }}
        onOpenRigging={(a) => {
          setPreviewAsset(null);
          setRigModalAsset(a);
        }}
      />

      {/* Edit Metadata Modal */}
      <AssetEditModal
        asset={editAsset}
        folders={folders}
        onClose={() => setEditAsset(null)}
      />

      {/* Character Rigging Modal */}
      <CharacterRigModal
        asset={rigModalAsset}
        onClose={() => setRigModalAsset(null)}
      />

      {/* Studio Integrations */}
      <ApplyBackgroundModal
        asset={applySceneAsset}
        onClose={() => setApplySceneAsset(null)}
      />

      <InsertCanvasObjectModal
        asset={insertCanvasAsset}
        onClose={() => setInsertCanvasAsset(null)}
      />

      <AddAudioTimelineModal
        asset={addAudioTimelineAsset}
        onClose={() => setAddAudioTimelineAsset(null)}
      />
    </>
  );
}
