'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Eye, Heart, Copy, Pencil, Trash2, Download, 
  ExternalLink, Layers, Sparkles, Check, Play, Pause,
  Volume2, Film, Box, UserCheck, ShieldCheck
} from 'lucide-react';
import { Badge, errMsg } from '@/components/ui';
import { assetUrl, fmtBytes, fmtDate, cn } from '@/lib/utils';
import type { CreativeAsset } from '@/lib/types';

interface AssetCardProps {
  asset: CreativeAsset;
  viewMode?: 'grid' | 'list' | 'table';
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  onPreview?: (asset: CreativeAsset) => void;
  onEdit?: (asset: CreativeAsset) => void;
  onDuplicate?: (asset: CreativeAsset) => void;
  onDelete?: (asset: CreativeAsset) => void;
  onToggleFavorite?: (asset: CreativeAsset) => void;
  isFavorited?: boolean;
  onApplyScene?: (asset: CreativeAsset) => void;
  onInsertCanvas?: (asset: CreativeAsset) => void;
  onAddTimeline?: (asset: CreativeAsset) => void;
  onOpenRigging?: (asset: CreativeAsset) => void;
}

export function AssetCard({
  asset,
  viewMode = 'grid',
  isSelected = false,
  onToggleSelect,
  onPreview,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  isFavorited = false,
  onApplyScene,
  onInsertCanvas,
  onAddTimeline,
  onOpenRigging
}: AssetCardProps) {
  const [playingAudio, setPlayingAudio] = useState(false);
  const [audioElem, setAudioElem] = useState<HTMLAudioElement | null>(null);

  const url = assetUrl(asset);
  const isAudio = asset.category === 'audio' || asset.mimeType?.startsWith('audio/');
  const isVideo = asset.category === 'video' || asset.mimeType?.startsWith('video/');

  const handleAudioPlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!url) return;
    if (playingAudio && audioElem) {
      audioElem.pause();
      setPlayingAudio(false);
    } else {
      const audio = audioElem || new Audio(url);
      if (!audioElem) setAudioElem(audio);
      audio.play().catch(() => {});
      setPlayingAudio(true);
      audio.onended = () => setPlayingAudio(false);
    }
  };

  // 1. TABLE VIEW ROW
  if (viewMode === 'table') {
    return (
      <tr className={cn(
        'group border-b border-ink-800 transition hover:bg-ink-850/60',
        isSelected && 'bg-brand-500/10'
      )}>
        <td className="py-2.5 pl-4 pr-2 w-10">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect?.(asset.id)}
            className="rounded border-ink-700 bg-ink-800 text-brand-500 focus:ring-brand-500/30"
          />
        </td>
        <td className="py-2.5 px-3">
          <div className="flex items-center gap-3">
            <div 
              onClick={() => onPreview?.(asset)}
              className="h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-ink-700 bg-ink-950 flex items-center justify-center p-1"
            >
              {isAudio ? (
                <Volume2 className="h-5 w-5 text-pink-400" />
              ) : url ? (
                <img src={url} alt={asset.name} className="h-full w-full object-contain" />
              ) : (
                <Box className="h-5 w-5 text-mist-500" />
              )}
            </div>
            <div className="min-w-0">
              <button 
                onClick={() => onPreview?.(asset)}
                className="font-medium text-mist-100 hover:text-brand-300 transition text-left truncate block max-w-xs sm:max-w-sm"
              >
                {asset.name}
              </button>
              <div className="flex items-center gap-1.5 text-[11px] text-mist-400">
                <span className="capitalize">{asset.category.replace('_', ' ')}</span>
                {asset.subcategory && (
                  <>
                    <span>•</span>
                    <span className="text-mist-400">{asset.subcategory.replace('_', ' ')}</span>
                  </>
                )}
                {asset.provider && (
                  <>
                    <span>•</span>
                    <span className="text-brand-400">{asset.provider}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </td>
        <td className="py-2.5 px-3 text-xs text-mist-400">
          {asset.fileFormat?.toUpperCase() || asset.mimeType?.split('/')[1]?.toUpperCase() || 'SVG'}
        </td>
        <td className="py-2.5 px-3 text-xs text-mist-400">
          {asset.width && asset.height ? `${asset.width} × ${asset.height}` : asset.durationMs ? `${(asset.durationMs / 1000).toFixed(1)}s` : '—'}
        </td>
        <td className="py-2.5 px-3 text-xs text-mist-400">
          {asset.isRigged && <Badge tone="brand">Rigged</Badge>}
          {asset.isAnimationReady && !asset.isRigged && <Badge tone="key">Animated</Badge>}
        </td>
        <td className="py-2.5 px-3 text-xs text-mist-400">
          {asset.usageCount ? `${asset.usageCount} uses` : '0 uses'}
        </td>
        <td className="py-2.5 pr-4 pl-3 text-right">
          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition">
            <button
              onClick={() => onPreview?.(asset)}
              title="Preview Asset"
              className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-mist-100"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => onToggleFavorite?.(asset)}
              title="Favorite"
              className={cn('rounded p-1.5 transition', isFavorited ? 'text-rose-400 hover:text-rose-300' : 'text-mist-400 hover:text-mist-100')}
            >
              <Heart className={cn('h-3.5 w-3.5', isFavorited && 'fill-rose-400')} />
            </button>
            <button
              onClick={() => onDuplicate?.(asset)}
              title="Duplicate Asset"
              className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-mist-100"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            {onEdit && (
              <button
                onClick={() => onEdit(asset)}
                title="Edit Metadata"
                className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-mist-100"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => onDelete(asset)}
                title="Delete Asset"
                className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  }

  // 2. LIST VIEW ITEM
  if (viewMode === 'list') {
    return (
      <div className={cn(
        'group relative flex items-center justify-between gap-4 rounded-xl border border-ink-800 bg-ink-900/60 p-3 transition hover:border-ink-700 hover:bg-ink-850/80',
        isSelected && 'border-brand-500/60 bg-brand-500/5'
      )}>
        <div className="flex items-center gap-3 min-w-0">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelect?.(asset.id)}
            className="rounded border-ink-700 bg-ink-800 text-brand-500 focus:ring-brand-500/30 shrink-0"
          />
          <div 
            onClick={() => onPreview?.(asset)}
            className="h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-ink-700 bg-ink-950 flex items-center justify-center p-1.5"
          >
            {isAudio ? (
              <button 
                onClick={handleAudioPlay} 
                className="h-8 w-8 rounded-full bg-pink-500/20 text-pink-400 flex items-center justify-center hover:bg-pink-500/30 transition"
              >
                {playingAudio ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>
            ) : url ? (
              <img src={url} alt={asset.name} className="h-full w-full object-contain" />
            ) : (
              <Box className="h-6 w-6 text-mist-500" />
            )}
          </div>
          <div className="min-w-0">
            <button 
              onClick={() => onPreview?.(asset)}
              className="font-medium text-mist-100 hover:text-brand-300 transition text-left truncate block text-sm"
            >
              {asset.name}
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-mist-400">
              <Badge tone="neutral">{asset.category.replace('_', ' ')}</Badge>
              {asset.isRigged && <Badge tone="brand">Rigged Avatar</Badge>}
              {asset.isAnimationReady && !asset.isRigged && <Badge tone="key">Anim Ready</Badge>}
              <span className="text-mist-400 font-mono text-[11px]">
                {asset.width && asset.height ? `${asset.width}×${asset.height}` : asset.durationMs ? `${(asset.durationMs / 1000).toFixed(1)}s` : ''}
              </span>
              <span className="text-mist-500 font-mono text-[11px]">• {asset.provider || 'Studio'}</span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {asset.category === 'background' && onApplyScene && (
            <button
              onClick={() => onApplyScene(asset)}
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
            >
              Apply Scene
            </button>
          )}
          {asset.category === 'prop' && onInsertCanvas && (
            <button
              onClick={() => onInsertCanvas(asset)}
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition"
            >
              Insert Canvas
            </button>
          )}
          {asset.category === 'character' && asset.isRigged && onOpenRigging && (
            <button
              onClick={() => onOpenRigging(asset)}
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-brand-500/30 bg-brand-500/10 px-2 py-1 text-xs font-medium text-brand-300 hover:bg-brand-500/20 transition"
            >
              Rigging Lab
            </button>
          )}
          {isAudio && onAddTimeline && (
            <button
              onClick={() => onAddTimeline(asset)}
              className="hidden sm:inline-flex items-center gap-1 rounded-md border border-pink-500/30 bg-pink-500/10 px-2 py-1 text-xs font-medium text-pink-300 hover:bg-pink-500/20 transition"
            >
              Add Timeline
            </button>
          )}

          <button
            onClick={() => onToggleFavorite?.(asset)}
            className={cn('rounded p-1.5 transition', isFavorited ? 'text-rose-400 hover:text-rose-300' : 'text-mist-400 hover:text-mist-100')}
            title="Favorite"
          >
            <Heart className={cn('h-4 w-4', isFavorited && 'fill-rose-400')} />
          </button>
          <button
            onClick={() => onPreview?.(asset)}
            className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-mist-100 transition"
            title="Preview"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            onClick={() => onDuplicate?.(asset)}
            className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-mist-100 transition"
            title="Duplicate"
          >
            <Copy className="h-4 w-4" />
          </button>
          {onEdit && (
            <button
              onClick={() => onEdit(asset)}
              className="rounded p-1.5 text-mist-400 hover:bg-ink-700 hover:text-mist-100 transition"
              title="Edit"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={() => onDelete(asset)}
              className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition"
              title="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. GRID VIEW (DEFAULT)
  return (
    <div className={cn(
      'group relative flex flex-col justify-between overflow-hidden rounded-xl border border-ink-800 bg-ink-900/70 transition-all hover:border-ink-600 hover:shadow-xl hover:-translate-y-0.5',
      isSelected && 'ring-2 ring-brand-500 border-brand-500/50 bg-brand-500/5'
    )}>
      {/* Top Overlay Badge & Selection */}
      <div className="absolute left-2 top-2 z-10 flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelect?.(asset.id)}
          className="rounded border-ink-600 bg-ink-900/90 text-brand-500 focus:ring-brand-500/30"
          aria-label={`Select ${asset.name}`}
        />
        {asset.isRigged && (
          <span className="rounded bg-indigo-500/90 backdrop-blur-sm px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white shadow-sm">
            Rigged
          </span>
        )}
      </div>

      <div className="absolute right-2 top-2 z-10">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite?.(asset);
          }}
          className={cn(
            'rounded-full p-1.5 backdrop-blur-md transition shadow-md',
            isFavorited
              ? 'bg-ink-900/90 text-rose-400'
              : 'bg-ink-900/60 text-mist-300 opacity-0 group-hover:opacity-100 hover:bg-ink-900 hover:text-rose-400'
          )}
          title="Favorite Asset"
        >
          <Heart className={cn('h-3.5 w-3.5', isFavorited && 'fill-rose-400')} />
        </button>
      </div>

      {/* Asset Thumbnail Preview Canvas */}
      <div
        onClick={() => onPreview?.(asset)}
        className="relative flex aspect-square w-full cursor-pointer items-center justify-center overflow-hidden bg-ink-950 p-4"
      >
        {isAudio ? (
          <div className="flex flex-col items-center justify-center gap-2">
            <button
              onClick={handleAudioPlay}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-pink-500/20 text-pink-400 hover:bg-pink-500/30 hover:scale-105 transition"
            >
              {playingAudio ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 ml-0.5" />}
            </button>
            <span className="text-[11px] font-mono text-pink-300">
              {asset.durationMs ? `${(asset.durationMs / 1000).toFixed(1)}s` : 'Audio Clip'}
            </span>
            {/* Visualizer bars mock */}
            <div className="flex items-center gap-0.5 h-6">
              {[40, 75, 55, 90, 60, 80, 45, 95, 70, 50, 85, 65].map((h, i) => (
                <span
                  key={i}
                  className="w-1 bg-pink-500/40 rounded-full transition-all duration-300"
                  style={{ height: playingAudio ? `${(h * Math.random()).toFixed(0)}%` : `${h}%` }}
                />
              ))}
            </div>
          </div>
        ) : url ? (
          <img
            src={url}
            alt={asset.name}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <Box className="h-12 w-12 text-mist-600" />
        )}

        {/* Hover Quick Action Buttons */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPreview?.(asset);
            }}
            className="rounded bg-ink-800/90 p-1.5 text-mist-200 hover:bg-brand-500 hover:text-white transition"
            title="Inspect & Preview"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate?.(asset);
            }}
            className="rounded bg-ink-800/90 p-1.5 text-mist-200 hover:bg-brand-500 hover:text-white transition"
            title="Duplicate"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          {onEdit && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEdit(asset);
              }}
              className="rounded bg-ink-800/90 p-1.5 text-mist-200 hover:bg-brand-500 hover:text-white transition"
              title="Edit Metadata"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {onDelete && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(asset);
              }}
              className="rounded bg-ink-800/90 p-1.5 text-rose-400 hover:bg-rose-500 hover:text-white transition"
              title="Delete"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Card Metadata Footer */}
      <div className="p-3">
        <button
          onClick={() => onPreview?.(asset)}
          className="font-medium text-mist-100 hover:text-brand-300 transition text-left text-xs truncate w-full block"
          title={asset.name}
        >
          {asset.name}
        </button>

        <div className="mt-1 flex items-center justify-between text-[11px] text-mist-400">
          <span className="capitalize">{asset.category.replace('_', ' ')}</span>
          <span className="font-mono text-mist-400">
            {asset.width && asset.height
              ? `${asset.width}×${asset.height}`
              : asset.durationMs
              ? `${(asset.durationMs / 1000).toFixed(1)}s`
              : asset.fileFormat?.toUpperCase() || 'ASSET'}
          </span>
        </div>

        {/* Quick Studio Integration Button */}
        <div className="mt-2.5 pt-2 border-t border-ink-800/80 flex items-center justify-between">
          <span className="text-[10px] text-mist-400 font-mono">
            {asset.provider ? asset.provider.toUpperCase() : 'STUDIO'}
          </span>

          {asset.category === 'background' && onApplyScene && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onApplyScene(asset);
              }}
              className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 transition flex items-center gap-1"
            >
              Apply Scene →
            </button>
          )}
          {asset.category === 'prop' && onInsertCanvas && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onInsertCanvas(asset);
              }}
              className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 transition flex items-center gap-1"
            >
              Insert Canvas →
            </button>
          )}
          {asset.category === 'character' && asset.isRigged && onOpenRigging && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenRigging(asset);
              }}
              className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 transition flex items-center gap-1"
            >
              Rigging Lab →
            </button>
          )}
          {isAudio && onAddTimeline && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onAddTimeline(asset);
              }}
              className="text-[11px] font-semibold text-pink-400 hover:text-pink-300 transition flex items-center gap-1"
            >
              Timeline Track →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
