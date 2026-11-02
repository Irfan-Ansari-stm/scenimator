'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Plus,
  Eye,
  X,
  Play,
  Volume2,
  Film,
  Sparkles,
  ExternalLink,
  Layers,
  Clock,
  ShieldCheck,
  RefreshCw,
  FolderOpen,
  Image as ImgIcon,
  User,
  Smile,
  Truck,
  Box,
  Compass,
  Palette,
  CheckCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { Spinner, Modal, Badge } from '../ui';
import { cn } from '@/lib/utils';
import type { CreativeAsset, AssetProviderItem } from '@/lib/types';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'character', label: 'Characters' },
  { id: 'character_parts', label: 'Parts' },
  { id: 'animation', label: 'Animations' },
  { id: 'vehicle', label: 'Vehicles' },
  { id: 'animal', label: 'Animals' },
  { id: 'prop', label: 'Props' },
  { id: 'environment', label: 'Environments' },
  { id: 'background', label: 'Backgrounds' },
  { id: 'vector', label: 'Vectors' },
  { id: 'photo', label: 'Photos' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
];

export function AssetsPanel() {
  const qc = useQueryClient();
  const editor = useEditor();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProvider, setSelectedProvider] = useState('all');
  const [capabilityFilter, setCapabilityFilter] = useState<'all' | 'rigged' | 'animated' | 'svg'>('all');
  const [previewAsset, setPreviewAsset] = useState<CreativeAsset | null>(null);
  const [insertingId, setInsertingId] = useState<string | null>(null);

  // Fetch connected providers
  const { data: providers = [] } = useQuery<AssetProviderItem[]>({
    queryKey: ['assets', 'providers'],
    queryFn: () => api.assets.providers(),
  });

  // Fetch category counts
  const { data: categoryStats = [] } = useQuery({
    queryKey: ['assets', 'categories'],
    queryFn: () => api.assets.categories(),
  });

  // Search assets
  const {
    data: searchResponse,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['assets', 'search', search, selectedCategory, selectedProvider, capabilityFilter],
    queryFn: () =>
      api.assets.search({
        search: search.trim() || undefined,
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        provider: selectedProvider === 'all' ? undefined : selectedProvider,
        isAnimationReady: capabilityFilter === 'animated' ? true : undefined,
        isRigged: capabilityFilter === 'rigged' ? true : undefined,
        limit: 60,
      }),
  });

  const assets: CreativeAsset[] = useMemo(() => {
    if (!searchResponse) return [];
    let items: CreativeAsset[] = [];
    if (Array.isArray(searchResponse)) items = searchResponse;
    else if (Array.isArray((searchResponse as any).items)) items = (searchResponse as any).items;

    if (capabilityFilter === 'svg') {
      items = items.filter((a) => a.fileFormat === 'svg' || a.svgData || a.category === 'vector');
    }
    return items;
  }, [searchResponse, capabilityFilter]);

  // Insert asset directly into the editor canvas
  const handleAddAsset = async (asset: CreativeAsset) => {
    try {
      setInsertingId(asset.id);

      // Invoke the use endpoint to increment analytics and obtain tracks/rig payload
      let usedPayload: any = asset;
      try {
        usedPayload = await api.assets.use(asset.id);
      } catch {
        usedPayload = asset;
      }

      await editor.addAsset({
        ...asset,
        ...usedPayload,
        id: asset.id,
        name: asset.name,
        category: asset.category,
        subcategory: asset.subcategory || usedPayload?.subcategory,
        width: asset.width || usedPayload?.width || 400,
        height: asset.height || usedPayload?.height || 400,
        previewUrl: asset.previewUrl || asset.thumbnailUrl || usedPayload?.previewUrl || null,
        thumbnailUrl: asset.thumbnailUrl || asset.previewUrl || usedPayload?.thumbnailUrl || null,
        downloadUrl: asset.downloadUrl || usedPayload?.downloadUrl || null,
        svgData: asset.svgData || usedPayload?.svgData || null,
        isRigged: Boolean(asset.isRigged || usedPayload?.isRigged),
        rigDefinition: asset.rigDefinition || usedPayload?.rigDefinition || null,
        animationMetadata: asset.animationMetadata || usedPayload?.animationMetadata || null,
        tracks: usedPayload?.tracks || usedPayload?.animationMetadata?.tracks || asset.tracks || null,
        authorName: asset.authorName,
        license: asset.license,
      } as any);

      toast.success(`Imported "${asset.name}" to canvas`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add asset to project');
    } finally {
      setInsertingId(null);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden text-ink-100">
      {/* Search Input */}
      <div className="relative mb-2 shrink-0">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-mist-500" />
        <input
          type="text"
          className="field-sm w-full pl-8 pr-7 text-xs bg-ink-800 border-ink-700 placeholder:text-mist-600 focus:border-brand-400"
          placeholder="Search characters, vehicles, props..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-2 top-2 text-mist-500 hover:text-white"
            title="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Provider & Capability Filter Controls */}
      <div className="mb-2 shrink-0 grid grid-cols-2 gap-1.5">
        <select
          value={selectedProvider}
          onChange={(e) => setSelectedProvider(e.target.value)}
          className="field-sm w-full py-1 text-[11px] bg-ink-800 border-ink-700 text-mist-300 font-medium"
        >
          <option value="all">All Providers</option>
          <option value="studio">Studio (2D Vector)</option>
          <option value="unsplash">Unsplash (Photos)</option>
          <option value="pixabay">Pixabay (Vectors)</option>
          <option value="pexels">Pexels (Photos)</option>
          <option value="lottie">Lottie (Animations)</option>
          <option value="audio">Sound FX & Music</option>
        </select>

        <select
          value={capabilityFilter}
          onChange={(e) => setCapabilityFilter(e.target.value as any)}
          className="field-sm w-full py-1 text-[11px] bg-ink-800 border-ink-700 text-mist-300 font-medium"
        >
          <option value="all">All Capabilities</option>
          <option value="animated">⚡ Animation Ready</option>
          <option value="rigged">🦴 Rigged Characters</option>
          <option value="svg">🎨 Editable SVG</option>
        </select>
      </div>

      {/* Category Horizontal Filter Pills */}
      <div className="mb-2.5 flex shrink-0 gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={cn(
              'whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
              selectedCategory === cat.id
                ? 'bg-brand-500 text-white shadow-sm'
                : 'bg-ink-800 text-mist-400 hover:bg-ink-700 hover:text-white border border-ink-700/60'
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Assets Grid */}
      <div className="flex-1 overflow-y-auto pr-0.5">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 text-mist-500 space-y-2">
            <Spinner className="h-6 w-6 text-brand-400" />
            <p className="text-xs">Searching 2D animation assets...</p>
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-bad/30 bg-bad/10 p-3 text-center text-xs text-bad">
            <p className="mb-2">Failed to load assets.</p>
            <button
              onClick={() => refetch()}
              className="inline-flex items-center gap-1 rounded bg-bad/20 px-2 py-1 text-[11px] text-white hover:bg-bad/30"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        ) : assets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-ink-700 p-6 text-center text-mist-500">
            <FolderOpen className="h-8 w-8 text-mist-600 mb-2" />
            <p className="text-xs font-medium text-white mb-1">No assets found</p>
            <p className="text-[11px] text-mist-500">
              {search ? `No matches for "${search}"` : 'No creative assets available in this category.'}
            </p>
            {(search || selectedCategory !== 'all' || selectedProvider !== 'all' || capabilityFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('all');
                  setSelectedProvider('all');
                  setCapabilityFilter('all');
                }}
                className="mt-3 text-xs text-brand-400 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 pb-2">
            {assets.map((a) => {
              const isAudio = a.category === 'audio';
              const isVideo = a.category === 'video';
              const thumbUrl = a.thumbnailUrl || a.previewUrl;
              const isInserting = insertingId === a.id;

              return (
                <div
                  key={a.id}
                  draggable={true}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'asset', asset: a }));
                  }}
                  className="group relative flex flex-col overflow-hidden rounded-lg border border-ink-750 bg-ink-850 transition hover:border-brand-500/70 hover:shadow-md cursor-grab active:cursor-grabbing"
                >
                  {/* Thumbnail Container */}
                  <div className="relative aspect-square w-full bg-ink-900 flex items-center justify-center overflow-hidden">
                    {isAudio ? (
                      <div className="flex flex-col items-center justify-center text-brand-400 p-2">
                        <Volume2 className="h-8 w-8 mb-1" />
                        <span className="text-[9px] font-mono text-mist-400">
                          {a.durationMs ? `${Math.round(a.durationMs / 1000)}s` : 'Audio'}
                        </span>
                      </div>
                    ) : thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={a.name}
                        loading="lazy"
                        className="h-full w-full object-contain p-1.5 transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <ImgIcon className="h-8 w-8 text-mist-600" />
                    )}

                    {/* Top Provider Tag */}
                    <div className="absolute top-1 left-1 flex gap-1">
                      <span className="rounded bg-black/75 px-1 py-0.2 text-[8px] font-semibold uppercase text-mist-300 backdrop-blur-sm">
                        {a.provider}
                      </span>
                    </div>

                    {/* Capability Indicators */}
                    <div className="absolute bottom-1 right-1 flex flex-col items-end gap-0.5">
                      {a.isRigged && (
                        <span className="flex items-center gap-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 px-1 py-0.2 text-[8px] font-mono text-emerald-300 backdrop-blur-sm">
                          🦴 Rig
                        </span>
                      )}
                      {a.isAnimationReady && (
                        <span className="flex items-center gap-0.5 rounded bg-cyan-950/80 border border-cyan-500/40 px-1 py-0.2 text-[8px] font-mono text-cyan-300 backdrop-blur-sm">
                          <Sparkles className="h-2 w-2" /> Motion
                        </span>
                      )}
                      {isVideo && (
                        <span className="flex items-center gap-0.5 rounded bg-amber-950/80 border border-amber-500/40 px-1 py-0.2 text-[8px] font-mono text-amber-300 backdrop-blur-sm">
                          <Film className="h-2 w-2" /> Video
                        </span>
                      )}
                    </div>

                    {/* Hover Overlay with Preview & Add Buttons */}
                    <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100 backdrop-blur-[1px]">
                      <button
                        type="button"
                        onClick={() => setPreviewAsset(a)}
                        className="rounded-full bg-ink-800/90 p-1.5 text-mist-200 hover:bg-ink-700 hover:text-white transition"
                        title="Preview details"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isInserting}
                        onClick={() => handleAddAsset(a)}
                        className="rounded-full bg-brand-500 p-1.5 text-white hover:bg-brand-400 transition disabled:opacity-50"
                        title="Add to Canvas"
                      >
                        {isInserting ? <Spinner className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Metadata Bar */}
                  <div className="p-1.5">
                    <p className="truncate text-[11px] font-medium text-mist-200 group-hover:text-white" title={a.name}>
                      {a.name}
                    </p>
                    <div className="flex items-center justify-between text-[9px] text-mist-500 mt-0.5">
                      <span className="capitalize truncate max-w-[70px]">{a.subcategory || a.category}</span>
                      <span className="font-mono text-[8px] text-mist-400">
                        {a.width && a.height ? `${a.width}×${a.height}` : 'Vector'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Asset Preview Modal */}
      {previewAsset && (
        <AssetPreviewModal
          asset={previewAsset}
          onClose={() => setPreviewAsset(null)}
          onAdd={() => {
            handleAddAsset(previewAsset);
            setPreviewAsset(null);
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------- Asset Preview Modal --
function AssetPreviewModal({
  asset,
  onClose,
  onAdd,
}: {
  asset: CreativeAsset;
  onClose: () => void;
  onAdd: () => void;
}) {
  const isAudio = asset.category === 'audio';
  const isVideo = asset.category === 'video';
  const url = asset.previewUrl || asset.thumbnailUrl;

  return (
    <Modal
      open={true}
      onClose={onClose}
      wide={true}
      title={asset.name}
      footer={
        <div className="flex w-full items-center justify-between">
          <div className="text-xs text-mist-500 truncate max-w-sm">
            {asset.license || 'AnimatePro Creative Commons'} • {asset.attribution || `Provided by ${asset.provider}`}
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-ghost text-xs" onClick={onClose}>
              Close
            </button>
            <button className="btn-primary text-xs flex items-center gap-1.5" onClick={onAdd}>
              <Plus className="h-3.5 w-3.5" />
              Add to Canvas
            </button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
        {/* Media Preview Box */}
        <div className="md:col-span-3 flex items-center justify-center bg-ink-950 rounded-xl p-4 border border-ink-800 min-h-[280px]">
          {isAudio ? (
            <div className="flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="rounded-full bg-brand-500/20 p-4 border border-brand-500/30 text-brand-300">
                <Volume2 className="h-12 w-12" />
              </div>
              <div>
                <p className="font-semibold text-white text-sm">{asset.name}</p>
                <p className="text-xs text-mist-400 mt-1">
                  {asset.durationMs ? `${Math.round(asset.durationMs / 1000)}s` : 'Audio FX'}
                </p>
              </div>
              {url && (
                <audio controls src={url} className="w-full max-w-xs mt-2" autoPlay={false}>
                  Your browser does not support audio.
                </audio>
              )}
            </div>
          ) : isVideo && url ? (
            <video
              src={url}
              controls
              autoPlay
              loop
              muted
              className="max-h-[300px] w-auto rounded-lg shadow-xl"
            />
          ) : url ? (
            <img
              src={url}
              alt={asset.name}
              className="max-h-[340px] max-w-full rounded-lg object-contain shadow-2xl"
            />
          ) : (
            <div className="text-mist-500 text-xs">No media preview available</div>
          )}
        </div>

        {/* Metadata Details */}
        <div className="md:col-span-2 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              <Badge tone="brand">{asset.category.toUpperCase()}</Badge>
              {asset.subcategory && <Badge tone="key">{asset.subcategory.toUpperCase()}</Badge>}
              <Badge tone="key">{asset.provider.toUpperCase()}</Badge>
              {asset.isRigged && <Badge tone="ok">RIGGED SKELETON</Badge>}
              {asset.isAnimationReady && <Badge tone="brand">ANIMATION READY</Badge>}
            </div>

            <h3 className="font-display text-base font-bold text-white">{asset.name}</h3>
            {asset.description && (
              <p className="text-xs text-mist-400 mt-1.5 leading-relaxed">{asset.description}</p>
            )}

            <div className="mt-3 space-y-2 text-xs">
              {asset.width && asset.height && (
                <div className="flex justify-between py-1 border-b border-ink-800">
                  <span className="text-mist-500">Dimensions</span>
                  <span className="font-mono text-mist-300">
                    {asset.width} × {asset.height} px
                  </span>
                </div>
              )}

              {asset.rigDefinition && asset.rigDefinition.length > 0 && (
                <div className="flex justify-between py-1 border-b border-ink-800">
                  <span className="text-mist-500">Articulated Bones</span>
                  <span className="font-mono text-emerald-400 font-semibold">
                    {asset.rigDefinition.length} parts
                  </span>
                </div>
              )}

              {asset.layerHierarchy && asset.layerHierarchy.length > 0 && (
                <div className="flex justify-between py-1 border-b border-ink-800">
                  <span className="text-mist-500">Layer Hierarchy</span>
                  <span className="font-mono text-cyan-400 font-semibold">
                    {asset.layerHierarchy.length} layers
                  </span>
                </div>
              )}

              {asset.authorName && (
                <div className="flex justify-between py-1 border-b border-ink-800">
                  <span className="text-mist-500">Creator</span>
                  <span className="text-mist-300 truncate max-w-[140px]">{asset.authorName}</span>
                </div>
              )}

              {asset.license && (
                <div className="flex justify-between py-1 border-b border-ink-800">
                  <span className="text-mist-500">License</span>
                  <span className="text-mist-300 truncate max-w-[140px]">{asset.license}</span>
                </div>
              )}

              {asset.tags && asset.tags.length > 0 && (
                <div className="pt-1">
                  <span className="text-[10px] uppercase font-semibold text-mist-500 block mb-1">
                    Tags
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {asset.tags.slice(0, 8).map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-ink-800 px-1.5 py-0.5 text-[10px] text-mist-300 border border-ink-750"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-lg bg-brand-500/10 border border-brand-500/20 p-2.5 text-xs text-brand-200">
            💡 Clicking <strong>Add to Canvas</strong> will insert this asset directly onto your active scene layer where you can transform, animate, and keyframe it.
          </div>
        </div>
      </div>
    </Modal>
  );
}
