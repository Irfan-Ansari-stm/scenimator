'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Sparkles,
  Play,
  Pause,
  ExternalLink,
  Layers,
  Clock,
  Ratio,
  Star,
  Check,
  X,
  Sliders,
  Flame,
  LayoutTemplate,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Spinner, Modal, Badge } from '../ui';
import { cn } from '@/lib/utils';
import type { TemplateItem, TemplatePreviewData } from '@/lib/types';

export function TemplatesPanel() {
  const router = useRouter();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [loadingTemplateId, setLoadingTemplateId] = useState<string | null>(null);

  // Fetch categories
  const { data: categories = [] } = useQuery({
    queryKey: ['templates', 'categories'],
    queryFn: () => api.templates.categories(),
  });

  // Fetch templates list
  const { data: templatesResponse, isLoading, isError } = useQuery({
    queryKey: ['templates', 'list', selectedCategory, search],
    queryFn: () =>
      api.templates.list({
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        search: search.trim() || undefined,
        limit: 50,
      }),
  });

  const templates: TemplateItem[] = useMemo(() => {
    if (!templatesResponse) return [];
    if (Array.isArray(templatesResponse)) return templatesResponse;
    if (Array.isArray((templatesResponse as any).items)) return (templatesResponse as any).items;
    return [];
  }, [templatesResponse]);

  // Clone and use template mutation
  const useTemplateMutation = useMutation({
    mutationFn: async (template: TemplateItem) => {
      setLoadingTemplateId(template.id);
      return api.templates.use(template.id, template.name);
    },
    onSuccess: (res, template) => {
      setLoadingTemplateId(null);
      setPreviewId(null);
      toast.success(`Template "${template.name}" loaded successfully!`);
      qc.invalidateQueries({ queryKey: ['projects'] });
      if (res?.projectId) {
        router.push(`/editor/${res.projectId}`);
      }
    },
    onError: (err: any) => {
      setLoadingTemplateId(null);
      toast.error(err?.message || 'Failed to use template');
    },
  });

  return (
    <div className="flex h-full flex-col overflow-hidden text-ink-100">
      {/* Search Bar */}
      <div className="relative mb-2 shrink-0">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-mist-500" />
        <input
          type="text"
          className="field-sm w-full pl-8 pr-7 text-xs bg-ink-800 border-ink-700 placeholder:text-mist-600 focus:border-brand-400"
          placeholder="Search animation templates..."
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

      {/* Category Pills */}
      <div className="mb-3 flex shrink-0 gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setSelectedCategory('all')}
          className={cn(
            'whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
            selectedCategory === 'all'
              ? 'bg-brand-500 text-white'
              : 'bg-ink-800 text-mist-400 hover:bg-ink-700 hover:text-white border border-ink-700/60'
          )}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.category}
            onClick={() => setSelectedCategory(c.category)}
            className={cn(
              'whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
              selectedCategory === c.category
                ? 'bg-brand-500 text-white'
                : 'bg-ink-800 text-mist-400 hover:bg-ink-700 hover:text-white border border-ink-700/60'
            )}
          >
            {c.category}
            <span className="ml-1 opacity-60 text-[9px]">({c.count})</span>
          </button>
        ))}
      </div>

      {/* Templates List */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-3">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 text-mist-500 space-y-2">
            <Spinner className="h-6 w-6 text-brand-400" />
            <p className="text-xs">Loading animation templates...</p>
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-bad/30 bg-bad/10 p-3 text-center text-xs text-bad">
            Failed to load templates. Please try again.
          </div>
        ) : templates.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-ink-700 p-6 text-center text-mist-500">
            <LayoutTemplate className="h-8 w-8 text-mist-600 mb-2" />
            <p className="text-xs font-medium text-white mb-1">No templates found</p>
            <p className="text-[11px] text-mist-500">
              {search ? `No templates matching "${search}"` : 'No templates published yet in this category.'}
            </p>
            {(search || selectedCategory !== 'all') && (
              <button
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('all');
                }}
                className="mt-3 text-xs text-brand-400 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          templates.map((t) => {
            const isLoadingThis = loadingTemplateId === t.id;
            const aspectStr = `${t.canvas_width}×${t.canvas_height}`;
            const isVertical = t.canvas_height > t.canvas_width;
            const isSquare = t.canvas_width === t.canvas_height;
            const aspectLabel = isVertical ? '9:16' : isSquare ? '1:1' : '16:9';
            const durationSec = Math.round(t.duration_ms / 1000);

            return (
              <div
                key={t.id}
                className="group relative overflow-hidden rounded-xl border border-ink-700 bg-ink-850 p-3 transition-all hover:border-brand-500/60 hover:shadow-lg hover:shadow-brand-500/10"
              >
                {/* Visual Thumbnail Representation */}
                <div
                  className="relative mb-2.5 flex h-24 w-full items-center justify-center rounded-lg overflow-hidden border border-ink-750"
                  style={{
                    backgroundColor: t.background_color || '#161922',
                    backgroundImage: 'radial-gradient(circle at 50% 50%, rgba(110,86,255,0.15) 0%, rgba(0,0,0,0.4) 100%)',
                  }}
                >
                  {/* Subtle canvas shape wireframe preview */}
                  <div
                    className={cn(
                      'border border-brand-400/40 rounded flex flex-col items-center justify-center p-1 bg-ink-900/60 shadow-sm backdrop-blur-[1px]',
                      isVertical ? 'h-20 w-12' : isSquare ? 'h-18 w-18' : 'h-16 w-28'
                    )}
                  >
                    <Sparkles className="h-4 w-4 text-brand-400 animate-pulse" />
                    <span className="text-[9px] font-mono text-mist-400 mt-1">{aspectLabel}</span>
                  </div>

                  {/* Badges on preview card */}
                  <div className="absolute top-1.5 left-1.5 flex gap-1 items-center">
                    {t.is_featured && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300 border border-amber-500/30">
                        <Star className="h-2.5 w-2.5 fill-amber-300" /> Featured
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-1.5 right-1.5 flex gap-1 items-center">
                    <span className="inline-flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-mono text-mist-300 backdrop-blur-sm">
                      <Clock className="h-2.5 w-2.5" /> {durationSec}s
                    </span>
                  </div>
                </div>

                {/* Template Title & Category */}
                <div className="mb-2">
                  <div className="flex items-start justify-between gap-1">
                    <h3 className="font-display text-xs font-semibold text-white group-hover:text-brand-300 transition-colors line-clamp-1">
                      {t.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="rounded bg-ink-700/80 px-1.5 py-0.2 text-[9px] text-mist-300 font-medium">
                      {t.category}
                    </span>
                    <span className="text-[9px] text-mist-500">
                      {t.scene_count || 1} scene • {t.object_count || 0} layers
                    </span>
                  </div>
                  {t.description && (
                    <p className="mt-1 text-[11px] text-mist-400 line-clamp-2 leading-relaxed">
                      {t.description}
                    </p>
                  )}
                </div>

                {/* Card Actions */}
                <div className="flex items-center gap-1.5 pt-1 border-t border-ink-800">
                  <button
                    type="button"
                    onClick={() => setPreviewId(t.id)}
                    className="flex-1 rounded-lg border border-ink-700 bg-ink-800/80 px-2.5 py-1.5 text-center text-[11px] font-medium text-mist-300 transition hover:bg-ink-700 hover:text-white"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    disabled={isLoadingThis || useTemplateMutation.isPending}
                    onClick={() => useTemplateMutation.mutate(t)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-500 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-brand-400 disabled:opacity-50"
                  >
                    {isLoadingThis ? (
                      <>
                        <Spinner className="h-3 w-3" />
                        <span>Loading...</span>
                      </>
                    ) : (
                      <>
                        <span>Use Template</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Interactive Template Preview Modal */}
      {previewId && (
        <TemplatePreviewModal
          templateId={previewId}
          onClose={() => setPreviewId(null)}
          onUse={(t) => useTemplateMutation.mutate(t)}
          isUsing={useTemplateMutation.isPending}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------- Preview Modal --
function TemplatePreviewModal({
  templateId,
  onClose,
  onUse,
  isUsing,
}: {
  templateId: string;
  onClose: () => void;
  onUse: (t: TemplateItem) => void;
  isUsing: boolean;
}) {
  const [isPlaying, setIsPlaying] = useState(true);

  const { data: previewData, isLoading } = useQuery<TemplatePreviewData>({
    queryKey: ['template', 'preview', templateId],
    queryFn: () => api.templates.preview(templateId),
  });

  const template = previewData?.template;
  const scenes = previewData?.scenes || [];
  const objects = previewData?.objects || [];

  const durationSec = template ? Math.round(template.duration_ms / 1000) : 5;
  const isVertical = template ? template.canvas_height > template.canvas_width : false;
  const isSquare = template ? template.canvas_width === template.canvas_height : false;
  const aspectLabel = isVertical ? '9:16' : isSquare ? '1:1' : '16:9';

  return (
    <Modal
      open={true}
      onClose={onClose}
      wide={true}
      title={template ? `Template: ${template.name}` : 'Template Preview'}
      footer={
        <div className="flex w-full items-center justify-between">
          <div className="text-xs text-mist-500">
            {template && (
              <span>
                {aspectLabel} ({template.canvas_width}×{template.canvas_height}) • {template.frame_rate} FPS • {durationSec}s duration
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-ghost text-xs" onClick={onClose}>
              Close
            </button>
            {template && (
              <button
                className="btn-primary text-xs flex items-center gap-1.5"
                disabled={isUsing}
                onClick={() => onUse(template)}
              >
                {isUsing && <Spinner className="h-3 w-3" />}
                Use This Template
              </button>
            )}
          </div>
        </div>
      }
    >
      {isLoading ? (
        <div className="flex h-72 items-center justify-center">
          <Spinner className="h-8 w-8 text-brand-400" />
        </div>
      ) : !template ? (
        <div className="py-12 text-center text-sm text-mist-500">Template details not found.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
          {/* Visual Canvas Simulator */}
          <div className="md:col-span-3 flex flex-col items-center justify-center bg-ink-950 rounded-xl p-4 border border-ink-800">
            <div
              className={cn(
                'relative flex items-center justify-center rounded-lg border border-ink-700 shadow-2xl overflow-hidden transition-all duration-300',
                isVertical ? 'h-[340px] w-[190px]' : isSquare ? 'h-[280px] w-[280px]' : 'h-[200px] w-[355px]'
              )}
              style={{
                backgroundColor: template.background_color || '#161922',
              }}
            >
              {/* Render object layers inside the simulated viewport */}
              {objects.map((obj) => {
                const scaleW = isVertical ? 190 / template.canvas_width : isSquare ? 280 / template.canvas_width : 355 / template.canvas_width;
                const scaleH = isVertical ? 340 / template.canvas_height : isSquare ? 280 / template.canvas_height : 200 / template.canvas_height;
                const posX = Math.round(obj.position_x * scaleW);
                const posY = Math.round(obj.position_y * scaleH);
                const objW = Math.max(12, Math.round(obj.width * scaleW));
                const objH = Math.max(12, Math.round(obj.height * scaleH));

                return (
                  <div
                    key={obj.id}
                    className={cn(
                      'absolute flex items-center justify-center text-center transition-transform duration-700',
                      isPlaying && 'animate-pulse'
                    )}
                    style={{
                      left: `${posX}px`,
                      top: `${posY}px`,
                      width: `${objW}px`,
                      height: `${objH}px`,
                      backgroundColor: obj.fill_color || 'rgba(110, 86, 255, 0.3)',
                      color: obj.stroke_color || '#ffffff',
                      borderRadius: obj.object_type === 'shape' ? '8px' : '4px',
                      opacity: obj.opacity ?? 1,
                      overflow: 'hidden',
                      border: obj.stroke_width ? `1px solid ${obj.stroke_color}` : undefined,
                    }}
                  >
                    {obj.object_type === 'text' ? (
                      <span className="text-[10px] font-bold text-white px-1 truncate select-none">
                        {(obj.properties as any)?.text || obj.name}
                      </span>
                    ) : (
                      <span className="text-[8px] text-white/80 font-mono truncate px-0.5 select-none">
                        {obj.name}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Viewport Overlay Controls */}
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="absolute bottom-2 right-2 rounded-full bg-black/70 p-1.5 text-white backdrop-blur hover:bg-black/90 transition"
                title={isPlaying ? 'Pause preview' : 'Play preview'}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3 text-xs text-mist-400">
              <span className="flex items-center gap-1 font-mono text-[11px]">
                <Clock className="h-3 w-3" /> {durationSec} seconds
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 font-mono text-[11px]">
                <Layers className="h-3 w-3" /> {objects.length} layer{objects.length !== 1 ? 's' : ''}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 font-mono text-[11px]">
                <Ratio className="h-3 w-3" /> {template.canvas_width}×{template.canvas_height}
              </span>
            </div>
          </div>

          {/* Template Details & Layer Breakdown */}
          <div className="md:col-span-2 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <Badge tone="brand">{template.category}</Badge>
                {template.is_featured && <Badge tone="ok">Featured</Badge>}
              </div>

              <h3 className="font-display text-base font-bold text-white">{template.name}</h3>

              <p className="mt-2 text-xs text-mist-300 leading-relaxed">
                {template.description || 'Professional production-ready template with pre-configured animation curves and layers.'}
              </p>
            </div>

            {/* Layer Elements Breakdown */}
            <div className="rounded-lg border border-ink-800 bg-ink-950/60 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-mist-300 uppercase tracking-wider">
                  Included Layers & Tracks
                </span>
                <span className="text-[10px] font-mono text-mist-500">{objects.length} items</span>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1 pr-1 text-xs">
                {objects.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded px-2 py-1 bg-ink-850 border border-ink-750/50"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: o.fill_color || '#6E56FF' }}
                      />
                      <span className="text-[11px] font-medium text-white truncate max-w-[120px]">{o.name}</span>
                    </div>
                    <span className="text-[9px] font-mono text-mist-400 capitalize">{o.object_type}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-brand-500/10 border border-brand-500/20 p-2.5 text-xs text-brand-200">
              💡 Clicking <strong>Use This Template</strong> will clone this project and all animation curves into your workspace without altering the original.
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

