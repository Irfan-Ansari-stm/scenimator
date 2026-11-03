'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  Sparkles,
  Type,
  Plus,
  Play,
  Flame,
  Check,
  X,
  Eye,
  Sliders,
  Layers,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useEditor } from '@/lib/editorStore';
import { Spinner, Modal, Badge } from '../ui';
import { cn } from '@/lib/utils';
import type { TextPresetItem, TextPresetCategoryItem, TrackProp, Easing } from '@/lib/types';

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All Presets',
  basic: 'Basic',
  social: 'Social Media',
  motion: 'Motion Graphics',
  marketing: 'Marketing',
  professional: 'Professional',
  creative: 'Creative',
};

export function TextPanel() {
  const editor = useEditor();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [previewPreset, setPreviewPreset] = useState<TextPresetItem | null>(null);
  const [customPreviewText, setCustomPreviewText] = useState('');
  const [isInserting, setIsInserting] = useState<string | null>(null);

  // Fetch category counts
  const { data: categories = [] } = useQuery<TextPresetCategoryItem[]>({
    queryKey: ['text-presets', 'categories'],
    queryFn: () => api.textPresets.categories(),
  });

  // Fetch presets
  const { data: presetsResponse, isLoading, isError } = useQuery({
    queryKey: ['text-presets', 'list', selectedCategory, search],
    queryFn: () =>
      api.textPresets.list({
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        search: search.trim() || undefined,
        limit: 50,
      }),
  });

  const presets: TextPresetItem[] = useMemo(() => {
    if (!presetsResponse) return [];
    if (Array.isArray(presetsResponse.items)) return presetsResponse.items;
    return [];
  }, [presetsResponse]);

  const W = editor.project?.canvas_width ?? 1920;
  const H = editor.project?.canvas_height ?? 1080;

  // Insert standard basic text
  const insertQuickText = async (label: string, fontSize: number, fontWeight: number) => {
    const width = Math.round(W * 0.6);
    const height = Math.round(fontSize * 1.3);
    const posX = Math.round((W - width) / 2);
    const posY = Math.round((H - height) / 2);

    await editor.addObject({
      objectType: 'text',
      name: label,
      width,
      height,
      positionX: posX,
      positionY: posY,
      fillColor: '#FFFFFF',
      strokeColor: null,
      strokeWidth: 0,
      properties: {
        text: label,
        fontFamily: 'Figtree, sans-serif',
        fontSize,
        fontWeight,
        align: 'center',
        lineHeight: 1.2,
        letterSpacing: 0,
        textTransform: 'none',
      },
    });
    toast.success(`Added ${label} to canvas`);
  };

  // Insert API-driven preset
  const handleInsertPreset = async (preset: TextPresetItem) => {
    try {
      setIsInserting(preset.id);
      const res = await api.textPresets.use(preset.id);
      if (!res || !res.objectPayload) {
        throw new Error('Failed to load text preset data');
      }

      // Calculate placement relative to current canvas
      const width = Math.min(res.objectPayload.width || 600, Math.round(W * 0.8));
      const height = res.objectPayload.height || 100;
      const posX = Math.round((W - width) / 2);
      const posY = Math.round((H - height) / 2);

      const payload = {
        ...res.objectPayload,
        objectType: 'text' as const,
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
      qc.invalidateQueries({ queryKey: ['text-presets'] });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to insert text preset');
    } finally {
      setIsInserting(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Quick Add Buttons */}
      <div className="mb-3 grid grid-cols-2 gap-1.5 border-b border-ink-800 pb-3">
        <button
          onClick={() => insertQuickText('Add a heading', 72, 800)}
          className="rounded-lg border border-ink-700 bg-ink-800/80 px-2 py-1.5 text-left text-xs font-bold text-white transition hover:border-brand-400 hover:bg-ink-700"
        >
          <span className="text-sm font-extrabold leading-none">H1</span> Heading
        </button>
        <button
          onClick={() => insertQuickText('Add a subheading', 48, 600)}
          className="rounded-lg border border-ink-700 bg-ink-800/80 px-2 py-1.5 text-left text-xs font-semibold text-white transition hover:border-brand-400 hover:bg-ink-700"
        >
          <span className="text-sm font-semibold leading-none">H2</span> Subheading
        </button>
        <button
          onClick={() => insertQuickText('Add body text', 28, 400)}
          className="rounded-lg border border-ink-700 bg-ink-800/80 px-2 py-1 text-left text-xs text-mist-300 transition hover:border-brand-400 hover:bg-ink-700"
        >
          <span className="text-xs font-normal">¶</span> Body text
        </button>
        <button
          onClick={() => insertQuickText('Add a caption', 20, 400)}
          className="rounded-lg border border-ink-700 bg-ink-800/80 px-2 py-1 text-left text-xs text-mist-400 transition hover:border-brand-400 hover:bg-ink-700"
        >
          <span className="text-[10px] uppercase tracking-wider">CP</span> Caption
        </button>
      </div>

      {/* Search Input */}
      <div className="relative mb-2">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mist-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search typography..."
          className="field-sm w-full pl-8 pr-7 text-xs"
          aria-label="Search text presets"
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

      {/* Category Pills */}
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

      {/* Preset List */}
      <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-10 text-mist-500">
            <Spinner />
            <span className="mt-2 text-xs">Loading typography library...</span>
          </div>
        ) : isError ? (
          <div className="py-8 text-center text-xs text-bad">
            Failed to load typography presets. Please try again.
          </div>
        ) : presets.length === 0 ? (
          <div className="py-8 text-center text-xs text-mist-500">
            No typography presets found.
          </div>
        ) : (
          presets.map((preset) => {
            const hasAnim = preset.animation_preset && preset.animation_preset !== 'none';
            return (
              <div
                key={preset.id}
                draggable={true}
                onDragStart={(e) => {
                  const objPayload = {
                    objectType: 'text',
                    name: preset.name,
                    width: Math.min(Math.round(preset.font_size * (preset.text_content || preset.name).length * 0.65), 800),
                    height: Math.round(preset.font_size * 1.4),
                    fillColor: preset.text_color || '#FFFFFF',
                    strokeColor: preset.stroke_color || null,
                    strokeWidth: preset.stroke_width || 0,
                    properties: {
                      text: preset.text_content || preset.name,
                      fontFamily: preset.font_family,
                      fontSize: preset.font_size,
                      fontWeight: preset.font_weight,
                      fontStyle: preset.font_style,
                      letterSpacing: preset.letter_spacing,
                      textTransform: preset.text_transform,
                      align: preset.text_align || 'center',
                    },
                  };
                  e.dataTransfer.setData('application/json', JSON.stringify({ type: 'text', text: objPayload }));
                }}
                className="group relative overflow-hidden rounded-xl border border-ink-700 bg-ink-850 p-3 transition-all hover:border-brand-500 hover:bg-ink-800 cursor-grab active:cursor-grabbing"
              >
                {/* Header: Name, badges */}
                <div className="mb-2 flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-medium text-mist-200">
                    {preset.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {preset.is_featured && (
                      <span className="flex items-center gap-0.5 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold text-amber-400">
                        <Flame className="h-2.5 w-2.5" /> Featured
                      </span>
                    )}
                    {hasAnim && (
                      <span className="flex items-center gap-0.5 rounded bg-brand-500/20 px-1 py-0.5 text-[9px] font-semibold text-brand-300">
                        <Sparkles className="h-2.5 w-2.5" /> {preset.animation_preset.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                </div>

                {/* Typography Visual Preview */}
                <div
                  className="flex min-h-[54px] cursor-pointer items-center justify-center rounded-lg bg-ink-950/70 p-2.5 text-center transition group-hover:bg-ink-950"
                  onClick={() => handleInsertPreset(preset)}
                >
                  <div
                    style={{
                      fontFamily: preset.font_family,
                      fontSize: Math.min(Math.max(preset.font_size / 2.2, 14), 26),
                      fontWeight: preset.font_weight,
                      fontStyle: preset.font_style || 'normal',
                      color: preset.text_color,
                      letterSpacing: preset.letter_spacing ? `${preset.letter_spacing / 2}px` : undefined,
                      textTransform: (preset.text_transform as any) || 'none',
                      WebkitTextStroke:
                        preset.stroke_width && preset.stroke_width > 0 && preset.stroke_color
                          ? `${Math.max(preset.stroke_width / 4, 0.5)}px ${preset.stroke_color}`
                          : undefined,
                      textShadow: preset.shadow_config
                        ? `${preset.shadow_config.offsetX || 0}px ${preset.shadow_config.offsetY || 2}px ${preset.shadow_config.blur || 4}px ${preset.shadow_config.color || 'rgba(0,0,0,0.5)'}`
                        : undefined,
                    }}
                    className="line-clamp-2 max-w-full leading-tight"
                  >
                    {preset.text_content}
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="mt-2.5 flex items-center justify-between border-t border-ink-800/80 pt-2 text-[10px] text-mist-500">
                  <span className="truncate">{preset.font_family.split(',')[0]}</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setPreviewPreset(preset);
                        setCustomPreviewText(preset.text_content);
                      }}
                      className="rounded p-1 text-mist-400 hover:bg-ink-700 hover:text-white"
                      title="Inspect & preview preset"
                      aria-label="Inspect preset"
                    >
                      <Eye className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => handleInsertPreset(preset)}
                      disabled={isInserting === preset.id}
                      className="flex items-center gap-1 rounded bg-brand-500/20 px-2 py-0.5 font-medium text-brand-300 transition hover:bg-brand-500 hover:text-white"
                    >
                      {isInserting === preset.id ? (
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
          })
        )}
      </div>

      {/* Inspect & Preview Modal */}
      {previewPreset && (
        <Modal
          open={true}
          title={previewPreset.name}
          onClose={() => setPreviewPreset(null)}
        >
          <div className="space-y-4">
            {/* Live Interactive Preview Box */}
            <div className="rounded-xl border border-ink-700 bg-ink-950 p-6 text-center">
              <div
                style={{
                  fontFamily: previewPreset.font_family,
                  fontSize: Math.min(Math.max(previewPreset.font_size / 1.5, 18), 36),
                  fontWeight: previewPreset.font_weight,
                  fontStyle: previewPreset.font_style || 'normal',
                  color: previewPreset.text_color,
                  letterSpacing: previewPreset.letter_spacing ? `${previewPreset.letter_spacing}px` : undefined,
                  textTransform: (previewPreset.text_transform as any) || 'none',
                  WebkitTextStroke:
                    previewPreset.stroke_width && previewPreset.stroke_width > 0 && previewPreset.stroke_color
                      ? `${previewPreset.stroke_width}px ${previewPreset.stroke_color}`
                      : undefined,
                  textShadow: previewPreset.shadow_config
                    ? `${previewPreset.shadow_config.offsetX || 0}px ${previewPreset.shadow_config.offsetY || 3}px ${previewPreset.shadow_config.blur || 8}px ${previewPreset.shadow_config.color || 'rgba(0,0,0,0.7)'}`
                    : undefined,
                }}
                className="break-words leading-snug"
              >
                {customPreviewText || previewPreset.text_content}
              </div>
            </div>

            {/* Live text customizer input */}
            <div>
              <label className="mb-1 block text-xs font-medium text-mist-400">
                Test custom sample text
              </label>
              <input
                type="text"
                value={customPreviewText}
                onChange={(e) => setCustomPreviewText(e.target.value)}
                placeholder={previewPreset.text_content}
                className="field-sm w-full"
              />
            </div>

            {/* Typography Specs */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Font Family</span>
                <p className="font-semibold text-white">{previewPreset.font_family.split(',')[0]}</p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Weight & Style</span>
                <p className="font-semibold text-white">
                  {previewPreset.font_weight} · {previewPreset.font_style || 'normal'}
                </p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Font Size / Canvas Size</span>
                <p className="font-semibold text-white">{previewPreset.font_size}px</p>
              </div>
              <div className="rounded-lg border border-ink-700 bg-ink-800/60 p-2.5">
                <span className="text-[10px] text-mist-500">Animation Motion</span>
                <p className="font-semibold capitalize text-brand-300">
                  {previewPreset.animation_preset?.replace('_', ' ') || 'None'}
                </p>
              </div>
            </div>

            {previewPreset.description && (
              <p className="text-xs text-mist-400">{previewPreset.description}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setPreviewPreset(null)}
                className="btn-ghost text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleInsertPreset(previewPreset);
                  setPreviewPreset(null);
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
