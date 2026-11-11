'use client';

import { useState, useMemo } from 'react';
import {
  Layers,
  Sliders,
  Sparkles,
  Type,
  Shapes,
  Plus,
  Trash2,
  Copy,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  MoveUp,
  MoveDown,
  RotateCcw,
  Maximize2,
  Minimize2,
  FolderPlus,
  FolderMinus
} from 'lucide-react';
import { useQueries } from '@tanstack/react-query';
import { Canvas } from '@/components/editor/Canvas';
import { LeftPanel } from '@/components/editor/LeftPanel';
import { PropertiesPanel } from '@/components/editor/PropertiesPanel';
import { useEditor } from '@/lib/editorStore';
import { useUI } from '@/lib/uiStore';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Obj } from '@/lib/types';

export function StudioCanvasView() {
  const s = useEditor();
  const ui = useUI();
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);
  const [rightTab, setRightTab] = useState<'properties' | 'layers'>('properties');
  const [layerFilter, setLayerFilter] = useState('');

  // Asset queries for objects on the canvas
  const assetIds = useMemo(
    () => [...new Set(s.objects.map((o) => o.asset_id).filter(Boolean) as string[])],
    [s.objects]
  );
  const assetQs = useQueries({
    queries: assetIds.map((aid) => ({
      queryKey: ['asset', aid],
      queryFn: () => api.assets.get(aid),
      staleTime: 300_000,
    })),
  });
  const assetMap = useMemo(
    () => Object.fromEntries(assetQs.filter((q) => q.data).map((q) => [q.data!.id, q.data])),
    [assetQs]
  );

  // Filtered layers
  const filteredObjects = useMemo(() => {
    const list = [...s.objects].sort((a, b) => b.z_index - a.z_index);
    if (!layerFilter.trim()) return list;
    return list.filter((o) => (o.name || '').toLowerCase().includes(layerFilter.toLowerCase()));
  }, [s.objects, layerFilter]);

  return (
    <div className="flex h-full w-full overflow-hidden select-none bg-ink-950">
      {/* 1. LEFT PANEL (Asset Browser, Shapes, Text, Templates) */}
      {showLeft && (
        <aside className="w-80 shrink-0 border-r border-ink-800 bg-ink-900/90 flex flex-col z-10 transition-all duration-150">
          <LeftPanel />
        </aside>
      )}

      {/* 2. CENTER CANVAS WORKSPACE */}
      <div className="relative min-w-0 flex-1 flex flex-col h-full overflow-hidden">
        {/* Canvas Toolbar Top Overlay */}
        <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 rounded-lg border border-ink-700/80 bg-ink-900/90 p-1 shadow-xl backdrop-blur-md">
          <button
            onClick={() => setShowLeft((v) => !v)}
            className={cn(
              'px-2 py-1 rounded text-xs font-medium transition flex items-center gap-1',
              showLeft ? 'bg-ink-800 text-mist-100' : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
            title="Toggle Left Tool Library"
          >
            <span>Library</span>
          </button>
          <div className="h-4 w-px bg-ink-700" />
          <button
            onClick={() => setShowRight((v) => !v)}
            className={cn(
              'px-2 py-1 rounded text-xs font-medium transition flex items-center gap-1',
              showRight ? 'bg-ink-800 text-mist-100' : 'text-mist-400 hover:text-mist-100 hover:bg-ink-800/60'
            )}
            title="Toggle Right Inspector & Layers"
          >
            <span>Inspector</span>
          </button>
        </div>

        {/* The Core Interactive Canvas */}
        <Canvas assetMap={assetMap} />
      </div>

      {/* 3. RIGHT INSPECTOR / LAYERS PANEL */}
      {showRight && (
        <aside className="w-80 shrink-0 border-l border-ink-800 bg-ink-900/95 flex flex-col z-10 overflow-hidden">
          {/* Tabs: Properties vs Layers */}
          <div className="flex items-center border-b border-ink-800 bg-ink-950/80 p-1 shrink-0">
            <button
              onClick={() => setRightTab('properties')}
              className={cn(
                'flex-1 py-1.5 rounded-md text-xs font-semibold transition flex items-center justify-center gap-1.5',
                rightTab === 'properties'
                  ? 'bg-brand-500/20 text-brand-300 shadow-sm'
                  : 'text-mist-400 hover:text-mist-200'
              )}
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Properties</span>
            </button>
            <button
              onClick={() => setRightTab('layers')}
              className={cn(
                'flex-1 py-1.5 rounded-md text-xs font-semibold transition flex items-center justify-center gap-1.5',
                rightTab === 'layers'
                  ? 'bg-brand-500/20 text-brand-300 shadow-sm'
                  : 'text-mist-400 hover:text-mist-200'
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Layers ({s.objects.length})</span>
            </button>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-y-auto min-h-0">
            {rightTab === 'properties' ? (
              <PropertiesPanel />
            ) : (
              <div className="p-3 flex flex-col h-full space-y-3">
                {/* Search / Filter Layers */}
                <input
                  type="text"
                  placeholder="Filter layers..."
                  value={layerFilter}
                  onChange={(e) => setLayerFilter(e.target.value)}
                  className="field text-xs py-1.5"
                />

                {/* Layer Actions Bar */}
                <div className="flex items-center justify-between text-xs text-mist-400 border-b border-ink-800 pb-2">
                  <span className="font-semibold text-[11px] uppercase tracking-wider text-mist-500">
                    Stacking Order
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => s.selectedId && s.reorder(s.selectedId, 1)}
                      disabled={!s.selectedId}
                      className="p-1 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 disabled:opacity-40"
                      title="Bring Forward"
                    >
                      <MoveUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => s.selectedId && s.reorder(s.selectedId, -1)}
                      disabled={!s.selectedId}
                      className="p-1 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 disabled:opacity-40"
                      title="Send Backward"
                    >
                      <MoveDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => s.selectedId && s.duplicateObject(s.selectedId)}
                      disabled={!s.selectedId}
                      className="p-1 rounded hover:bg-ink-800 text-mist-400 hover:text-mist-100 disabled:opacity-40"
                      title="Duplicate Layer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => s.selectedId && s.removeObject(s.selectedId)}
                      disabled={!s.selectedId}
                      className="p-1 rounded hover:bg-rose-500/20 text-mist-400 hover:text-rose-400 disabled:opacity-40"
                      title="Delete Layer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Layers List */}
                <div className="flex-1 overflow-y-auto space-y-1 pr-1">
                  {filteredObjects.map((obj) => {
                    const isSelected = s.selectedId === obj.id;
                    return (
                      <div
                        key={obj.id}
                        onClick={() => s.select(obj.id)}
                        className={cn(
                          'flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer border transition',
                          isSelected
                            ? 'bg-brand-500/20 border-brand-500/40 text-brand-200 font-medium'
                            : 'bg-ink-850/60 border-transparent hover:bg-ink-800 text-mist-300'
                        )}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: obj.fill_color || '#6366F1' }}
                          />
                          <span className="truncate">{obj.name}</span>
                          <span className="text-[10px] text-mist-500 font-mono">z:{obj.z_index}</span>
                        </div>

                        {/* Visibility & Lock controls */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              s.patchObject(obj.id, { isVisible: !obj.is_visible });
                            }}
                            className="p-1 rounded hover:bg-ink-700 text-mist-400 hover:text-mist-100"
                            title={obj.is_visible ? 'Hide layer' : 'Show layer'}
                          >
                            {obj.is_visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-rose-400" />}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              s.patchObject(obj.id, { isLocked: !obj.is_locked });
                            }}
                            className="p-1 rounded hover:bg-ink-700 text-mist-400 hover:text-mist-100"
                            title={obj.is_locked ? 'Unlock layer' : 'Lock layer'}
                          >
                            {obj.is_locked ? <Lock className="h-3 w-3 text-amber-400" /> : <Unlock className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {filteredObjects.length === 0 && (
                    <p className="py-8 text-center text-xs text-mist-500">No layers in this scene.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
