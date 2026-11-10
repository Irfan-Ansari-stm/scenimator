'use client';

import { useMemo } from 'react';
import { 
  BarChart3, Film, Image as ImageIcon, Music, Shapes, 
  Sparkles, HardDrive, Layers, UserCheck, Video, Clock, 
  TrendingUp, FolderTree
} from 'lucide-react';
import { fmtBytes } from '@/lib/utils';
import type { AssetStats } from '@/lib/types';

interface AssetStatsProps {
  stats?: AssetStats | null;
  isLoading?: boolean;
  onSelectCategory?: (category: string) => void;
  activeCategory?: string;
}

export function AssetStatsCards({ stats, isLoading, onSelectCategory, activeCategory }: AssetStatsProps) {
  if (isLoading || !stats) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 mb-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-24 rounded-xl border border-ink-800 bg-ink-900/60 animate-pulse" />
        ))}
      </div>
    );
  }

  const cards = [
    { id: 'all', label: 'Total Assets', value: stats.totalAssets, icon: Layers, color: 'text-brand-400 bg-brand-500/10 border-brand-500/20' },
    { id: 'character', label: 'Characters & Rigged', value: stats.characters, icon: UserCheck, color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
    { id: 'background', label: 'Backgrounds & Scenery', value: stats.backgrounds, icon: ImageIcon, color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
    { id: 'prop', label: 'Props & Objects', value: stats.props, icon: Shapes, color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
    { id: 'audio', label: 'Audio & Sound FX', value: stats.audio, icon: Music, color: 'text-pink-400 bg-pink-500/10 border-pink-500/20' },
    { id: 'animation', label: 'Lottie Animations', value: stats.lottie, icon: Sparkles, color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20' },
  ];

  return (
    <div className="space-y-4 mb-6">
      {/* Metric Cards Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((c) => {
          const Icon = c.icon;
          const isSelected = activeCategory === c.id || (!activeCategory && c.id === 'all');
          return (
            <button
              key={c.id}
              onClick={() => onSelectCategory?.(c.id === 'all' ? '' : c.id)}
              className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                isSelected
                  ? 'border-brand-500/60 bg-ink-850 shadow-md ring-1 ring-brand-500/40'
                  : 'border-ink-800 bg-ink-900/60 hover:border-ink-700 hover:bg-ink-850/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-mist-400">{c.label}</span>
                <div className={`rounded-lg p-1.5 border ${c.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2">
                <span className="font-display text-2xl font-bold tracking-tight text-mist-100">
                  {c.value.toLocaleString()}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Storage & Usage Highlight Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-ink-800 bg-ink-900/40 px-4 py-3 text-xs text-mist-400">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-brand-400" />
            <span>
              Storage Consumed:{' '}
              <strong className="text-mist-200 font-medium">{fmtBytes(stats.storageBytes)}</strong>
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-emerald-400" />
            <span>
              Raster Images: <strong className="text-mist-200">{stats.images}</strong>
            </span>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <Video className="h-4 w-4 text-amber-400" />
            <span>
              Videos: <strong className="text-mist-200">{stats.videos}</strong>
            </span>
          </div>
          <div className="hidden lg:flex items-center gap-2">
            <Shapes className="h-4 w-4 text-cyan-400" />
            <span>
              Vector SVGs: <strong className="text-mist-200">{stats.svgs}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-mist-300">
            <TrendingUp className="h-3.5 w-3.5 text-brand-400" />
            {stats.mostUsed.length > 0 ? (
              <span>
                Top Used: <span className="text-brand-300 font-medium">"{stats.mostUsed[0].name}"</span>
              </span>
            ) : (
              <span>Catalog Active</span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
