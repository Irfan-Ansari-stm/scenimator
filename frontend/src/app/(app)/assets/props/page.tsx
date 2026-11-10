'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Search, Upload, Shapes, Sparkles, Filter, 
  LayoutGrid, List, Table as TableIcon, RefreshCw, Box, Film
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader, PageLoader, Empty, errMsg } from '@/components/ui';
import { AssetCard } from '@/components/assets/AssetCard';
import { AssetPreviewModal } from '@/components/assets/AssetPreviewModal';
import { AssetEditModal } from '@/components/assets/AssetEditModal';
import { InsertCanvasObjectModal } from '@/components/assets/StudioIntegrationModals';
import { UploadModal } from '@/components/UploadModal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { CreativeAsset } from '@/lib/types';

export default function PropsPage() {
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
  const [insertCanvasAsset, setInsertCanvasAsset] = useState<CreativeAsset | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // User Favorites Query
  const { data: favorites = [] } = useQuery({
    queryKey: ['assetFavorites', user?.id],
    queryFn: () => api.assets.favorites(),
    enabled: Boolean(user),
  });
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  // Props Query
  const { data: searchResult, isLoading, error, refetch } = useQuery({
    queryKey: ['assets', 'props', orgId, subcategory, search, sort, page],
    queryFn: () =>
      api.assets.props({
        search: search.trim() || undefined,
        subcategory: subcategory !== 'all' ? subcategory : undefined,
        sort,
        page,
        limit,
      }),
    enabled: Boolean(user),
  });

  const propsList = searchResult?.items || [];
  const totalCount = searchResult?.total || 0;
  const totalPages = searchResult?.pages || 1;

  // Mutations
  const delMutation = useMutation({
    mutationFn: (id: string) => api.assets.remove(id),
    onSuccess: () => {
      toast.success('Prop deleted');
      qc.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const dupMutation = useMutation({
    mutationFn: (id: string) => api.assets.duplicate(id),
    onSuccess: (copy) => {
      toast.success(`Prop duplicated: "${copy.name}"`);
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
        title="Props & Objects"
        sub="Reusable 2D vector props, vehicles, furniture, decor, accessories, and interactive stage items for Studio Canvas."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard?studio=canvas"
              className="btn-ghost gap-1.5 text-xs text-amber-300 hover:text-amber-200 border border-amber-500/30 bg-amber-500/10"
            >
              <Film className="h-4 w-4 text-amber-400" />
              Open Studio Canvas
            </Link>
            <button
              onClick={() => setUploadOpen(true)}
              className="btn-primary gap-2 bg-amber-600 hover:bg-amber-500"
            >
              <Upload className="h-4 w-4" />
              Upload Prop
            </button>
          </div>
        }
      />

      {/* Summary Highlight */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-mist-300">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Shapes className="h-4 w-4 text-amber-400" />
            <span>
              Catalog Objects: <strong className="text-mist-100 font-semibold">{totalCount}</strong>
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <Box className="h-4 w-4 text-cyan-400" />
            <span>Format Support: Scalable Vector SVG, Transparent PNG, WebP</span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-amber-300 font-mono text-[11px]">
          Reusable Asset References (Zero Redundant Duplication)
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-800 bg-ink-900/60 p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search props, furniture, tools..."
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
            aria-label="Filter category"
          >
            <option value="all">All Object Types</option>
            <option value="furniture">Furniture & Chairs</option>
            <option value="vehicles">Vehicles & Transport</option>
            <option value="audio_gear">Audio & Podcasting</option>
            <option value="tools">Tools & Tech</option>
            <option value="decor">Decor & Lighting</option>
            <option value="household">Household Items</option>
          </select>

          {/* Sort */}
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as any);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-32"
            aria-label="Sort props"
          >
            <option value="newest">Newest First</option>
            <option value="popular">Most Placed</option>
            <option value="name">Alphabetical</option>
          </select>
        </div>

        {/* View Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-850 p-1">
          <button
            onClick={() => setViewMode('grid')}
            className={`rounded p-1.5 transition ${
              viewMode === 'grid' ? 'bg-amber-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`rounded p-1.5 transition ${
              viewMode === 'list' ? 'bg-amber-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="List View"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`rounded p-1.5 transition ${
              viewMode === 'table' ? 'bg-amber-600 text-white' : 'text-mist-400 hover:text-mist-100'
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
      ) : propsList.length === 0 ? (
        <Empty
          title="No props found"
          body="Upload vector props or explore objects in the AnimatePro Studio library."
          action={
            <button onClick={() => setUploadOpen(true)} className="btn-primary bg-amber-600">
              <Upload className="h-4 w-4" />
              Upload Custom Prop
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
                        checked={selectedIds.length === propsList.length && propsList.length > 0}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? propsList.map((p) => p.id) : [])
                        }
                        className="rounded border-ink-700 bg-ink-800 text-amber-500 focus:ring-amber-500/30"
                      />
                    </th>
                    <th className="py-3 px-3">Prop / Object</th>
                    <th className="py-3 px-3">Object Category</th>
                    <th className="py-3 px-3">Dimensions</th>
                    <th className="py-3 px-3">Canvas Placements</th>
                    <th className="py-3 pr-4 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {propsList.map((prop) => (
                    <AssetCard
                      key={prop.id}
                      asset={prop}
                      viewMode="table"
                      isSelected={selectedIds.includes(prop.id)}
                      onToggleSelect={(id) =>
                        setSelectedIds((prev) =>
                          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                        )
                      }
                      onPreview={(a) => setPreviewAsset(a)}
                      onEdit={(a) => setEditAsset(a)}
                      onDuplicate={(a) => dupMutation.mutate(a.id)}
                      onDelete={(a) =>
                        confirm(`Delete prop "${a.name}"?`) && delMutation.mutate(a.id)
                      }
                      onToggleFavorite={(a) => favMutation.mutate(a.id)}
                      isFavorited={favoriteIds.has(prop.id)}
                      onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-2">
              {propsList.map((prop) => (
                <AssetCard
                  key={prop.id}
                  asset={prop}
                  viewMode="list"
                  isSelected={selectedIds.includes(prop.id)}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete prop "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(prop.id)}
                  onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {propsList.map((prop) => (
                <AssetCard
                  key={prop.id}
                  asset={prop}
                  viewMode="grid"
                  isSelected={selectedIds.includes(prop.id)}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete prop "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(prop.id)}
                  onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-ink-800 pt-4 text-xs text-mist-400">
            <div>
              Showing <strong className="text-mist-200">{propsList.length}</strong> of{' '}
              <strong className="text-mist-200">{totalCount}</strong> prop items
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

      {/* Upload Modal with default category = prop */}
      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        defaultCategory="prop"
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
        onInsertCanvas={(a) => {
          setPreviewAsset(null);
          setInsertCanvasAsset(a);
        }}
      />

      {/* Edit Modal */}
      <AssetEditModal asset={editAsset} onClose={() => setEditAsset(null)} />

      {/* Insert into Canvas Modal */}
      <InsertCanvasObjectModal
        asset={insertCanvasAsset}
        onClose={() => setInsertCanvasAsset(null)}
      />
    </>
  );
}
