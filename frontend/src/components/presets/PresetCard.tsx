'use client';

import { useState } from 'react';
import { 
  Heart, Copy, Trash2, Edit3, Sparkles, Play, Layers, MoreVertical, Eye, Check
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { DesignPresetItem } from '@/lib/types';

interface Props {
  preset: DesignPresetItem;
  isFavorited?: boolean;
  onApply: (preset: DesignPresetItem) => void;
  onPreview?: (preset: DesignPresetItem) => void;
  onEdit?: (preset: DesignPresetItem) => void;
  onDelete?: (preset: DesignPresetItem) => void;
  onDuplicate?: (preset: DesignPresetItem) => void;
  onToggleFavorite?: (presetId: string) => void;
}

export function PresetCard({
  preset,
  isFavorited = false,
  onApply,
  onPreview,
  onEdit,
  onDelete,
  onDuplicate,
  onToggleFavorite,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [fav, setFav] = useState(isFavorited);
  const cfg = preset.config || {};

  async function handleFavorite(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      const res = await api.presets.favorite(preset.id);
      setFav(res.favorited);
      if (onToggleFavorite) onToggleFavorite(preset.id);
      toast.success(res.favorited ? 'Added to favorites' : 'Removed from favorites');
    } catch (err: any) {
      toast.error('Failed to update favorite');
    }
  }

  // Render specific preview based on preset type
  const renderPreviewContent = () => {
    if (preset.preset_type === 'typography') {
      return (
        <div className="h-full w-full flex items-center justify-center p-4 text-center overflow-hidden">
          <span
            style={{
              fontFamily: cfg.fontFamily || 'Inter, sans-serif',
              fontSize: `${Math.min(32, Math.max(14, (cfg.fontSize || 36) * 0.45))}px`,
              fontWeight: cfg.fontWeight || 700,
              fontStyle: cfg.fontStyle || 'normal',
              color: cfg.textColor || '#FFFFFF',
              textTransform: cfg.textTransform || 'none',
              letterSpacing: `${cfg.letterSpacing || 0}px`,
              textShadow: cfg.shadowConfig
                ? `${cfg.shadowConfig.x || 0}px ${cfg.shadowConfig.y || 4}px ${cfg.shadowConfig.blur || 12}px ${cfg.shadowConfig.color || 'rgba(0,0,0,0.5)'}`
                : undefined,
            }}
            className="truncate max-w-full block select-none"
          >
            {cfg.textContent || preset.name}
          </span>
        </div>
      );
    }

    if (preset.preset_type === 'vector_shape') {
      const viewBox = cfg.viewBox || '0 0 200 200';
      const pathData = cfg.pathData || 'M 20 20 L 180 20 L 180 180 L 20 180 Z';
      return (
        <div className="h-full w-full flex items-center justify-center p-5">
          <svg
            viewBox={viewBox}
            className="w-24 h-24 max-h-full drop-shadow-md transition-transform duration-300 group-hover:scale-110"
          >
            <path
              d={pathData}
              fill={cfg.fillColor || '#6366F1'}
              stroke={cfg.strokeColor || 'none'}
              strokeWidth={cfg.strokeWidth || 0}
              opacity={cfg.opacity ?? 1.0}
            />
          </svg>
        </div>
      );
    }

    if (preset.preset_type === 'graphic_element') {
      if (cfg.svgData) {
        return (
          <div
            className="h-full w-full flex items-center justify-center p-4 [&>svg]:max-h-24 [&>svg]:w-auto [&>svg]:max-w-full drop-shadow-md transition-transform duration-300 group-hover:scale-105"
            dangerouslySetInnerHTML={{ __html: cfg.svgData }}
          />
        );
      }
      return (
        <div className="h-full w-full flex items-center justify-center p-4">
          <div className="h-16 w-16 rounded-xl bg-gradient-to-tr from-brand-500 to-sky-400 flex items-center justify-center text-white font-bold text-xl shadow-lg">
            ★
          </div>
        </div>
      );
    }

    if (preset.preset_type === 'visual_effect') {
      return (
        <div className="h-full w-full relative overflow-hidden flex items-center justify-center p-4">
          {/* Base swatch */}
          <div
            className="w-full h-full rounded-lg bg-gradient-to-r from-violet-600 via-pink-500 to-amber-400 flex items-center justify-center text-white font-bold text-xs"
            style={{
              filter: cfg.cssFilter || undefined,
            }}
          >
            <span className="drop-shadow bg-black/40 px-2.5 py-1 rounded backdrop-blur-sm">
              {preset.shader_definition ? 'GLSL GPU Shader' : preset.name}
            </span>
          </div>
        </div>
      );
    }

    if (preset.preset_type === 'motion_easing') {
      const curve = preset.bezier_curve || [0.42, 0, 0.58, 1];
      const p1x = curve[0] * 80 + 10;
      const p1y = (1 - curve[1]) * 60 + 10;
      const p2x = curve[2] * 80 + 10;
      const p2y = (1 - curve[3]) * 60 + 10;

      return (
        <div className="h-full w-full flex items-center justify-center p-3">
          <svg viewBox="0 0 100 80" className="w-28 h-20 bg-ink-950/80 rounded-lg p-1.5 border border-ink-800">
            <line x1="10" y1="70" x2="90" y2="10" stroke="rgba(255,255,255,0.1)" strokeDasharray="2 2" />
            <path
              d={`M 10 70 C ${p1x} ${p1y}, ${p2x} ${p2y}, 90 10`}
              fill="none"
              stroke="#A78BFA"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx={p1x} cy={p1y} r="3" fill="#8B5CF6" />
            <circle cx={p2x} cy={p2y} r="3" fill="#38BDF8" />
          </svg>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="group relative rounded-2xl border border-ink-800 bg-ink-900/90 hover:border-brand-500/50 hover:bg-ink-850/90 transition-all duration-200 overflow-hidden flex flex-col shadow-sm hover:shadow-xl hover:shadow-brand-500/5">
      {/* Top Preview Canvas */}
      <div className="relative h-40 bg-gradient-to-b from-ink-950 to-ink-900/60 border-b border-ink-800 flex items-center justify-center overflow-hidden">
        {renderPreviewContent()}

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          {preset.is_system && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-brand-500/20 text-brand-300 border border-brand-500/30">
              System
            </span>
          )}
          {preset.is_featured && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
              <Sparkles className="h-2.5 w-2.5" /> Featured
            </span>
          )}
        </div>

        {/* Favorite Heart Button */}
        <button
          type="button"
          onClick={handleFavorite}
          className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-ink-950/80 backdrop-blur-md text-mist-400 hover:text-rose-400 hover:bg-ink-900 transition"
          title={fav ? 'Favorited' : 'Add to favorites'}
        >
          <Heart className={`h-4 w-4 ${fav ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>

        {/* Hover Quick Action Overlay */}
        <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-3">
          <button
            type="button"
            onClick={() => onApply(preset)}
            className="btn-primary py-1.5 px-3.5 text-xs inline-flex items-center gap-1.5 shadow-lg shadow-brand-500/20"
          >
            <Play className="h-3.5 w-3.5" />
            Apply to Canvas
          </button>
          {onPreview && (
            <button
              type="button"
              onClick={() => onPreview(preset)}
              className="p-1.5 rounded-lg bg-ink-800 text-mist-300 hover:text-white hover:bg-ink-700 transition"
              title="Preview Details"
            >
              <Eye className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Preset Details Footer */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-semibold text-mist-100 text-xs sm:text-sm truncate" title={preset.name}>
              {preset.name}
            </h4>
            <span className="text-[10px] text-mist-500 font-mono shrink-0">v{preset.version}</span>
          </div>

          <p className="text-[11px] text-mist-400 line-clamp-2 mt-1 leading-relaxed">
            {preset.description || `High-performance ${preset.preset_type.replace('_', ' ')} design preset.`}
          </p>
        </div>

        {/* Category & Tags */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-ink-800/80 text-[11px]">
          <span className="px-2 py-0.5 rounded-md bg-ink-800 text-mist-300 font-medium capitalize">
            {preset.category}
          </span>
          <span className="text-[10px] text-mist-500">
            {preset.usage_count} uses
          </span>
        </div>

        {/* Secondary Action Menu */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => onApply(preset)}
            className="text-xs text-brand-400 hover:text-brand-300 font-semibold inline-flex items-center gap-1"
          >
            Apply &rarr;
          </button>

          <div className="flex items-center gap-1">
            {onDuplicate && (
              <button
                type="button"
                onClick={() => onDuplicate(preset)}
                className="p-1 rounded text-mist-400 hover:text-mist-200 hover:bg-ink-800 transition"
                title="Duplicate preset"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            )}

            {!preset.is_system && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(preset)}
                className="p-1 rounded text-mist-400 hover:text-mist-200 hover:bg-ink-800 transition"
                title="Edit preset"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
            )}

            {!preset.is_system && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(preset)}
                className="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition"
                title="Delete preset"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
