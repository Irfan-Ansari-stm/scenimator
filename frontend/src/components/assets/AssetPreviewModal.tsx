'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Download, Copy, Pencil, Trash2, Heart, ExternalLink,
  Layers, Sparkles, Check, Play, Pause, Volume2, ShieldCheck,
  Tag, Calendar, HardDrive, FileText, UserCheck, Eye, Film, Info
} from 'lucide-react';
import { Modal, Badge, errMsg } from '@/components/ui';
import { assetUrl, fmtBytes, fmtDateTime, cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { CreativeAsset } from '@/lib/types';

interface AssetPreviewModalProps {
  asset: CreativeAsset | null;
  onClose: () => void;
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

export function AssetPreviewModal({
  asset,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  isFavorited = false,
  onApplyScene,
  onInsertCanvas,
  onAddTimeline,
  onOpenRigging
}: AssetPreviewModalProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  if (!asset) return null;

  const url = assetUrl(asset);
  const isAudio = asset.category === 'audio' || asset.mimeType?.startsWith('audio/');
  const isVideo = asset.category === 'video' || asset.mimeType?.startsWith('video/');

  const copyId = () => {
    navigator.clipboard.writeText(asset.id);
    setCopiedId(true);
    toast.success('Asset ID copied to clipboard');
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleDownload = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${asset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${asset.fileFormat || 'svg'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Download started');
  };

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title={asset.name}
      wide
      footer={
        <div className="flex flex-wrap items-center justify-between w-full gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onToggleFavorite?.(asset)}
              className={cn(
                'btn-ghost gap-1.5 text-xs',
                isFavorited && 'text-rose-400 font-semibold'
              )}
            >
              <Heart className={cn('h-3.5 w-3.5', isFavorited && 'fill-rose-400')} />
              {isFavorited ? 'Favorited' : 'Favorite'}
            </button>
            <button onClick={handleDownload} className="btn-ghost gap-1.5 text-xs">
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
            {onDuplicate && (
              <button onClick={() => onDuplicate(asset)} className="btn-ghost gap-1.5 text-xs">
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </button>
            )}
            {onEdit && (
              <button onClick={() => onEdit(asset)} className="btn-ghost gap-1.5 text-xs">
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {asset.category === 'background' && onApplyScene && (
              <button
                onClick={() => onApplyScene(asset)}
                className="btn-primary gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-500"
              >
                Apply to Scene
              </button>
            )}
            {asset.category === 'prop' && onInsertCanvas && (
              <button
                onClick={() => onInsertCanvas(asset)}
                className="btn-primary gap-1.5 text-xs bg-amber-600 hover:bg-amber-500"
              >
                Insert to Canvas
              </button>
            )}
            {asset.category === 'character' && asset.isRigged && onOpenRigging && (
              <button
                onClick={() => onOpenRigging(asset)}
                className="btn-primary gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-500"
              >
                Open in Rigging Lab
              </button>
            )}
            {isAudio && onAddTimeline && (
              <button
                onClick={() => onAddTimeline(asset)}
                className="btn-primary gap-1.5 text-xs bg-pink-600 hover:bg-pink-500"
              >
                Add to Timeline
              </button>
            )}
            <button onClick={onClose} className="btn-ghost text-xs">
              Close
            </button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left: Media Viewport */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-ink-800 bg-ink-950 p-6 min-h-[300px] relative overflow-hidden">
          {isAudio ? (
            <div className="flex flex-col items-center justify-center gap-4 w-full py-8">
              <div className="h-20 w-20 rounded-full bg-pink-500/20 text-pink-400 flex items-center justify-center shadow-lg">
                <Volume2 className="h-10 w-10" />
              </div>
              <div className="text-center">
                <p className="font-medium text-mist-100">{asset.name}</p>
                <p className="text-xs text-mist-500 font-mono mt-1">
                  Duration: {asset.durationMs ? `${(asset.durationMs / 1000).toFixed(1)}s` : 'Unknown'}
                </p>
              </div>
              {url && (
                <audio
                  controls
                  src={url}
                  className="w-full max-w-xs mt-2"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                />
              )}
            </div>
          ) : isVideo && url ? (
            <video
              controls
              src={url}
              className="max-h-[360px] w-full rounded-lg object-contain shadow-md"
            />
          ) : url ? (
            <img
              src={url}
              alt={asset.name}
              className="max-h-[360px] w-full object-contain rounded-lg"
            />
          ) : (
            <div className="text-mist-600 flex flex-col items-center gap-2">
              <Film className="h-12 w-12" />
              <span className="text-xs">No visual preview available</span>
            </div>
          )}

          {/* Badges on preview */}
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <Badge tone="neutral">{asset.category.toUpperCase()}</Badge>
            {asset.isRigged && <Badge tone="brand">Rigged Avatar</Badge>}
            {asset.isAnimationReady && !asset.isRigged && <Badge tone="key">Animation Ready</Badge>}
          </div>
        </div>

        {/* Right: Technical Specification Sheet */}
        <div className="space-y-4 text-xs">
          <div>
            <span className="text-mist-500 text-[11px] font-mono uppercase tracking-wider block">Asset ID</span>
            <div className="mt-1 flex items-center gap-2">
              <code className="rounded bg-ink-800/80 px-2 py-1 font-mono text-mist-300 select-all text-[11px] truncate flex-1">
                {asset.id}
              </code>
              <button
                onClick={copyId}
                className="btn-ghost py-1 px-2 text-[11px] shrink-0"
                title="Copy ID"
              >
                {copiedId ? <Check className="h-3 w-3 text-ok" /> : <Copy className="h-3 w-3" />}
              </button>
            </div>
          </div>

          {asset.description && (
            <div>
              <span className="text-mist-500 text-[11px] font-mono uppercase tracking-wider block">Description</span>
              <p className="mt-1 text-mist-300 leading-relaxed">{asset.description}</p>
            </div>
          )}

          {/* Grid of properties */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-ink-800">
            <div>
              <span className="text-mist-500 block">Category</span>
              <span className="font-medium text-mist-200 capitalize">{asset.category.replace('_', ' ')}</span>
            </div>
            <div>
              <span className="text-mist-500 block">Subcategory</span>
              <span className="font-medium text-mist-200 capitalize">{asset.subcategory ? asset.subcategory.replace('_', ' ') : '—'}</span>
            </div>
            <div>
              <span className="text-mist-500 block">Dimensions</span>
              <span className="font-medium text-mist-200 font-mono">
                {asset.width && asset.height ? `${asset.width} × ${asset.height} px` : '—'}
              </span>
            </div>
            <div>
              <span className="text-mist-500 block">File Format</span>
              <span className="font-medium text-mist-200 uppercase font-mono">
                {asset.fileFormat || asset.mimeType?.split('/')[1] || 'SVG'}
              </span>
            </div>
            <div>
              <span className="text-mist-500 block">Provider / Source</span>
              <span className="font-medium text-mist-200 capitalize">{asset.provider || 'AnimatePro Studio'}</span>
            </div>
            <div>
              <span className="text-mist-500 block">Project Usage</span>
              <span className="font-medium text-mist-200">{asset.usageCount || 0} scenes</span>
            </div>
          </div>

          {/* Character Rig Details */}
          {asset.isRigged && asset.rigDefinition && (
            <div className="rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3">
              <div className="flex items-center gap-1.5 text-indigo-300 font-semibold mb-1.5">
                <UserCheck className="h-3.5 w-3.5" />
                Skeletal Rigging Hierarchy
              </div>
              <p className="text-mist-400 text-[11px]">
                Articulated nodes: <strong className="text-mist-200">{asset.rigDefinition.length} bones</strong>. Compatible with Forward Kinematics and timeline easing controllers.
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {asset.rigDefinition.slice(0, 8).map((node, i) => (
                  <span key={i} className="rounded bg-indigo-500/20 text-indigo-300 px-1.5 py-0.5 text-[10px] font-mono">
                    {node.name}
                  </span>
                ))}
                {asset.rigDefinition.length > 8 && (
                  <span className="text-[10px] text-mist-500 px-1">+{asset.rigDefinition.length - 8} more</span>
                )}
              </div>
            </div>
          )}

          {/* Licensing & Rights */}
          <div className="pt-2 border-t border-ink-800">
            <span className="text-mist-500 text-[11px] font-mono uppercase tracking-wider block">License & Attribution</span>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-mist-300">{asset.license || 'AnimatePro Creative Commons'}</span>
              {asset.authorName && (
                <span className="text-mist-400">By {asset.authorName}</span>
              )}
            </div>
          </div>

          {/* Tags */}
          {asset.tags && asset.tags.length > 0 && (
            <div className="pt-2 border-t border-ink-800">
              <span className="text-mist-500 text-[11px] font-mono uppercase tracking-wider block mb-1.5">Tags</span>
              <div className="flex flex-wrap gap-1">
                {asset.tags.map((tag) => (
                  <span key={tag} className="rounded-md bg-ink-800 px-2 py-0.5 text-[11px] text-mist-300">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
