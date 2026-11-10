'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Search, Upload, Image as ImageIcon, Sparkles, Filter, 
  LayoutGrid, List, Table as TableIcon, RefreshCw, Sliders
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader, PageLoader, Empty, errMsg } from '@/components/ui';
import { AssetCard } from '@/components/assets/AssetCard';
import { AssetPreviewModal } from '@/components/assets/AssetPreviewModal';
import { AssetEditModal } from '@/components/assets/AssetEditModal';
import { ApplyBackgroundModal } from '@/components/assets/StudioIntegrationModals';
import { UploadModal } from '@/components/UploadModal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { CreativeAsset } from '@/lib/types';

export default function BackgroundsPage() {
  const { user, orgId } = useAuth();
  const qc = useQueryClient();

  const [search, setSearch] = useState('');
  const [subcategory, setSubcategory] = useState<string>('all');
  const [sort, setSort] = useState<'newest' | 'popular' | 'name'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'table'>('grid');
  const [page, setPage] = useState(1);
  const limit = 24;

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<CreativeAsset | null>(null);
  const [editAsset, setEditAsset] = useState<CreativeAsset | null>(null);
  const [applySceneAsset, setApplySceneAsset] = useState<CreativeAsset | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // User Favorites Query
  const { data: favorites = [] } = useQuery({
    queryKey: ['assetFavorites', user?.id],
    queryFn: () => api.assets.favorites(),
    enabled: Boolean(user),
  });
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  // Backgrounds Query
  const { data: searchResult, isLoading, error, refetch } = useQuery({
    queryKey: ['assets', 'backgrounds', orgId, subcategory, search, sort, page],
    queryFn: () =>
      api.assets.backgrounds({
        search: search.trim() || undefined,
        subcategory: subcategory !== 'all' ? subcategory : undefined,
        sort,
        page,
        limit,
      }),
    enabled: Boolean(user),
  });

  const backgrounds = searchResult?.items || [];
  const totalCount = searchResult?.total || 0;
  const totalPages = searchResult?.pages || 1;

  // Mutations
  const delMutation = useMutation({
    mutationFn: (id: string) => api.assets.remove(id),
    onSuccess: () => {
      toast.success('Background deleted');
      qc.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const dupMutation = useMutation({
    mutationFn: (id: string) => api.assets.duplicate(id),
    onSuccess: (copy) => {
      toast.success(`Background duplicated: "${copy.name}"`);
      qc.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const favMutation = useMutation({
    mutationFn: (id: string) => api.assets.toggleFavorite(id),
    onSuccess: (res) => {
      toast.success(res.isFavorited ? 'Added to favorites' : 'Removed from favorites');
      qc.invalidateQueries({ queryKey: ['assetFavorites'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <>
      <PageHeader
        title="Backgrounds & Scenery"
        sub="High-resolution environment backdrops, vector landscapes, cityscapes, and atmospheric scenery ready for direct scene composition."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard?studio=scenes"
              className="btn-ghost gap-1.5 text-xs text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 bg-emerald-500/10"
            >
              <Sliders className="h-4 w-4 text-emerald-400" />
              Scene & Camera Manager
            </Link>
            <button
              onClick={() => setUploadOpen(true)}
              className="btn-primary gap-2 bg-emerald-600 hover:bg-emerald-500"
            >
              <Upload className="h-4 w-4" />
              Upload Background
            </button>
          </div>
        }
      />

      {/* Summary Highlight */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs text-mist-300">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-emerald-400" />
            <span>
              Available Environments: <strong className="text-mist-100 font-semibold">{totalCount}</strong>
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Supported: 16:9 1080p, 4K Ultrawide, Custom Aspect Ratios</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-emerald-300 font-mono text-[11px]">
          Fit, Fill & Opacity Controls Integrated
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-800 bg-ink-900/60 p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search environments, nature, cities..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="field pl-9 py-1.5 text-xs w-full"
            />
          </div>

          {/* Subcategory */}
          <select
            value={subcategory}
            onChange={(e) => {
              setSubcategory(e.target.value);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-36"
            aria-label="Filter scenery"
          >
            <option value="all">All Scenery</option>
            <option value="nature">Nature & Wilderness</option>
            <option value="cities">Cities & Skylines</option>
            <option value="interiors">Interiors & Studios</option>
            <option value="offices">Offices & Workspaces</option>
            <option value="fantasy">Fantasy & Space</option>
          </select>

          {/* Sort */}
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as any);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-32"
            aria-label="Sort backgrounds"
          >
            <option value="newest">Newest First</option>
            <option value="popular">Most Used</option>
            <option value="name">Alphabetical</option>
          </select>
        </div>

        {/* View Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-850 p-1">
          <button
            onClick={() => setViewMode('grid')}
            className={`rounded p-1.5 transition ${
              viewMode === 'grid' ? 'bg-emerald-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`rounded p-1.5 transition ${
              viewMode === 'list' ? 'bg-emerald-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="List View"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`rounded p-1.5 transition ${
              viewMode === 'table' ? 'bg-emerald-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="Table View"
          >
            <TableIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <PageLoader />
      ) : error ? (
        <p className="text-bad">{errMsg(error)}</p>
      ) : backgrounds.length === 0 ? (
        <Empty
          title="No background scenery found"
          body="Upload high-res background illustrations or explore stock scenery from Pexels & Unsplash."
          action={
            <button onClick={() => setUploadOpen(true)} className="btn-primary bg-emerald-600">
              <Upload className="h-4 w-4" />
              Upload Background Artwork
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
                        checked={selectedIds.length === backgrounds.length && backgrounds.length > 0}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? backgrounds.map((b) => b.id) : [])
                        }
                        className="rounded border-ink-700 bg-ink-800 text-emerald-500 focus:ring-emerald-500/30"
                      />
                    </th>
                    <th className="py-3 px-3">Scenery Title</th>
                    <th className="py-3 px-3">Environment Style</th>
                    <th className="py-3 px-3">Resolution</th>
                    <th className="py-3 px-3">Usage</th>
                    <th className="py-3 pr-4 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {backgrounds.map((bg) => (
                    <AssetCard
                      key={bg.id}
                      asset={bg}
                      viewMode="table"
                      isSelected={selectedIds.includes(bg.id)}
                      onToggleSelect={(id) =>
                        setSelectedIds((prev) =>
                          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                        )
                      }
                      onPreview={(a) => setPreviewAsset(a)}
                      onEdit={(a) => setEditAsset(a)}
                      onDuplicate={(a) => dupMutation.mutate(a.id)}
                      onDelete={(a) =>
                        confirm(`Delete background "${a.name}"?`) && delMutation.mutate(a.id)
                      }
                      onToggleFavorite={(a) => favMutation.mutate(a.id)}
                      isFavorited={favoriteIds.has(bg.id)}
                      onApplyScene={(a) => setApplySceneAsset(a)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-2">
              {backgrounds.map((bg) => (
                <AssetCard
                  key={bg.id}
                  asset={bg}
                  viewMode="list"
                  isSelected={selectedIds.includes(bg.id)}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete background "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(bg.id)}
                  onApplyScene={(a) => setApplySceneAsset(a)}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {backgrounds.map((bg) => (
                <AssetCard
                  key={bg.id}
                  asset={bg}
                  viewMode="grid"
                  isSelected={selectedIds.includes(bg.id)}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete background "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(bg.id)}
                  onApplyScene={(a) => setApplySceneAsset(a)}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-ink-800 pt-4 text-xs text-mist-400">
            <div>
              Showing <strong className="text-mist-200">{backgrounds.length}</strong> of{' '}
              <strong className="text-mist-200">{totalCount}</strong> scenery assets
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

      {/* Upload Modal with default category = background */}
      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        defaultCategory="background"
      />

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
      />

      {/* Edit Modal */}
      <AssetEditModal asset={editAsset} onClose={() => setEditAsset(null)} />

      {/* Apply to Scene Modal */}
      <ApplyBackgroundModal
        asset={applySceneAsset}
        onClose={() => setApplySceneAsset(null)}
      />
    </>
  );
}
