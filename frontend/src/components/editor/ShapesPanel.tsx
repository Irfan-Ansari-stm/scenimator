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
  Sliders,
  Shapes,
  Maximize2,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { Spinner, Modal, Badge } from '../ui';
import { cn } from '@/lib/utils';
import type { ShapePresetItem, ShapePresetCategoryItem, TrackProp, Easing } from '@/lib/types';

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Shapes',
  basic: 'Basic',
  lines: 'Lines & Arrows',
  decorative: 'Decorative',
  geometric: 'Geometric',
  business: 'Business',
  motion: 'Motion Graphics',
};

const QUICK_SHAPES = [
  { label: 'Rectangle', kind: 'rect' },
  { label: 'Rounded', kind: 'rounded' },
  { label: 'Circle', kind: 'ellipse' },
  { label: 'Triangle', kind: 'triangle' },
  { label: 'Star', kind: 'star' },
  { label: 'Line', kind: 'line' },
  { label: 'Arrow', kind: 'arrow' },
];

export function ShapesPanel() {
  const editor = useEditor();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [previewShape, setPreviewShape] = useState<ShapePresetItem | null>(null);
  const [previewFill, setPreviewFill] = useState<string>('#6E56FF');
  const [previewStroke, setPreviewStroke] = useState<string>('#FFFFFF');
  const [isInserting, setIsInserting] = useState<string | null>(null);

  // Fetch categories
  const { data: categories = [] } = useQuery<ShapePresetCategoryItem[]>({
    queryKey: ['shapes', 'categories'],
    queryFn: () => api.shapes.categories(),
  });

  // Fetch shapes list
  const { data: shapesResponse, isLoading, isError, refetch } = useQuery({
    queryKey: ['shapes', 'list', selectedCategory, search],
    queryFn: () =>
      api.shapes.list({
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        search: search.trim() || undefined,
        limit: 60,
      }),
  });

  const shapes: ShapePresetItem[] = useMemo(() => {
    if (!shapesResponse) return [];
    if (Array.isArray(shapesResponse.items)) return shapesResponse.items;
    return [];
  }, [shapesResponse]);

  const W = editor.project?.canvas_width ?? 1920;
  const H = editor.project?.canvas_height ?? 1080;

  // Insert basic quick shape
  const insertQuickShape = async (kind: string, label: string) => {
    const isLine = kind === 'line' || kind === 'arrow';
    const width = isLine ? 280 : 200;
    const height = isLine ? 40 : 200;
    const posX = Math.round((W - width) / 2);
    const posY = Math.round((H - height) / 2);

    await editor.addObject({
      objectType: 'shape',
      name: label,
      width,
      height,
      positionX: posX,
      positionY: posY,
      fillColor: isLine ? '#FFFFFF' : '#6E56FF',
      strokeColor: '#FFFFFF',
      strokeWidth: isLine ? 4 : 0,
      properties: {
        shape: kind,
        strokeStyle: 'solid',
        borderRadius: kind === 'rounded' ? 24 : 0,
      },
    });
    toast.success(`Added ${label} to canvas`);
  };

  // Insert API-driven preset
  const handleInsertShape = async (preset: ShapePresetItem) => {
    try {
      setIsInserting(preset.id);
      const res = await api.shapes.use(preset.id);
      if (!res || !res.objectPayload) {
        throw new Error('Failed to load shape preset data');
      }

      const width = res.objectPayload.width || 200;
      const height = res.objectPayload.height || 200;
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

      // Add animation tracks if preset contains motion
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
      qc.invalidateQueries({ queryKey: ['shapes'] });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to insert shape preset');
    } finally {
      setIsInserting(null);
    }
  };

  // Render SVG preview thumbnail
  const renderShapeSvg = (s: ShapePresetItem, fillOverride?: string, strokeOverride?: string) => {
    const fill = fillOverride || s.fill_color || '#6E56FF';
    const stroke = strokeOverride !== undefined ? strokeOverride : (s.stroke_color || 'none');
    const sw = s.stroke_width ? Math.max(s.stroke_width, 1) : 0;
    const dash = s.stroke_style === 'dashed' ? '6 4' : s.stroke_style === 'dotted' ? '2 3' : undefined;

    if (s.path_data || s.shape_type === 'path') {
      return (
        <svg viewBox={s.view_box || '0 0 100 100'} className="h-full w-full max-h-12 max-w-12">
          <path
            d={s.path_data || ''}
            fill={fill === 'transparent' ? 'none' : fill}
            stroke={stroke}
            strokeWidth={sw || (fill === 'transparent' || fill === 'none' ? 4 : 0)}
            strokeDasharray={dash}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }

    switch (s.shape_type) {
      case 'ellipse':
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full max-h-12 max-w-12">
            <ellipse cx="50" cy="50" rx="45" ry="45" fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
          </svg>
        );
      case 'rounded':
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full max-h-12 max-w-12">
            <rect x="5" y="5" width="90" height="90" rx="20" fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
          </svg>
        );
      case 'triangle':
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full max-h-12 max-w-12">
            <polygon points="50,5 95,95 5,95" fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
          </svg>
        );
      case 'star': {
        const pts = Array.from({ length: 10 }, (_, i) => {
          const r = i % 2 ? 20 : 46;
          const a = (Math.PI / 5) * i - Math.PI / 2;
          return `${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`;
        }).join(' ');
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full max-h-12 max-w-12">
            <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
          </svg>
        );
      }
      case 'line':
        return (
          <svg viewBox="0 0 100 40" className="h-full w-full max-h-8 max-w-16">
            <line x1="5" y1="20" x2="95" y2="20" stroke={fill || stroke || '#fff'} strokeWidth={sw || 4} strokeLinecap="round" strokeDasharray={dash} />
          </svg>
        );
      case 'arrow':
        return (
          <svg viewBox="0 0 100 50" className="h-full w-full max-h-10 max-w-16">
            <path d="M5 25 H80 M65 10 L85 25 L65 40" fill="none" stroke={fill || stroke || '#fff'} strokeWidth={sw || 5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} />
          </svg>
        );
      default:
        return (
          <svg viewBox="0 0 100 100" className="h-full w-full max-h-12 max-w-12">
            <rect x="5" y="5" width="90" height="90" fill={fill} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} />
          </svg>
        );
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Quick Add Toolbar */}
      <div className="mb-3 grid grid-cols-4 gap-1 border-b border-ink-800 pb-2.5">
        {QUICK_SHAPES.slice(0, 4).map((q) => (
          <button
            key={q.kind}
            onClick={() => insertQuickShape(q.kind, q.label)}
            className="rounded-lg border border-ink-700 bg-ink-800/80 px-1 py-1.5 text-center text-[10px] font-medium text-mist-200 transition hover:border-brand-400 hover:bg-ink-700 hover:text-white"
            title={`Quick add ${q.label}`}
          >
            {q.label}
          </button>
        ))}
        {QUICK_SHAPES.slice(4).map((q) => (
          <button
            key={q.kind}
            onClick={() => insertQuickShape(q.kind, q.label)}
            className="rounded-lg border border-ink-700 bg-ink-800/80 px-1 py-1.5 text-center text-[10px] font-medium text-mist-200 transition hover:border-brand-400 hover:bg-ink-700 hover:text-white"
            title={`Quick add ${q.label}`}
          >
            {q.label}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search shapes & vectors..."
          className="field-sm w-full pl-8 pr-7 text-xs"
          aria-label="Search shapes"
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

      {/* Shape Grid */}
      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-10 text-mist-500">
            <Spinner />
            <span className="mt-2 text-xs">Loading vector shapes...</span>
          </div>
        ) : isError ? (
          <div className="py-8 text-center text-xs text-bad">
            <p>Failed to load shapes.</p>
            <button
              onClick={() => refetch()}
              className="mt-2 inline-flex items-center gap-1 rounded bg-ink-800 px-2 py-1 text-xs text-mist-300 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        ) : shapes.length === 0 ? (
          <div className="py-8 text-center text-xs text-mist-500">
            No shapes found matching your search.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {shapes.map((shape) => {
              const hasAnim = shape.animation_preset && shape.animation_preset !== 'none';
              return (
                <div
                  key={shape.id}
                  draggable={true}
                  onDragStart={(e) => {
                    const objPayload = {
                      objectType: 'shape',
                      name: shape.name,
                      width: shape.default_width || 120,
                      height: shape.default_height || 120,
                      fillColor: shape.fill_color || '#6E56FF',
                      strokeColor: shape.stroke_color || null,
                      strokeWidth: shape.stroke_width || 0,
                      properties: {
                        shape: shape.shape_type || 'path',
                        pathData: shape.path_data,
                        viewBox: shape.view_box || '0 0 100 100',
                      },
                    };
                    e.dataTransfer.setData('application/json', JSON.stringify({ type: 'shape', shape: objPayload }));
                  }}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-ink-700 bg-ink-850 p-2.5 transition hover:border-brand-500 hover:bg-ink-800 cursor-grab active:cursor-grabbing"
                >
                  {/* Top Badges */}
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="truncate text-[11px] font-medium text-mist-200">
                      {shape.name}
                    </span>
                    {hasAnim && (
                      <span className="flex items-center gap-0.5 rounded bg-brand-500/20 px-1 py-0.5 text-[8px] font-bold text-brand-300">
                        <Sparkles className="h-2 w-2" /> Motion
                      </span>
                    )}
                  </div>

                  {/* SVG Vector Preview Click Target */}
                  <button
                    onClick={() => handleInsertShape(shape)}
                    className="flex aspect-square w-full items-center justify-center rounded-lg bg-ink-950/70 p-2 transition group-hover:bg-ink-950 group-hover:scale-105"
                    title={`Add "${shape.name}" to canvas`}
                  >
                    {renderShapeSvg(shape)}
                  </button>

                  {/* Card Bottom Controls */}
                  <div className="mt-2 flex items-center justify-between border-t border-ink-800/80 pt-1.5 text-[10px] text-mist-500">
                    <span className="capitalize">{shape.category}</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewShape(shape);
                          setPreviewFill(shape.fill_color || '#6E56FF');
                          setPreviewStroke(shape.stroke_color || '#FFFFFF');
                        }}
                        className="rounded p-1 text-mist-400 hover:bg-ink-700 hover:text-white"
                        title="Inspect shape details"
                        aria-label="Inspect shape"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleInsertShape(shape);
                        }}
                        disabled={isInserting === shape.id}
                        className="flex items-center gap-0.5 rounded bg-brand-500/20 px-1.5 py-0.5 font-medium text-brand-300 transition hover:bg-brand-500 hover:text-white"
                      >
                        {isInserting === shape.id ? (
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
      {previewShape && (
        <Modal
          open={true}
          title={previewShape.name}
          onClose={() => setPreviewShape(null)}
        >
          <div className="space-y-4">
            {/* Live Vector Preview Display */}
            <div className="flex aspect-video w-full items-center justify-center rounded-xl border border-ink-700 bg-ink-950 p-6">
              <div className="h-32 w-32">
                {renderShapeSvg(previewShape, previewFill, previewStroke)}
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

            {/* Vector Specs */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Geometry Type</span>
                <p className="font-semibold capitalize text-white">{previewShape.shape_type}</p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Default Canvas Size</span>
                <p className="font-semibold text-white">
                  {previewShape.default_width} × {previewShape.default_height}px
                </p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Stroke Style</span>
                <p className="font-semibold capitalize text-white">
                  {previewShape.stroke_style} {previewShape.stroke_width ? `(${previewShape.stroke_width}px)` : ''}
                </p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Motion Preset</span>
                <p className="font-semibold capitalize text-brand-300">
                  {previewShape.animation_preset?.replace('_', ' ') || 'None'}
                </p>
              </div>
            </div>

            {previewShape.description && (
              <p className="text-xs text-mist-400">{previewShape.description}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPreviewShape(null)} className="btn-ghost text-xs">
                Cancel
              </button>
              <button
                onClick={() => {
                  handleInsertShape(previewShape);
                  setPreviewShape(null);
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

