'use client';

import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Sparkles,
  Plus,
  Flame,
  Check,
  X,
  Eye,
  Camera,
  FolderPlus,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { Spinner, Modal, Badge } from '../ui';
import { cn } from '@/lib/utils';
import type { ElementPresetItem, ElementPresetCategoryItem, TrackProp, Easing } from '@/lib/types';

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Elements',
  motion: 'Motion Graphics',
  callouts: 'Callouts & Labels',
  ui: 'UI & Presentation',
  social: 'Social Media',
  business: 'Business & Charts',
  animation: 'Animations',
};

export function ElementsPanel() {
  const editor = useEditor();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [previewElement, setPreviewElement] = useState<ElementPresetItem | null>(null);
  const [previewFill, setPreviewFill] = useState<string>('#6E56FF');
  const [previewStroke, setPreviewStroke] = useState<string>('#FFFFFF');
  const [isInserting, setIsInserting] = useState<string | null>(null);

  // Fetch categories
  const { data: categories = [] } = useQuery<ElementPresetCategoryItem[]>({
    queryKey: ['elements', 'categories'],
    queryFn: () => api.elements.categories(),
  });

  // Fetch elements list
  const { data: elementsResponse, isLoading, isError, refetch } = useQuery({
    queryKey: ['elements', 'list', selectedCategory, search],
    queryFn: () =>
      api.elements.list({
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        search: search.trim() || undefined,
        limit: 60,
      }),
  });

  const elements: ElementPresetItem[] = useMemo(() => {
    if (!elementsResponse) return [];
    if (Array.isArray(elementsResponse.items)) return elementsResponse.items;
    return [];
  }, [elementsResponse]);

  const W = editor.project?.canvas_width ?? 1920;
  const H = editor.project?.canvas_height ?? 1080;

  // Insert Camera
  const addCamera = async () => {
    await editor.addObject({
      objectType: 'camera',
      name: 'Camera',
      width: W,
      height: H,
      positionX: 0,
      positionY: 0,
    });
    toast.success('Added Camera object');
  };

  // Insert Group
  const addGroup = async () => {
    await editor.addObject({
      objectType: 'group',
      name: 'Group Container',
      width: 400,
      height: 300,
      positionX: Math.round((W - 400) / 2),
      positionY: Math.round((H - 300) / 2),
    });
    toast.success('Added Group container');
  };

  // Insert API-driven element
  const handleInsertElement = async (preset: ElementPresetItem) => {
    try {
      setIsInserting(preset.id);
      const res = await api.elements.use(preset.id);
      if (!res || !res.objectPayload) {
        throw new Error('Failed to load element preset data');
      }

      const width = res.objectPayload.width || 240;
      const height = res.objectPayload.height || 160;
      const posX = Math.round((W - width) / 2);
      const posY = Math.round((H - height) / 2);

      const payload = {
        ...res.objectPayload,
        objectType: 'shape' as const,
        width,
        height,
        positionX: posX,
        positionY: posY,
      };

      const newObj = await editor.addObject(payload);

      // Add animation tracks if present
      if (newObj && res.animationTracks && res.animationTracks.length > 0) {
        for (const trackDef of res.animationTracks) {
          const track = await editor.addTrack(newObj.id, trackDef.property as TrackProp);
          if (track && trackDef.keyframes) {
            for (const kf of trackDef.keyframes) {
              await editor.upsertKf(track, kf.timeMs, kf.valueNumeric, kf.easing as Easing);
            }
          }
        }
      }

      toast.success(`Added "${preset.name}" to canvas`);
      qc.invalidateQueries({ queryKey: ['elements'] });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to insert element preset');
    } finally {
      setIsInserting(null);
    }
  };

  // Render SVG preview thumbnail
  const renderElementSvg = (el: ElementPresetItem, fillOverride?: string, strokeOverride?: string) => {
    const fill = fillOverride || el.fill_color || '#6E56FF';
    const stroke = strokeOverride !== undefined ? strokeOverride : (el.stroke_color || 'none');
    const sw = el.stroke_width ? Math.max(el.stroke_width, 1) : 0;
    const dash = el.stroke_style === 'dashed' ? '6 4' : el.stroke_style === 'dotted' ? '2 3' : undefined;

    return (
      <svg viewBox={el.view_box || '0 0 100 100'} className="h-full w-full max-h-14 max-w-14">
        <path
          d={el.path_data || ''}
          fill={fill === 'transparent' ? 'none' : fill}
          stroke={stroke}
          strokeWidth={sw || (fill === 'transparent' || fill === 'none' ? 3 : 0)}
          strokeDasharray={dash}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Top Core Scene Tools (Camera, Group) */}
      <div className="mb-3 grid grid-cols-2 gap-2 border-b border-ink-800 pb-2.5">
        <button
          onClick={addCamera}
          disabled={editor.objects.some((o) => o.object_type === 'camera')}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-ink-700 bg-ink-800/80 py-2 text-xs font-medium text-white transition hover:border-brand-400 hover:bg-ink-700 disabled:opacity-50"
        >
          <Camera className="h-3.5 w-3.5 text-amber-400" /> Camera
        </button>
        <button
          onClick={addGroup}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-ink-700 bg-ink-800/80 py-2 text-xs font-medium text-white transition hover:border-brand-400 hover:bg-ink-700"
        >
          <FolderPlus className="h-3.5 w-3.5 text-brand-400" /> Group
        </button>
      </div>

      {/* Search Input */}
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search elements, callouts, UI..."
          className="field-sm w-full pl-8 pr-7 text-xs"
          aria-label="Search elements"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-mist-500 hover:text-white"
            aria-label="Clear search"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="no-scrollbar -mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-1">
        <button
          onClick={() => setSelectedCategory('all')}
          className={cn(
            'whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition',
            selectedCategory === 'all'
              ? 'bg-brand-500 text-white shadow-sm'
              : 'bg-ink-800 text-mist-400 hover:bg-ink-700 hover:text-white'
          )}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.category}
            onClick={() => setSelectedCategory(c.category)}
            className={cn(
              'whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition',
              selectedCategory === c.category
                ? 'bg-brand-500 text-white shadow-sm'
                : 'bg-ink-800 text-mist-400 hover:bg-ink-700 hover:text-white'
            )}
          >
            {CATEGORY_LABELS[c.category] || c.category}
            <span className="ml-1 opacity-60">({c.count})</span>
          </button>
        ))}
      </div>

      {/* Elements Cards Grid */}
      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-10 text-mist-500">
            <Spinner />
            <span className="mt-2 text-xs">Loading elements library...</span>
          </div>
        ) : isError ? (
          <div className="py-8 text-center text-xs text-bad">
            <p>Failed to load elements.</p>
            <button
              onClick={() => refetch()}
              className="mt-2 inline-flex items-center gap-1 rounded bg-ink-800 px-2 py-1 text-xs text-mist-300 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        ) : elements.length === 0 ? (
          <div className="py-8 text-center text-xs text-mist-500">
            No elements found matching your search.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {elements.map((el) => {
              const hasAnim = el.animation_preset && el.animation_preset !== 'none';
              return (
                <div
                  key={el.id}
                  draggable={true}
                  onDragStart={(e) => {
                    const objPayload = {
                      objectType: 'shape',
                      name: el.name,
                      width: el.default_width || 200,
                      height: el.default_height || 120,
                      fillColor: el.fill_color || '#6E56FF',
                      strokeColor: el.stroke_color || null,
                      strokeWidth: el.stroke_width || 0,
                      properties: {
                        shape: 'path',
                        pathData: el.path_data,
                        viewBox: el.view_box || '0 0 100 100',
                      },
                    };
                    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'shape', shape: objPayload }));
                  }}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-ink-700 bg-ink-850 p-2.5 transition hover:border-brand-500 hover:bg-ink-800 cursor-grab active:cursor-grabbing"
                >
                  {/* Top Badges */}
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="truncate text-[11px] font-medium text-mist-200">
                      {el.name}
                    </span>
                    {hasAnim && (
                      <span className="flex items-center gap-0.5 rounded bg-brand-500/20 px-1 py-0.5 text-[8px] font-bold text-brand-300">
                        <Sparkles className="h-2 w-2" /> Motion
                      </span>
                    )}
                  </div>

                  {/* SVG Vector Preview Click Target */}
                  <button
                    onClick={() => handleInsertElement(el)}
                    className="flex aspect-video w-full items-center justify-center rounded-lg bg-ink-950/70 p-2 transition group-hover:bg-ink-950 group-hover:scale-105"
                    title={`Add "${el.name}" to canvas`}
                  >
                    {renderElementSvg(el)}
                  </button>

                  {/* Card Bottom Controls */}
                  <div className="mt-2 flex items-center justify-between border-t border-ink-800/80 pt-1.5 text-[10px] text-mist-500">
                    <span className="capitalize">{el.category}</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewElement(el);
                          setPreviewFill(el.fill_color || '#6E56FF');
                          setPreviewStroke(el.stroke_color || '#FFFFFF');
                        }}
                        className="rounded p-1 text-mist-400 hover:bg-ink-700 hover:text-white"
                        title="Inspect element details"
                        aria-label="Inspect element"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleInsertElement(el);
                        }}
                        disabled={isInserting === el.id}
                        className="flex items-center gap-0.5 rounded bg-brand-500/20 px-1.5 py-0.5 font-medium text-brand-300 transition hover:bg-brand-500 hover:text-white"
                      >
                        {isInserting === el.id ? (
                          <Spinner className="h-2.5 w-2.5" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inspect & Preview Modal */}
      {previewElement && (
        <Modal
          open={true}
          title={previewElement.name}
          onClose={() => setPreviewElement(null)}
        >
          <div className="space-y-4">
            {/* Live Vector Preview Display */}
            <div className="flex aspect-video w-full items-center justify-center rounded-xl border border-ink-700 bg-ink-950 p-6">
              <div className="h-32 w-48">
                {renderElementSvg(previewElement, previewFill, previewStroke)}
              </div>
            </div>

            {/* Test Color Customizers */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-mist-400">Fill Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={previewFill === 'transparent' || previewFill === 'none' ? '#000000' : previewFill}
                    onChange={(e) => setPreviewFill(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-ink-700 bg-transparent"
                  />
                  <input
                    type="text"
                    value={previewFill}
                    onChange={(e) => setPreviewFill(e.target.value)}
                    className="field-sm flex-1 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-mist-400">Stroke Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={previewStroke === 'none' ? '#000000' : previewStroke}
                    onChange={(e) => setPreviewStroke(e.target.value)}
                    className="h-8 w-10 cursor-pointer rounded border border-ink-700 bg-transparent"
                  />
                  <input
                    type="text"
                    value={previewStroke}
                    onChange={(e) => setPreviewStroke(e.target.value)}
                    className="field-sm flex-1 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Element Specs */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Element Type</span>
                <p className="font-semibold capitalize text-white">{previewElement.element_type.replace('_', ' ')}</p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Default Dimensions</span>
                <p className="font-semibold text-white">
                  {previewElement.default_width} × {previewElement.default_height}px
                </p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Stroke Style</span>
                <p className="font-semibold capitalize text-white">
                  {previewElement.stroke_style} {previewElement.stroke_width ? `(${previewElement.stroke_width}px)` : ''}
                </p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Motion Animation</span>
                <p className="font-semibold capitalize text-brand-300">
                  {previewElement.animation_preset?.replace('_', ' ') || 'None'}
                </p>
              </div>
            </div>

            {previewElement.description && (
              <p className="text-xs text-mist-400">{previewElement.description}</p>
            )}

            {previewElement.tags && previewElement.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {previewElement.tags.map((tag) => (
                  <span key={tag} className="rounded bg-ink-800 px-1.5 py-0.5 text-[10px] text-mist-400">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPreviewElement(null)} className="btn-ghost text-xs">
                Cancel
              </button>
              <button
                onClick={() => {
                  handleInsertElement(previewElement);
                  setPreviewElement(null);
                }}
                className="btn-primary text-xs"
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> Add to Canvas
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

