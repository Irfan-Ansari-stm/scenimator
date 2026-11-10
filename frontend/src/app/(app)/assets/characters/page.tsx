'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Search, Upload, UserCheck, Sparkles, Filter, LayoutGrid, 
  List, Table as TableIcon, GitFork, RefreshCw, Plus, Heart
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader, PageLoader, Empty, Badge, errMsg } from '@/components/ui';
import { AssetCard } from '@/components/assets/AssetCard';
import { AssetPreviewModal } from '@/components/assets/AssetPreviewModal';
import { AssetEditModal } from '@/components/assets/AssetEditModal';
import { CharacterRigModal } from '@/components/assets/CharacterRigModal';
import { InsertCanvasObjectModal } from '@/components/assets/StudioIntegrationModals';
import { UploadModal } from '@/components/UploadModal';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { CreativeAsset } from '@/lib/types';

export default function CharactersPage() {
  const { user, orgId } = useAuth();
  const qc = useQueryClient();

  // Search & Filters
  const [search, setSearch] = useState('');
  const [rigFilter, setRigFilter] = useState<'all' | 'rigged' | 'static'>('all');
  const [styleFilter, setStyleFilter] = useState<string>('all');
  const [sort, setSort] = useState<'newest' | 'popular' | 'name'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'table'>('grid');
  const [page, setPage] = useState(1);
  const limit = 24;

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<CreativeAsset | null>(null);
  const [editAsset, setEditAsset] = useState<CreativeAsset | null>(null);
  const [rigModalAsset, setRigModalAsset] = useState<CreativeAsset | null>(null);
  const [insertCanvasAsset, setInsertCanvasAsset] = useState<CreativeAsset | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // User Favorites Query
  const { data: favorites = [] } = useQuery({
    queryKey: ['assetFavorites', user?.id],
    queryFn: () => api.assets.favorites(),
    enabled: Boolean(user),
  });
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  // Characters Query
  const { data: searchResult, isLoading, error, refetch } = useQuery({
    queryKey: ['assets', 'characters', orgId, rigFilter, styleFilter, search, sort, page],
    queryFn: () =>
      api.assets.characters({
        search: search.trim() || undefined,
        subcategory: styleFilter !== 'all' ? styleFilter : undefined,
        isRigged: rigFilter === 'rigged' ? true : rigFilter === 'static' ? false : undefined,
        sort,
        page,
        limit,
      }),
    enabled: Boolean(user),
  });

  const characters = searchResult?.items || [];
  const totalCount = searchResult?.total || 0;
  const totalPages = searchResult?.pages || 1;

  // Mutations
  const delMutation = useMutation({
    mutationFn: (id: string) => api.assets.remove(id),
    onSuccess: () => {
      toast.success('Character deleted');
      qc.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const dupMutation = useMutation({
    mutationFn: (id: string) => api.assets.duplicate(id),
    onSuccess: (copy) => {
      toast.success(`Character duplicated: "${copy.name}"`);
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
        title="Characters & Rigged Avatars"
        sub="Manage 2D vector characters, multi-part sprites, and articulated skeletal avatars with forward kinematics posing for Animation Studio."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard?studio=rigging"
              className="btn-ghost gap-1.5 text-xs text-indigo-300 hover:text-indigo-200 border border-indigo-500/30 bg-indigo-500/10"
            >
              <UserCheck className="h-4 w-4 text-indigo-400" />
              Character Rigging Lab
            </Link>
            <button
              onClick={() => setUploadOpen(true)}
              className="btn-primary gap-2 bg-indigo-600 hover:bg-indigo-500"
            >
              <Upload className="h-4 w-4" />
              Upload Character
            </button>
          </div>
        }
      />

      {/* Quick Summary Pill Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 text-xs text-mist-300">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-indigo-400" />
            <span>
              Total Characters: <strong className="text-mist-100 font-semibold">{totalCount}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <GitFork className="h-4 w-4 text-brand-400" />
            <span>
              Articulated Rigs:{' '}
              <strong className="text-mist-100 font-semibold">
                {characters.filter((c) => c.isRigged).length}
              </strong>
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Animation Ready: Walk Cycles, Sprints, Gestures</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-indigo-300 font-mono text-[11px]">Kinematic Rig Architecture</span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-800 bg-ink-900/60 p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-mist-500" />
            <input
              type="text"
              placeholder="Search characters, styles, outfits..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="field pl-9 py-1.5 text-xs w-full"
            />
          </div>

          {/* Rig Filter */}
          <select
            value={rigFilter}
            onChange={(e) => {
              setRigFilter(e.target.value as any);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-36"
            aria-label="Filter by rig status"
          >
            <option value="all">All Characters</option>
            <option value="rigged">Rigged Avatars Only</option>
            <option value="static">Static Vectors Only</option>
          </select>

          {/* Style Filter */}
          <select
            value={styleFilter}
            onChange={(e) => {
              setStyleFilter(e.target.value);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-36"
            aria-label="Filter by style"
          >
            <option value="all">All Styles</option>
            <option value="rigged_avatars">Rigged Avatars</option>
            <option value="vector_characters">Vector Characters</option>
            <option value="anime">Anime / Manga</option>
            <option value="corporate">Explainer / Corporate</option>
            <option value="creatures">Creatures & Mascots</option>
          </select>

          {/* Sort */}
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as any);
              setPage(1);
            }}
            className="field py-1.5 text-xs w-32"
            aria-label="Sort characters"
          >
            <option value="newest">Newest First</option>
            <option value="popular">Most Animated</option>
            <option value="name">Alphabetical</option>
          </select>
        </div>

        {/* View Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-850 p-1">
          <button
            onClick={() => setViewMode('grid')}
            className={`rounded p-1.5 transition ${
              viewMode === 'grid' ? 'bg-indigo-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`rounded p-1.5 transition ${
              viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="List View"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`rounded p-1.5 transition ${
              viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-mist-400 hover:text-mist-100'
            }`}
            title="Table View"
          >
            <TableIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Characters Content */}
      {isLoading ? (
        <PageLoader />
      ) : error ? (
        <p className="text-bad">{errMsg(error)}</p>
      ) : characters.length === 0 ? (
        <Empty
          title="No character assets found"
          body="Upload character SVG artwork or open the Character Rigging Lab to construct a new puppet."
          action={
            <button onClick={() => setUploadOpen(true)} className="btn-primary bg-indigo-600">
              <Upload className="h-4 w-4" />
              Upload Character Asset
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
                        checked={selectedIds.length === characters.length && characters.length > 0}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? characters.map((c) => c.id) : [])
                        }
                        className="rounded border-ink-700 bg-ink-800 text-indigo-500 focus:ring-indigo-500/30"
                      />
                    </th>
                    <th className="py-3 px-3">Character</th>
                    <th className="py-3 px-3">Rigging Status</th>
                    <th className="py-3 px-3">Bones & Nodes</th>
                    <th className="py-3 px-3">Dimensions</th>
                    <th className="py-3 px-3">Usage</th>
                    <th className="py-3 pr-4 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {characters.map((c) => (
                    <AssetCard
                      key={c.id}
                      asset={c}
                      viewMode="table"
                      isSelected={selectedIds.includes(c.id)}
                      onToggleSelect={(id) =>
                        setSelectedIds((prev) =>
                          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                        )
                      }
                      onPreview={(a) => setPreviewAsset(a)}
                      onEdit={(a) => setEditAsset(a)}
                      onDuplicate={(a) => dupMutation.mutate(a.id)}
                      onDelete={(a) =>
                        confirm(`Delete character "${a.name}"?`) && delMutation.mutate(a.id)
                      }
                      onToggleFavorite={(a) => favMutation.mutate(a.id)}
                      isFavorited={favoriteIds.has(c.id)}
                      onOpenRigging={(a) => setRigModalAsset(a)}
                      onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : viewMode === 'list' ? (
            <div className="space-y-2">
              {characters.map((c) => (
                <AssetCard
                  key={c.id}
                  asset={c}
                  viewMode="list"
                  isSelected={selectedIds.includes(c.id)}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete character "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(c.id)}
                  onOpenRigging={(a) => setRigModalAsset(a)}
                  onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {characters.map((c) => (
                <AssetCard
                  key={c.id}
                  asset={c}
                  viewMode="grid"
                  isSelected={selectedIds.includes(c.id)}
                  onToggleSelect={(id) =>
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                    )
                  }
                  onPreview={(a) => setPreviewAsset(a)}
                  onEdit={(a) => setEditAsset(a)}
                  onDuplicate={(a) => dupMutation.mutate(a.id)}
                  onDelete={(a) =>
                    confirm(`Delete character "${a.name}"?`) && delMutation.mutate(a.id)
                  }
                  onToggleFavorite={(a) => favMutation.mutate(a.id)}
                  isFavorited={favoriteIds.has(c.id)}
                  onOpenRigging={(a) => setRigModalAsset(a)}
                  onInsertCanvas={(a) => setInsertCanvasAsset(a)}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-ink-800 pt-4 text-xs text-mist-400">
            <div>
              Showing <strong className="text-mist-200">{characters.length}</strong> of{' '}
              <strong className="text-mist-200">{totalCount}</strong> characters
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

      {/* Upload Modal with default category = character */}
      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        defaultCategory="character"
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
        onOpenRigging={(a) => {
          setPreviewAsset(null);
          setRigModalAsset(a);
        }}
        onInsertCanvas={(a) => {
          setPreviewAsset(null);
          setInsertCanvasAsset(a);
        }}
      />

      {/* Edit Modal */}
      <AssetEditModal asset={editAsset} onClose={() => setEditAsset(null)} />

      {/* Character Rig Modal */}
      <CharacterRigModal
        asset={rigModalAsset}
        onClose={() => setRigModalAsset(null)}
      />

      {/* Insert into Canvas Modal */}
      <InsertCanvasObjectModal
        asset={insertCanvasAsset}
        onClose={() => setInsertCanvasAsset(null)}
      />
    </>
  );
}
